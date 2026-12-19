import assert from 'node:assert/strict'
import { test } from 'node:test'

test('Redis claims one anonymous result, expires aggregates and only asks for words from that board', async t => {
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.invalid'
  process.env.UPSTASH_REDIS_REST_TOKEN = 'placeholder'
  const { countFinish, comparisonOn } = await import('../lib/leaderboard.ts')
  const commands: (string | number)[][] = []
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    const [command] = JSON.parse(String(init.body))
    commands.push(command)
    const result = command[0] === 'HMGET' ? ['46', '21', '2', '10', null, '32'] : 1
    return Response.json([{ result }])
  })

  const day = '2026-12-19'
  const result = { words: ['anger', 'brawl', 'wrath'], perfect: true }
  await countFinish(day, '192.0.2.4', 2, result)
  assert.equal(commands.length, 1)
  const write = commands[0]
  assert.equal(write[0], 'EVAL')
  assert.equal(write[2], 3)
  assert.match(String(write[3]), /^player:2026-12-19:\d+$/)
  assert.ok(!JSON.stringify(write).includes('192.0.2.4'))
  assert.deepEqual(write.slice(4), ['finishes:' + day, 'comparisons:' + day,
    2 * 86400, 30 * 86400, 2, Date.parse('2026-12-21') / 1000,
    'games', 'w:anger', 'w:brawl', 'w:wrath', 'bluffs', 'perfect'])
  assert.deepEqual(await comparisonOn(day, result), {
    games: 46, words: { anger: 10, brawl: 0, wrath: 32 }, bluffs: { games: 21, perfect: 2, mine: true },
  })
  assert.deepEqual(commands[1], ['HMGET', 'comparisons:' + day, 'games', 'bluffs', 'perfect', 'w:anger', 'w:brawl', 'w:wrath'])
})
