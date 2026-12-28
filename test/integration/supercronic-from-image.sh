#!/usr/bin/env bash
# Takes the image's supercronic, so the integration tests run the same version.
# It is built for Alpine, so its loader comes along and a wrapper uses it.
# Usage: test/integration/supercronic-from-image.sh <image> <dir>
set -euo pipefail

image="${1:?usage: $0 <image> <dir>}"
dir="${2:?usage: $0 <image> <dir>}"
mkdir -p "$dir"

container="$(docker create "$image")"
trap 'docker rm "$container" >/dev/null' EXIT
docker cp "$container:/usr/bin/supercronic" "$dir/supercronic.bin"
docker cp "$container:/lib/ld-musl-x86_64.so.1" "$dir/ld-musl"

cat >"$dir/supercronic" <<'WRAPPER'
#!/bin/sh
dir="$(dirname "$0")"
exec "$dir/ld-musl" "$dir/supercronic.bin" "$@"
WRAPPER
chmod +x "$dir/supercronic" "$dir/ld-musl"
