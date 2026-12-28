FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS build

RUN mkdir -p /data && chown node:node /data
COPY --chown=node:node . /data
WORKDIR /data
USER node

RUN npm ci --ignore-scripts && \
    npm run build && \
    npm prune --omit=dev && \
    npm cache clean --force

FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS runtime

ENV PORT 3000
ENV TZ Europe/London

# uid/gid of the unprivileged user that runs the tasks. Match the owner of the
# mounted ssh directory and backup location (see README). Changed at build time
# because the container never runs as root, so it cannot switch users itself.
ARG PUID=1000
ARG PGID=1000

LABEL org.opencontainers.image.authors="koeroesi86@gmail.com"

# npm is only needed to build, so it is removed from the runtime image (its
# bundled dependencies otherwise show up in vulnerability scans).
# The base image ships an unprivileged `node` user, recreated here with the
# requested uid/gid. BusyBox crond needs root, so supercronic runs the schedule.
# The pinned base image lags behind Alpine's security fixes, so packages are
# upgraded at build time.
RUN apk upgrade --no-cache && \
    deluser node && (delgroup node || true) && \
    addgroup -g "${PGID}" node && \
    adduser -D -u "${PUID}" -G node -h /home/node -s /bin/sh node && \
    apk add --no-cache wget curl supercronic tini tzdata openssh-client && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx && \
    mkdir -p /data /backups /etc/crontabs && \
    chown -R node:node /data /backups /etc/crontabs

WORKDIR /data
COPY --from=build --chown=node:node /data /data
USER node

ENTRYPOINT ["/sbin/tini", "--"]

EXPOSE $PORT

# The server starts supercronic itself, so this covers both.
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --start-interval=2s \
  CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["node", "/data/dist/server/index.js"]
