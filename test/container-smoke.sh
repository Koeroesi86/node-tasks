#!/usr/bin/env bash
# Behaviour of the image's scheduler, tested from outside the container.
# Usage: test/container-smoke.sh <image>
set -euo pipefail

image="${1:?usage: $0 <image>}"
name="smoke-$$"
volume="smoke-crontabs-$$"
crontab=/etc/crontabs/crontab
port="${SMOKE_PORT:-3000}"

cleanup() {
  status=$?
  [ "$status" -eq 0 ] || docker logs "$name" || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
}
trap cleanup EXIT

step() { echo "--- $*"; }
inside() { docker exec "$name" sh -c "$1"; }

# Retries a command inside the container once a second.
wait_for() {
  for _ in $(seq "${2:-30}"); do
    inside "$1" >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "timed out waiting for: $1" >&2
  return 1
}

start() {
  docker run -d --name "$name" -p "127.0.0.1:$port:3000" \
    -v "$volume:/etc/crontabs" \
    -e HOST=0.0.0.0 -e CRON_DB_PATH=/var/lib/crontab-ui \
    -e BASIC_AUTH_USER=u -e BASIC_AUTH_PWD=p "$image" >/dev/null
  wait_for 'pgrep supercronic'
  # Give supercronic time to set up its file watch.
  sleep 2
}

# Replaces the crontab with stdin the safe way: temp file, then rename.
install_crontab() {
  docker exec -i "$name" sh -c "cat > $crontab.tmp && mv $crontab.tmp $crontab"
}

# A job on a two second schedule that creates /tmp/<marker>.
job() { echo "*/2 * * * * * * touch /tmp/$1"; }

expect_job() {
  job "$1" | install_crontab
  wait_for "test -f /tmp/$1"
}

step 'runs as a non-root user'
test "$(docker run --rm "$image" id -u)" != 0

start

step 'validates a crontab without running it'
inside "echo '* * * * * true' > /tmp/valid && supercronic -test /tmp/valid"
if inside "echo 'not a crontab' > /tmp/invalid && supercronic -test /tmp/invalid"; then
  echo 'an invalid crontab was accepted' >&2
  exit 1
fi

step 'accepts the file format the UI writes'
docker exec -i "$name" sh -c 'cat > /tmp/example && supercronic -test /tmp/example' \
  <"$(dirname "$0")/../src/server/example.crontab"

step 'picks up repeated atomic replacements'
expect_job first
expect_job second
expect_job third

step 'runs jobs as the unprivileged user'
echo '*/2 * * * * * * id -u > /tmp/uid' | install_crontab
wait_for 'test -s /tmp/uid'
test "$(inside 'cat /tmp/uid')" != 0

step 'keeps running with a comment-only or empty crontab'
echo '# nothing scheduled' | install_crontab
sleep 5
inside 'pgrep supercronic' >/dev/null
expect_job after-comment-only
install_crontab </dev/null
sleep 5
inside 'pgrep supercronic' >/dev/null
expect_job after-empty

step 'keeps the schedule when the container is recreated'
job recreated | install_crontab
docker rm -f "$name" >/dev/null
start
wait_for 'test -f /tmp/recreated'

# Current behaviour, not the desired one: supercronic exits on an invalid
# crontab, so nothing is scheduled although the container keeps running.
step 'stops scheduling after an invalid edit'
echo 'not a crontab' | install_crontab
sleep 10
inside 'rm -f /tmp/recreated'
sleep 5
inside 'test ! -f /tmp/recreated'
test "$(docker inspect -f '{{.State.Running}}' "$name")" = true

step 'recovers after the file is fixed and the container restarted'
job recovered | install_crontab
docker restart "$name" >/dev/null
wait_for 'test -f /tmp/recovered'

# crontab-ui specific: remove together with it.
step 'crontab-ui requires basic auth'
url="http://127.0.0.1:$port/"
for _ in $(seq 30); do
  curl -fsu u:p "$url" >/dev/null && break
  sleep 2
done
curl -fsu u:p "$url" >/dev/null
test "$(curl -s -o /dev/null -w '%{http_code}' "$url")" = 401

step 'crontab-ui can install a schedule through the crontab shim'
inside "echo '*/2 * * * * * * touch /tmp/shim' | crontab -"
wait_for 'test -f /tmp/shim'

# The new server, not yet the image's default command.
docker rm -f "$name" >/dev/null
docker run -d --name "$name" -p "127.0.0.1:$port:3000" \
  -v "$volume:/etc/crontabs" \
  -e HOST=0.0.0.0 -e BASIC_AUTH_USER=u -e BASIC_AUTH_PWD=p \
  "$image" node /data/dist/server/index.js >/dev/null

http_status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

wait_for_status() {
  for _ in $(seq 30); do
    [ "$(http_status "${url}api/health")" = "$1" ] && return 0
    sleep 1
  done
  echo "health never answered $1" >&2
  return 1
}

# Saves a one line crontab through the API and prints the HTTP status.
save() {
  version="$(curl -fsu u:p "${url}api/crontab" | sed 's/.*"version":"\([0-9a-f]*\)".*/\1/')"
  http_status -u u:p -X PUT -H 'Content-Type: application/json' \
    -d "{\"content\":\"$1\\n\",\"version\":\"$version\"}" "${url}api/crontab"
}

step 'server starts the scheduler'
wait_for_status 200

step 'server serves the UI behind the same credentials'
page="$(curl -fsu u:p "$url")"
asset="$(echo "$page" | grep -o 'assets/[^"]*\.js')"
curl -fsu u:p "$url$asset" >/dev/null
test "$(http_status "$url")" = 401

step 'server saves a crontab that then runs'
test "$(save "$(job api)")" = 200
wait_for 'test -f /tmp/api'

crontab_version() {
  curl -fsu u:p "${url}api/crontab" | sed 's/.*"version":"\([0-9a-f]*\)".*/\1/'
}

wait_for_output() {
  for _ in $(seq 30); do
    curl -fsu u:p "${url}api/output" | grep -q "\"stream\":\"stdout\",\"text\":\"$1\"" && return 0
    sleep 1
  done
  echo "no job printed $1" >&2
  return 1
}

step 'server collects the output of scheduled jobs'
test "$(save '*/2 * * * * * * echo scheduled-output')" = 200
wait_for_output scheduled-output

step 'server runs a job on demand'
test "$(save '@yearly echo manual-output')" = 200
test "$(http_status -u u:p -X POST -H 'Content-Type: application/json' \
  -d "{\"job\":0,\"version\":\"$(crontab_version)\"}" "${url}api/run")" = 202
wait_for_output manual-output

test "$(save "$(job api)")" = 200

step 'server rejects an invalid crontab and keeps the old one'
test "$(save 'not a crontab')" = 422
inside "grep -q /tmp/api $crontab"
test "$(http_status "${url}api/health")" = 200

step 'server reports a broken hand edit and recovers once fixed'
echo 'not a crontab' | install_crontab
wait_for_status 503
job repaired | install_crontab
wait_for_status 200
wait_for 'test -f /tmp/repaired'

step 'server stops cleanly'
docker stop "$name" >/dev/null
test "$(docker inspect -f '{{.State.ExitCode}}' "$name")" = 0

echo 'all container checks passed'
