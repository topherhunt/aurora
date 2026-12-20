import THREE from '../../three-instance.js'
import { hash32, keyHash } from '../../sim/score.js'

// Alternate coats for the wildlife. A species' plain coat is its own 512 px map; the others are 256 px layers of one image per species,
// public/creatures/skins/<glb name>.webp, a vertical strip with layer n-1 at row n-1 (painted by tools/creatures/skins/paint.mjs, in this table's order).
// Which coat an animal wears is a pure draw from its key, so every client agrees and no random stream is touched.

export const SKIN_PX = 256
export const SKIN_SALT = 0x5c1a

// p: the share of animals wearing it; tint: how much of the species' per-animal tint it keeps (1 all, 0 none).
export const SKINS = {
  stag: [
    { name: 'red-nose', p: 0.1, tint: 0.5 },
    { name: 'polka', p: 0.0375, tint: 0.15 },
    { name: 'stripes', p: 0.0375, tint: 0.15 },
    { name: 'cow', p: 0.0375, tint: 0.15 },
    { name: 'harlequin', p: 0.0375, tint: 0.15 },
    { name: 'teal', p: 0.0375, tint: 0.15 },
    { name: 'giraffe', p: 0.0375, tint: 0.15 },
    { name: 'socks', p: 0.0375, tint: 0.15 },
    { name: 'sunset', p: 0.0375, tint: 0.15 },
  ],
  fox: [
    { name: 'white', p: 0.07, tint: 0.2 },
    { name: 'silver', p: 0.07, tint: 0.2 },
    { name: 'black', p: 0.07, tint: 0.2 },
    { name: 'calico', p: 0.07, tint: 0.2 },
    { name: 'piebald', p: 0.07, tint: 0.2 },
  ],
  hare: [
    { name: 'brown', p: 0.07, tint: 0.2 },
    { name: 'grey', p: 0.07, tint: 0.2 },
    { name: 'black', p: 0.07, tint: 0.2 },
    { name: 'calico', p: 0.07, tint: 0.2 },
    { name: 'piebald', p: 0.07, tint: 0.2 },
  ],
}

/** The glb name each species' skin strip is named for. */
export const SKIN_FILES = { stag: 'moor-stag', fox: 'red-fox', hare: 'snow-hare' }

/** The array layer + 1 of the coat the animal keyed `key` of `species` wears; 0 is the plain one. */
export function skinOf(species, key) {
  const table = SKINS[species]
  if (!table) throw new Error(`skins: no coats for ${species}`)
  const u = hash32(keyHash(key), SKIN_SALT) / 4294967296
  let at = 0
  for (let i = 0; i < table.length; i++) { at += table[i].p; if (u < at) return i + 1 }
  return 0
}

/** Whether the stag keyed `key` has the red nose. */
export const isRedNosed = (key) => skinOf('stag', key) === 1

/** `skin`'s hold on a per-animal tint: 1 for the plain coat. */
export const skinTint = (species, skin) => (skin === 0 ? 1 : SKINS[species][skin - 1].tint)

/** Where the species' coat strip ships, beside its glb (a relative url, as CRITTER_GLB's are). */
export const skinUrl = (species) => `creatures/skins/${SKIN_FILES[species]}.webp`

/** The array texture (sRGB, mipmapped, one layer a coat) for a decoded strip of RGBA8 pixels `w` x `h`; h is SKIN_PX a coat. */
export function skinArray(species, data, w, h) {
  const n = SKINS[species].length
  if (w !== SKIN_PX || h !== SKIN_PX * n) throw new Error(`skins: ${species} strip is ${w}x${h}, the table wants ${SKIN_PX}x${SKIN_PX * n}`)
  const t = new THREE.DataArrayTexture(data, SKIN_PX, SKIN_PX, n)
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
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
