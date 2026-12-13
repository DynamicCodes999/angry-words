import test from 'node:test'
import assert from 'node:assert/strict'
import { stageScale } from '../lib/framing.ts'

test('the portrait lobby uses the empty seats to bring Norm and the player closer', () => {
  for (const [width, height] of [[302, 395], [357, 430], [366, 456], [412, 540], [640, 810]]) {
    const { scale, offsetX } = stageScale(width, height, 1, false)
    assert.ok(scale > 1.4 * width / 838)
    assert.ok(offsetX > 0)
  }
})

test('solo close-up leaves room for the wings, name tag, quip and lobby controls', () => {
  for (let width = 260; width <= 660; width += 5) {
    for (let height = width; height <= 1000; height += 5) {
      const { scale, spanY, offsetX } = stageScale(width, height, 1, false)
      const x = width / 2 + offsetX
      const y = height / 2 + (spanY / 2 - 331) * scale
      // Projected silhouette extremes across all eight styles and six rewards.
      assert.ok(x - 338 * scale > 0 && x + 117 * scale < width)
      assert.ok(x - 311 * scale >= 22) // “You” has a fixed CSS width.
      assert.ok(y + 359 * scale < height)
      assert.ok(y - 163 * scale >= 60)
    }
  }
})

test('a second player and their name stay inside the far edge on phones', () => {
  for (const [width, height] of [[302, 204], [357, 280], [366, 410], [412, 460]]) {
    for (const playing of [false, true]) {
      const { scale, spanY, offsetX } = stageScale(width, height, 2, playing)
      const x = width / 2 + offsetX
      const y = height / 2 + (spanY / 2 - 331) * scale
      // The far seat projects to +261. Its tag is at most 220 units wide.
      assert.ok(x + (261 + 110) * scale < width)
      assert.ok(x + 389 * scale < width)
      assert.ok(x - 311 * scale > 22)
      assert.ok(y - (playing ? 243 : 207) * scale > 0)
      assert.ok(y + 327 * scale < height)
    }
  }
})

test('short layouts, desktop, and multiplayer keep the wide camera for the outer seats', () => {
  for (const [width, height] of [[300, 180], [520, 320], [366, 470], [768, 990], [1366, 440]]) {
    for (const playing of [false, true]) {
      for (let count = 1; count <= 8; count++) {
        if (count === 1 && !playing && width <= 660 && height >= width) continue
        const spanY = count >= 4 ? 613 : playing ? 610 : 546
        const scale = Math.min(width / (count < 4 ? 838 : 972), height / spanY)
        assert.deepEqual(stageScale(width, height, count, playing), { scale, spanY, offsetX: 0 })
      }
    }
  }
})
