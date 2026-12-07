#!/usr/bin/env bash
# Installs and launches the built APK on a real Android phone or tablet.
#
# One-time setup on the device:
#   - USB: enable Developer options + USB debugging and accept the "Allow USB
#     debugging?" prompt on the phone.
#   - WiFi (Android 11+): pair once with `adb pair <ip>:<port>` (the code is in
#     Developer options > Wireless debugging), then connect with `adb connect`.
#
# Usage:
#   deploy-to-device.sh                          # the only connected phone/tablet
#   ANDROID_DEVICE=R58M12345 deploy-to-device.sh # pick a device by serial
#   ANDROID_DEVICE_IP=192.168.1.5 deploy-to-device.sh   # connect over WiFi first
#   deploy-to-device.sh path/to/app.apk          # install an existing APK
#
# Emulators are ignored on purpose — use the "android: run in emulator" task
# for those.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APK="${1:-$ROOT_DIR/release/android/ips_receive.apk}"
PACKAGE="com.ivan.ipsreceive"
ACTIVITY="$PACKAGE/.MainActivity"

ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
ADB="$ANDROID_SDK/platform-tools/adb"

if [ ! -x "$ADB" ]; then
  echo "adb not found in $ANDROID_SDK/platform-tools." >&2
  echo "Install the Android SDK or set ANDROID_HOME." >&2
  exit 1
fi

if [ ! -f "$APK" ]; then
  echo "APK not found: $APK" >&2
  echo "Run the 'android: build apk + aab' task first." >&2
  exit 1
fi

if [ -n "${ANDROID_DEVICE_IP:-}" ]; then
  echo "Connecting over WiFi to ${ANDROID_DEVICE_IP}:${ANDROID_DEVICE_PORT:-5555}"
  "$ADB" connect "${ANDROID_DEVICE_IP}:${ANDROID_DEVICE_PORT:-5555}"
fi

# ------------------------------------------------------------------- device ---

devices="$("$ADB" devices)"
serial="${ANDROID_DEVICE:-$(printf '%s\n' "$devices" | awk '$2 == "device" && $1 !~ /^emulator-/ { print $1; exit }')}"

if [ -z "$serial" ]; then
  unauthorized="$(printf '%s\n' "$devices" | awk '$2 == "unauthorized" { print $1 }')"
  if [ -n "$unauthorized" ]; then
    echo "Device $unauthorized is not authorized yet." >&2
    echo "Unlock it and accept the 'Allow USB debugging?' prompt, then rerun." >&2
  elif printf '%s\n' "$devices" | awk '$2 == "device" && $1 ~ /^emulator-/ { found = 1 } END { exit !found }'; then
    echo "Only emulators are connected - this task deploys to real devices." >&2
    echo "Use the 'android: run in emulator' task instead." >&2
  else
    echo "No Android device connected." >&2
    echo "Plug it in over USB (USB debugging enabled) or set ANDROID_DEVICE_IP." >&2
  fi
  exit 1
fi

state="$(printf '%s\n' "$devices" | awk -v s="$serial" '$1 == s { print $2; exit }')"
case "$state" in
  device) ;;
  "")
    echo "Device $serial is not connected." >&2
    echo "Check 'adb devices', or set ANDROID_DEVICE_IP to connect over WiFi." >&2
    exit 1
    ;;
  *)
    echo "Device $serial is '$state' - unlock it and accept the debugging prompt." >&2
    exit 1
    ;;
esac

model="$("$ADB" -s "$serial" shell getprop ro.product.model 2>/dev/null | tr -d '\r' || true)"
echo "Device: $serial${model:+ ($model)}"

# ------------------------------------------------------------------ install ---

echo "Installing $APK"
if ! install_log="$("$ADB" -s "$serial" install -r "$APK" 2>&1)"; then
  printf '%s\n' "$install_log" >&2
  case "$install_log" in
    *INSTALL_FAILED_UPDATE_INCOMPATIBLE*|*signatures*do*not*match*)
      echo "An existing install was signed with a different keystore." >&2
      echo "Remove it first: $ADB -s $serial uninstall $PACKAGE" >&2
      ;;
  esac
  exit 1
fi
printf '%s\n' "$install_log"

# ------------------------------------------------------------------ launch ---

echo "Launching $ACTIVITY"
"$ADB" -s "$serial" shell am force-stop "$PACKAGE" 2>/dev/null || true
"$ADB" -s "$serial" shell am start -n "$ACTIVITY"

echo "Done: $PACKAGE installed and launched on $serial"
