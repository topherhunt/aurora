// ---------------------------------------------------------------------------
// Thin client for Runware's TRELLIS.2 image-to-3D (microsoft:trellis-2@4b),
// the cheap alternative to tripo.mjs's mesh step. Runware bills by compute
// time, about $0.01-0.03 a mesh; the real cost comes back on the result.
//
// Same rules as tripo.mjs: a failed task throws with the server's message, and
// `waitForTask` has a hard timeout and no retry -- a retry spends money.
// ---------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'

const BASE = 'https://api.runware.ai/v1'
export const TRELLIS = 'microsoft:trellis-2@4b'

function apiKey() {
  const key = process.env.RUNWARE_API_KEY
  if (!key) throw new Error('RUNWARE_API_KEY is not set -- add it to .env (gitignored) before generating')
  return key
}

// A failed request has `error` and no `data`; a failed task lands in `errors`.
async function post(tasks) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(tasks),
  })
  const text = await res.text()
  let body
  try { body = JSON.parse(text) } catch { throw new Error(`Runware answered ${res.status} with non-JSON: ${text.slice(0, 300)}`) }
  const errors = body.errors ?? (body.error ? [body.error] : [])
  if (!res.ok || errors.length) throw new Error(`Runware ${res.status}: ${JSON.stringify(errors.length ? errors : body).slice(0, 600)}`)
  return body.data
}

/** Starts a TRELLIS.2 task on a PNG and returns its UUID. `settings` is Runware's TRELLIS.2 settings object. */
export async function createTrellisTask(png, settings = {}) {
  const taskUUID = randomUUID()
  await post([{
    taskType: '3dInference', taskUUID, model: TRELLIS, deliveryMethod: 'async', includeCost: true,
    outputType: 'URL', outputFormat: 'GLB',
    inputs: { image: `data:image/png;base64,${png.toString('base64')}` },
    settings,
  }])
  return taskUUID
}

/**
 * Polls until the task succeeds and returns its result item: `outputs.files[].url`, `cost`.
 * A poll that drops at the network level is retried: the task is already paid for,
 * and polling is free.
 */
export async function waitForTask(taskUUID, { intervalMs = 4000, timeoutMs = 5 * 60 * 1000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    let item
    try {
      [item] = await post([{ taskType: 'getResponse', taskUUID }])
    } catch (e) {
      if (e.message !== 'fetch failed') throw e
      await new Promise((r) => setTimeout(r, intervalMs))
      continue
    }
    if (item?.status === 'success') return item
    if (item && item.status !== 'processing') throw new Error(`Runware task ${taskUUID} ended "${item.status}": ${JSON.stringify(item).slice(0, 400)}`)
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  throw new Error(`Runware task ${taskUUID} still running after ${timeoutMs / 1000}s -- poll it by hand, do not resubmit`)
}
