#!/usr/bin/env bash
# Builds the Android artifacts for the IPS QR generator:
#   release/android/IPSQR-1.0.0.apk   (installable app)
#   release/android/IPSQR-1.0.0.aab   (Play Store bundle)
#
# The exported Expo web bundle (dist/) is embedded into a WebView shell, so no
# React Native / Expo Gradle plugin is involved — only the Android Gradle Plugin.
#
# Requirements: Android SDK (ANDROID_HOME or ~/Library/Android/sdk) and a JDK 17+.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
DIST_DIR="${DIST_DIR:-$ROOT_DIR/dist}"
OUT_DIR="${1:-$ROOT_DIR/release/android}"
APP_VERSION="1.0.0"
GRADLE_VERSION="${GRADLE_VERSION:-9.9.1}"

# ---------------------------------------------------------------- toolchain ---
ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
if [ ! -d "$ANDROID_SDK" ]; then
  echo "Android SDK not found. Set ANDROID_HOME (looked in $ANDROID_SDK)." >&2
  exit 1
fi

if [ -z "${JAVA_HOME:-}" ]; then
  if [ -x "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/java" ]; then
    JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
  else
    JAVA_HOME="$(/usr/libexec/java_home -v 17 2>/dev/null || true)"
  fi
fi

if [ -z "${JAVA_HOME:-}" ] || [ ! -x "$JAVA_HOME/bin/java" ]; then
  echo "No JDK found. Install one (e.g. brew install openjdk@21) or set JAVA_HOME." >&2
  exit 1
fi
export JAVA_HOME

if [ ! -f "$DIST_DIR/index.html" ]; then
  echo "Missing $DIST_DIR/index.html - export the web bundle first." >&2
  exit 1
fi

echo "Java:    $("$JAVA_HOME/bin/java" -version 2>&1 | head -1)"
echo "SDK:     $ANDROID_SDK"

# ------------------------------------------------------------------- assets ---
ASSETS_DIR="$ANDROID_DIR/app/src/main/assets"
rm -rf "$ASSETS_DIR/www"
mkdir -p "$ASSETS_DIR/www"
cp -R "$DIST_DIR/." "$ASSETS_DIR/www/"

# ----------------------------------------------------------------- gradle -----
GRADLE_HOME="$ROOT_DIR/.gradle-dist/gradle-$GRADLE_VERSION"
if [ ! -x "$GRADLE_HOME/bin/gradle" ]; then
  echo "Downloading Gradle $GRADLE_VERSION ..."
  mkdir -p "$ROOT_DIR/.gradle-dist"
  curl -fsSL -o "$ROOT_DIR/.gradle-dist/gradle.zip" \
    "https://services.gradle.org/distributions/gradle-$GRADLE_VERSION-bin.zip"
  unzip -q -o "$ROOT_DIR/.gradle-dist/gradle.zip" -d "$ROOT_DIR/.gradle-dist"
  rm -f "$ROOT_DIR/.gradle-dist/gradle.zip"
fi

# ---------------------------------------------------------------- keystore ----
KEYSTORE_DIR="$ANDROID_DIR/keystore"
KEYSTORE="$KEYSTORE_DIR/release.keystore"
if [ ! -f "$KEYSTORE" ]; then
  echo "Generating local release keystore (dev only, password: REDACTED) ..."
  mkdir -p "$KEYSTORE_DIR"
  rm -f "$KEYSTORE"
  "$JAVA_HOME/bin/keytool" -genkeypair \
    -keystore "$KEYSTORE" \
    -alias ipsqr \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass REDACTED -keypass REDACTED \
    -dname "CN=IPSQR, OU=Development, O=ipsPrimi, L=Belgrade, C=RS"
fi

# ------------------------------------------------------------------ build -----
printf 'sdk.dir=%s\n' "$ANDROID_SDK" > "$ANDROID_DIR/local.properties"

echo "Building APK and AAB ..."
"$GRADLE_HOME/bin/gradle" \
  -p "$ANDROID_DIR" \
  --no-daemon \
  --console=plain \
  :app:assembleRelease \
  :app:bundleRelease

# ------------------------------------------------------------------ output ----
APK="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"
AAB="$ANDROID_DIR/app/build/outputs/bundle/release/app-release.aab"

mkdir -p "$OUT_DIR"
cp "$APK" "$OUT_DIR/IPSQR-$APP_VERSION.apk"
cp "$AAB" "$OUT_DIR/IPSQR-$APP_VERSION.aab"

echo "Built:"
echo "  $OUT_DIR/IPSQR-$APP_VERSION.apk"
echo "  $OUT_DIR/IPSQR-$APP_VERSION.aab"
