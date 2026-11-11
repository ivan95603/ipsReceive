# IPS QR Generator (React Native + Expo)

Cross-platform app that builds an **NBS IPS QR** string from user-chosen field
values and renders it as a QR code.

- `src/IpsCode.ts` — `IpsCode` class: normalisation, validation and payload generation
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

## Using the class

```ts
import { IpsCode } from './src/IpsCode';

const { code, errors } = IpsCode.tryCreate({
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
  console.log(errors); // human readable validation messages
}

// or use IpsCode.create(values), which throws IpsCodeValidationError
```

## Everything runs in Docker

Node.js is not installed on the host, so all installs/builds happen in containers.

| Task (VS Code: `Tasks: Run Task`) | What it does |
| --- | --- |
| `docker: build web image` | `expo export --platform web` inside Docker, packaged into nginx |
| `docker: serve web (:8080)` | Build + serve the static bundle at http://localhost:8080 |
| `docker: expo dev server (:8081)` | Hot-reload dev server (web + native via LAN) at http://localhost:8081 |
| `docker: typecheck` | `tsc --noEmit` in a Node container |
| `docker: export web bundle (./dist)` | Copy the built bundle out of the image |
| `docker: npm install (into ./node_modules)` | Install host-side deps for editor IntelliSense |
| `macos: build arm64 app` | Package an unsigned macOS arm64 `.app` + `.zip` into `./release` |
| `macos: open arm64 app` | Launch the packaged app from `./release` |
| `docker: shell` | Interactive shell in the build container |

Prerequisite: a running Docker daemon. With colima: `colima start`.

### Manual usage

```bash
docker build -t qr-generator:latest .
docker run --rm -p 8080:80 qr-generator:latest

# or, with compose
docker compose up --build web
docker compose up dev
```

### Run on a phone / simulator

```bash
docker run --rm -it -p 8081:8081 -p 19000:19000 -p 19001:19001 -p 19002:19002 \
  -v "$PWD:/app" -v qr-generator-node-modules:/app/node_modules -w /app \
  node:26-alpine sh -c "npm install && npx expo start --host lan"
```

Then open the project in Expo Go (Android/iOS) or an emulator.

### macOS desktop app (arm64)

The web bundle is wrapped in a small Electron shell (`electron/main.js`) and
packaged with electron-builder (`electron-builder.yml`):

```bash
# same command as the "macos: build arm64 app" task
docker run --rm \
  -v "$PWD:/app" -v qr-generator-node-modules:/app/node_modules \
  -v qr-generator-electron-cache:/root/.cache/electron \
  -v qr-generator-electron-builder-cache:/root/.cache/electron-builder \
  -w /app -e ELECTRON_SKIP_BINARY_DOWNLOAD=1 node:26-slim \
  sh -c "npm install --no-audit --no-fund && npm run dist:mac"
```

Output:

- `release/mac-arm64/IPS QR Generator.app` — runnable bundle (Mach-O arm64)
- `release/IPS QR Generator-1.0.0-arm64-mac.zip` — distributable archive

The build is unsigned (`identity: null`), so it runs locally right away; for
distribution sign it with a Developer ID certificate and notarize on a Mac.
`node:26-slim` (glibc) is required here — electron-builder's bundled `7za`
helper does not run on Alpine/musl.
