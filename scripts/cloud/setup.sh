#!/usr/bin/env bash
# Prepares a Linux machine in the cloud for an agent. Safe to run again: it only adds what is
# missing or outdated. README.md, beside it, has the line each tool runs it with.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

if [ "$(uname -m)" != x86_64 ]; then
  echo "This setup supports x64 machines only, not $(uname -m)." >&2
  exit 1
fi

root() {
  if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi
}

# Unpacks an archive, without its top folder, into a new folder.
unpack() {
  local url=$1 folder=$2
  root rm -rf "$folder"
  root mkdir -p "$folder"
  curl -fsSL --retry 3 "$url" | root tar -xz -C "$folder" --strip-components=1
}

# Links a command to a binary, also over the image's own copy, which can come first on PATH.
pin() {
  local name=$1 target=$2 path
  for path in "/usr/local/bin/$name" $(command -v "$name"); do
    root ln -sf "$target" "$path"
  done
}

bun=$(cat .bun-version)
if [ "$(bun --version 2>/dev/null)" != "$bun" ]; then
  unpack "https://registry.npmjs.org/@oven/bun-linux-x64/-/bun-linux-x64-$bun.tgz" /opt/bun-pinned
  for name in bun bunx; do pin "$name" /opt/bun-pinned/bin/bun; done
fi

node=$(cat .node-version)
if [ "$(node --version 2>/dev/null)" != "v$node" ]; then
  unpack "https://nodejs.org/dist/v$node/node-v$node-linux-x64.tar.gz" /opt/node-pinned
  for name in node npm npx; do pin "$name" "/opt/node-pinned/bin/$name"; done
fi
hash -r

# Without system packages, Chromium still runs on an image that has its libraries. Without
# Chromium, everything but the browser tests works, and the report of `setup` says so.
bun install --frozen-lockfile
bash scripts/install-test-browser.sh || bunx --no-install playwright install chromium || true
bun run setup
