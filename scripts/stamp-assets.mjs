// Fingerprints every file the build serves under a fixed name (all of dist/ but assets/ and the pages) and writes the table into each page's <head>, ahead of its first script. The page then asks for `creatures/x.glb?v=<hash of its bytes>`, so code can never pair with a cached copy of an older file, and a file whose bytes did not change keeps its URL and its cached copy. Re-run after anything else writes into dist/ (deploy.sh does, after the card bake).
//
//   node scripts/stamp-assets.mjs

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const BLOCK = /<script id="asset-stamps">[\s\S]*?<\/script>\n/

/** Each stamped file's URL path, as the browser spells it, to the first 10 base64url characters of its bytes' SHA-256. */
export function stampTable(dist) {
  const table = {}
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name)
      const rel = relative(dist, path).split(sep).join('/')
      if (e.isDirectory()) { if (rel !== 'assets') walk(path) } else if (!rel.endsWith('.html')) {
        table[new URL(rel, 'http://h/').pathname] = createHash('sha256').update(readFileSync(path)).digest('base64url').slice(0, 10)
      }
    }
  }
  walk(dist)
  return table
}

/** Runs in the page, before anything fetches: `assetUrl` stamps a same-origin URL the table names, and fetch stamps whatever it is handed. A URL already carrying `v` is left alone. */
export function install(table) {
  const assetUrl = (url) => {
    const u = new URL(url, location.href)
    const v = u.origin === location.origin && !u.searchParams.has('v') && Object.hasOwn(table, u.pathname) ? table[u.pathname] : null
    if (v === null) return url
    u.searchParams.set('v', v)
    return u.href
  }
  const plain = window.fetch
  window.fetch = (input, init) => {
    if (!(input instanceof Request)) return plain(assetUrl(String(input)), init)
    const url = assetUrl(input.url)
    return plain(url === input.url ? input : new Request(url, input), init)
  }
  window.assetUrl = assetUrl
}

/** `html` with its stamp block, if any, replaced by one for `table`; null for a page with no script, which fetches nothing. */
export function stampPage(html, table) {
  const bare = html.replace(BLOCK, '')
  const at = bare.indexOf('<script')
  if (at < 0) return null
  const json = JSON.stringify(table).replaceAll('<', '\\u003c')
  return `${bare.slice(0, at)}<script id="asset-stamps">(${install})(${json})</script>\n${bare.slice(at)}`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = resolve(import.meta.dirname, '../dist')
  const table = stampTable(dist)
  let pages = 0
  for (const name of readdirSync(dist).filter((n) => n.endsWith('.html'))) {
    const path = join(dist, name)
    const stamped = stampPage(readFileSync(path, 'utf8'), table)
    if (stamped === null) continue
    writeFileSync(path, stamped)
    pages++
  }
  console.log(`stamp-assets: ${Object.keys(table).length} files stamped into ${pages} pages`)
}
