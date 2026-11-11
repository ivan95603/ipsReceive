#!/usr/bin/env bash
# Installs and launches the built APK on an Android emulator.
#
# Usage: run-in-emulator.sh [path-to.apk]
# Set AVD_NAME to pick a specific AVD (default: the first one available).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APK="${1:-$ROOT_DIR/release/android/IPSQR-1.0.0.apk}"
PACKAGE="com.ivan.ipsreceive"
ACTIVITY="$PACKAGE/.MainActivity"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
ADB="$ANDROID_SDK/platform-tools/adb"
EMULATOR="$ANDROID_SDK/emulator/emulator"

if [ ! -f "$APK" ]; then
  echo "APK not found: $APK" >&2
  echo "Run the 'android: build apk + aab' task first." >&2
  exit 1
fi

if ! "$ADB" get-state > /dev/null 2>&1; then
  AVD="${AVD_NAME:-$("$EMULATOR" -list-avds | head -1)}"
  if [ -z "$AVD" ]; then
    echo "No Android Virtual Device found. Create one in Android Studio." >&2
    exit 1
  fi
  echo "Starting emulator: $AVD"
  nohup "$EMULATOR" -avd "$AVD" -no-snapshot-save -no-audio > /tmp/ipsqr-emulator.log 2>&1 &
fi

echo "Waiting for the device ..."
"$ADB" wait-for-device
"$ADB" shell 'while [ "$(getprop sys.boot_completed)" != "1" ]; do sleep 2; done'

echo "Installing $APK"
"$ADB" install -r "$APK"

echo "Launching $ACTIVITY"
"$ADB" shell am force-stop "$PACKAGE" 2>/dev/null || true
"$ADB" shell am start -n "$ACTIVITY"
