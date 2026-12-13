import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHumanPass, hasHumanPass, TURNSTILE_ACTION, verifyTurnstile } from '../lib/turnstile.ts'

const ENV = {
  TURNSTILE_SECRET: 'test-secret-key',
  TURNSTILE_HOSTNAMES: 'angrywords.io, www.angrywords.io',
}

function mockFetch(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status })) as typeof fetch
}

test('verifyTurnstile accepts valid token with matching action and approved hostname', async () => {
  const ok = await verifyTurnstile(
    'valid-token-123',
    '203.0.113.10',
    ENV,
    mockFetch(200, { success: true, action: TURNSTILE_ACTION, hostname: 'angrywords.io' }),
  )
  assert.equal(ok, true)
})

test('verifyTurnstile rejects bad action, unapproved hostname, missing/oversized tokens, and errors', async () => {
  assert.equal(await verifyTurnstile('', undefined, ENV, mockFetch(200, { success: true, action: TURNSTILE_ACTION, hostname: 'angrywords.io' })), false)
  assert.equal(await verifyTurnstile('x'.repeat(2049), undefined, ENV, mockFetch(200, { success: true, action: TURNSTILE_ACTION, hostname: 'angrywords.io' })), false)
  assert.equal(await verifyTurnstile('tok', undefined, { TURNSTILE_SECRET: 's', TURNSTILE_HOSTNAMES: '' }, mockFetch(200, { success: true, action: TURNSTILE_ACTION, hostname: 'angrywords.io' })), false)
  assert.equal(await verifyTurnstile('tok', undefined, ENV, mockFetch(200, { success: true, action: 'other', hostname: 'angrywords.io' })), false)
  assert.equal(await verifyTurnstile('tok', undefined, ENV, mockFetch(200, { success: true, action: TURNSTILE_ACTION, hostname: 'evil.example' })), false)
  assert.equal(await verifyTurnstile('tok', undefined, ENV, mockFetch(200, { success: false, action: TURNSTILE_ACTION, hostname: 'angrywords.io' })), false)
  assert.equal(await verifyTurnstile('tok', undefined, ENV, mockFetch(500, { success: true, action: TURNSTILE_ACTION, hostname: 'angrywords.io' })), false)
  const failing = (async () => { throw new Error('network down') }) as typeof fetch
  assert.equal(await verifyTurnstile('tok', undefined, ENV, failing), false)
})

test('signed human pass cookie validates within TTL and rejects expired or tampered tokens', () => {
  const now = 1_700_000_000_000
  const pass = createHumanPass(now)
  assert.equal(hasHumanPass(pass.value, now + 1000), true)
  assert.equal(hasHumanPass(pass.value, now + 11 * 60 * 1000), false)
  assert.equal(hasHumanPass(pass.value + 'x', now + 1000), false)
  assert.equal(hasHumanPass(undefined, now), false)
})
