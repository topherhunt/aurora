#!/usr/bin/env bash
# Move the headset's voice notes from the VPS into tmp/inbox: each file is deleted there once it is copied here.
# Then transcribe and read them with `node scripts/inbox.mjs`. A .webm.part is an upload still landing; it stays.
. "$(cd "$(dirname "$0")" && pwd)/config.sh"
require_host
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "${REPO_ROOT}/tmp/inbox"
if [ "${DEPLOY_USER}" = root ]; then RSYNC_PATH=rsync; else RSYNC_PATH="sudo rsync"; fi
rsync -rt --remove-source-files --exclude '*.part' --rsync-path="${RSYNC_PATH}" -e "ssh -p ${SSH_PORT}" \
  "${DEPLOY_USER}@${DEPLOY_HOST}:${REMOTE_DIR}/notes/" "${REPO_ROOT}/tmp/inbox/"
echo "$(ls "${REPO_ROOT}/tmp/inbox" | grep -c '\.webm$' || true) notes in tmp/inbox"
