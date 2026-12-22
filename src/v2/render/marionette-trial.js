// The `marionette trace` button's crowd (design/56-marionettes.md): COUNT mixed creatures walking loops in the view she had at the press, drawn as the shipped far cards or as marionettes. Local to this client and gone when the battery ends: a measurement, not wildlife.
import THREE from '../../three-instance.js'
import { CRITTER_GLB } from './critters.js'
import { HOB_GLB } from './hobs.js'
import { DRAKE_URL } from './bone-drakes.js'
import { STRIDER } from './striders.js'
import { Puppet, loadSkinnedAsset } from './puppet.js'
import { LitterCards, cardPicture } from './litter-cards.js'
import { PropArena } from './prop-arena.js'
import { Marionettes } from './marionettes.js'

export const COUNT = 100
export const NEAR_M = 25
export const FAR_M = 200
// Half the width of the wedge the loops are centred in, radians.
const WEDGE = 0.5
const LOOP_M = [3, 10]
// Both kinds of drawing shown together this long before the battery, so neither compiles inside a measured step.
const WARM_S = 1.5

// `tall`: sizeM is its height, not its length. `mps`: the pace of a clip whose file states none, at its nominal size.
export const ROSTER = [
  { url: CRITTER_GLB.stag, extras: 'quadruped', clip: 'walk' },
  { url: CRITTER_GLB.fox, extras: 'quadruped', clip: 'trot' },
  { url: CRITTER_GLB.hare, extras: 'quadruped', clip: 'hop' },
  { url: CRITTER_GLB.snowman, extras: 'biped', clip: 'walk', tall: true },
  { url: CRITTER_GLB.leafkin, extras: 'biped', clip: 'run', tall: true },
  { url: CRITTER_GLB.boneFriend, extras: 'biped', clip: 'walk', tall: true },
  { url: 'creatures/human-female-a.glb', extras: 'biped', clip: 'walk', tall: true },
  { url: 'creatures/human-male-a.glb', extras: 'biped', clip: 'run', tall: true },
  { url: CRITTER_GLB.dragon, extras: 'dragon', clip: 'fly', mps: 12, loopM: 25, aloftM: 18 },
  { url: STRIDER.url, extras: 'bird', clip: 'run' },
  { url: DRAKE_URL, extras: 'boneDrake', clip: 'walk' },
  { url: CRITTER_GLB.lithian, extras: 'lithian', clip: 'stomp' },
  { url: CRITTER_GLB.chimeskink, extras: 'chimeskink', clip: 'run' },
  { url: CRITTER_GLB.rumpus, extras: 'rumpus', clip: 'walk' },
  { url: HOB_GLB, extras: 'insect', clip: 'walk' },
  { url: CRITTER_GLB.spider, extras: null, clip: 'walk', mps: 0.1, sizeM: 0.3 },
]

const frac = (x) => x - Math.floor(x)

/**
 * `n` loops for `kinds` ([{ loopM }], dealt in turn) in the wedge of `heading` (radians, x = sin, z = cos) from (x, z): each whole loop NEAR_M to FAR_M off and on ground `dry(x, z)` accepts. Null if some creature finds none.
 */
export function layLoops({ x, z, heading, n, kinds, dry }) {
  const loops = []
  let draw = 0
  for (let i = 0; i < n; i++) {
    const kind = i % kinds.length
    let loop = null
    for (let tries = 0; tries < 60 && loop === null; tries++) {
      const d = ++draw
      const r = kinds[kind].loopM ?? THREE.MathUtils.lerp(...LOOP_M, frac(d * 0.8191725))
      const dist = THREE.MathUtils.lerp(NEAR_M + r, FAR_M - r, frac(d * 0.7548777))
      const a = heading + (frac(d * 0.5698403) * 2 - 1) * WEDGE
      const cx = x + Math.sin(a) * dist, cz = z + Math.cos(a) * dist
      let ok = true
      for (let k = 0; k < 8 && ok; k++) ok = dry(cx + r * Math.cos((k * Math.PI) / 4), cz + r * Math.sin((k * Math.PI) / 4))
      if (ok) loop = { kind, cx, cz, r, phase: frac(d * 0.6180340), way: d % 2 ? 1 : -1, size: 0.85 + 0.3 * frac(d * 0.4142136) }
    }
    if (loop === null) return null
    loops.push(loop)
  }
  return loops
}

// The longest the photographing holds up a frame, past the one part it is on.
const SLICE_MS = 12

const breathe = () => new Promise((r) => setTimeout(r, 0))
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

export class MarionetteTrial {
  /** @param patchCards, patchMarionettes  light a material the way the game lights that layer. */
  constructor(renderer, { patchCards, patchMarionettes }) {
    this.renderer = renderer
    this.patchCards = patchCards
    this.patchMarionettes = patchMarionettes
    this.group = new THREE.Group()
    this.group.name = 'v2-marionette-trial'
    this.group.visible = false
    this.busy = false // loading, or the crowd is up
    this.live = null // { cards, view, marionettes, kinds, loops, ground, t }
    this.asCards = true
    this.shown = true
    this.warming = 0
  }

  /** Builds the crowd in front of (x, z, heading); `progress(done, of)` after each species. Resolves once it has been drawn both ways, false where there is no room for it or `gone()` turned true. Throws if a file does not load. */
  async raise({ x, z, heading, ground, dry, gone, progress }) {
    if (this.busy) throw new Error('MarionetteTrial: already up')
    const loops = layLoops({ x, z, heading, n: COUNT, kinds: ROSTER, dry })
    if (loops === null) return false
    this.busy = true
    const cards = new LitterCards(COUNT), marionettes = new Marionettes(this.renderer, { max: COUNT })
    const kinds = []
    let done = false
    try {
      for (const spec of ROSTER) {
        progress(kinds.length, ROSTER.length)
        const asset = await loadSkinnedAsset(spec.url, { clips: ['idle', spec.clip], extras: spec.extras })
        let since = performance.now()
        for (const _ of marionettes.add(asset, spec.clip)) if (performance.now() - since > SLICE_MS) { await breathe(); since = performance.now() }
        await breathe()
        kinds.push(this._kind(cards, asset, spec))
        for (const g of asset.tiers) g.dispose()
        asset.map.dispose()
        if (gone()) return false
      }
      done = true
    } finally {
      if (!done) { cards.dispose(); marionettes.dispose(); this.busy = false }
    }
    marionettes.finish()
    this.patchCards(cards.material)
    this.patchMarionettes(marionettes.mesh.material)
    const view = PropArena.over(cards.meshes, COUNT, 'marionette-trial', { budget: cards.claim('marionette-trial', COUNT) })
    loops.forEach((l, i) => { view.addInstance(0); view.setLayerShiftAt(i, kinds[l.kind].picture); view.setVisibleAt(i, true) })
    this.group.add(cards.group, marionettes.mesh)
    this.live = { cards, view, marionettes, kinds, loops, ground, t: 0 }
    this.asCards = this.shown = true
    this.warming = WARM_S
    this.group.visible = true
    this.update(0)
    await new Promise((r) => { this.warmed = r })
    return this.live !== null
  }

  /** One species' card, photographed as wildlife.js bakeCards does, and what its bodies are placed by. */
  _kind(cards, asset, spec) {
    const flat = new THREE.MeshBasicMaterial({ map: asset.map, toneMapped: false })
    const p = new Puppet(asset, { plain: flat, in: flat, out: flat, uCut: { value: 1 } })
    p.show(0)
    p.play('idle')
    p.step(0)
    let size = asset.extras
    if (size === null) {
      // The birch spider's file states nothing and faces -Z; its card wants it along +X.
      p.group.matrix.makeRotationY(-Math.PI / 2)
      asset.tiers[0].computeBoundingBox()
      const b = asset.tiers[0].boundingBox
      size = { span: b.max.z - b.min.z, width: b.max.x - b.min.x, height: b.max.y - b.min.y, sizeM: spec.sizeM }
    }
    p.group.updateMatrixWorld(true)
    const bounds = { halfX: size.span / 2, halfZ: size.width / 2, height: size.height }
    const picture = cards.addPicture({ ...cardPicture('heading', bounds), creature: true })
    cards.bake(this.renderer, picture, p.group, asset.map, bounds, 'heading')
    p.release()
    p.skeleton.dispose()
    flat.dispose()
    const k = size.sizeM / (spec.tall ? size.height : size.span)
    return { picture, k, mps: spec.mps ?? size.gait[spec.clip] * k, aloft: spec.aloftM ?? 0, clipS: asset.clips.find((c) => c.name === spec.clip).duration }
  }

  setCards(on) { this.asCards = on }
  setShown(on) { this.shown = on }

  /** Every body a step along its loop, written to whichever drawing is up: the same work on the CPU but for the one upload. */
  update(dt) {
    const L = this.live
    if (L === null) return
    L.t += dt
    const warm = this.warming > 0
    const cards = this.shown && (this.asCards || warm), puppets = this.shown && (!this.asCards || warm)
    L.view.setShown(cards)
    L.marionettes.begin()
    if (cards || puppets) L.loops.forEach((l, i) => {
      const K = L.kinds[l.kind]
      const a = l.phase * Math.PI * 2 + (l.way * K.mps * L.t) / l.r
      const x = l.cx + l.r * Math.cos(a), z = l.cz + l.r * Math.sin(a)
      // Its nose is +X, turned onto the way it is going.
      _q.setFromAxisAngle(UP, Math.atan2(-l.way * Math.cos(a), -l.way * Math.sin(a)))
      _m.compose(_p.set(x, L.ground(x, z) + K.aloft, z), _q, _s.setScalar(K.k * l.size))
      if (cards) L.view.setMatrixAt(i, _m)
      // A bigger body strides longer, so at one pace its clip runs slower.
      if (puppets) L.marionettes.put(l.kind, _m, L.t / l.size + l.phase * K.clipS)
    })
    L.marionettes.end()
    if (warm && (this.warming -= dt) <= 0) this.warmed()
  }

  counts() {
    const L = this.live
    if (L === null) return null
    return { bodies: L.loops.length, species: L.kinds.length, quads: L.loops.reduce((n, l) => n + L.marionettes.kinds[l.kind].rows.length, 0), pictures: L.marionettes.pictures, sheets: L.marionettes.textures.uPics.image.depth }
  }

  /** The crowd and everything it was drawn from, gone. */
  clear() {
    const L = this.live
    if (L === null) return
    this.live = null
    this.group.visible = false
    this.group.clear()
    L.cards.dispose()
    L.marionettes.dispose()
    this.busy = false
    if (this.warming > 0) { this.warming = 0; this.warmed() }
  }
}
