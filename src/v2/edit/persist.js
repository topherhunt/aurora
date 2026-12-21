// Where an edited document goes. The shipped island is baked (scripts/bake-terrain-v4.mjs) and reads none of these back.
//
//   localStorage, on every commit.
//   POST /__world and /__height, dev server only: reference/old-world/layers.json and height.png.
//   Export, a file in the downloads folder.

const KEY = 'aurora.v2.world'
const ENDPOINT = '/__world'
const HEIGHT_ENDPOINT = '/__height'

/**
 * The endpoint's answer, or a throw that names the ACTUAL problem.
 *
 * THE FAILURE THIS EXISTS FOR, because it cost an hour of sculpting once. A dev
 * server that was started before an endpoint was written does not 404 that
 * route: vite's SPA fallback answers index.html with a **200**, so `res.ok` is
 * true, the body is HTML, and a bare `JSON.parse` throws "Unexpected token '<'".
 * That message names neither the file that did not save nor the reason, and the
 * reason is one Ctrl-C away. So an HTML body is diagnosed here, on any status.
 */
function answerOf(res, body, endpoint) {
  if (body.trimStart().startsWith('<')) {
    throw new Error(
      `${endpoint} is not being served -- the dev server was started before that route existed. ` +
        'Restart it (Ctrl-C in the dev terminal, then npm run dev) and press Save again. ' +
        'Nothing is lost as long as this tab is not reloaded.'
    )
  }
  let json
  try {
    json = JSON.parse(body)
  } catch {
    throw new Error(`${endpoint} answered HTTP ${res.status} with a body that is not JSON: ${body.slice(0, 120)}`)
  }
  if (!res.ok) throw new Error(`save to ${endpoint} failed: ${json.error ?? `HTTP ${res.status}`}`)
  if (json.ok !== true) throw new Error(`save to ${endpoint} refused: ${json.error}`)
  return json
}

export function saveLocal(layers) {
  const text = JSON.stringify(layers.serialize({ authored: true }))
  // A quota failure is real and must be seen -- silently not autosaving looks
  // exactly like autosaving right up until the reload that loses the world.
  localStorage.setItem(KEY, text)
  return text.length
}

/**
 * Write the document to `reference/old-world/layers.json` through the dev-server
 * middleware. Resolves to the endpoint's `{ok, path, bytes}`; throws through
 * answerOf otherwise, so a build with no middleware reads as "that route is not
 * served" in the panel rather than as a save that quietly did nothing.
 */
export async function saveServer(layers) {
  const text = JSON.stringify(layers.serialize({ authored: true }))
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: text,
  })
  return answerOf(res, await res.text(), ENDPOINT)
}

/**
 * Write the SCULPTED HEIGHTMAP to `reference/old-world/height.png` through the dev
 * server. Same shape as saveServer above and deliberately a separate call: the
 * document is kilobytes and saves on every commit, while this is a megabyte of
 * PNG that only exists once someone has used the terrain brush.
 *
 * The encode happens here rather than in the endpoint because the browser is
 * where the field lives -- see Heightmap.toPng, which is the exact inverse of
 * the rg16 encoding scripts/make-heightmap.mjs writes.
 */
export async function saveHeightServer(heightmap) {
  const bytes = await heightmap.toPng()
  const res = await fetch(HEIGHT_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'image/png' },
    body: bytes,
  })
  return answerOf(res, await res.text(), HEIGHT_ENDPOINT)
}

export function exportFile(layers, name = 'layers.json') {
  const text = JSON.stringify(layers.serialize({ authored: true }), null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  // Revoke on the next task, not immediately: the click is synchronous but the
  // browser's fetch of the blob is not, and revoking in the same tick cancels
  // the download on Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return text.length
}
