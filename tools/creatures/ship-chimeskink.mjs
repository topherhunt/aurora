// Ships the Chimeskink, the cave's crystal lizard (design/48-cave-creatures.md), to public/creatures/chimeskink.glb and its sounds to public/sounds/chimeskink-*.mp3:
//
//   node tools/creatures/ship-chimeskink.mjs
//
// ship-skinned.mjs does the mesh over the `lizard` clip library; walk and run carry it forward. The sounds are tools/sfx/chime-synth.mjs's.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { shipSkinned } from './ship-skinned.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SOUNDS = path.join(ROOT, 'tools/creatures/work/chimeskink/sounds')
export const SOUND_NAMES = ['footfall-chime-low', 'footfall-chime-high', 'alert', 'trill', 'rattle', 'gem', 'burp', 'purr', 'shatter', 'sleep']

export function shipChimeskink() {
  const shipped = shipSkinned('chimeskink', { plan: 'lizard', gaits: ['walk', 'run'], key: 'chimeskink', generator: 'tools/creatures/ship-chimeskink.mjs' })
  for (const name of SOUND_NAMES) {
    const from = path.join(SOUNDS, `${name}.mp3`)
    if (!fs.existsSync(from)) throw new Error(`no ${path.relative(ROOT, from)} -- run node tools/sfx/chime-synth.mjs`)
    fs.copyFileSync(from, path.join(ROOT, 'public/sounds', `chimeskink-${name.replace('footfall-chime-', 'chime-')}.mp3`))
  }
  return shipped
}

if (process.argv[1] === fileURLToPath(import.meta.url)) shipChimeskink()
