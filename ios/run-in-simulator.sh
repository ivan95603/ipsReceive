#!/usr/bin/env bash
# Installs and launches the built iOS Simulator app.
#
# Usage: run-in-simulator.sh [path-to-.app]
# Set SIMULATOR_NAME to pick a specific device (default: first available iPhone).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${1:-$ROOT_DIR/release/ios-simulator/IPS QR Generator.app}"
BUNDLE_ID="com.example.ipsqr"

if [ -d /Applications/Xcode.app/Contents/Developer ]; then
  export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
fi

if [ ! -d "$APP_DIR" ]; then
  echo "App not found: $APP_DIR" >&2
  echo "Run the 'ios: build simulator app' task first." >&2
  exit 1
fi

DEVICE="${SIMULATOR_NAME:-$(xcrun simctl list devices available \
  | sed -n 's/^ *\(iPhone[^(]*\)(.*/\1/p' \
  | head -1 \
  | sed 's/ *$//')}"

if [ -z "$DEVICE" ]; then
  echo "No available iPhone simulator found." >&2
  exit 1
fi

echo "Simulator: $DEVICE"
xcrun simctl boot "$DEVICE" 2>/dev/null || true

# The simulator UI app moved between Xcode versions: Xcode 26+ ships
# DeviceHub.app (bundle id com.apple.dt.Devices), older versions ship
# Simulator.app. Neither lives in /Applications, so use the full paths.
open_simulator_ui() {
  # DEVELOPER_DIR is ".../Xcode.app/Contents/Developer", so the UI apps live in
  # ".../Xcode.app/Contents/Applications" and ".../Contents/Developer/Applications".
  local contents_dir
  contents_dir="$(cd "${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}/.." && pwd)"

  local candidates=(
    "$contents_dir/Applications/DeviceHub.app"
    "$contents_dir/Developer/Applications/Simulator.app"
    "/Applications/Xcode.app/Contents/Applications/DeviceHub.app"
    "/Applications/Xcode.app/Contents/Developer/Applications/Simulator.app"
  )

  local candidate
  for candidate in "${candidates[@]}"; do
    if [ -d "$candidate" ]; then
      open "$candidate"
      return 0
    fi
  done

  # Last resort: ask LaunchServices by bundle identifier.
  for candidate in com.apple.dt.Devices com.apple.iphonesimulator; do
    if open -b "$candidate" 2>/dev/null; then
      return 0
    fi
  done

  echo "warning: could not find the simulator UI (DeviceHub.app / Simulator.app)." >&2
  echo "         The device is booted headless; open Xcode or DeviceHub.app manually." >&2
  return 1
}

open_simulator_ui || true

xcrun simctl bootstatus "$DEVICE" -b > /dev/null 2>&1 || true
xcrun simctl install "$DEVICE" "$APP_DIR"
xcrun simctl launch "$DEVICE" "$BUNDLE_ID"
