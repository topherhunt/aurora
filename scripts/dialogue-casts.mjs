// Prints every town's and castle's dialogue cast as JSON, for /talk-lab: the dev server runs it (vite.config.js dialogueCasts).
import { islandCasts } from './lib/casts.mjs'

const { towns, castles } = await islandCasts()
process.stdout.write(JSON.stringify({ towns, castles }))
