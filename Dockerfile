# syntax=docker/dockerfile:1

# ---------- deps: cached dependency install ----------
FROM node:26-alpine AS deps
WORKDIR /app
ENV CI=1 \
    EXPO_NO_TELEMETRY=1
COPY package.json ./
RUN npm install --no-audit --no-fund

# ---------- builder: static web bundle ----------
FROM node:26-alpine AS builder
WORKDIR /app
ENV CI=1 \
    EXPO_NO_TELEMETRY=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx expo export --platform web --output-dir dist

# ---------- runtime: serve the bundle ----------
FROM nginx:1.27-alpine AS runtime
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q --spider http://localhost/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
