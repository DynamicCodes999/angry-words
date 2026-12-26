import assert from 'node:assert/strict'
import test from 'node:test'
import { normPortrait } from '../lib/normActs.ts'
import type { Personality } from '../lib/personality.ts'

const angry = { says: 'who snitched?!', look: 'mad' } as const
const voices: Personality[] = ['classic', 'unhinged', 'passive', 'nice', 'confident', 'sleepy']

test('every voice can reach the original steam, fire and meltdown faces before results', () => {
  for (const voice of voices) {
    const faces = [0, 1, 2, 3, 4, 5, 6].map(rage => normPortrait(rage, angry, voice))
    assert.ok(faces.every(face => face.look === 'mad' && face.rage <= 6))
    assert.ok(faces[0].rage < 2)
    assert.ok(faces[1].rage >= 2)
    assert.ok(faces[2].rage >= 3)
    assert.ok(faces[3].rage >= 4)
    assert.ok(faces[4].rage >= 5)
    assert.equal(faces[5].rage, 6)
    assert.equal(faces[6].rage, 6)
  }
})

test('panic and outbursts erupt without changing the next expression', () => {
  assert.equal(normPortrait(2, { ...angry, panic: true }, 'confident').rage, 5)
  assert.equal(normPortrait(5, { ...angry, panic: true }, 'confident').rage, 6)
  assert.equal(normPortrait(0, { ...angry, outburst: true }, 'sleepy').rage, 5)
  for (const voice of voices) {
    assert.equal(normPortrait(5, { ...angry, outburst: true }, voice).rage, 6)
    for (const look of ['smug', 'laughing', 'happy'] as const) {
      assert.deepEqual(normPortrait(5, { ...angry, look }, voice), { rage: 6, look })
    }
    assert.equal(normPortrait(0, { ...angry, look: 'happy' }, voice).rage, 0)
  }
})
