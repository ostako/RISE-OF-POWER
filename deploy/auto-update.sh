#!/bin/sh
# Daily update for the server. Run from cron as the deployment user:
#   0 2 * * * sh "$HOME/source/deploy/auto-update.sh" >> "$HOME/auto-update.log" 2>&1
# It publishes origin/main only when that commit passed CI on GitHub, then keeps the five newest releases.
set -eu
repo=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
parent=${ROP_WEB_ROOT:-/srv/rise-of-power}
api=https://api.github.com/repos/ostako/rise-of-power
stamp() { date -u '+%Y-%m-%d %H:%M UTC'; }

git -C "$repo" fetch --quiet origin main
local_head=$(git -C "$repo" rev-parse HEAD)
remote_head=$(git -C "$repo" rev-parse origin/main)
if [ "$local_head" = "$remote_head" ]; then
  printf '%s  no change (%s)\n' "$(stamp)" "$(git -C "$repo" rev-parse --short HEAD)"
  exit 0
fi

# GitHub check runs for the new commit: every run must be completed with success.
checks=$(curl -fsS -H 'Accept: application/vnd.github+json' "$api/commits/$remote_head/check-runs") || {
  printf '%s  could not reach GitHub, skipped\n' "$(stamp)"; exit 1; }
total=$(printf '%s' "$checks" | grep -o '"total_count": *[0-9]*' | grep -o '[0-9]*$')
passed=$(printf '%s' "$checks" | grep -o '"conclusion": *"success"' | wc -l)
if [ "${total:-0}" -eq 0 ] || [ "$passed" -ne "$total" ]; then
  printf '%s  %s has %s/%s passing checks, not published\n' "$(stamp)" "$(printf '%s' "$remote_head" | cut -c1-7)" "$passed" "${total:-0}"
  exit 1
fi

git -C "$repo" merge --ff-only --quiet origin/main
sh "$repo/deploy/publish.sh"
printf '%s  published %s\n' "$(stamp)" "$(git -C "$repo" rev-parse --short HEAD)"

# Keep the five newest releases; never remove the one that is live.
live=$(readlink "$parent/current" | sed 's#.*/##')
ls -1t "$parent/releases" | tail -n +6 | while read -r old; do
  [ "$old" = "$live" ] || rm -rf "$parent/releases/$old"
done
