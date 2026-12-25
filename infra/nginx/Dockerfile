# Reverse proxy that also serves the built frontend. Build context: repository root.
FROM node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
# The TypeScript compiler is an optional package per platform, and npm skips an optional package without an error when its
# download fails. Check it here and try again, so that an incomplete install is never kept in the build cache.
RUN for _ in 1 2 3; do npm ci && npx --no-install tsc --version && exit 0; done; exit 1
COPY frontend/ ./
RUN npm run build

FROM nginx:1.31-alpine
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend /app/dist /usr/share/nginx/html

HEALTHCHECK --interval=5s --timeout=3s --retries=10 \
    CMD ["sh", "-c", "wget -q -O /dev/null http://127.0.0.1/ || exit 1"]
