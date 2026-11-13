#!/usr/bin/env bash
# Generates the F-Droid repository signing key (keystore/repo.keystore) once.
# Run this exactly once and keep the keystore — rebuilding the repo with a
# different key invalidates the signature and breaks already-added clients.
#
# Runs keytool inside a Docker container, so no host JDK is required.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEYSTORE="$DIR/keystore/repo.p12"

if [ -f "$KEYSTORE" ]; then
  echo "Keystore already exists: keystore/repo.p12 (not overwriting)" >&2
  exit 0
fi

mkdir -p "$DIR/keystore"

echo "Generating repo signing keystore ..."
docker run --rm \
  -v "$DIR/keystore:/out" \
  eclipse-temurin:17-jdk \
  keytool -genkeypair \
    -keystore /out/repo.p12 -storetype PKCS12 \
    -alias ipsqr -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass __KEYSTORE_PASSWORD__ -keypass __KEYSTORE_PASSWORD__ \
    -dname "CN=ipsPrimi, OU=F-Droid, O=ipsPrimi, L=Belgrade, C=RS"

echo "Created $KEYSTORE"
