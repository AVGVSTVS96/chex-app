#!/usr/bin/env bash
# Shared by ship and rollback. A pending directory holds everything needed to finish a release
# after a crash. Retrying a specific Hangar build is safe even if the first call succeeded.
. "$(dirname "${BASH_SOURCE[0]}")/release.sh"
link=$updates/install
pending=$updates/.pending
stage=$updates/.preparing
hangar=$HOME/Developer/hangar/bin/hangar
bundle=$(jq -er .expo.ios.bundleIdentifier "$(dirname "${BASH_SOURCE[0]}")/../app.json")

check_ipa() {
  python3 - "$1" "$bundle" "$2" "$3" <<'PY'
import plistlib, sys, zipfile
file, bundle, number, runtime = sys.argv[1:]
with zipfile.ZipFile(file) as ipa:
    root = 'Payload/chex.app/'
    info = plistlib.loads(ipa.read(root + 'Info.plist'))
    actual = info['CFBundleIdentifier'], info['CFBundleVersion'], ipa.read(root + 'EXUpdates.bundle/fingerprint').decode().strip()
    if actual != (bundle, number, runtime):
        raise SystemExit(f"{file} doesn't match the requested bundle, build and runtime")
    bad = ipa.testzip()
    if bad:
        raise SystemExit(f"Corrupt file in {file}: {bad}")
PY
}

finish_release() {
  local action number runtime target
  [ -d "$pending" ] || return 0
  action=$(jq -er .action "$pending/receipt")
  number=$(jq -er .build "$pending/receipt")
  runtime=$(jq -er .runtime "$pending/receipt")
  target=$updates/ios/$runtime
  if [ "$action" = put ] || [ "$action" = rollback ]; then
    if [ "$(jq -r .version "$link/latest.json" 2>/dev/null || true)" != "$number" ]; then
      check_ipa "$pending/install/chex-$number.ipa" "$number" "$runtime"
      if [ "$action" = put ]; then
        "$hangar" put "$pending/install/chex-$number.ipa" --notes "$(jq -r .notes "$pending/receipt")"
      else
        "$hangar" rollback "$bundle" --to "$number"
      fi
      mv -T --exchange "$pending/install" "$link"
    fi
  fi
  if [ -d "$pending/ios/$runtime" ]; then
    mkdir -p "$target"
    for file in previous.json manifest.json; do
      if [ -f "$pending/ios/$runtime/$file" ]; then
        mv -f "$pending/ios/$runtime/$file" "$target/$file"
      fi
    done
  fi
  cp "$pending/receipt" "$home/published.tmp"
  mv "$home/published.tmp" "$home/published.json"
  mv "$pending" "$stage"
  rm -rf "$stage"
  echo "published build $number, runtime $runtime, update $(jq -r .update "$home/published.json")"
}

begin_release() {
  mkdir -p "$link" "$updates/assets"
  exec 9>"$home/release.lock"
  flock 9
  if [ -d "$pending" ]; then
    finish_release
    if [ "$1" = rollback ]; then
      echo "Finished the interrupted release. Did not toggle it again."
      exit 0
    fi
  fi
  rm -rf "$stage"
  mkdir "$stage"
}

stage_js() {
  local runtime=$1
  mkdir -p "$stage/ios/$runtime"
  ln -s "$updates/assets" "$stage/assets"
  for file in manifest.json previous.json; do
    if [ -f "$updates/ios/$runtime/$file" ]; then
      cp "$updates/ios/$runtime/$file" "$stage/ios/$runtime/"
    fi
  done
}

stage_native() {
  mkdir -p "$stage/install/previous"
  if [ -f "$link/latest.json" ]; then
    local current
    current=$(jq -er .version "$link/latest.json")
    cp "$link"/{latest.json,manifest.plist,index.html} "$stage/install/previous/"
    ln "$link/chex-$current.ipa" "$stage/install/"
  fi
}

publish_release() {
  local action=$1 manifest=$updates/ios/$runtime/manifest.json
  if [ -f "$stage/ios/$runtime/manifest.json" ]; then manifest=$stage/ios/$runtime/manifest.json; fi
  jq -n --arg action "$action" --argjson build "$number" --arg runtime "$runtime" \
    --arg commit "${commit:-}" --arg inputs "${inputs:-}" --arg notes "${title:-}" \
    --arg update "$(jq -r .id "$manifest" 2>/dev/null || true)" \
    '{ $action, $build, $runtime, $commit, $inputs, $notes, $update }' > "$stage/receipt"
  mv "$stage" "$pending"
  finish_release
}

# Only the live release checkout backs the service. A rehearsal must never restart it.
ensure_server() {
  [ "$home" = "$HOME/.local/share/chex-app" ] || return 0
  local key
  key=$(git -C "$release" ls-tree HEAD -- updates package-lock.json | git hash-object --stdin)
  if [ "$(cat "$home/server-version" 2>/dev/null)" != "$key" ] ||
    ! systemctl --user is-active --quiet chex-app-updates; then
    systemctl --user restart chex-app-updates
    curl -fsS --retry 4 --retry-connrefused --max-time 5 http://127.0.0.1:8791/install/latest.json |
      jq -e '.version >= 0' >/dev/null
    echo "$key" > "$home/server-version"
  fi
}

check_delivery() {
  [ "$home" = "$HOME/.local/share/chex-app" ] || return 0
  local url manifest asset
  url=$(. "$release/.env.local" && echo "$CHEX_UPDATES_URL")
  curl -fsS --max-time 15 "${url%/manifest}/install/latest.json" | cmp - "$link/latest.json"
  manifest=$updates/ios/$runtime/manifest.json
  if [ -s "$manifest" ]; then
    curl -fsS --max-time 15 -H "expo-platform: ios" -H "expo-runtime-version: $runtime" \
      -H "expo-current-update-id: release-check" "$url" | cmp - "$manifest"
    asset=$(jq -er .launchAsset.url "$manifest")
    curl -fsS --max-time 45 "$asset" | cmp - "$updates/assets/${asset##*/}"
  fi
  echo "verified the install link and available update through the app's URL"
}
