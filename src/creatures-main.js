// Creature viewer (/creatures, dev server only): every model in public/creatures in a filterable grid;
// `#<id>` opens one with a cell per animation clip. The list comes from tools/viewer/creature-index.mjs.
import { Stage } from './creatures-stage.js'

const root = document.getElementById('viewer')
if (!root) throw new Error('creatures.html has no #viewer')
const filters = { q: '', kind: '', animated: false }

function h(tag, cls = '', text = '') {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

function fail(e) {
  console.error(e)
  root.replaceChildren(h('div', 'error qa-creatures-error', e instanceof Error ? (e.stack ?? e.message) : String(e)))
}

const stage = new Stage(fail)

function listView(entries) {
  const kinds = [...new Set(entries.map((e) => e.kind).filter((k) => k !== null))].sort()
  const search = h('input', 'field w-search qa-creatures-search')
  search.type = 'search'
  search.placeholder = 'Search creature'
  search.value = filters.q
  const kind = h('select', 'field qa-creatures-kind')
  for (const [v, label] of [['', 'All kinds'], ...kinds.map((k) => [k, k])]) kind.append(new Option(label, v, false, v === filters.kind))
  const animated = h('input', 'qa-creatures-animated')
  animated.type = 'checkbox'
  animated.checked = filters.animated
  const animatedLabel = h('label', 'check')
  animatedLabel.append(animated, 'Animated only')
  const count = h('span', 'muted ml-auto qa-creatures-count')
  const grid = h('div', 'grid grid-cards qa-creatures-grid')

  const draw = () => {
    stage.clear()
    const q = filters.q.trim().toLowerCase()
    const shown = entries.filter((e) => (!q || e.id.toLowerCase().includes(q)) && (!filters.kind || e.kind === filters.kind) && (!filters.animated || e.clips.length > 0))
    grid.replaceChildren(...shown.map(card))
    count.textContent = `${shown.length} of ${entries.length}`
  }
  search.addEventListener('input', () => { filters.q = search.value; draw() })
  kind.addEventListener('change', () => { filters.kind = kind.value; draw() })
  animated.addEventListener('change', () => { filters.animated = animated.checked; draw() })
  const bar = h('div', 'bar')
  bar.append(h('strong', '', 'Creatures'), search, kind, animatedLabel, count)
  root.replaceChildren(bar, grid)
  draw()
}

function card(e) {
  const a = h('a', 'cell qa-creatures-card')
  a.href = `#${e.id}`
  a.dataset.id = e.id
  const view = h('div', 'view')
  const clip = e.clips.includes('idle') ? 'idle' : (e.clips[0] ?? null)
  stage.add(view, { model: e.url, clip, orbit: false })
  if (e.puppet) view.append(h('span', 'tag tag-tr', 'baked puppet'))
  const caption = h('div', 'caption')
  caption.append(h('div', '', e.id), h('div', 'muted', `${e.kind ?? 'no kind'} · ${e.clips.length} clips`))
  a.append(view, caption)
  return a
}

function creatureView(e) {
  const crumbs = h('nav', 'qa-creatures-breadcrumb')
  const all = h('a', '', 'All creatures')
  all.href = '#'
  crumbs.append(all, ' › ', h('strong', '', e.id))
  const bar = h('div', 'bar')
  bar.append(crumbs, h('span', 'muted ml-auto', `${e.kind ?? 'no kind'} · ${e.clips.length} clips${e.puppet ? ' · baked puppet (clips live in -anim.bin, not shown)' : ''} · drag to turn, click a cell then scroll to zoom`))
  const grid = h('div', 'grid grid-clips qa-creatures-clips')
  root.replaceChildren(bar, grid)
  for (const clip of [...e.clips, null]) {
    const cell = h('div', 'cell qa-creatures-clip-cell')
    cell.dataset.clip = clip ?? ''
    const view = h('div', 'view view-wide')
    view.append(h('span', 'tag tag-bl qa-creatures-clip-label', clip ?? 'rest pose'))
    cell.append(view)
    grid.append(cell)
    stage.add(view, { model: e.url, clip, orbit: true })
  }
}

async function main() {
  const res = await fetch('/__creature-index')
  if (!res.ok) throw new Error(`/__creature-index: ${res.status} (the viewer runs on the dev server only)`)
  const entries = await res.json()
  const show = () => {
    stage.clear()
    window.scrollTo({ top: 0, behavior: 'instant' })
    const id = decodeURIComponent(location.hash.slice(1))
    if (!id) return listView(entries)
    const entry = entries.find((e) => e.id === id)
    if (!entry) throw new Error(`no model "${id}" in public/creatures`)
    creatureView(entry)
  }
  window.addEventListener('hashchange', () => { try { show() } catch (e) { fail(e) } })
  show()
}

main().catch(fail)
