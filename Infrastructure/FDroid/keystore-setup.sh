#!/usr/bin/env bash
# Generates the F-Droid repository signing key (keystore/repo.p12) once.
# Run this exactly once and keep the keystore — rebuilding the repo with a
# different key invalidates the signature and breaks already-added clients.
#
# The key password is never committed. It is read from FDROID_KEYSTORE_PASSWORD
# or prompted for, then stored in keystore/password (gitignored, mode 600).
#
#   FDROID_KEYSTORE_PASSWORD=... ./keystore-setup.sh   # non-interactive
#   ./keystore-setup.sh                                # prompts
#
# Runs keytool inside a Docker container, so no host JDK is required.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEYSTORE="$DIR/keystore/repo.p12"
PASSWORD_FILE="$DIR/keystore/password"

if [ -f "$KEYSTORE" ]; then
  echo "Keystore already exists: keystore/repo.p12 (not overwriting)" >&2
  echo "To rotate it, delete repo.p12 and keystore/password, then rerun this script." >&2
  exit 0
fi

PASSWORD="${FDROID_KEYSTORE_PASSWORD:-}"
if [ -z "$PASSWORD" ]; then
  if [ ! -t 0 ]; then
    echo "No password given. Set FDROID_KEYSTORE_PASSWORD or run interactively." >&2
    exit 1
  fi
  read -r -s -p "New repo keystore password: " PASSWORD
  echo
  read -r -s -p "Repeat it: " CONFIRM
  echo
  if [ "$PASSWORD" != "$CONFIRM" ]; then
    echo "Passwords do not match." >&2
    exit 1
  fi
fi

if [ -z "$PASSWORD" ]; then
  echo "The keystore password cannot be empty." >&2
  exit 1
fi

mkdir -p "$DIR/keystore"

echo "Generating repo signing keystore ..."
docker run --rm \
  -e KEY_PASSWORD="$PASSWORD" \
  -v "$DIR/keystore:/out" \
  eclipse-temurin:17-jdk \
  keytool -genkeypair \
    -keystore /out/repo.p12 -storetype PKCS12 \
    -alias ipsqr -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass:env KEY_PASSWORD -keypass:env KEY_PASSWORD \
    -dname "CN=ipsPrimi, OU=F-Droid, O=ipsPrimi, L=Belgrade, C=RS"

umask 077
printf '%s\n' "$PASSWORD" > "$PASSWORD_FILE"
chmod 600 "$PASSWORD_FILE"

echo "Created $KEYSTORE"
echo "Password saved in keystore/password (gitignored)."
