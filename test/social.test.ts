import '../scripts/in-memory.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { dealDaily, toView } from '../lib/game.ts'
import { acceptInvite, accountOverview, accountStats, createInvite, friendBoard, registerAccount, removeFriend, rename, saveFinish, SocialError } from '../lib/social.ts'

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
