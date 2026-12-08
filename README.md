# IPS Primi / IPS Receive (React Native + Expo)

Cross-platform app that builds an **NBS IPS QR** string from user-chosen field
values and renders it as a QR code. The app is called **IPS Primi** in Serbian
and **IPS Receive** in English.

- `src/IpsCode.ts` — `IpsCode` class: normalisation, validation and payload generation
- `src/payees.ts` — payee list + last used payee (persisted with AsyncStorage)
- `src/PayeePicker.tsx` — payee dropdown: pick an existing payee or add a new one
- `src/uplatnica.ts` — printable "Nalog za uplatu" PDF: the form plus the QR string explanation
- `src/uplatnicaExport.ts` — loads the bundled PDF fonts and saves the generated file
- `src/i18n.ts` — English / Serbian Latin / Serbian Cyrillic translations + interpolation
- `App.tsx` — form with one control per tag, renders the QR code
- `react-native-qrcode-svg` — QR rendering (works on iOS, Android and web)

## The encoded string

Built according to the National Bank of Serbia "Recommendations" document:

```
K:PR|V:01|C:1|R:<18 digits>|N:<payee>|I:RSD<amount>|P:<payer>|SF:<code>|S:<purpose>|RO:<model+ref>
```

| Tag | Field | Rule |
| --- | --- | --- |
| `K` | identification code | fixed `PR` |
| `V` | version | fixed `01` |
| `C` | code set | fixed `1` (UTF-8) |
| `R` | payee account | exactly 18 digits; `840-955845-10` → `840000000095584510` |
| `N` | payee name | required, ≤ 70 chars, ≤ 3 lines |
| `I` | amount | `RSD` + amount, decimal comma, no space, 5–18 chars |
| `P` | payer | optional, ≤ 70 chars, ≤ 3 lines |
| `SF` | payment code | exactly 3 digits (e.g. `221`) |
| `S` | purpose | optional, ≤ 35 chars, single line |
| `RO` | model + reference | model 2 digits, total ≤ 25 chars, no dashes for model 97 |

Optional tags are omitted entirely when empty (never `|S:|`), and the string
never starts or ends with the `|` delimiter.

## Payees

Tags `R` and `N` are not typed by hand — they come from the selected payee:

- the payee card opens a dropdown listing the payees the user has created
- **Add new payee** asks for name, optional address and the account number
  (dashes are fine: `310-1234567891211-86` is stored as `310123456789121186`)
- the choice is persisted, so the app opens with the **last used payee**
  (`ips-qr.selected-payee.v1`); the list itself lives in `ips-qr.payees.v1`
- two example payees are seeded on first launch so the picker is never empty

Storage goes through `@react-native-async-storage/async-storage` (localStorage on
web, native storage on device).

## Uplatnica PDF

The QR overlay has a **Generiši PDF uplatnicu** button that renders a printable
payment order (`nalog-za-uplatu-<reference>.pdf`) and saves it through the
browser/Electron download:

- **page 1** — the "Nalog za uplatu" form: payer, purpose, payee, payment code,
  currency, amount, payee account, model + reference number, the QR code and the
  usual seal/receipt/execution lines
- **page 2** — the explanation of the QR string: the exact payload, a note about
  the `|` delimiter and a table with every tag (`K` … `RO`), the value used and
  what the tag means

Values are read back from the payload itself, so the paper always matches the
generated code. Everything is drawn with `pdf-lib` in `src/uplatnica.ts` (A4
landscape, millimetre coordinates), the QR modules are drawn as vectors from the
`qrcode` matrix, and all labels follow the current UI language.

`src/uplatnicaExport.ts` loads the bundled **Roboto** fonts from `assets/fonts`
(Apache-2.0 — needed for the Serbian Latin/Cyrillic diacritics) and builds the
file. Browsers and Electron download it as a `Blob`; WebViews cannot save
`Blob` downloads, so the iOS and Android shells receive the PDF over a JS bridge
(`ipsShareFile` on iOS, `ipsNative.shareFile` on Android) and open the system
share sheet (Files, Mail, Print, the bank app, …).

## Languages

The UI is available in **English**, **Serbian (Latin)** and **Serbian (Cyrillic)** —
switch with the chips above the title.

- `src/i18n.ts` holds one flat key table per language; the supporting languages are
  typed as `Record<TranslationKey, string>`, so a missing translation is a build error
- placeholders use `{{name}}` interpolation: `t('picker.accountHint', { value })`
- the choice is persisted (`ips-qr.language.v1`) and the first launch falls back to
  the system locale (a `sr*` locale picks Cyrillic unless it is `sr-Latn`)
- validation messages are language-neutral in the domain layer: `IpsCode` returns
  `{ code: 'payee.tooLong', values: { max, length } }`, and the UI renders
  `t('issue.' + code, values)` — so errors switch language live too

## Using the class

```ts
import { IpsCode } from './src/IpsCode';

const { code, issues } = IpsCode.tryCreate({
  payeeAccount: '840-955845-10',
  payeeName: 'Čigra doo Leskovac',
  amount: '1025,12',
  paymentCode: '221',
  purpose: 'Plaćanje po računu',
  referenceModel: '97',
  referenceNumber: '14123412',
});

if (code) {
  console.log(code.payload);
  // K:PR|V:01|C:1|R:840000000095584510|N:Čigra doo Leskovac|I:RSD1025,12|SF:221|S:Plaćanje po računu|RO:9714123412
} else {
  console.log(issues); // [{ code: 'payee.tooLong', values: { max: 70, length: 74 } }]
}

// or use IpsCode.create(values), which throws IpsCodeValidationError
```

## Everything runs in Docker

Node.js is not installed on the host, so all installs/builds happen in containers.

| Task (VS Code: `Tasks: Run Task`) | What it does |
| --- | --- |
| `build: all environments` | Runs the four build tasks below in sequence (web image, macOS, iOS, Android) — the default build task |
| `docker: build web image` | `expo export --platform web` inside Docker, packaged into nginx |
| `docker: down` | Stops and removes the project containers (images/volumes are kept) |
| `docker: serve web (:8080)` | Build + serve the static bundle at http://localhost:8080 |
| `docker: expo dev server (:8081)` | Hot-reload dev server (web + native via LAN) at http://localhost:8081 |
| `docker: typecheck` | `tsc --noEmit` in a Node container |
| `docker: export web bundle (./dist)` | Copy the built bundle out of the image |
| `docker: npm install (into ./node_modules)` | Install host-side deps for editor IntelliSense |
| `macos: build arm64 app` | Package an unsigned macOS arm64 `.app` + `.zip` into `./release` |
| `macos: open arm64 app` | Launch the packaged app from `./release` |
| `ios: build simulator app` | Compile a native iOS Simulator `.app` into `./release/ios-simulator` |
| `ios: run in simulator` | Boot an iPhone simulator, install and launch the app |
| `ios: deploy to iPhone (WiFi)` | Export the web bundle, build the signed app and install + launch it on a paired iPhone over WiFi |
| `android: build apk + aab` | Build a signed `.apk` and `.aab` into `./release/android` |
| `android: run in emulator` | Boot an AVD, install the APK and launch the app |
| `android: deploy to device` | Build the APK and install + launch it on a connected phone/tablet over USB or WiFi (adb) |
| `docker: shell` | Interactive shell in the build container |

Prerequisite: a running Docker daemon. With colima: `colima start`.

### Manual usage

```bash
docker build -t ips-receive:latest .
docker run --rm -p 8080:80 ips-receive:latest

# or, with compose
docker compose up --build web
docker compose up dev
```

### Run on a phone / simulator

```bash
docker run --rm -it -p 8081:8081 -p 19000:19000 -p 19001:19001 -p 19002:19002 \
  -v "$PWD:/app" -v ips-receive-node-modules:/app/node_modules -w /app \
  node:26-alpine sh -c "npm install && npx expo start --host lan"
```

Then open the project in Expo Go (Android/iOS) or an emulator.

### macOS desktop app (arm64)

The web bundle is wrapped in a small Electron shell (`electron/main.js`) and
packaged with electron-builder (`electron-builder.yml`):

```bash
# same command as the "macos: build arm64 app" task
docker run --rm \
  -v "$PWD:/app" -v ips-receive-node-modules:/app/node_modules \
  -v ips-receive-electron-cache:/root/.cache/electron \
  -v ips-receive-electron-builder-cache:/root/.cache/electron-builder \
  -w /app -e ELECTRON_SKIP_BINARY_DOWNLOAD=1 node:26-slim \
  sh -c "npm install --no-audit --no-fund && npm run dist:mac"
```

Output:

- `release/mac-arm64/IPS Primi.app` — runnable bundle (Mach-O arm64)
- `release/IPS Primi-1.0.0-arm64-mac.zip` — distributable archive

The build is unsigned (`identity: null`), so it runs locally right away; for
distribution sign it with a Developer ID certificate and notarize on a Mac.
`node:26-slim` (glibc) is required here — electron-builder's bundled `7za`
helper does not run on Alpine/musl.

### iOS app (Simulator)

Same idea as the desktop shell, but written in Swift: the exported web bundle is
compiled into a native iOS app with a `WKWebView`, served from the app resources
over a custom `app://` scheme (the Expo export uses absolute `/_expo/...` paths,
which `file://` cannot resolve).

- `ios/App/Sources/` — `main.swift`, `AppDelegate.swift`, `SceneDelegate.swift`,
  `WebViewController.swift`, `BundleSchemeHandler.swift`, `ShareHandler.swift`
- `ios/App/Info.plist.template` — bundle metadata, filled in by the build script
- `ios/build-simulator-app.sh` — compiles with `swiftc`, assembles the `.app`
- `ios/run-in-simulator.sh` — boots a simulator, installs and launches it

```bash
# same commands as the tasks "ios: build simulator app" / "ios: run in simulator"
docker run --rm -v "$PWD:/app" -v ips-receive-node-modules:/app/node_modules \
  -w /app node:26-alpine sh -c "npm install --no-audit --no-fund && npx expo export --platform web --output-dir dist"
bash ios/build-simulator-app.sh      # -> release/ios-simulator/IPS Primi.app
bash ios/run-in-simulator.sh         # boots iPhone simulator, installs, launches
```

Output: `release/ios-simulator/IPS Primi.app` (Mach-O arm64, iOS 17+,
`com.ivan.ipsreceive`). Override the simulator with `SIMULATOR_NAME="iPhone 18 Pro"`.

Notes:

- Requires a full Xcode install; the scripts set `DEVELOPER_DIR` for you when
  `xcode-select` points at the Command Line Tools.
- The simulator UI app differs per Xcode version — Xcode 26+ ships
  `DeviceHub.app` (`com.apple.dt.Devices`), older versions ship `Simulator.app`.
  Neither lives in `/Applications`, so `open -a Simulator` fails;
  `run-in-simulator.sh` opens the right one and warns if it cannot find it.
- This simulator build is not signed for a device; see the next section for the
  real iPhone app.

### iPhone app over WiFi

`ios/IpsPrimi.xcodeproj` builds the same Swift + WKWebView shell for a real
iPhone, and `ios/deploy-to-iphone.sh` installs and launches it over the local
network — no cable needed after the first pairing.

- `ios/App/DeviceInfo.plist` — device Info.plist (scene manifest, arm64, portrait)
- `ios/App/Assets.xcassets` — app icon (see [App icon](#app-icon))
- `ios/App/Sources/ShareHandler.swift` — receives files from the web layer and
  opens the iOS share sheet (used by the uplatnica PDF)
- `ios/IpsPrimi.xcodeproj` — one app target with automatic signing
- `ios/deploy-to-iphone.sh` — `xcodebuild` build, then `xcrun devicectl` install
  and launch

Prerequisites, once:

1. Sign in to Xcode (**Settings > Accounts**) with the Apple ID that owns the
   development certificate.
2. Pair the phone: connect it with a cable once, open
   **Xcode > Window > Devices and Simulators** and tick **Connect via network**.
3. Enable **Developer Mode** on the phone (Settings > Privacy & Security) and
   trust the Mac when iOS asks.

```bash
# same command as the "ios: deploy to iPhone (WiFi)" task
docker run --rm -v "$PWD:/app" -v ips-receive-node-modules:/app/node_modules \
  -w /app node:26-alpine sh -c "npm install --no-audit --no-fund && npx expo export --platform web --output-dir dist"
bash ios/deploy-to-iphone.sh        # build + install + launch over WiFi
```

The script uses the first physically paired iPhone (`IOS_DEVICE="<name or UDID>"`
to pick another one) and the Apple team of the newest automatic provisioning
profile (`IOS_DEVELOPMENT_TEAM` to override). Keep the phone unlocked while it
runs: Xcode needs the device awake for the first install, which also registers
it with the team. Builds land in `ios/.xcode-build/`.

With a free (personal team) certificate the app stops launching after 7 days —
rerun the script to reinstall; a paid team profile lasts a year.

### Android app (APK + AAB)

The same web bundle is embedded in a small Java/WebView app (`android/`), built
with the Android Gradle Plugin — no Expo/React Native Gradle plugin involved.

- `android/app/src/main/java/com/ivan/ipsreceive/MainActivity.java` — full screen `WebView`
- `.../WebBundlePathHandler.java` — serves `assets/www` from the site root over
  `https://appassets.androidplatform.net` (secure origin ⇒ `localStorage` works,
  and absolute `/_expo/...` paths resolve)
- `.../FileShareBridge.java` — receives files from the web layer over the
  `ipsNative` JS bridge, writes them to the cache and opens the Android share
  sheet (used by the uplatnica PDF; needs the `FileProvider` in the manifest)
- `android/build-app.sh` — copies `dist/` into the assets, downloads Gradle into
  `.gradle-dist/`, generates a local keystore, runs `assembleRelease` + `bundleRelease`
- `android/run-in-emulator.sh` — boots an AVD, installs and launches the APK
- `android/deploy-to-device.sh` — installs and launches the APK on a real
  phone/tablet over USB or WiFi (adb); emulators are ignored
- `android/app/src/main/res/mipmap-*` — launcher icon (see [App icon](#app-icon))

```bash
# same command as the "android: build apk + aab" task
docker run --rm -v "$PWD:/app" -v ips-receive-node-modules:/app/node_modules \
  -w /app node:26-alpine sh -c "npm install --no-audit --no-fund && npx expo export --platform web --output-dir dist"
bash android/build-app.sh            # -> release/android/ips_receive.apk + .aab
bash android/run-in-emulator.sh
bash android/deploy-to-device.sh     # install + launch on a real phone
```

Deploying to a phone needs one-time setup on the device: Developer options +
USB debugging (accept the prompt when the cable is plugged in), or — for WiFi —
`adb pair <ip>:<port>` via Developer options > Wireless debugging. Afterwards:

```bash
bash android/deploy-to-device.sh                                  # only connected device
ANDROID_DEVICE=R58M12345 bash android/deploy-to-device.sh          # by serial
ANDROID_DEVICE_IP=192.168.1.5 bash android/deploy-to-device.sh    # connect over WiFi first
```

Output: `release/android/ips_receive.apk` and `ips_receive.aab` (~1 MB each),
signed with the locally generated dev keystore (`android/keystore/release.keystore`,
alias `ipsqr`). The key file is gitignored and so is its password:
`android/build-app.sh` keeps it in `android/keystore/keystore.properties`
(mode 600) or reads `ANDROID_KEYSTORE_PASSWORD`. Nothing signing-related is
committed — see [Secrets](#secrets).

Notes:

- Needs the Android SDK (`ANDROID_HOME` or `~/Library/Android/sdk`) and a JDK 17+;
  the script falls back to the JDK bundled with Android Studio.
- `aapt2` ignores asset directories starting with `_` — `androidResources.ignoreAssetsPattern`
  is relaxed, otherwise the `www/_expo` bundle would be dropped from the APK.
- For Play upload, replace the dev keystore with your own and bump `versionCode`.

## App icon

A gold coin circled by two white transfer arrows — money moving between
accounts — on the app's indigo → violet gradient. It is drawn, not hand-painted,
so every platform gets the same mark:

```bash
python3 Infrastructure/icons/make-app-icon.py   # needs Pillow
```

The script writes:

- `ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png` — full-bleed,
  opaque 1024 px master (iOS applies its own corner mask)
- `android/app/src/main/res/mipmap-{mdpi..xxxhdpi}/ic_launcher.png` — legacy
  launcher icon with rounded corners, plus `ic_launcher_round.png`
- `.../ic_launcher_background.png`, `ic_launcher_foreground.png` and
  `ic_launcher_monochrome.png` — the layers of the adaptive icon declared in
  `mipmap-anydpi-v26/ic_launcher.xml` (the monochrome layer serves Android 13+
  themed icons)

The artwork is supersampled 4× before downscaling, and the mark is scaled into
the 66 dp adaptive-icon safe zone so launcher masks never clip it.

## Secrets

No key material and no password ever goes into the repository — it is public.
Everything signing-related is gitignored and stays on the machine that builds:

| Secret | File (gitignored) | Env override |
| --- | --- | --- |
| Android APK/AAB signing key | `android/keystore/release.keystore` | — |
| Its password + alias | `android/keystore/keystore.properties` | `ANDROID_KEYSTORE_PASSWORD` |
| F-Droid repo signing key | `Infrastructure/FDroid/keystore/repo.p12` | — |
| Its password | `Infrastructure/FDroid/keystore/password` | `FDROID_KEYSTORE_PASSWORD` |

`android/build-app.sh` generates the APK keystore and its password file on first
run. `Infrastructure/FDroid/keystore-setup.sh` prompts for (or reads) the repo
key password and stores it in `keystore/password`; `build-repo.sh` renders
`config.local.yml` from the committed `config.yml` template at build time and
deletes it afterwards.

Rotating the dev APK key means installed devices must uninstall the app first
(Android refuses updates signed by another key):

```bash
rm -f android/keystore/release.keystore android/keystore/keystore.properties
bash android/build-app.sh
```

Rotating the F-Droid repo key changes the repo's signing identity, so every
client has to remove and re-add the repository:

```bash
rm -f Infrastructure/FDroid/keystore/repo.p12 Infrastructure/FDroid/keystore/password
bash Infrastructure/FDroid/keystore-setup.sh
bash Infrastructure/FDroid/build-repo.sh
```

Never push the `ips-fdroid-repo` image to a registry: it contains `repo.p12`
(the build needs the key to sign the index).

