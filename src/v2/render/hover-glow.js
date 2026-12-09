import THREE from '../../three-instance.js'

// A soft breathing glow behind what an empty headset hand would take if its trigger were pulled (main.js stepHover): one sprite per hand, set back from her eye so the thing stands in front of it.

// The glow's width over the thing's, held within SPAN_M metres; how far behind the thing's middle it sits, over the thing's size.
const SPAN = 1.8
const SPAN_M = [0.15, 1.2]
const BACK = 0.5
const BREATH_HZ = 1.5
const OPACITY = [0.35, 0.75]
const COLOR = 0xfff1c4

const _v = new THREE.Vector3()

export class HoverGlow {
  /** One glow for each of `keys`, the hands'. */
  constructor(keys) {
    this.texture = haloTexture()
    this.material = new THREE.SpriteMaterial({ map: this.texture, color: COLOR, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false })
    this.sprites = new Map(keys.map((key) => {
      const s = new THREE.Sprite(this.material)
      s.name = `v2-hover-${key}`
      s.visible = false
      return [key, s]
    }))
  }

  get objects() { return [...this.sprites.values()] }

  /** The hand's glow behind a thing `size` metres across with its middle at (x, y, z), as seen from `eye` (a Vector3); all metres world. */
  show(key, x, y, z, size, eye) {
    const s = this._sprite(key)
    _v.set(x - eye.x, y - eye.y, z - eye.z).normalize().multiplyScalar(size * BACK)
    s.position.set(x + _v.x, y + _v.y, z + _v.z)
    s.scale.setScalar(Math.min(SPAN_M[1], Math.max(SPAN_M[0], size * SPAN)))
    s.visible = true
  }

  hide(key) {
    this._sprite(key).visible = false
  }

  /** The breath, at `t` seconds. */
  update(t) {
    this.material.opacity = OPACITY[0] + (OPACITY[1] - OPACITY[0]) * (0.5 + 0.5 * Math.sin(t * BREATH_HZ * 2 * Math.PI))
  }

  _sprite(key) {
    const s = this.sprites.get(key)
    if (!s) throw new Error(`HoverGlow: no hand ${key}`)
    return s
  }
}

function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
