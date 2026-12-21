// ElevenLabs v4 through OpenRouter. Every call spends credit.
import { readFileSync } from 'node:fs'

const MODEL = 'elevenlabs/eleven-v4'

/** The OpenRouter key from .env. */
export function key() {
  const m = /^OPENROUTER_API_KEY=(.*)$/m.exec(readFileSync(new URL('../../.env', import.meta.url), 'utf8'))
  if (m === null || m[1].trim() === '') throw new Error('eleven-v4: OPENROUTER_API_KEY is not in .env')
  return m[1].trim().replace(/^['"]|['"]$/g, '')
}

/** `input` said by `voice` (OpenRouter's fixed list; no library or designed voices), as MP3 bytes. */
export async function speak(auth, voice, input) {
  const r = await fetch('https://openrouter.ai/api/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, input, voice, response_format: 'mp3' }),
  })
  if (!r.ok) throw new Error(`eleven-v4: ${voice} "${input}": HTTP ${r.status} ${(await r.text()).slice(0, 400)}`)
  return Buffer.from(await r.arrayBuffer())
}
