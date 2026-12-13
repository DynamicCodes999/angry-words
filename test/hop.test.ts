import test from 'node:test'
import assert from 'node:assert/strict'
import { hop } from '../components/hop.ts'

test('even the largest pass finishes on the floor and short hops stay in proportion', () => {
  for (const height of [10, 45, 62, 84]) {
    const duration = Math.sqrt(8 * height / 2600)
    assert.ok(hop(0.045, height).squash < 1)
    assert.equal(hop(0.045, height).lift, 0)
    assert.ok(Math.abs(hop(0.09 + duration / 2, height).lift - height) < 1e-6)
    assert.ok(hop(0.14 + duration, height).squash < 1)
    let last = 0
    for (let ms = 0; ms <= 900; ms += 5) {
      const { progress, lift, tuck, squash } = hop(ms / 1000, height)
      assert.ok(progress >= last && progress <= 1)
      assert.ok(lift >= 0 && lift <= height)
      assert.ok(tuck >= 0 && tuck <= 1)
      assert.ok(squash > 0.83 && squash < 1.1)
      last = progress
    }
    assert.deepEqual(hop(1, height), hop(0, 0))
  }
})
