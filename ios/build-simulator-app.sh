#!/usr/bin/env bash
# Builds an iOS Simulator .app for IPS Primi (IPS Receive in English).
#
# No Xcode project / CocoaPods needed: the exported Expo web bundle (dist/) is
# embedded into a small Swift + WKWebView shell and compiled with swiftc.
#
# Usage: build-simulator-app.sh [output-dir]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="${DIST_DIR:-$ROOT_DIR/dist}"
OUT_DIR="${1:-$ROOT_DIR/release/ios-simulator}"
APP_NAME="IPS Primi"
EXECUTABLE_NAME="IPSQRSwift"
MODULE_NAME="IPSQRSwift"
MIN_IOS="17.0"
BUNDLE_ID="com.ivan.ipsreceive"

# Prefer a full Xcode install over the Command Line Tools.
if [ -d /Applications/Xcode.app/Contents/Developer ]; then
  export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
fi

SDK_PATH="$(xcrun --sdk iphonesimulator --show-sdk-path)"
SDK_VERSION="$(xcrun --sdk iphonesimulator --show-sdk-version)"

case "$(uname -m)" in
  arm64) TARGET_ARCH="arm64" ;;
  x86_64) TARGET_ARCH="x86_64" ;;
  *)
    echo "Unsupported host architecture: $(uname -m)" >&2
    exit 1
    ;;
esac

if [ ! -f "$DIST_DIR/index.html" ]; then
  echo "Missing $DIST_DIR/index.html - export the web bundle first." >&2
  echo "Run: npx expo export --platform web --output-dir dist" >&2
  exit 1
fi

APP_DIR="$OUT_DIR/$APP_NAME.app"
echo "Building $APP_NAME.app (iOS $MIN_IOS+, $TARGET_ARCH simulator, SDK $SDK_VERSION)"
rm -rf "$APP_DIR"
mkdir -p "$APP_DIR/www"

# 1. Web bundle
cp -R "$DIST_DIR/." "$APP_DIR/www/"

# 2. Info.plist
sed \
  -e "s|__MIN_IOS__|$MIN_IOS|g" \
  -e "s|__DTSDK_NAME__|iphonesimulator$SDK_VERSION|g" \
  -e "s|__SDK_VERSION__|$SDK_VERSION|g" \
  -e "s|__SCENE_DELEGATE__|$MODULE_NAME.SceneDelegate|g" \
  "$ROOT_DIR/ios/App/Info.plist.template" > "$APP_DIR/Info.plist"
plutil -lint "$APP_DIR/Info.plist" > /dev/null

# 2b. Localized app names (sr → IPS Primi, en → IPS Receive)
for locale in "$ROOT_DIR"/ios/App/*.lproj; do
  [ -d "$locale" ] || continue
  cp -R "$locale" "$APP_DIR/"
done

# 2c. App icon, compiled from the Xcode asset catalog into Assets.car
ICON_PLIST="$OUT_DIR/AppIcon-partial.plist"
xcrun --sdk iphonesimulator actool \
  "$ROOT_DIR/ios/App/Assets.xcassets" \
  --compile "$APP_DIR" \
  --platform iphonesimulator \
  --minimum-deployment-target "$MIN_IOS" \
  --app-icon AppIcon \
  --output-partial-info-plist "$ICON_PLIST" > /dev/null
/usr/libexec/PlistBuddy -c "Merge $ICON_PLIST" "$APP_DIR/Info.plist"
rm -f "$ICON_PLIST"

# 3. Native shell
xcrun --sdk iphonesimulator swiftc \
  -swift-version 5 \
  -module-name "$MODULE_NAME" \
  -sdk "$SDK_PATH" \
  -target "$TARGET_ARCH-apple-ios$MIN_IOS-simulator" \
  -O \
  -o "$APP_DIR/$EXECUTABLE_NAME" \
  "$ROOT_DIR"/ios/App/Sources/*.swift \
  -framework UIKit \
  -framework WebKit

echo "Built: $APP_DIR"
echo "Bundle id: $BUNDLE_ID"
