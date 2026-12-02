# Dev container with openssl pre-installed.
# Avoids reinstalling on every start (saves 10-15 seconds).
# Keep digest in sync with Dockerfile.
FROM node:22.23.3-alpine3.23@sha256:baf676f7d0e552f3231945c2f979055ca121bce128c152f7a34e6bd1728b1c5a
RUN apk add --no-cache openssl ca-certificates bash
WORKDIR /app

# Run as the built-in `node` user (UID 1000) instead of root, so files
# written into the bind mount land owned by the host user (typical Linux
# UID 1000) rather than root. macOS Docker Desktop UID-remaps bind
# mounts anyway, so this is a no-op there.
#
# Pre-create /app/node_modules and chown /app to `node` BEFORE the named
# volume mounts: Docker initializes a fresh named volume by copying the
# image's contents and ownership of the mount target on first use, so
# the node_modules volume inherits node:node ownership.
RUN mkdir -p /app/node_modules && chown -R node:node /app
USER node
