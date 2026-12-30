#!/bin/sh
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ -n "${DSH_NODE_EXECUTABLE:-}" ]; then
  export ELECTRON_RUN_AS_NODE=1
  exec "$DSH_NODE_EXECUTABLE" "$HERE/install.mjs" "$@"
elif command -v node >/dev/null 2>&1; then
  exec node "$HERE/install.mjs" "$@"
else
  echo '找不到 Node / DSH 运行时。请设置 DSH_NODE_EXECUTABLE 后重试。' >&2
  exit 1
fi
