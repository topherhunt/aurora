// The ward runes' ten silhouettes (design/46-castle-wards.md), cut from the far cards the world already bakes, and from photographs of the strider, the dragon, the stag, the fox, the hare and the frog, which have no card: white where a picture is
// opaque, clear elsewhere. A consumer tints them -- the runebook pages draw them black, the rune panel white.
import THREE from '../../three-instance.js'
import { LAYER, TEX_SIZE } from '../../textures.js'
import { ROCK_IMPOSTOR_LAYERS } from '../../props/rock-bank.js'
import { RUNES } from '../castles/wards.js'

export const RUNE_CELL = 128
const MARGIN = 8
const SOLID = 128

/** The texels (top row first, `size` square) of picture `i` of the litter pool, or null while `i` is -1, before it has one. */
function pooled(name, cards, i) {
  if (!Number.isInteger(i)) throw new Error(`rune atlas: ${name} has no card picture`)
  return i >= 0 ? { name, size: TEX_SIZE, px: cards.pixels(i) } : null
}

/** A layer's own photograph (critters.js critterTexels), or null before it is taken. */
function photographed(name, px) {
  if (px === undefined) throw new Error(`rune atlas: ${name} takes no photograph`)
  return px === null ? null : { name, size: TEX_SIZE, px }
}

/** The ten sources in RUNES order -- `{ name, size, px }`, or null for a picture not taken yet -- off the room's layers; throws naming any not in this room. */
function sources({ litterCards, propTextures, frogs, crabs, wildlife, wildStriders, dragons, castles }) {
  const need = (layer, name) => { if (layer === null) throw new Error(`rune atlas: ${name} is not in this room`); return layer }
  const wild = (key) => {
    const sp = need(wildlife, key).species.find((s) => s.key === key)
    if (sp === undefined) throw new Error(`rune atlas: no ${key} in this room's wildlife`)
    return photographed(key, sp.runePicture)
  }
  const layer = (name, l) => ({ name, size: TEX_SIZE, px: propTextures.image.data.subarray(l * TEX_SIZE * TEX_SIZE * 4, (l + 1) * TEX_SIZE * TEX_SIZE * 4) })
  const byRune = {
    strider: () => photographed('strider', need(wildStriders, 'striders').inner.runePicture),
    crab: () => pooled('crab', litterCards, need(crabs, 'crabs').cardPicture),
    frog: () => photographed('frog', need(frogs, 'frogs').runePicture),
    rabbit: () => wild('hare'),
    deer: () => wild('stag'),
    fox: () => wild('fox'),
    dragon: () => photographed('dragon', need(dragons, 'dragons').runePicture),
    pine: () => layer('pine', LAYER.IMPOSTOR_RAGGED_PINE),
    rock: () => layer('rock', ROCK_IMPOSTOR_LAYERS.boulder),
    castle: () => pooled('castle', litterCards, need(castles, 'castles').cardPicture),
  }
  return RUNES.map((r) => byRune[r]())
}

/** One white-on-clear strip of RUNE_CELL cells, one per RUNES entry, each source cropped to its opaque bounds and fitted to its cell; null while any picture is untaken or blank. */
export function buildRuneAtlas(world) {
  const cards = sources(world)
  if (cards.includes(null)) return null
  const strip = document.createElement('canvas')
  strip.width = RUNE_CELL * RUNES.length
  strip.height = RUNE_CELL
  const g = strip.getContext('2d')
  g.imageSmoothingQuality = 'high'
  for (const [k, { size, px }] of cards.entries()) {
    const img = new ImageData(size, size)
    let x0 = size, y0 = size, x1 = -1, y1 = -1
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = px[(y * size + x) * 4 + 3], o = (y * size + x) * 4
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255
        img.data[o + 3] = a
        if (a >= SOLID) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
      }
    }
    if (x1 < 0) return null
    const src = document.createElement('canvas')
    src.width = src.height = size
    src.getContext('2d').putImageData(img, 0, 0)
    const w = x1 - x0 + 1, h = y1 - y0 + 1, s = (RUNE_CELL - 2 * MARGIN) / Math.max(w, h)
    g.drawImage(src, x0, y0, w, h, k * RUNE_CELL + (RUNE_CELL - w * s) / 2, (RUNE_CELL - h * s) / 2, w * s, h * s)
  }
  const texture = new THREE.CanvasTexture(strip)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
