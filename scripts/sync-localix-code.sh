#!/usr/bin/env bash
# Copies Localix Code's chat packages (contracts, patch, view, the sans-I/O core, the runtime and
# the React ui) from a localix-code checkout into vendor/localix-code/, at its HEAD, and records
# the commit. Studio's chat is the same chat as Localix Code's; this is how it takes it until the
# packages are published. Usage: scripts/sync-localix-code.sh [path-to-localix-code]
set -euo pipefail
src="${1:-../localix-code}"
root="$(cd "$(dirname "$0")/.." && pwd)"
dest="$root/vendor/localix-code"
[ -d "$src/packages/core" ] || { echo "no localix-code checkout at $src" >&2; exit 1; }
if [ -n "$(git -C "$src" status --porcelain -- packages)" ]; then
  echo "localix-code has uncommitted changes under packages/; commit them first" >&2
  exit 1
fi
commit="$(git -C "$src" rev-parse HEAD)"
rm -rf "$dest/packages"
mkdir -p "$dest/packages"
for pkg in contracts patch view core runtime ui; do
  mkdir -p "$dest/packages/$pkg"
  cp "$src/packages/$pkg/package.json" "$dest/packages/$pkg/"
  cp -R "$src/packages/$pkg/src" "$dest/packages/$pkg/"
  find "$dest/packages/$pkg/src" -name '*.test.ts' -delete -o -name '*.test.tsx' -delete
done
printf '%s\n' "$commit" > "$dest/SOURCE"
echo "vendor/localix-code at localix-code $commit"
