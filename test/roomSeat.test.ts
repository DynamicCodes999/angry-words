import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { roomMove } from '../lib/roomSeat.ts'

function browser() {
  const saved = new Map<string, { value: string }>()
  return {
    saved,
    get: (name: string) => saved.get(name),
    set(name: string, value: string, flags: { httpOnly: boolean; path: string; maxAge: number; sameSite: string }) {
      assert.ok(flags.httpOnly)
      assert.equal(flags.path, '/api/party')
      assert.equal(flags.sameSite, 'strict')
      if (!flags.maxAge) return saved.delete(name)
      assert.equal(flags.maxAge, 7200)
      saved.set(name, { value })
    },
  }
}

test('a copied tab handle without its matching cookie cannot use a room seat', async () => {
  const jar = browser()
  const created = await roomMove({ type: 'create', name: 'Host' }, jar)
  assert.ok(created?.seat)
  const { code, token } = created.seat
  assert.match(token, /^[a-f0-9]{32}$/)
  const privateKey = [...jar.saved.values()][0].value
  assert.ok(!JSON.stringify(created).includes(privateKey))
  const leave = { type: 'leave' as const, code, token }
  assert.equal(await roomMove(leave, browser()), null)
  assert.equal(await roomMove({ ...leave, token: privateKey }, jar), null)
  assert.ok(await roomMove(leave, jar))
  assert.equal(jar.saved.size, 0)
  assert.equal(await roomMove(leave, jar), null)
})

test('two tabs in the same browser can play independently and leave separately', async () => {
  const jar = browser()
  const host = await roomMove({ type: 'create', name: 'Host' }, jar)
  assert.ok(host?.seat)
  const { code, token } = host.seat
  const guest = await roomMove({ type: 'join', code, name: 'Guest' }, jar)
  assert.ok(guest?.seat)
  assert.notEqual(guest.seat.token, token)
  assert.equal(jar.saved.size, 2)
  const started = await roomMove({ type: 'start', code, token }, jar)
  assert.equal(started?.view.status, 'playing')
  const left = await roomMove({ type: 'leave', code, token: guest.seat.token }, jar)
  assert.equal(left?.view.status, 'over')
  assert.equal(left.view.winner, host.seat.id)
  assert.equal(jar.saved.size, 1)
  assert.ok(await roomMove({ type: 'again', code, token }, jar))
})
