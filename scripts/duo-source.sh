#!/usr/bin/env bash
# Hash what the app reads, independent of the commit and index. Keep the path in
# the digest (a route rename matters), including untracked files and deletions.
dir_source_sha() (
  cd "$1" || exit 1
  set -o pipefail
  shopt -s nullglob
  local path
  for path in src app assets modules plugins patches *.config.* *.json .babelrc*; do
    [ ! -e "$path" ] || find -L "$path" -type f -print0 || exit 1
  done | LC_ALL=C sort -zu | xargs -0 -r sha256sum -z -- | git hash-object --stdin
)
