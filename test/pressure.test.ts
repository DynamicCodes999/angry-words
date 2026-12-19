import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preset } from '../lib/outfit.ts'
import { arenaIntensity, isShowdown } from '../lib/pressure.ts'
import type { PartyPlayer } from '../lib/types.ts'

const player = (id: string, passes = 0): PartyPlayer => ({
  id, passes, name: id, out: false, left: false, lives: 1, points: 0, solves: 0, outfit: preset(0),
})
const match = { status: 'playing' as const, round: 1, players: [player('a'), player('b')], ended: null }

test('a two-player showdown starts after two passes, on the last life of both finalists', () => {
  const a = player('a', 1), b = player('b', 1)
  assert.equal(isShowdown({ ...match, players: [a, player('b')] }), false)
  assert.equal(isShowdown({ ...match, players: [a, b] }), true)
  assert.equal(isShowdown({ ...match, players: [a, { ...b, lives: 2 }] }), false)
})

test('a larger room goes straight to a showdown after the elimination break, never during it', () => {
  const c = player('c')
  const room = { ...match, players: [...match.players, c] }
  assert.equal(isShowdown(room), false)
  c.out = true
  assert.equal(isShowdown({ ...room, ended: { how: 'boom', who: c.id, answer: 'wrath' } }), false)
  assert.equal(isShowdown(room), true)
  assert.equal(isShowdown({ ...room, status: 'over' }), false)
  c.out = false
  c.left = true
  assert.equal(isShowdown(room), true)
})

test('arena pressure rises with play, persists across words, caps and resets for a rematch', () => {
  const room = { ...match, players: [...match.players, player('c')] }
  assert.equal(arenaIntensity(room), 0)
  room.players[2].passes = 4
  const rally = arenaIntensity(room)
  assert.ok(rally > 0)
  const next = { ...room, round: 2 }
  assert.ok(arenaIntensity(next) > rally)
  room.players[2].out = true
  assert.ok(arenaIntensity(room) >= 0.8)
  assert.equal(arenaIntensity({ ...room, round: 100 }), 1)
  assert.equal(arenaIntensity({ ...room, status: 'lobby' }), 0)
})

test('finalist detection ignores seating order and works across all table sizes', () => {
  for (let size = 2; size <= 8; size++) {
    for (let a = 0; a < size; a++) for (let b = a + 1; b < size; b++) {
      const players = Array.from({ length: size }, (_, i) => ({
        ...player(String(i), 1), out: i !== a && i !== b,
      }))
      const room = { ...match, players }
      assert.equal(isShowdown(room), true)
      assert.ok(arenaIntensity(room) >= 0.8 && arenaIntensity(room) <= 1)
      players[a].out = true
      assert.equal(isShowdown(room), false)
    }
  }
})
