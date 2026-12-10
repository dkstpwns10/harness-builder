#!/bin/sh
# harnessTemplate의 harness 바이너리를 빌드해 sidecar 위치(src-tauri/binaries/harness-<target>)에 둔다.
# usage: scripts/sync-harness.sh [harnessTemplate 경로]   (기본: ../harnesstemplate)
set -e
cd "$(dirname "$0")/.."
SRC=${1:-../harnesstemplate}
TRIPLE=$(rustc -vV | sed -n 's/^host: //p')
EXT=""; case "$TRIPLE" in *windows*) EXT=".exe" ;; esac
(cd "$SRC/tools/harness" && cargo build --release --locked)
mkdir -p src-tauri/binaries
cp "$SRC/tools/harness/target/release/harness$EXT" "src-tauri/binaries/harness-$TRIPLE$EXT"
echo "harness $(src-tauri/binaries/harness-$TRIPLE$EXT version) → src-tauri/binaries/harness-$TRIPLE$EXT"
