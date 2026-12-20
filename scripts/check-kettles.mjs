// The kettles' wax and candles (src/v2/kettles.js): what each client works out from the one entry, and the pots' places.
import { Lasting } from '../src/v2/lasting.js'
import { Kettles, FIRST_S, AGAIN_S, hearthPot } from '../src/v2/kettles.js'
import { castleLayout } from '../src/v2/castles/layout.js'
import { castleSolids } from '../src/v2/castles/solids.js'

let bad = 0
const ok = (pass, what) => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${what}`); if (!pass) bad++ }

let now = 1e12
const a = new Lasting(() => now), b = new Lasting(() => now)
const ka = new Kettles(a), kb = new Kettles(b)
const pot = { id: 't3.7', x: 10, y: 250.6, z: -4, r: 0.094 }
ka.enter([pot]); kb.enter([pot])
const share = () => { a.flush((l) => { b.merge(l); return true }); b.flush((l) => { a.merge(l); return true }) }

ok(!ka.waxed(pot) && ka.afloat(pot) === null && ka.pickAt(10, 250.6, -4, 0.2) === null, 'a kettle no hive went into holds no wax and no candle')
ok(ka.under(10.2, 251, -4) === pot, 'a hive let go of over the pot falls in')
ok(ka.under(11, 251, -4) === null && ka.under(10, 250, -4) === null, 'one let go of a metre off, or under the pot, does not')
ka.melt(pot); share()
ok(kb.waxed(pot), 'the wax shows to the other player')
now += (FIRST_S - 0.1) * 1000
ok(ka.afloat(pot) === null && kb.afloat(pot) === null, 'no candle before the wax is ready')
now += 200
ok(ka.afloat(pot) !== null && ka.afloat(pot) === kb.afloat(pot), 'then one afloat, for the same time on both')
const hit = kb.pickAt(10, 250.65, -4, 0.2)
ok(hit !== null && hit.kettle === pot, 'the other player can reach it')
kb.lift(hit.kettle); share()
ok(ka.afloat(pot) === null && kb.afloat(pot) === null, 'taken by one, it is gone for both')
now += (AGAIN_S + 0.1) * 1000
ok(ka.afloat(pot) !== null && kb.afloat(pot) !== null, 'and another floats up after its wait')
const stamp = a.get('k:t3.7').stamp
ka.melt(pot)
ok(a.get('k:t3.7').stamp === stamp, 'a second hive does not sink the candle afloat')
now += 3600e3
const c = new Lasting(() => now), kc = new Kettles(c)
c.merge(JSON.parse(JSON.stringify(a.save())))
ok(kc.waxed(pot) && kc.afloat(pot) !== null, 'the wax and its candle come back from a save')

const at = hearthPot({ hearth: { axis: 'z', x: -3, z: 1, ix: 1, iz: 0 } })
ok(Math.abs(at.x + 2.6) < 1e-9 && Math.abs(at.z - 1.05) < 1e-9, 'the hearth pot hangs 0.4 m out from its wall')

for (const seed of [1, 7, 258641]) {
  const pots = castleSolids(castleLayout(seed)).portals.cauldrons
  ok(pots.length > 0 && pots.every((c) => [c.x, c.y, c.z].every(Number.isFinite)), `castle ${seed} has ${pots.length} cauldrons to melt wax in`)
}

console.log(bad ? `${bad} FAILED` : 'kettles: ok')
process.exit(bad ? 1 : 0)
