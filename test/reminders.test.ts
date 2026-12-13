import '../scripts/in-memory.ts'
import { createECDH } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const origin = 'https://game.invalid'
const fid = (i: number) => 'c' + String(i).padStart(21, '0')
process.env.ANGRY_WORDS_DATABASE_URL = 'postgresql://test:example@ep-test.invalid/test'
process.env.FIREBASE_PROJECT_ID = ''
const { authorizedCron, reminderChoice, remindersReady, sendReminders, vapidPublicKey } = await import('../lib/reminders.ts')
const { privateApi } = await import('../lib/accountAccess.ts')

test('only a GET with the configured bearer secret can trigger a daily dispatch', () => {
  const secret = 'a'.repeat(32)
  const request = (authorization: string, method = 'GET') => new Request(origin, { headers: { authorization }, method })
  process.env.CRON_SECRET = ''
  assert.equal(authorizedCron(request('Bearer undefined')), false)
  process.env.CRON_SECRET = 'short'
  assert.equal(authorizedCron(request('Bearer short')), false)
  process.env.CRON_SECRET = secret
  assert.equal(authorizedCron(request(secret)), false)
  assert.equal(authorizedCron(request('Bearer ' + 'b'.repeat(32))), false)
  assert.equal(authorizedCron(request('Bearer ' + secret, 'HEAD')), false)
  assert.equal(authorizedCron(request('Bearer ' + secret)), true)
})

test('reminder registration rejects wrong origins, guests and malformed device IDs', async () => {
  const post = (from: string) => privateApi(new Request(origin, {
    method: 'POST', headers: { host: 'game.invalid', origin: from },
  }), 'account', async () => assert.fail('should not reach a write'))
  assert.equal((await post('https://elsewhere.invalid')).status, 403)
  assert.equal((await post(origin)).status, 401)
  for (const id of ['', 'x'.repeat(22), fid(1) + ':legacy', fid(1).slice(1)]) {
    await assert.rejects(reminderChoice('test', 'enable', id), /Invalid browser/)
  }
  await assert.rejects(reminderChoice('test', 'send', fid(1)), /Invalid reminder/)
  process.env.FIREBASE_VAPID_PUBLIC_KEY = 'B'.repeat(87)
  assert.equal(vapidPublicKey(), undefined)
  const valid = createECDH('prime256v1').generateKeys().toString('base64url')
  process.env.FIREBASE_VAPID_PUBLIC_KEY = valid
  assert.equal(vapidPublicKey(), valid)
  assert.equal(remindersReady(), false)
  await assert.rejects(reminderChoice('test', 'enable', fid(1)), /unavailable/)
})

test('daily reminders batch FIDs, keep payload generic and retire only permanent errors', async t => {
  const day = '2026-12-12'
  let batches = 0
  const retired: string[] = []
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    const { query, params } = JSON.parse(String(init.body))
    if (query.includes('registration_id = ANY')) retired.push(params[0])
    if (!query.includes('WITH batch')) return Response.json({ fields: [], rows: [] })
    const from = batches++ * 500
    return Response.json({
      fields: [{ name: 'fid', dataTypeID: 25 }, { name: 'registration_id', dataTypeID: 25 }],
      rows: Array.from({ length: from ? 1 : 500 }, (_, i) => [fid(i + from), 'reg-' + (i + from)]),
    })
  })
  const seen: string[] = []
  const result = await sendReminders(async message => {
    assert.deepEqual(Object.keys(message).sort(), ['data', 'fids', 'webpush'])
    assert.deepEqual(message.data, { kind: 'daily', day })
    assert.deepEqual(message.webpush, { headers: { TTL: '21600' } })
    assert.ok(message.fids.length <= 500)
    seen.push(...message.fids)
    return { responses: message.fids.map(id => {
      const code = id === fid(3) ? 'messaging/installation-id-not-registered'
        : id === fid(500) ? 'messaging/server-unavailable' : null
      return code ? { success: false, error: { code } } : { success: true }
    }) }
  }, day)
  assert.deepEqual(result, { sent: 499, failed: 2 })
  assert.equal(new Set(seen).size, 501)
  assert.equal(retired.length, 1)
  assert.match(retired[0], /reg-3/)
  assert.doesNotMatch(retired[0], /reg-500/)
})
