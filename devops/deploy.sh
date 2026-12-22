#!/usr/bin/env bash
# Build locally and publish only the static artifact for this tenant.
. "$(cd "$(dirname "$0")" && pwd)/config.sh"
require_host
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Each step announces itself and its time as it goes; on exit, all step times, the total, and the step a failure stopped in.
mmss() { printf '%dm %02ds' $(( $1 / 60 )) $(( $1 % 60 )); }
STEP_TIMES=()
STEP=""
step() {
  STEP="$1"
  step_at=${SECONDS}
  echo "==> [$(mmss ${SECONDS})] ${STEP}..."
}
step_done() {
  local took
  took="$(mmss $(( SECONDS - step_at )))"
  echo "    done in ${took}"
  STEP_TIMES+=("${took}  ${STEP}")
  STEP=""
}
report_times() {
  [ -z "${STEP}" ] || echo >&2 "==> FAILED during: ${STEP} (after $(mmss $(( SECONDS - step_at ))))"
  echo "==> Deploy steps:"
  for t in "${STEP_TIMES[@]+"${STEP_TIMES[@]}"}"; do echo "    ${t}"; done
  echo "==> Deploy total: $(mmss ${SECONDS})"
}
trap report_times EXIT
gate() {
  step "gate $1"
  ( cd "${REPO_ROOT}" && node "scripts/$1.mjs" >/dev/null ) || { echo >&2 "ERROR: gate $1 failed; not deploying"; exit 1; }
  step_done
}
gate check-relay-store
gate check-asset-stamps
gate check-talk
gate check-music
gate check-crabs
step "build"
BUILD_ID="$(node "${REPO_ROOT}/scripts/save-build-source.mjs")"
( cd "${REPO_ROOT}" && VITE_BUILD_ID="${BUILD_ID}" npm run build )
step_done
step "card bake"
( cd "${REPO_ROOT}" && node scripts/bake-cards.mjs ) || { echo >&2 "ERROR: card bake failed; not deploying"; exit 1; }
( cd "${REPO_ROOT}" && node scripts/stamp-assets.mjs )
step_done
step "room boot"
( cd "${REPO_ROOT}" && node scripts/check-room-boot.mjs ) || { echo >&2 "ERROR: the build does not get through a room swap; not deploying"; exit 1; }
step_done
step "upload dist"
( cd "${REPO_ROOT}" && printf '{"commit":"%s","dirtyFiles":%s}\n' "$(git rev-parse --short HEAD)" "$(git status --porcelain | wc -l | tr -d ' ')" > dist/build.json )
if [ "${DEPLOY_USER}" = root ]; then RSYNC_PATH=rsync; else RSYNC_PATH="sudo rsync"; fi
# Compared by content and without -t: every build restamps every file, and Caddy's ETag is mtime + size, so carrying the build's times over would make the whole site look changed to every browser after every deploy.
# The pages go last: a page names its files by hash (scripts/stamp-assets.mjs), and one served before its files are in place would get the old bytes cached for good under the new hash.
rsync -rlz --checksum --delay-updates --exclude '*.html' --rsync-path="${RSYNC_PATH}" -e "ssh -p ${SSH_PORT}" \
  "${REPO_ROOT}/dist/" "${DEPLOY_USER}@${DEPLOY_HOST}:${REMOTE_DIR}/dist/"
rsync -rlz --checksum --delete --delay-updates --rsync-path="${RSYNC_PATH}" -e "ssh -p ${SSH_PORT}" \
  "${REPO_ROOT}/dist/" "${DEPLOY_USER}@${DEPLOY_HOST}:${REMOTE_DIR}/dist/"
step_done
step "upload server"
rsync -az --delete --delay-updates --rsync-path="${RSYNC_PATH}" -e "ssh -p ${SSH_PORT}" \
  "${REPO_ROOT}/server/" "${DEPLOY_USER}@${DEPLOY_HOST}:${REMOTE_DIR}/server/"
step_done
step "permissions"
remote_sudo "chown -R '${SERVICE_USER}:${SERVICE_USER}' '${REMOTE_DIR}/dist'"
# The source tree contains generated assets with restrictive local modes. Normalize the published
# read-only artifact so Caddy's separate user can traverse directories and read every asset.
remote_sudo "find '${REMOTE_DIR}/dist' -type d -exec chmod 755 {} +"
remote_sudo "find '${REMOTE_DIR}/dist' -type f -exec chmod 644 {} +"
remote_sudo "chown -R '${SERVICE_USER}:${SERVICE_USER}' '${REMOTE_DIR}/server'"
remote_sudo "install -d -o '${SERVICE_USER}' -g '${SERVICE_USER}' '/tmp/${SERVICE_NAME}-npm-cache' '/tmp/${SERVICE_NAME}-home'"
step_done
step "server npm ci"
if [ "${DEPLOY_USER}" = root ]; then
  remote "runuser -u '${SERVICE_USER}' -- env HOME='/tmp/${SERVICE_NAME}-home' NPM_CONFIG_CACHE='/tmp/${SERVICE_NAME}-npm-cache' npm ci --omit=dev --prefix '${REMOTE_DIR}/server' --no-audit --no-fund"
else
  remote "sudo -u '${SERVICE_USER}' env HOME='/tmp/${SERVICE_NAME}-home' NPM_CONFIG_CACHE='/tmp/${SERVICE_NAME}-npm-cache' npm ci --omit=dev --prefix '${REMOTE_DIR}/server' --no-audit --no-fund"
fi
step_done
step "restart"
remote_sudo systemctl restart "${SERVICE_NAME}.service"
step_done
step "health check"
health_ok=0
for attempt in $(seq 1 15); do
  if health_body="$(curl -fsS --max-time 5 "https://${DOMAIN}/health" 2>/dev/null)"; then
    printf '%s\n' "${health_body}"
    health_ok=1
    break
  fi
  echo "Waiting for public health check (${attempt}/15)..." >&2
  sleep 1
done
if [ "${health_ok}" -ne 1 ]; then
  echo >&2 "ERROR: public health check failed. Inspect: sudo systemctl status ${SERVICE_NAME}.service"
  exit 1
fi
step_done
echo "==> Deployed: https://${DOMAIN}/ at $(date "+%Y-%m-%d %H:%M")"
