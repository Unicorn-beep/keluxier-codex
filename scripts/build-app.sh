#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source_app="${CLOSURE_SOURCE_APP:-/Applications/ChatGPT.app}"
target_app="${CLOSURE_TARGET_APP:-$HOME/Applications/Codex Closure.app}"
bundle_id="${CLOSURE_BUNDLE_ID:-local.unicorn-beep.codex-closure}"
replace_existing="${CLOSURE_REPLACE:-0}"

if [[ "$(uname -s)" != "Darwin" ]]; then
  printf 'Codex Closure build currently supports macOS only.\n' >&2
  exit 1
fi

for command_name in node npm ditto plutil codesign; do
  command -v "$command_name" >/dev/null || {
    printf 'Missing required command: %s\n' "$command_name" >&2
    exit 1
  }
done

if [[ ! -d "$source_app" ]]; then
  printf 'Official Codex app not found: %s\n' "$source_app" >&2
  exit 1
fi

if [[ -e "$target_app" && "$replace_existing" != "1" ]]; then
  printf 'Target already exists: %s\n' "$target_app" >&2
  printf 'Set CLOSURE_REPLACE=1 to move it into .work/backups before rebuilding.\n' >&2
  exit 1
fi

work_root="$repo_root/.work"
mkdir -p "$work_root"
build_root="$(mktemp -d "$work_root/build.XXXXXX")"
mkdir -p "$work_root/backups"
tool_root="$build_root/tools"
mkdir -p "$tool_root"
npm install --prefix "$tool_root" --no-audit --no-fund @electron/asar@4.3.4
asar_bin="$tool_root/node_modules/.bin/asar"

if [[ -e "$target_app" ]]; then
  backup_path="$work_root/backups/Codex Closure.app.$(date +%Y%m%d-%H%M%S)"
  mv "$target_app" "$backup_path"
  printf 'Moved previous app to %s\n' "$backup_path"
fi

mkdir -p "$(dirname "$target_app")"
ditto "$source_app" "$target_app"

"$asar_bin" extract "$target_app/Contents/Resources/app.asar" "$build_root/package"
CLOSURE_ASAR_ROOT="$build_root/package" CLOSURE_APP="$target_app" \
  node "$repo_root/src/overlay/prepare-package.mjs"

packed_asar="$build_root/app.asar"
"$asar_bin" pack "$build_root/package" "$packed_asar" \
  --unpack '**/{*.node,spawn-helper}'

resources="$target_app/Contents/Resources"
mv "$resources/app.asar" "$build_root/app.asar.before-closure"
if [[ -d "$resources/app.asar.unpacked" ]]; then
  mv "$resources/app.asar.unpacked" "$build_root/app.asar.unpacked.before-closure"
fi
cp "$packed_asar" "$resources/app.asar"
cp -R "$packed_asar.unpacked" "$resources/app.asar.unpacked"

cp "$repo_root/assets/app/CodexClosure.icns" "$resources/CodexClosure.icns"
plutil -replace CFBundleIdentifier -string "$bundle_id" "$target_app/Contents/Info.plist"
plutil -replace CFBundleDisplayName -string "Codex Closure" "$target_app/Contents/Info.plist"
plutil -replace CFBundleName -string "Codex Closure" "$target_app/Contents/Info.plist"
plutil -replace BundleSigningBaseName -string "Codex Closure" "$target_app/Contents/Info.plist"
plutil -replace CFBundleIconFile -string "CodexClosure.icns" "$target_app/Contents/Info.plist"
plutil -remove CFBundleURLTypes "$target_app/Contents/Info.plist" 2>/dev/null || true

asar_hash="$(
  CLOSURE_TOOL_ROOT="$tool_root" \
    node "$repo_root/scripts/asar-integrity.mjs" "$resources/app.asar"
)"
plutil -replace ElectronAsarIntegrity -json \
  "{\"Resources/app.asar\":{\"hash\":\"$asar_hash\",\"algorithm\":\"SHA256\"}}" \
  "$target_app/Contents/Info.plist"

xattr -cr "$target_app"
codesign --deep --force --sign - --options runtime \
  --entitlements "$repo_root/assets/app/entitlements.plist" "$target_app"
codesign --verify --deep --strict --verbose=1 "$target_app"

printf 'Built %s\n' "$target_app"
printf 'ASAR integrity: %s\n' "$asar_hash"
printf 'Build workspace kept at %s\n' "$build_root"

