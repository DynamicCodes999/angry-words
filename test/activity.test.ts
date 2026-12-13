import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { activePlayers, activitySummary, endPresence, recordParty, recordSolo, touchSeat } from '../lib/activity.ts'
import { dealDaily, toView } from '../lib/game.ts'
import { countFinish } from '../lib/leaderboard.ts'
import { act, lookAt } from '../lib/party.ts'
import { roomMove, roomWatcher } from '../lib/roomSeat.ts'

const start = Date.parse('2026-12-11T12:21:00Z')
const end = start + 48 * 3_600_000

test('rolling totals count the last accepted row, aggregate modes and find an exact word even outside the top 25', async () => {
  const daily = { ...dealDaily('2026-12-11'), answer: 'wrath' }
  await recordSolo(toView(daily), start)
  await recordSolo(toView({ ...daily, guesses: ['brawl'] }), start)
  await recordSolo(toView({ ...daily, guesses: ['brawl', 'wrath'] }), start + 60_000)
  const practice = { ...daily, daily: false, guesses: ['apple', 'crane', 'pizza', 'globe', 'grape', 'house'] }
  for (let i = 1; i <= 6; i++) {
    await recordSolo(toView({ ...practice, guesses: practice.guesses.slice(0, i) }), start + 75_000)
  }
  await recordParty({ type: 'start' }, start + 85_000)
  await recordParty({ type: 'guess', word: 'wrath', solved: true }, start + 90_000)
  await recordParty({ type: 'guess', word: 'apple', solved: false }, start + 90_000)
  await countFinish('2026-12-13', 'test-network', 2)
  await countFinish('2026-12-13', 'test-network', 3)
  const summary = await activitySummary(undefined, end - 1)
  assert.deepEqual(summary.daily, { started: 1, guesses: 2, won: 1, lost: 0 })
  assert.deepEqual(summary.practice, { started: 1, guesses: 6, won: 0, lost: 1 })
  assert.deepEqual(summary.party, { started: 1, guesses: 2, solves: 1 })
  assert.equal(summary.dailyFinishersToday, 1)
  assert.deepEqual(summary.words.slice(0, 2), [{ word: 'apple', count: 2 }, { word: 'wrath', count: 2 }])
  assert.deepEqual((await activitySummary(' BRAWL ', end)).words, [{ word: 'brawl', count: 0 }])
  assert.deepEqual((await activitySummary('wrath', end)).words, [{ word: 'wrath', count: 2 }])
  assert.deepEqual((await activitySummary('', end + 60_000)).words, [])
  await assert.rejects(activitySummary('daily.started', end), /five-letter/)
  for (const word of ['apple','abuse','arise','audit','avoid','board','brawl','brews','clasp','crane','crime','daily','darts',
    'drink','ghost','globe','grape','happy','house','lobby','pizza','quiet','round','table','world','wrath','zebra']) {
    await recordParty({ type: 'guess', word, solved: false }, end + 60_000)
  }
  const ranking = (await activitySummary('', end + 60_000)).words
  assert.equal(ranking.length, 25)
  assert.ok(!ranking.some(row => row.word === 'zebra'))
  assert.deepEqual((await activitySummary('ZeBrA', end + 60_000)).words, [{ word: 'zebra', count: 1 }])
})

test('only a successful room start and accepted guesses generate activity', async () => {
  const { seat: host } = await act({ type: 'create', name: 'Host' })
  assert.ok(host)
  const { code } = host
  const { seat: guest } = await act({ type: 'join', code, name: 'Guest' })
  assert.ok(guest)
  const begin = { type: 'start', code, token: host.token } as const
  assert.equal((await act({ ...begin, token: guest.token })).activity, undefined)
  const starts = await Promise.all([act(begin), act(begin)])
  assert.equal(starts.filter(r => r.activity?.type === 'start').length, 1)
  const token = (starts[0].view.holder === host.id ? host : guest).token
  assert.equal((await act({ type: 'draft', code, token, letters: 'app' })).activity, undefined)
  await assert.rejects(act({ type: 'guess', code, token, word: 'xqzvk' }))
  const accepted = await act({ type: 'guess', code, token, word: 'apple' })
  assert.deepEqual(accepted.activity, { type: 'guess', word: 'apple', solved: false })
  await assert.rejects(act({ type: 'guess', code, token, word: 'apple' }))
})

test('online counts require a matching seat, dedupe reconnects, include lobbies and expire after 60 seconds', async () => {
  const cookies: { name: string; value: string }[] = []
  const jar = {
    get: (name: string) => cookies.find(c => c.name === name),
    set: (name: string, value: string) => cookies.push({ name, value }),
  }
  const host = (await roomMove({ type: 'create', name: 'Andy' }, jar))?.seat
  assert.ok(host)
  const { code } = host
  const guest = (await roomMove({ type: 'join', code, name: 'Rae' }, jar))?.seat
  assert.ok(guest)
  const see = (id: string, jar = cookies) => lookAt(code, Date.now(), roomWatcher(id, jar))
  assert.equal((await see(host.id, []))?.online, undefined)
  assert.equal((await see(host.id, cookies.slice(1)))?.online, undefined)
  assert.equal((await see(guest.id, [{ name: 'different', value: cookies[1].value }]))?.online, undefined)
  const first = await see(host.id)
  assert.ok(first?.online)
  assert.ok(!JSON.stringify(first.view).includes(first.online))
  assert.ok(!cookies.some(c => c.value === first.online))
  assert.equal(await activePlayers(start), 0)
  await touchSeat(first.online, start)
  await touchSeat(first.online, start + 20_000)
  assert.equal(await activePlayers(start + 20_000), 1)
  await roomMove({ type: 'start', code, token: host.token }, jar)
  const second = await see(guest.id)
  assert.ok(second?.online)
  await touchSeat(second.online, start + 30_000)
  assert.equal(await activePlayers(start + 79_999), 2)
  await roomMove({ type: 'leave', code, token: guest.token }, jar)
  assert.equal((await see(guest.id))?.online, undefined)
  assert.equal((await see(host.id))?.online, undefined)
  await endPresence(second.online)
  assert.equal(await activePlayers(start + 79_999), 1)
  assert.equal(await activePlayers(start + 80_000), 0)
})
