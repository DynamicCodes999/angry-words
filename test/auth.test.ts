import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { beforeEach, test, type TestContext } from 'node:test'
import { authReady, finishGoogle, getAccount, logout, startGoogle } from '../lib/auth.ts'

const origin = 'https://play.example.invalid'
const project = 'https://auth.example.invalid'
const id = 'ea358338-fca7-4b27-9c68-a1a01606e399'
const email = 'player@example.invalid'
const google = {
  id, email, email_confirmed_at: '2026-01-01T10:00:00Z', is_anonymous: false,
  app_metadata: { provider: 'google' },
  user_metadata: { admin: true, role: 'admin', full_name: 'Do not share' },
}

beforeEach(() => {
  Object.assign(process.env, {
    APP_ORIGIN: origin, SUPABASE_URL: project, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock', ADMIN_USER_IDS: '',
  })
})

const post = (path: string, from = origin) => new Request(origin + '/api/auth/' + path, { method: 'POST', headers: { origin: from } })
const callback = (params = 'code=test-code') => new Request(origin + '/api/auth/callback?' + params)

function browser() {
  const values = new Map<string, string>()
  const ages = new Map<string, number>()
  const jar: Parameters<typeof startGoogle>[1] = {
    getAll: () => [...values].map(([name, value]) => ({ name, value })),
    set(name, value, options) {
      assert.equal(options.httpOnly, true)
      assert.equal(options.sameSite, 'lax')
      assert.equal(options.secure, process.env.NODE_ENV === 'production')
      assert.equal(options.path, '/')
      if (options.maxAge === 0) {
        values.delete(name)
        ages.delete(name)
      } else {
        values.set(name, value)
        ages.set(name, options.maxAge)
      }
    },
  }
  return { jar, ages }
}

/** Use the real SSR SDK with a mock Auth service. Verify the PKCE proof at exchange. */
function provider(t: TestContext) {
  const state = {
    user: { ...google }, requests: [] as string[], challenge: '', validProof: false,
    revoked: false, access: 'mock-access', expiresIn: 3600,
  }
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    assert.equal(url.origin, project)
    assert.equal(init.cache, 'no-store')
    state.requests.push(url.pathname + url.search)
    if (url.pathname === '/auth/v1/token') {
      const body = await request.json()
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        assert.ok(body.refresh_token === 'mock-refresh')
        state.access = 'new-access'
        state.expiresIn = 3600
      } else {
        state.validProof = body.auth_code === 'test-code' &&
          createHash('sha256').update(body.code_verifier).digest('base64url') === state.challenge
        if (!state.validProof) return Response.json({ message: 'invalid code' }, { status: 400 })
      }
      return Response.json({
        access_token: state.access, refresh_token: 'mock-refresh', token_type: 'bearer', expires_in: state.expiresIn,
        provider_token: 'ignore-me', provider_refresh_token: 'ignore-me-too', user: google,
      })
    }
    if (url.pathname === '/auth/v1/user' && !state.revoked && request.headers.get('authorization') === 'Bearer ' + state.access) {
      return Response.json(state.user)
    }
    if (url.pathname === '/auth/v1/logout') return new Response(null, { status: 204 })
    return Response.json({ message: 'not authorized' }, { status: 401 })
  })
  return state
}

async function start(state: ReturnType<typeof provider>, next = '') {
  const { jar, ages } = browser()
  const response = await startGoogle(post('google' + next), jar)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control')!, /no-store/)
  const reply = await response.json()
  assert.deepEqual(Object.keys(reply), ['url'])
  const url = new URL(reply.url)
  assert.equal(url.origin, project)
  assert.equal(url.pathname, '/auth/v1/authorize')
  assert.equal(url.searchParams.get('redirect_to'), origin + '/api/auth/callback')
  assert.equal(url.searchParams.get('provider'), 'google')
  assert.equal(url.searchParams.get('code_challenge_method'), 's256')
  state.challenge = url.searchParams.get('code_challenge')!
  assert.ok(state.challenge)
  assert.deepEqual([...ages.values()], [600, 600])
  return { jar, ages }
}

test('missing configuration and signed-out requests never contact Supabase', async t => {
  const state = provider(t)
  const { jar } = browser()
  assert.ok(authReady())
  assert.equal(await getAccount(jar), null)
  for (const bad of ['', 'http://example.invalid', 'https://example.invalid/path', 'https://user@host.invalid']) {
    process.env.APP_ORIGIN = bad
    assert.equal(authReady(), false)
    assert.equal(await getAccount(), null)
    assert.equal((await startGoogle(post('google'), jar)).status, 503)
  }
  process.env.APP_ORIGIN = origin
  process.env.SUPABASE_PUBLISHABLE_KEY = 'not-a-publishable-key'
  assert.equal(authReady(), false)
  assert.deepEqual(state.requests, [])
})

test('login and logout require the pinned origin, and callback needs its verifier', async t => {
  const state = provider(t)
  const { jar } = browser()
  assert.equal((await startGoogle(post('google', project), jar)).status, 403)
  assert.equal((await logout(post('logout', project), jar)).status, 403)
  const res = await finishGoogle(callback(), jar, async () => assert.fail('unexpected registration'))
  assert.equal(res.headers.get('location'), '/account?error=auth')
  assert.deepEqual(jar.getAll(), [])
  assert.deepEqual(state.requests, [])
})

test('verified Google sign-in registers only the UUID and checks admin rights on every request', async t => {
  const state = provider(t)
  const { jar, ages } = await start(state, '?next=friends')
  const registered: string[] = []
  const res = await finishGoogle(callback(), jar, async (...args) => registered.push(...args))
  assert.equal(res.status, 303)
  assert.equal(res.headers.get('location'), '/friends')
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  assert.ok(state.validProof)
  assert.deepEqual(registered, [id])
  assert.deepEqual([...ages.values()], [30 * 86400])
  const stored = Buffer.from(jar.getAll()[0].value.replace(/^base64-/, ''), 'base64url').toString()
  assert.doesNotMatch(stored, /provider_token|provider_refresh_token|user_metadata|Do not share/)
  for (const ids of ['', '*', email, id.slice(0, 8), id + ',*', '0a358338-fca7-4b27-9c68-a1a01606e399']) {
    process.env.ADMIN_USER_IDS = ids
    assert.deepEqual(await getAccount(jar), { id, email, admin: false })
  }
  process.env.ADMIN_USER_IDS = '0a358338-fca7-4b27-9c68-a1a01606e399, ' + id.toUpperCase()
  assert.deepEqual(await getAccount(jar), { id, email, admin: true })
  state.revoked = true
  assert.equal(await getAccount(jar), null)
})

test('unknown return targets stay local and logout revokes only this device', async t => {
  const state = provider(t)
  const { jar } = await start(state, '?next=https://other.invalid')
  const res = await finishGoogle(callback(), jar, async () => {})
  assert.equal(res.headers.get('location'), '/account')
  assert.deepEqual(await (await logout(post('logout'), jar)).json(), { ok: true })
  assert.equal(state.requests.at(-1), '/auth/v1/logout?scope=local')
  assert.deepEqual(jar.getAll(), [])
  assert.equal(await getAccount(jar), null)
})

test('a near-expiry session refreshes on the server and replaces obsolete cookie chunks', async t => {
  const state = provider(t)
  state.access = 'x'.repeat(4000)
  state.expiresIn = 1
  const { jar, ages } = await start(state)
  await finishGoogle(callback(), jar, async () => {})
  assert.ok(ages.size > 1)
  assert.deepEqual(await getAccount(jar), { id, email, admin: false })
  assert.ok(state.requests.includes('/auth/v1/token?grant_type=refresh_token'))
  assert.deepEqual([...ages.values()], [30 * 86400])
})

test('invalid callbacks and registration failures do not commit session cookies', async t => {
  const state = provider(t)
  let attempts = 0
  const register = async () => { attempts++; throw new Error('unavailable') }
  for (const params of ['error=denied', 'code=fake', 'code=a&code=b', 'code=test-code']) {
    const { jar } = await start(state)
    const result = await finishGoogle(callback(params), jar, register)
    assert.equal(result.headers.get('location'), '/account?error=auth')
    assert.deepEqual(jar.getAll(), [])
  }
  assert.equal(attempts, 1)
})

test('live user lookup rejects unverified email, non-Google providers, guests and invalid IDs', async t => {
  const state = provider(t)
  const registered: string[] = []
  for (const change of [{ email_confirmed_at: '' }, { app_metadata: { provider: 'email' } }, { is_anonymous: true }, { id: 'admin' }]) {
    state.user = { ...google, ...change }
    const { jar } = await start(state)
    const result = await finishGoogle(callback(), jar, async value => registered.push(value))
    assert.equal(result.headers.get('location'), '/account?error=auth')
    assert.deepEqual(jar.getAll(), [])
  }
  assert.deepEqual(registered, [])
})
