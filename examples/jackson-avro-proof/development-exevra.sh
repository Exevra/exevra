#!/usr/bin/env sh
set -eu
repo=$(CDPATH='' cd -- "$(dirname -- "$0")/../.." && pwd)
exec node "$repo/build/src/cli/index.js" "$@"
