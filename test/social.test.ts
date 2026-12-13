import '../scripts/in-memory.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { profileKey } from '../lib/db.ts'
import { addDays } from '../lib/days.ts'
import { dealDaily, toView } from '../lib/game.ts'
import { acceptInvite, accountHistory, accountOverview, accountStats, createInvite, friendBoard, registerAccount, removeFriend, rename, saveFinish, SocialError } from '../lib/social.ts'

const day = '2026-12-12'
const won = (date = day) => toView({ ...dealDaily(date), answer: 'wrath', guesses: ['wrath'] })
const lost = toView({ ...dealDaily(day), answer: 'wrath', guesses: ['brawl','punch','anger','fight','irate','shout'] })

test('registration is idempotent, updates are moderated, and accounts keep only first signed-in Daily finishes', async () => {
  const a = randomUUID()
  const { total } = await accountOverview(0)
  await registerAccount(a)
  await rename(a, ' Alex ')
  await registerAccount(a)
  assert.equal((await accountOverview(0)).total, total + 1)
  await assert.rejects(rename(a, 's.h.i.t'), SocialError)
  await saveFinish(a, { ...won(), daily: false })
  await saveFinish(a, toView(dealDaily(day)))
  assert.equal((await accountStats(a, day)).played, 0)
  await saveFinish(a, won('2026-12-10'))
  await saveFinish(a, won('2026-12-11'))
  const profile = await accountStats(a, day)
  assert.equal(profile.name, 'Alex')
  assert.equal(profile.streak, 2)
  assert.equal((await accountStats(a, '2026-12-13')).streak, 0)
  await saveFinish(a, lost)
  await saveFinish(a, won())
  const { recent, played, streak, best } = await accountStats(a, day)
  assert.deepEqual([played, streak, best], [3, 0, 2])
  assert.equal(recent[0].won, false)
  assert.doesNotMatch(JSON.stringify(recent), /wrath|brawl|anger|answer|email/)
})

test('single-use friend codes expire, cannot be self-redeemed and cannot connect two recipients in a race', async () => {
  const [a,b,c] = [randomUUID(), randomUUID(), randomUUID()]
  await Promise.all([a,b,c].map(registerAccount))
  const old = await createInvite(a, 0)
  assert.equal(await createInvite(a, 10), old)
  await assert.rejects(acceptInvite(a, old, 10), /own code/)
  await assert.rejects(acceptInvite(b, old, 86_400_000), /expired/)
  const code = await createInvite(a)
  const attempts = await Promise.allSettled([acceptInvite(b, code), acceptInvite(c, code)])
  assert.equal(attempts.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal((await friendBoard(a)).players.length, 2)
})

test('scores stay server-side until both friends finish, and removal disconnects both players', async () => {
  const a = randomUUID(), b = randomUUID()
  await Promise.all([a,b].map(registerAccount))
  await acceptInvite(b, await createInvite(a))
  await saveFinish(a, won())
  const waiting = await friendBoard(b, day)
  assert.equal(waiting.unlocked, false)
  assert.ok(waiting.players.every(p => p.result === null))
  assert.ok(!JSON.stringify(waiting).includes(a))
  await saveFinish(b, lost)
  const scores = await friendBoard(b, day)
  assert.equal(scores.players[0].result?.won, true)
  assert.equal(scores.players[0].me, false)
  assert.equal(scores.players[1].result?.won, false)
  assert.equal((await friendBoard(b, '2026-12-13')).unlocked, false)
  await removeFriend(b, scores.players[0].key)
  assert.equal((await friendBoard(a, day)).players.length, 1)
  assert.equal((await friendBoard(b, day)).players.length, 1)
})

test('Firebase IDs are case sensitive and paginated Daily history never crosses profiles', async () => {
  const a = 'Google-Aa123', b = 'Google-aa123'
  assert.notEqual(profileKey(a), profileKey(b))
  await Promise.all([a, b].map(registerAccount))
  for (let n = 0; n < 30; n++) await saveFinish(a, won(addDays(day, -n)))
  const stats = await accountStats(a, day)
  assert.deepEqual([stats.played, stats.best, stats.streak], [30, 30, 30])
  assert.equal((await accountHistory(b)).total, 0)
  const pages = await Promise.all([0, 1, 2, 3].map(page => accountHistory(a, page)))
  assert.deepEqual(pages.map(p => [p.page, p.total, p.recent.length]), [[0,30,14], [1,30,14], [2,30,2], [3,30,0]])
  assert.deepEqual(stats.recent, pages[0].recent)
  assert.deepEqual(pages.flatMap(p => p.recent.map(r => r.day)), Array.from({ length: 30 }, (_, i) => addDays(day, -i)))
  await assert.rejects(accountHistory(a, -1), SocialError)
  await assert.rejects(accountHistory(a, 0.5), SocialError)
})

test('the 50-friend cap applies to both sides and a rejected invite remains usable', async () => {
  const owner = randomUUID()
  await registerAccount(owner)
  const others = Array.from({ length: 51 }, () => randomUUID())
  for (const uid of others) await registerAccount(uid)
  for (const uid of others.slice(0, 49)) await acceptInvite(owner, await createInvite(uid))
  const codes = await Promise.all(others.slice(49).map(uid => createInvite(uid)))
  const outcomes = await Promise.allSettled(codes.map(code => acceptInvite(owner, code)))
  assert.equal(outcomes.filter(r => r.status === 'fulfilled').length, 1)
  const last = codes[outcomes.findIndex(r => r.status === 'rejected')]
  await assert.rejects(acceptInvite(owner, last), /50 friends/)
  await assert.rejects(acceptInvite(others[0], await createInvite(owner)), /50 friends/)
  await removeFriend(owner, profileKey(others[0]))
  await acceptInvite(owner, last)
  assert.equal((await friendBoard(owner)).players.length, 51)
  assert.equal((await friendBoard(others[0])).players.length, 1)
  assert.equal((await accountOverview(1000)).recent.length, 0)
})
