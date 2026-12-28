#!/usr/bin/env bash
# What only the image can show: its user, defaults, volume, health check and
# memory limit. Behaviour is covered by the integration and end-to-end tests.
# Usage: test/container-smoke.sh <image>
set -euo pipefail

image="${1:?usage: $0 <image>}"
name="smoke-$$"
volume="smoke-crontabs-$$"
crontab=/etc/crontabs/crontab

cleanup() {
  status=$?
  [ "$status" -eq 0 ] || docker logs "$name" || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
}
trap cleanup EXIT

step() { echo "--- $*"; }
inside() { docker exec "$name" sh -c "$1"; }

# Retries a command once a second.
wait_for() {
  for _ in $(seq "${2:-60}"); do
    eval "$1" >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "timed out waiting for: $1" >&2
  return 1
}

healthy() {
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$name")" = healthy ]
}

# The memory limit is the one in docker-compose.yml.
start() {
  docker run -d --name "$name" --memory 128m -v "$volume:/etc/crontabs" \
    -e HOST=0.0.0.0 -e BASIC_AUTH_USER=u -e BASIC_AUTH_PWD=p "$image" >/dev/null
  wait_for healthy
}

step 'runs as a non-root user'
test "$(docker run --rm "$image" id -u)" != 0

step 'refuses to start without credentials'
if docker run --rm "$image" >/dev/null 2>&1; then
  echo 'started without credentials' >&2
  exit 1
fi

step 'starts healthy on a new volume, with a crontab'
start
inside "test -f $crontab"

step 'keeps and runs a schedule written by crontab-ui'
inside "echo '*/2 * * * * * * ({ touch /tmp/legacy; } | tee /etc/crontabs/x.stdout)' >$crontab.tmp && mv $crontab.tmp $crontab"
wait_for "inside 'test -f /tmp/legacy'"
docker rm -f "$name" >/dev/null
start
wait_for "inside 'test -f /tmp/legacy'"

step 'runs a node job as the unprivileged user within the memory limit'
inside "echo '*/5 * * * * * * id -u >/tmp/uid && node -e 0 && touch /tmp/node-ran' >$crontab.tmp && mv $crontab.tmp $crontab"
wait_for "inside 'test -f /tmp/node-ran'"
test "$(inside 'cat /tmp/uid')" != 0
healthy

step 'stops cleanly'
docker stop "$name" >/dev/null
test "$(docker inspect -f '{{.State.ExitCode}}' "$name")" = 0

echo 'all container checks passed'
