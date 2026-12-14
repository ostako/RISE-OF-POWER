#!/bin/sh
set -eu
# Run from a clone as the deployment user. The parent is dedicated to this game.
repo=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
parent=${ROP_WEB_ROOT:-/srv/rise-of-power}
mkdir -p "$parent/releases"
release=$(mktemp -d "$parent/releases/game.XXXXXXXX")
chmod 755 "$release"
mkdir "$release/src"
install -m 644 "$repo/index.html" "$release/index.html"
# Stamp script, style and art URLs with the commit so browsers drop cached copies after a deploy.
version=$(git -C "$repo" rev-parse --short HEAD 2>/dev/null || printf '%s' "${release##*/}")
sed -i "s/?v=dev/?v=$version/g" "$release/index.html"
install -m 644 "$repo/src/game.js" "$repo/src/game.css" "$repo/src/terrain-data.js" "$repo/src/audio.js" "$release/src/"
# The game reads its artwork from assets/ at runtime.
mkdir "$release/assets"
cp -R "$repo/assets/Rise-of-Power-Art" "$repo/assets/maps" "$repo/assets/audio" "$release/assets/"
install -m 644 "$repo/assets/village-buildings.png" "$repo/assets/icon.png" "$release/assets/"
chmod -R u=rwX,go=rX "$release/assets"
# Rename a unique symlink in the same filesystem for an atomic switch on Linux.
link="$parent/.current-${release##*/}"
ln -s "releases/${release##*/}" "$link"
mv -Tf "$link" "$parent/current"
printf 'Published %s\n' "$release"
