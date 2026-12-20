// Another island, generated here while the page stays live: { seed } in, the progress lines, then what generate() returns.
import { generate } from './generate.js'

onmessage = ({ data }) => {
  const { heights, sea, plan } = generate({ seed: data.seed, log: (line) => postMessage({ line }) })
  postMessage({ island: { heights, sea, plan } }, [...new Set([...Object.values(heights), sea].map((a) => a.buffer))])
}
