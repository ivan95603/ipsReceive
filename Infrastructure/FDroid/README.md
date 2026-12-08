# Custom F-Droid repository for the IPS QR Generator

A self-contained Docker image that builds a **signed F-Droid repository** from the
project's release APK and serves it over HTTP with nginx.

## Layout

| File               | Purpose                                                      |
| ------------------ | ------------------------------------------------------------ |
| `Dockerfile`       | Stage 1: `fdroid update` generates the signed repo index. Stage 2: nginx serves it. |
| `config.yml`       | Committed template; `build-repo.sh` injects the key password. |
| `nginx.conf`       | Serves the repo with the exact MIME types F-Droid requires.  |
| `build-repo.sh`    | One command: copy APK → build image → run container.         |
| `keystore-setup.sh`| Generates the persistent repo signing key (run once).        |
| `docker-compose.yml`| Alternative way to build & run.                             |
| `apks/`            | Release APKs to publish (populated by `build-repo.sh`).      |
| `metadata/`        | Per-app F-Droid metadata (`com.ivan.ipsreceive.yml`).        |
| `make-icon.py`     | Draws the QR-code-style repo icon at build time.             |
| `keystore/`        | Holds `repo.p12` and its `password` after `keystore-setup.sh` (both gitignored). |

## Quick start

```bash
# 0. Build the Android APK (needs Android SDK + JDK — see android/build-app.sh)
bash android/build-app.sh

# 1. One-time: generate the repository signing key
bash Infrastructure/FDroid/keystore-setup.sh

# 2. Build the image and serve the repo on :8088 (bound to 0.0.0.0)
bash Infrastructure/FDroid/build-repo.sh
```

`build-repo.sh` binds the container to **0.0.0.0** (all interfaces) and, by
default, bakes this machine's LAN IP into the index so phones can reach it.

Then add the repo in the F-Droid client:

```
http://<host>:8088/repo/
```

> The repo URL is baked into the index (it tells the client where to download
> APKs). `build-repo.sh` auto-detects your LAN IP; override it if the wrong
> interface is picked:
>
> ```bash
> REPO_URL=http://192.168.1.50:8088/repo bash Infrastructure/FDroid/build-repo.sh
> ```

## Publishing a new release

1. Rebuild the APK: `bash android/build-app.sh`
2. `bash Infrastructure/FDroid/build-repo.sh` (same `REPO_URL` as before)

The signing key in `keystore/repo.p12` stays the same, so existing clients
keep accepting the updated index. **Do not regenerate the keystore** unless the
key may have been exposed — then follow the rotation steps in the root
[README](../../README.md#secrets).

## Customizing the repo URL

```bash
docker build \
  --build-arg REPO_URL=https://f-droid.example.com/repo \
  -t ips-fdroid-repo:latest \
  Infrastructure/FDroid
```

or with Compose:

```bash
REPO_URL=https://f-droid.example.com/repo docker compose -f Infrastructure/FDroid/docker-compose.yml up --build
```

## HTTPS note

F-Droid will warn about non-HTTPS repositories. For production, put the
container behind a TLS reverse proxy (e.g. Caddy, Traefik, nginx) and rebuild
with an `https://` `REPO_URL`.
