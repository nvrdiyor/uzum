#!/usr/bin/env bash
# Install outside the checkout as /usr/local/sbin/savdoiq-release (root, 0755).
# authorized_keys: restrict,command="/usr/local/sbin/savdoiq-release" <Actions public key>
set -euo pipefail

target=${SSH_ORIGINAL_COMMAND:-}
[[ "$target" =~ ^[0-9a-f]{40}$ ]] || exit 2
app=/opt/savdoiq
state=/opt/.savdoiq-releases
install -d -m 700 "$state"
exec 9>"$state/lock"
flock -w 600 9

# Keep server details, build output and database diagnostics out of public Actions logs.
exec 3>&1
exec >>"$state/$target.log" 2>&1
trap 'echo "Deployment failed. Check the server release log for $target." >&3' ERR
date -u
cd "$app"
[[ $(git branch --show-current) == main ]]
git fetch --no-tags origin main
if [[ $(git rev-parse FETCH_HEAD) != "$target" ]]; then
  echo "Superseded by a newer main commit." >&3
  exit 0
fi
if [[ $(git rev-parse HEAD) == "$target" ]]; then
  echo "Already deployed $target." >&3
  exit 0
fi
git merge-base --is-ancestor HEAD "$target"
schema=packages/db/prisma/schema.prisma
git diff --quiet -- . ":(exclude)$schema"
git diff --cached --quiet
[[ -z $(git ls-files --others --exclude-standard) ]]
git show "HEAD:$schema" | sed 's/provider = "sqlite"/provider = "postgresql"/' | cmp - "$schema"

echo "Building $target." >&3
stage=$(mktemp -d "$state/build.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
cp -a --reflink=auto "$app/." "$stage/"
cd "$stage"
old=$(git rev-parse HEAD)
git restore -- "$schema"
git merge --ff-only "$target"
if ! git diff --quiet "$old" "$target" -- package.json package-lock.json 'apps/*/package.json' 'packages/*/package.json'; then
  npm ci --include=dev
fi
bash deploy/linux-tools.sh
npm run db:use-postgres
grep -q 'provider = "postgresql"' "$schema"
npm run build
test -s apps/web/dist/app.html
test -s apps/api/dist/index.js
test -s apps/bot/dist/index.js
cmp .env "$app/.env"
[[ $(git -C "$app" rev-parse HEAD) == "$old" ]]
if [[ $(git ls-remote --exit-code origin refs/heads/main | cut -f1) != "$target" ]]; then
  echo "Superseded during build." >&3
  exit 0
fi
echo "Checking database schema." >&3
node_modules/.bin/prisma db push --schema "$schema" --skip-generate

# Ubuntu renameat2 exchanges two directories without a gap in the Nginx root.
swap_release() {
  python3 - "$app" "$stage" <<'PY'
import ctypes, os, sys
libc = ctypes.CDLL(None, use_errno=True)
if libc.renameat2(-100, os.fsencode(sys.argv[1]), -100, os.fsencode(sys.argv[2]), 2):
    raise OSError(ctypes.get_errno(), "Cannot exchange release directories")
PY
}

healthy() {
  curl -fsS --max-time 5 http://127.0.0.1:4000/health | node -e 'if (!JSON.parse(require("fs").readFileSync(0)).ok) process.exit(1)' || return 1
  pm2 jlist | node -e '
    const processes = JSON.parse(require("fs").readFileSync(0))
    for (const name of ["savdoiq-api", "savdoiq-bot"]) {
      const proc = processes.find(p => p.name === name)
      if (proc?.pm2_env.status !== "online" || Date.now() - proc.pm2_env.pm_uptime < 5000) process.exit(1)
    }'
}

echo "Activating $target." >&3
cd "$state"
trap - EXIT
swap_release
if pm2 restart savdoiq-api savdoiq-bot; then
  for attempt in {1..10}; do
    sleep 2
    if healthy; then
      rm -rf -- "$state/previous"
      mv -- "$stage" "$state/previous"
      echo "Deployed $target. API and bot online." >&3
      exit 0
    fi
  done
fi
echo "Health check failed. Restoring previous application." >&3
swap_release
pm2 restart savdoiq-api savdoiq-bot
exit 1
