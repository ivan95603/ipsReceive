# syntax=docker/dockerfile:1

# ============================================================================
#  stage 1 — builder: generate a signed F-Droid repository from release APK(s)
# ============================================================================
FROM debian:bookworm-slim AS builder

ENV DEBIAN_FRONTEND=noninteractive

# JDK (keytool/jarsigner for signing the index) + apksigner (verifies APK
# signatures) + Python. fdroidserver is installed from PyPI because the Debian
# package (2.2.1) bundles an androguard too old to parse the resources.arsc
# written by AGP 9.x / build-tools 36.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
         default-jdk-headless \
         apksigner \
         git \
         python3-venv \
         python3-pip \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m venv /opt/fdroid \
    && /opt/fdroid/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/fdroid/bin/pip install --no-cache-dir fdroidserver

ENV PATH="/opt/fdroid/bin:${PATH}"

WORKDIR /build

# Public URL of this repo (must end with /repo). Override with:
#   docker build --build-arg REPO_URL=https://your.domain/repo ...
ARG REPO_URL=http://localhost:8088/repo

COPY config.local.yml ./config.yml
RUN sed -i "s|^repo_url:.*|repo_url: ${REPO_URL}|" config.yml && chmod 600 config.yml

# APKs to publish — build-repo.sh copies release/android/*.apk into ./apks/.
COPY apks/ ./repo/
RUN find repo -name '*.gitkeep' -delete

# Fail early with a clear message if no APK was provided.
RUN test -n "$(find repo -name '*.apk' -print -quit)" \
    || { echo "No APK found in ./apks — run build-repo.sh or copy an APK first" >&2; exit 1; }

# App metadata + repo icon (drawn with Pillow at build time).
COPY metadata/ ./metadata/
COPY make-icon.py ./make-icon.py
RUN /opt/fdroid/bin/python make-icon.py

# Persistent repo signing key (created once by keystore-setup.sh). If absent,
# `fdroid update` fails with a clear message — run keystore-setup.sh first.
COPY keystore/ ./keystore/

# Produce repo/index-v1.jar, repo/index-v2.json, repo/entry.jar, ...
RUN fdroid update

# ============================================================================
#  stage 2 — server: nginx serving the generated repo over plain HTTP
# ============================================================================
FROM nginx:1.27-alpine AS server

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /build/repo/ /usr/share/nginx/html/repo/

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q --spider http://localhost/repo/index-v2.json || exit 1
CMD ["nginx", "-g", "daemon off;"]
