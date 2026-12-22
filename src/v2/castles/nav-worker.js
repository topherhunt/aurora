// Builds a castle's walking grid off the main thread (nav.js) and answers { id, seed, mask, at } with householdWays for the
// household at `at`: { id, seed, ways } or { id, seed, error }. Posts { ready: true } once loaded, as castles/worker.js does.
import { castleLayout } from './layout.js'
import { castleSolids } from './solids.js'
import { householdWays, navGrid } from './nav.js'

let built = null
self.onmessage = (ev) => {
  const { id, seed, mask, at } = ev.data
  try {
    if (built === null || built.seed !== seed) built = { seed, g: navGrid(castleSolids(castleLayout(seed)).it) }
    self.postMessage({ id, seed, ways: householdWays(built.g, at, mask) })
  } catch (e) {
    self.postMessage({ id, seed, error: e.stack ?? e.message })
  }
}
self.postMessage({ ready: true })
