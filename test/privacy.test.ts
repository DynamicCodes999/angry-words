import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceGoals, persistCurrentGoals, readGoalProgress, resetGoalProgress } from '../lib/challenges.ts'
import { clearShopMemory, creditRage, readShop, writeShop } from '../lib/shop.ts'
import { allowed, decisionsFrom, LIFETIME, PREFERENCES, syncChoices } from '../lib/privacy.ts'

const now = Date.UTC(2026, 11, 12)
const off = { stats: false, player: false, analytics: false, ads: false }

test('analytics needs a separate opt-in and stays off after a privacy signal', () => {
  const storage = browser()
  const other = syncChoices(storage, 'available', { ads: true, stats: true }, now)
  assert.equal(allowed(other, 'available').analytics, false)
  const agreed = syncChoices(storage, 'off', { analytics: true }, now + 1)
  assert.equal(allowed(agreed, 'off').analytics, true)
  assert.equal(allowed(agreed, 'signal').analytics, false)
  syncChoices(storage, 'signal', {}, now + 2)
  assert.equal(allowed(syncChoices(storage, 'available', {}, now + 3), 'available').analytics, false)
})
function browser() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

test('no saved choice by default and no consent inferred from malformed, future or expired data', () => {
  const store = browser()
  assert.deepEqual(syncChoices(store, 'available', {}, now), {})
  assert.equal(store.getItem(PREFERENCES), null)
  for (const raw of [null, 'invalid', '{}', '{"ads":true}', '{"ads":{"allowed":"true","at":1}}',
    JSON.stringify({ ads: { allowed: true, at: now + 1 } }),
    JSON.stringify({ ads: { allowed: true, at: now - LIFETIME } }),
  ]) assert.deepEqual(allowed(decisionsFrom(raw, now), 'available'), off)
})

test('ads require their own opt-in and another tab sees withdrawal without losing other choices', () => {
  const storage = browser()
  const other = { stats: true, player: true, analytics: true }
  const read = (at: number) => allowed(syncChoices(storage, 'available', {}, at), 'available')
  syncChoices(storage, 'available', other, now)
  assert.deepEqual(read(now), { ...other, ads: false })
  syncChoices(storage, 'available', { ads: true }, now + 1)
  assert.deepEqual(read(now + 2), { ...other, ads: true })
  syncChoices(storage, 'available', { ads: false }, now + 3)
  assert.deepEqual(read(now + 4), { ...other, ads: false })
})

test('a later player save does not extend ad consent or a refusal', () => {
  for (const ads of [true, false]) {
    const store = browser()
    syncChoices(store, 'available', { ads }, now)
    const next = syncChoices(store, 'available', { player: true }, now + 100)
    assert.equal(next.ads?.at, now)
    assert.equal(next.ads?.allowed, ads)
    const expired = syncChoices(store, 'available', {}, now + LIFETIME)
    assert.equal(expired.ads, undefined)
    assert.ok(expired.player?.allowed)
    assert.equal(JSON.parse(store.getItem(PREFERENCES)!).ads, undefined)
  }
})

test('a signal or loss of eligibility withdraws old grants and blocks new ones', () => {
  for (const state of ['off', 'region', 'signal'] as const) {
    const store = browser()
    const previous = syncChoices(store, 'available', { stats: true, ads: true }, now)
    assert.equal(allowed(previous, state).ads, false)
    syncChoices(store, state, { ads: true }, now + 1)
    assert.deepEqual(allowed(syncChoices(store, 'available', {}, now + 2), 'available'), { ...off, stats: true })
    assert.deepEqual(syncChoices(browser(), state, { ads: true }, now), {})
  }
})

test('revoking a save removes only its copies and keeps the room and other choices', () => {
  const store = browser()
  syncChoices(store, 'available', { player: true, stats: true, ads: false }, now)
  const keys = ['hot-head-name', 'hot-head-outfit', 'angry-words', 'unrelated']
  for (const key of keys) store.setItem(key, 'saved')
  const next = syncChoices(store, 'available', { player: false }, now + 1)
  assert.deepEqual(keys.map(store.getItem), [null, null, 'saved', 'saved'])
  assert.equal(next.stats?.allowed, true)
  assert.equal(next.ads?.allowed, false)
  syncChoices(store, 'available', { stats: false }, now + 2)
  assert.deepEqual(keys.map(store.getItem), [null, null, null, 'saved'])
})

test('full storage cannot silently reinstate an ad grant after withdrawal', () => {
  const store = browser()
  syncChoices(store, 'available', { ads: true }, now)
  const full = { ...store, setItem: () => { throw new Error('quota') } }
  assert.throws(() => syncChoices(full, 'available', { ads: false }, now), /quota/)
  assert.deepEqual(allowed(syncChoices(store, 'available', {}, now + 1), 'available'), off)
})

test('disabling saved stats clears saved goals without affecting the player profile', () => {
  const storage = browser()
  syncChoices(storage, 'off', { stats: true, player: true }, now)
  storage.setItem('angry-goals', 'goals')
  storage.setItem('angry-shop', 'wallet')
  storage.setItem('hot-head-name', 'Jo')
  syncChoices(storage, 'off', { stats: false }, now + 1)
  assert.equal(storage.getItem('angry-goals'), null)
  assert.equal(storage.getItem('hot-head-name'), 'Jo')
  assert.equal(storage.getItem('angry-shop'), 'wallet')
  syncChoices(storage, 'off', { player: false }, now + 2)
  assert.equal(storage.getItem('angry-shop'), null)
})

test('guest goals and Heat persist on opt-in, react to another tab and stay cleared after withdrawal', t => {
  const day = '2026-12-18'
  const local = browser()
  const session = browser()
  for (const [name, value] of Object.entries({ window: {}, localStorage: local, sessionStorage: session })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  const [first] = readGoalProgress(day, false).active
  advanceGoals(day, [first], false, day)
  creditRage('qa', 175, false)
  assert.equal(local.getItem('angry-goals'), null)
  assert.equal(local.getItem('angry-shop'), null)
  syncChoices(local, 'off', { stats: true }, Date.now())
  persistCurrentGoals()
  writeShop(readShop(true), true)
  assert.equal(JSON.parse(local.getItem('angry-shop')!).rage, 175)
  const saved = JSON.parse(local.getItem('angry-goals')!)
  assert.equal(saved.doneCount, 1)
  local.setItem('angry-goals', JSON.stringify({ ...saved, doneCount: 7 }))
  const updated = readGoalProgress(day, true)
  assert.equal(updated.doneCount, 7)
  assert.equal(readGoalProgress(day, true), updated)

  syncChoices(local, 'off', { stats: false }, Date.now())
  clearShopMemory()
  resetGoalProgress()
  assert.equal(readShop(false).rage, 0)
  assert.equal(readGoalProgress(day, false).doneCount, 0)
  // A late callback from a previous render still has its old persistence flag.
  creditRage('late', 50, true)
  advanceGoals(day, [first], true, day)
  assert.equal(local.getItem('angry-goals'), null)
  assert.equal(local.getItem('angry-shop'), null)
  clearShopMemory()
  resetGoalProgress()
})
