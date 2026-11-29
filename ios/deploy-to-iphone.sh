#!/usr/bin/env bash
# Builds the signed IPS Primi app and installs it on a real iPhone over WiFi.
#
# The phone must be paired with this Mac once (Xcode > Window > Devices and
# Simulators > "Connect via network") and Developer Mode must be enabled on it.
# Nothing else is needed afterwards: the app is built here, copied over the
# local network with `devicectl`, and launched.
#
# Usage:
#   deploy-to-iphone.sh                     # first paired iPhone
#   IOS_DEVICE="Ivan's iPhone" deploy-to-iphone.sh
#   IOS_DEVICE=00008130-000970512681001C deploy-to-iphone.sh
#   IOS_DEVELOPMENT_TEAM=XXXXXXXXXX deploy-to-iphone.sh
#
# The web bundle in ./dist is embedded into the app, so export it first:
#   npx expo export --platform web --output-dir dist
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT="$ROOT_DIR/ios/IpsPrimi.xcodeproj"
SCHEME="IpsPrimi"
CONFIGURATION="${CONFIGURATION:-Release}"
DERIVED_DATA="${DERIVED_DATA:-$ROOT_DIR/ios/.xcode-build}"
BUNDLE_ID="com.ivan.ipsreceive"
PROFILE_DIR="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"

if [ -d /Applications/Xcode.app/Contents/Developer ]; then
  export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
fi

if ! command -v xcrun > /dev/null 2>&1; then
  echo "xcrun not found - install Xcode." >&2
  exit 1
fi

if [ ! -f "$ROOT_DIR/dist/index.html" ]; then
  echo "Missing $ROOT_DIR/dist/index.html - export the web bundle first:" >&2
  echo "  npx expo export --platform web --output-dir dist" >&2
  exit 1
fi

# ---------------------------------------------------------------- device ----

list_devices() {
  local json
  json="$(mktemp)"
  xcrun devicectl list devices --json-output "$json" > /dev/null
  cat "$json"
  rm -f "$json"
}

pick_device() {
  list_devices | python3 -c '
import json, sys

devices = json.load(sys.stdin)["result"]["devices"]
phones = []
for device in devices:
  hardware = device.get("hardwareProperties", {})
  properties = device.get("deviceProperties", {})
  if hardware.get("platform") != "iOS" or hardware.get("reality") != "physical":
    continue
  phones.append((
    hardware.get("udid", ""),
    properties.get("name", ""),
    device.get("connectionProperties", {}).get("transportType", ""),
    properties.get("developerModeStatus", ""),
  ))

if not phones:
  sys.exit(1)

for udid, name, transport, developer_mode in phones:
  print(f"{udid}\t{name}\t{transport}\t{developer_mode}", file=sys.stderr)

print(phones[0][0])
'
}

if [ -n "${IOS_DEVICE:-}" ]; then
  DEVICE="$IOS_DEVICE"
else
  DEVICE_INFO="$(pick_device)" || {
    echo "No physical iPhone is paired with this Mac yet." >&2
    echo "Connect it once with a cable, open Xcode > Window > Devices and Simulators" >&2
    echo "and tick 'Connect via network', then rerun this script." >&2
    exit 1
  }
  DEVICE="$(printf '%s\n' "$DEVICE_INFO" | tail -1)"
fi

echo "iPhone: $DEVICE"

# ------------------------------------------------------------------ team ----

# The team must be the one Xcode has an account for. Automatic provisioning
# already writes "iOS Team Provisioning Profile" files for it, so reuse the team
# of the most recent one unless IOS_DEVELOPMENT_TEAM is set.
pick_team() {
  local newest="" newest_time=0 file team name mtime
  for file in "$PROFILE_DIR"/*.mobileprovision; do
    [ -e "$file" ] || continue
    name="$(security cms -D -i "$file" 2>/dev/null | plutil -extract Name raw - 2>/dev/null || true)"
    case "$name" in
      "iOS Team Provisioning Profile:"*) ;;
      *) continue ;;
    esac
    team="$(security cms -D -i "$file" 2>/dev/null | plutil -extract TeamIdentifier.0 raw - 2>/dev/null || true)"
    [ -n "$team" ] || continue
    mtime="$(stat -f %m "$file" 2>/dev/null || echo 0)"
    if [ "$mtime" -gt "$newest_time" ]; then
      newest="$team"
      newest_time="$mtime"
    fi
  done
  printf '%s' "$newest"
}

TEAM="${IOS_DEVELOPMENT_TEAM:-$(pick_team)}"
if [ -z "$TEAM" ]; then
  echo "No Apple development team found." >&2
  echo "Sign in to Xcode (Settings > Accounts) once, or set IOS_DEVELOPMENT_TEAM." >&2
  exit 1
fi

echo "Team:   $TEAM"

# ----------------------------------------------------------------- build ----

mkdir -p "$DERIVED_DATA"

echo "Building $CONFIGURATION for the iPhone..."
if ! xcodebuild \
  -project "$PROJECT" \
  -scheme "$SCHEME" \
  -configuration "$CONFIGURATION" \
  -destination "platform=iOS,id=$DEVICE" \
  -derivedDataPath "$DERIVED_DATA" \
  CODE_SIGN_STYLE=Automatic \
  DEVELOPMENT_TEAM="$TEAM" \
  -allowProvisioningUpdates \
  -allowProvisioningDeviceRegistration \
  build > "$DERIVED_DATA/build.log" 2>&1; then
  if grep -q "needs to be unlocked" "$DERIVED_DATA/build.log"; then
    echo "iPhone je zaključan. Otključajte ga, ostavite na istoj Wi-Fi mreži i pokrenite ponovo." >&2
  else
    grep -E "error:" "$DERIVED_DATA/build.log" | tail -10 >&2
  fi
  echo "Full log: $DERIVED_DATA/build.log" >&2
  exit 1
fi

APP="$DERIVED_DATA/Build/Products/$CONFIGURATION-iphoneos/IPS Primi.app"
if [ ! -d "$APP" ]; then
  echo "Built app not found at: $APP" >&2
  exit 1
fi

# --------------------------------------------------------------- install ----

echo "Installing over WiFi..."
xcrun devicectl device install app --device "$DEVICE" --timeout 180 "$APP"

echo "Launching..."
if ! xcrun devicectl device process launch --device "$DEVICE" --terminate-existing "$BUNDLE_ID"; then
  echo "Installed, but the app did not start. On the iPhone open" >&2
  echo "Settings > General > VPN & Device Management and trust the developer certificate." >&2
fi

echo "Done: $BUNDLE_ID installed on $DEVICE"
