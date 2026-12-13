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
install -m 644 "$repo/src/game.js" "$repo/src/game.css" "$release/src/"
# Rename a unique symlink in the same filesystem for an atomic switch on Linux.
link="$parent/.current-${release##*/}"
ln -s "releases/${release##*/}" "$link"
mv -Tf "$link" "$parent/current"
printf 'Published %s\n' "$release"
