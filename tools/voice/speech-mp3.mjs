// How spoken lines are encoded for the game, shared by pack.mjs and gossip.mjs.

// ElevenLabs' voices sound thin and sibilant in the headset: the lows lifted, the top eased. An ffmpeg filter chain.
export const WARM = 'highshelf=f=5000:g=-4:width_type=q:w=0.7,lowshelf=f=220:g=2.5:width_type=q:w=0.7'
// Under this, LAME cuts speech off at about 11 kHz and its sibilants turn to hiss.
export const KBPS = 96

/** ffmpeg's output arguments for one self-contained MP3 stream at `kbps`, sent to stdout. */
export const toMp3 = (kbps) => ['-ac', '1', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, '-id3v2_version', '0', '-write_id3v1', '0', '-f', 'mp3', '-']
