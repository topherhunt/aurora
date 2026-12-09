// describeReason names a non-Error rejection: a crash report that reads "undefined" cannot be traced.
import assert from 'node:assert/strict'
import { describeReason } from '../src/v2/log-ship.js'

globalThis.Event = class Event {
  constructor(type) { this.type = type }
}
class ErrorEvent extends Event {}

const cases = [
  [undefined, 'undefined'],
  [null, 'null'],
  ['quota', 'string quota'],
  [42, 'number 42'],
  [{ code: 7 }, 'Object {"code":7}'],
  [Object.assign(new Event('error'), { target: { constructor: { name: 'HTMLImageElement' }, src: 'world/clouds.png' } }), "Event 'error' on HTMLImageElement world/clouds.png"],
  [Object.assign(new ErrorEvent('error'), { message: 'boom', filename: 'worker.js', lineno: 3, colno: 9 }), `ErrorEvent 'error' "boom" at worker.js:3:9`],
]
for (const [reason, want] of cases) assert.equal(describeReason(reason), want)
const loop = {}
loop.self = loop
assert.equal(describeReason(loop), 'Object (unserializable)')
assert.ok(describeReason({ s: 'x'.repeat(1000) }).length < 220, 'a huge reason is cut')
console.log(`check-log-ship: PASS (${cases.length + 2} reasons described)`)
