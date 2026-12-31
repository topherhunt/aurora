import THREE from '../../three-instance.js'
import { hash32, keyHash } from '../../sim/score.js'

// Alternate coats for the wildlife. A species' plain coat is its own 512 px map; the others are 256 px layers of one image per species,
// public/creatures/skins/<glb name>.webp, a vertical strip with layer n-1 at row n-1 and how much of a texel glows after dark in its alpha, 1 none to 0.5 all (painted by tools/creatures/skins/paint.mjs, in this table's order).
// An animal's coat is a pure draw from its key, so every client agrees and no random stream is touched; the first of a play session are plain instead (coats.js).

export const SKIN_PX = 256
export const SKIN_SALT = 0x5c1a

// name: the skin's id, saved with a pet, so never rename one. p: the share of animals wearing it; tint: how much of the species' per-animal tint it keeps (1 all, 0 none).
export const SKINS = {
  stag: [
    { name: 'red-nose', p: 0.1, tint: 0.5 },
    { name: 'pinto', p: 0.07, tint: 0.2 },
    { name: 'palomino', p: 0.07, tint: 0.2 },
    { name: 'dapple', p: 0.07, tint: 0.2 },
  ],
  fox: [
    { name: 'white', p: 0.07, tint: 0.2 },
    { name: 'silver', p: 0.07, tint: 0.2 },
    { name: 'calico', p: 0.07, tint: 0.2 },
    { name: 'piebald', p: 0.07, tint: 0.2 },
  ],
  hare: [
    { name: 'brown', p: 0.07, tint: 0.2 },
    { name: 'black', p: 0.07, tint: 0.2 },
    { name: 'calico', p: 0.07, tint: 0.2 },
    { name: 'piebald', p: 0.07, tint: 0.2 },
  ],
}

// The self-lit part of a coat (the red nose): its own colour times `night` after dark, scaled by the towns' window dial; `now` is the uniform the coats read.
export const SKIN_GLOW = { night: 0.375, now: { value: 0 } }

/** The glb name each species' skin strip is named for. */
export const SKIN_FILES = { stag: 'moor-stag', fox: 'red-fox', hare: 'snow-hare' }

/** The array layer + 1 of the coat the animal keyed `key` of `species` draws; 0 is the plain one. */
export function skinOf(species, key) {
  const table = SKINS[species]
  if (!table) throw new Error(`skins: no coats for ${species}`)
  const u = hash32(keyHash(key), SKIN_SALT) / 4294967296
  let at = 0
  for (let i = 0; i < table.length; i++) { at += table[i].p; if (u < at) return i + 1 }
  return 0
}

const SPECIES_OF = { st: 'stag', fx: 'fox', hr: 'hare' }

/** The species of the animal keyed `key`. */
export function speciesOf(key) {
  const species = SPECIES_OF[key.slice(0, key.indexOf(':'))]
  if (species === undefined) throw new Error(`skins: no species for ${key}`)
  return species
}

/** The id of `species`' coat `skin` (skinOf's number). */
export const skinId = (species, skin) => (skin === 0 ? 'plain' : SKINS[species][skin - 1].name)

/** The coat of `species` whose id is `id`, as skinOf numbers it. */
export function skinNamed(species, id) {
  if (id === 'plain') return 0
  const i = SKINS[species].findIndex((s) => s.name === id)
  if (i < 0) throw new Error(`skins: no ${species} skin ${id}`)
  return i + 1
}

/** `skin`'s hold on a per-animal tint: 1 for the plain coat. */
export const skinTint = (species, skin) => (skin === 0 ? 1 : SKINS[species][skin - 1].tint)

/** Where the species' coat strip ships, beside its glb (a relative url, as CRITTER_GLB's are). */
export const skinUrl = (species) => `creatures/skins/${SKIN_FILES[species]}.webp`

/** The array texture (sRGB, mipmapped, one layer a coat) for a decoded strip of RGBA8 pixels `w` x `h`; h is SKIN_PX a coat. */
export function skinArray(species, data, w, h) {
  const n = SKINS[species].length
  if (w !== SKIN_PX || h !== SKIN_PX * n) throw new Error(`skins: ${species} strip is ${w}x${h}, the table wants ${SKIN_PX}x${SKIN_PX * n}`)
  return mipmapped(new THREE.DataArrayTexture(data, SKIN_PX, SKIN_PX, n))
}

function mipmapped(t) {
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** Fetch and decode a strip of `n` opaque skins `px` square, one under the other: `array`, a layer each, and `maps[i]`, one alone. The maps view the strip's pixels; only what is drawn is uploaded. */
export async function loadStrip(url, px, n) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`skins: ${url} answered ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  if (bmp.width !== px || bmp.height !== px * n) throw new Error(`skins: ${url} is ${bmp.width}x${bmp.height}, not ${px}x${px * n}`)
  const cv = new OffscreenCanvas(bmp.width, bmp.height)
  const g = cv.getContext('2d', { willReadFrequently: true })
  g.drawImage(bmp, 0, 0)
  bmp.close()
  const data = new Uint8Array(g.getImageData(0, 0, cv.width, cv.height).data.buffer), layer = px * px * 4
  return {
    array: mipmapped(new THREE.DataArrayTexture(data, px, px, n)),
    maps: Array.from({ length: n }, (_, i) => mipmapped(new THREE.DataTexture(data.subarray(i * layer, (i + 1) * layer), px, px))),
  }
}

/** Fetch and decode `species`' strip in a browser. */
export async function loadSkins(species) {
  const res = await fetch(skinUrl(species))
  if (!res.ok) throw new Error(`skins: ${skinUrl(species)} answered ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const cv = new OffscreenCanvas(bmp.width, bmp.height)
  const g = cv.getContext('2d', { willReadFrequently: true })
  g.drawImage(bmp, 0, 0)
  bmp.close()
  const px = g.getImageData(0, 0, cv.width, cv.height)
  return skinArray(species, new Uint8Array(px.data.buffer), px.width, px.height)
}
