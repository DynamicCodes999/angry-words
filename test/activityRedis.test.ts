import assert from 'node:assert/strict'
import test from 'node:test'

test('Redis windows split only the oldest hour, target exact searches, and degrade safely on an outage', async t => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'placeholder'
  const { activePlayers, activitySummary, recordParty, touchSeat } = await import('../lib/activity.ts')
  const calls: (string | number)[][] = []
  const fetch = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    const [command] = JSON.parse(String(init.body))
    calls.push(command)
    const result = command[0] === 'HMGET' ? [0, 1, 0, 0, 0, 0, 0]
      : command[0] === 'ZCOUNT' ? 3 : command[2] > 2 ? ['wrath', 5, 'party.guesses', 5] : 1
    return Response.json([{ result }])
  })
  const now = Date.parse('2026-12-14T00:06:12Z')
  const minute = Math.floor(now / 60_000)
  await recordParty({ type: 'guess', word: 'wrath', solved: true }, now)
  const write = calls[0]
  assert.equal(write[0], 'EVAL')
  assert.deepEqual(write.slice(2), [2, 'activity:m:' + minute, 'activity:h:' + Math.floor(minute / 60),
    (minute + 2880) * 60, (minute - 6 + 2880) * 60, 'wrath', 'party.guesses', 'party.solves'])
  const summary = await activitySummary('wrath', now)
  assert.equal(summary.active, 3)
  assert.equal(summary.dailyFinishersToday, 1)
  assert.deepEqual(summary.words, [{ word: 'wrath', count: 5 }])
  const read = calls[1]
  const size = Number(read[2])
  assert.equal(size, 48 + 53)
  assert.ok(read.includes('daily.started'))
  assert.equal(read.at(-1), 'wrath')
  const minutes = read.slice(3, 3 + size).flatMap(key => {
    const [, unit, index] = String(key).split(':')
    return unit === 'm' ? Number(index) : Array.from({ length: 60 }, (_, i) => Number(index) * 60 + i)
  }).filter(m => m <= minute)
  assert.deepEqual(minutes, Array.from({ length: 2880 }, (_, i) => minute - 2879 + i))
  fetch.mock.mockImplementation(async () => { throw new Error('offline') })
  assert.equal(await activePlayers(), null)
  await touchSeat('example')
  await recordParty({ type: 'start' })
  await assert.rejects(activitySummary(), /offline/)
})
