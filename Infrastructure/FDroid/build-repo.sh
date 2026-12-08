#!/usr/bin/env bash
# One-command build & serve of the custom F-Droid repo:
#   1. copies release/android/*.apk into ./apks/
#   2. ensures the repo signing key exists
#   3. builds the Docker image (generates the signed repo index)
#   4. runs it on :8088, bound to 0.0.0.0 (all interfaces)
#
# The repo URL baked into the index must be reachable from the phone, so by
# default it uses this machine's LAN IP. Override with REPO_URL if auto-detection
# is wrong:
#   REPO_URL=http://192.168.1.50:8088/repo ./build-repo.sh
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIR/../.." && pwd)"
IMAGE="${IMAGE:-ips-fdroid-repo:latest}"
PORT="${PORT:-8088}"
CONTAINER="${CONTAINER:-ips-fdroid-repo}"

# Best-effort detection of the primary LAN IPv4 address (macOS + Linux).
detect_lan_ip() {
  local ip=""
  if command -v ipconfig >/dev/null 2>&1; then
    ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  fi
  if [ -z "$ip" ] && command -v ip >/dev/null 2>&1; then
    ip="$(ip -4 -o addr show scope global 2>/dev/null \
          | awk '{print $4}' | cut -d/ -f1 \
          | grep -vE '^172\.|^127\.' | head -n1)"
  fi
  if [ -z "$ip" ] && command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  fi
  printf '%s' "$ip"
}

# 1. Bring in the latest release APK(s).
mkdir -p "$DIR/apks"
find "$DIR/apks" -name '*.apk' -delete
shopt -s nullglob
apks=("$ROOT"/release/android/*.apk)
shopt -u nullglob
if [ "${#apks[@]}" -eq 0 ]; then
  echo "No APK found in release/android/ — build it first: bash android/build-app.sh" >&2
  exit 1
fi
cp "${apks[@]}" "$DIR/apks/"
echo "Publishing APK(s):"
for a in "${apks[@]}"; do echo "  - $a"; done

# 2. Persistent repo signing key and its password (both gitignored).
PASSWORD_FILE="$DIR/keystore/password"
[ -f "$DIR/keystore/repo.p12" ] || "$DIR/keystore-setup.sh"

PASSWORD="${FDROID_KEYSTORE_PASSWORD:-$(cat "$PASSWORD_FILE" 2>/dev/null || true)}"
if [ -z "$PASSWORD" ]; then
  echo "No repo keystore password." >&2
  echo "Create $PASSWORD_FILE or export FDROID_KEYSTORE_PASSWORD, then rerun." >&2
  exit 1
fi

# config.yml is the committed template; the password is injected into a
# throwaway copy that only the image build consumes.
LOCAL_CONFIG="$DIR/config.local.yml"
trap 'rm -f "$LOCAL_CONFIG"' EXIT
python3 - "$DIR/config.yml" "$LOCAL_CONFIG" "$PASSWORD" <<'PY'
import sys

template, out, password = sys.argv[1:4]
with open(template, encoding="utf-8") as source:
    text = source.read()
with open(out, "w", encoding="utf-8") as target:
    target.write(text.replace("__KEYSTORE_PASSWORD__", password))
PY
chmod 600 "$LOCAL_CONFIG"

# 3. Build the image (runs `fdroid update` to generate the signed index).
#    Default to the machine's LAN IP so phones can reach the repo; fall back to
#    localhost when no LAN address can be detected.
HOST_IP="$(detect_lan_ip)"
REPO_URL="${REPO_URL:-http://${HOST_IP:-localhost}:$PORT/repo}"
echo "Building $IMAGE (REPO_URL=$REPO_URL) ..."
docker build -t "$IMAGE" --build-arg "REPO_URL=$REPO_URL" "$DIR"

# 4. Serve it on all interfaces (0.0.0.0).
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$CONTAINER" -p "0.0.0.0:$PORT:80" "$IMAGE" >/dev/null

echo
echo "F-Droid repo is live (listening on 0.0.0.0:$PORT):"
echo "  http://localhost:$PORT/repo/"
[ -n "$HOST_IP" ] && echo "  http://$HOST_IP:$PORT/repo/"
echo
echo "Add it in the F-Droid client with this URL:"
echo "  $REPO_URL"
