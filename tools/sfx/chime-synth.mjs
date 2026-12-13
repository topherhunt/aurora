// Synthesises the chimeskink's crystal sounds: struck-glass partials at bell
// ratios, seeded so every run writes the same files.
//   node tools/sfx/chime-synth.mjs [outDir]   (default tools/creatures/work/chimeskink/sounds)
// Each sound is a 44.1 kHz WAV rendered here, then ffmpeg-encoded to 64k mono
// mp3 with the WAV removed, matching public/sounds.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const SR = 44100
const OUT = process.argv[2] ?? 'tools/creatures/work/chimeskink/sounds'

// Free-free bar ratios: what makes a glass rod sound like glass, not a sine.
const GLASS = [1, 2.756, 5.404, 8.933]

function rng(seed) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

const buffer = (sec) => new Float32Array(Math.ceil(sec * SR))

// One strike. Upper partials die faster, so the onset is bright and the tail pure.
function tink(buf, at, f0, { amp = 0.3, decay = 0.25, ratios = GLASS, detune = 0.002, vibrato = 0 } = {}) {
  const start = Math.floor(at * SR)
  ratios.forEach((r, k) => {
    const f = f0 * r * (1 + detune * (k % 2 ? 1 : -1))
    if (f > SR / 2.2) return
    const a = amp / (1 + k * 1.3)
    const tau = decay / (1 + k * 1.6)
    const n = Math.min(buf.length - start, Math.ceil(tau * 7 * SR))
    let phase = 0
    for (let i = 0; i < n; i++) {
      const t = i / SR
      phase += 2 * Math.PI * f * (1 + vibrato * Math.sin(2 * Math.PI * 6 * t)) / SR
      const attack = Math.min(1, i / (SR * 0.0015))
      buf[start + i] += a * attack * Math.exp(-t / tau) * Math.sin(phase)
    }
  })
}

function noiseBurst(buf, at, sec, amp, seed, hp = 0.85) {
  const r = rng(seed), start = Math.floor(at * SR), n = Math.min(buf.length - start, Math.ceil(sec * SR))
  let prev = 0, out = 0
  for (let i = 0; i < n; i++) {
    const x = r() * 2 - 1
    out = hp * (out + x - prev)
    prev = x
    buf[start + i] += amp * out * Math.exp(-i / (SR * sec / 5))
  }
}

// A small cave: three feedback delays, so tinks ring off stone instead of in a vacuum.
function cave(buf, wet = 0.22) {
  const out = Float32Array.from(buf)
  for (const [ms, g] of [[37, 0.42], [53, 0.36], [79, 0.3]]) {
    const d = Math.floor(ms * SR / 1000), line = new Float32Array(buf.length)
    for (let i = 0; i < buf.length; i++) line[i] = buf[i] + (i >= d ? g * line[i - d] : 0)
    for (let i = 0; i < buf.length; i++) out[i] += wet * (line[i] - buf[i]) / 3
  }
  return out
}

const NOTES = { C6: 1046.5, D6: 1174.7, E6: 1318.5, G6: 1568, A6: 1760, C7: 2093, D7: 2349.3, E7: 2637, G7: 3136 }
const PENTA = [NOTES.C6, NOTES.D6, NOTES.E6, NOTES.G6, NOTES.A6, NOTES.C7, NOTES.D7, NOTES.E7, NOTES.G7]

// One jostle: the note and a quieter overtone a fifth up, both left ringing.
function footfall(f0, seed) {
  const r = rng(seed), b = buffer(1.0)
  tink(b, 0, f0, { amp: 0.25, decay: 0.2 })
  tink(b, 0.012 + r() * 0.01, f0 * 1.5, { amp: 0.08, decay: 0.1 })
  return b
}

const SOUNDS = {
  // Gems jostling inside it, played at random rates and gaps rather than per footfall.
  'footfall-chime-low': () => footfall(NOTES.C7, 11),
  'footfall-chime-high': () => footfall(NOTES.G7, 12),
  // Startled: a rising two-note ping, held with a glassy vibrato.
  alert: () => {
    const b = buffer(1.4)
    tink(b, 0, NOTES.E6 * 2, { amp: 0.3, decay: 0.35 })
    tink(b, 0.11, NOTES.A6 * 2, { amp: 0.35, decay: 0.6, vibrato: 0.004 })
    return b
  },
  // Pleased: a trill that skips up and back down.
  trill: () => {
    const b = buffer(1.6), seq = [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 5]
    seq.forEach((k, i) => tink(b, i * 0.065, PENTA[k + 1], { amp: 0.2 - i * 0.006, decay: 0.25 }))
    return b
  },
  // Shaken: a dense spill of notes that each ring on, like a wind chime knocked hard.
  rattle: () => {
    const r = rng(23), b = buffer(3.0)
    for (let t = 0; t < 0.9; t += 0.02 + r() * 0.04) {
      tink(b, t, PENTA[2 + Math.floor(r() * 7)], { amp: 0.1 * Math.sin(Math.PI * t / 0.9) + 0.02, decay: 0.45 })
    }
    return b
  },
  // Struck: a crack, a burst of shards, then the gems landing and bouncing.
  shatter: () => {
    const r = rng(31), b = buffer(2.4)
    noiseBurst(b, 0, 0.18, 0.5, 5, 0.95)
    for (let i = 0; i < 40; i++) tink(b, r() * 0.12, 2200 + r() * 4500, { amp: 0.12 * (1 - i / 50), decay: 0.06 + r() * 0.08 })
    for (let g = 0; g < 7; g++) {
      const f = PENTA[2 + Math.floor(r() * 7)]
      let t = 0.25 + r() * 0.5, gap = 0.16 + r() * 0.08, a = 0.16
      for (let k = 0; k < 4 && t < 2.2; k++, t += gap, gap *= 0.55, a *= 0.55) tink(b, t, f, { amp: a, decay: 0.12 })
    }
    return b
  },
  // A single gem dropping: three bounces settling.
  gem: () => {
    const b = buffer(1.0)
    let t = 0, gap = 0.22, a = 0.3
    for (let k = 0; k < 5; k++, t += gap, gap *= 0.55, a *= 0.55) tink(b, t, NOTES.C7 * 1.5, { amp: a, decay: 0.15 })
    return b
  },
  // Caught and content: a glass-harmonica hum with a slow beating purr.
  purr: () => {
    const b = buffer(3.0)
    for (const [f, a] of [[NOTES.E6 / 2, 0.16], [NOTES.E6 / 2 * 1.004, 0.16], [NOTES.E6, 0.06], [NOTES.G6 * 1.5, 0.025]]) {
      for (let i = 0; i < b.length; i++) {
        const t = i / SR, env = Math.min(1, t / 0.4) * Math.min(1, (3 - t) / 0.8)
        b[i] += a * env * (0.75 + 0.25 * Math.sin(2 * Math.PI * 23 * t)) * Math.sin(2 * Math.PI * f * t)
      }
    }
    return b
  },
  // Burping up a gem: a buzzy, croaking spring that sags in pitch.
  burp: () => {
    const b = buffer(1.6), r = rng(41)
    let phase = 0, lp = 0
    for (let i = 0; i < Math.ceil(1.5 * SR); i++) {
      const t = i / SR
      const f = (95 + 130 * Math.exp(-t / 0.12)) * (1 + 0.12 * Math.exp(-t / 0.35) * Math.sin(2 * Math.PI * 16 * t))
      phase += 2 * Math.PI * f / SR
      let wave = 0
      for (let k = 1; k <= 10; k++) wave += Math.sin(k * phase) / k ** 1.2
      lp += 0.08 * ((r() * 2 - 1) - lp)
      const fry = 1 + 0.5 * Math.sin(2 * Math.PI * 38 * t)
      const env = Math.min(1, t / 0.008) * Math.exp(-t / 0.25)
      b[i] += env * (0.22 * wave * fry + 0.5 * lp * Math.exp(-t / 0.1))
    }
    return b
  },
  // Asleep: slow low chimes, one per breath.
  sleep: () => {
    const b = buffer(3.6)
    ;[NOTES.G6, NOTES.E6, NOTES.D6].forEach((f, i) => tink(b, i * 1.0, f, { amp: 0.14, decay: 0.9 }))
    return b
  },
}

function writeWav(file, samples) {
  const data = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * 2)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34)
  h.write('data', 36); h.writeUInt32LE(data.length, 40)
  fs.writeFileSync(file, Buffer.concat([h, data]))
}

fs.mkdirSync(OUT, { recursive: true })
for (const [name, make] of Object.entries(SOUNDS)) {
  const wet = cave(make())
  const peak = wet.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  if (peak === 0) throw new Error(`${name} rendered silence`)
  // Normalise peaks, not loudness: a footfall chime must stay quieter than a shatter.
  const target = name.startsWith('footfall') ? 0.45 : name === 'shatter' ? 0.95 : 0.7
  for (let i = 0; i < wet.length; i++) wet[i] *= target / peak
  const wav = path.join(OUT, `${name}.wav`), mp3 = path.join(OUT, `${name}.mp3`)
  writeWav(wav, wet)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '64k', mp3])
  fs.rmSync(wav)
  console.log(`${name.padEnd(8)} ${(wet.length / SR).toFixed(2)}s -> ${mp3}`)
}
