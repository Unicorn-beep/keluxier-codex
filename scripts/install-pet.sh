#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
codex_home="${CODEX_HOME:-$HOME/.codex}"
target="${codex_home}/pets/closure-codex"

mkdir -p "$target"
cp "$repo_root/assets/pet/pet.json" "$target/pet.json"
cp "$repo_root/assets/pet/spritesheet.webp" "$target/spritesheet.webp"
cp "$repo_root/assets/pet/spritesheet.png" "$target/spritesheet.png"
cp "$repo_root/assets/pet/preview.png" "$target/preview.png"

printf 'Installed Codex pet at %s\n' "$target"
printf 'Open Settings -> Pets -> Refresh and select 可露希尔.\n'

