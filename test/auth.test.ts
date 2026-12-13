import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { beforeEach, test, type TestContext } from 'node:test'
import { getAuth } from 'firebase-admin/auth'
import { IdentityPoolClient } from 'google-auth-library'
import { authReady, getAccount, hasAccountCookie, logout, signInGoogle, webOptions } from '../lib/auth.ts'
import { firebaseConfig, getFirebaseApp } from '../lib/firebaseAdmin.ts'

const origin = 'https://play.example.invalid'
const project = 'angry-words-test'
const id = 'CasingMatters1934'
const email = 'player@example.invalid'
const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({
  format: 'pem', type: 'pkcs8',
}).toString()
const values = {
  APP_ORIGIN: origin, ADMIN_USER_IDS: '', FIREBASE_AUTH_EMULATOR_HOST: '',
  FIREBASE_USE_VERCEL_OIDC: '', VERCEL_ENV: '',
  FIREBASE_PROJECT_ID: project, FIREBASE_WEB_API_KEY: 'AIza' + 'x'.repeat(35),
  FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk-test@' + project + '.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: privateKey.replaceAll('\n', '\\n'),
  FIREBASE_APP_ID: '1:123456789012:web:11223344556677889900aa', FIREBASE_MEASUREMENT_ID: '',
}
const keyless = {
  FIREBASE_USE_VERCEL_OIDC: 'true', NODE_ENV: 'production', VERCEL_ENV: 'production',
  FIREBASE_PROJECT_ID: 'angry-words-game-7a39', FIREBASE_PRIVATE_KEY: '',
  FIREBASE_CLIENT_EMAIL: 'angry-words-web@angry-words-game-7a39.iam.gserviceaccount.com',
  FIREBASE_APP_ID: '1:302721909309:web:11223344556677889900aa',
}
beforeEach(() => Object.assign(process.env, { ...values, NODE_ENV: 'test' }))

const now = () => Math.floor(Date.now() / 1000)
const claims = () => ({
  uid: id, sub: id, aud: project, email, email_verified: true, auth_time: now(),
  firebase: { sign_in_provider: 'google.com' },
  admin: true, role: 'admin', name: 'Private name',
})
const idToken = 'header.identity.signature'
const cookie = 'header.session.signature'
const post = (input: unknown = { idToken }, headers: Record<string, string> = {}) =>
  new Request(origin + '/api/auth/google', { method: 'POST', body: JSON.stringify(input),
    headers: { origin, 'content-type': 'application/json', ...headers } })

function browser() {
  const values = new Map<string, string>()
  const jar: Parameters<typeof signInGoogle>[1] = {
    get(name) {
      const value = values.get(name)
      return value ? { value } : undefined
    },
    set(name, value, options) {
      assert.equal(options.httpOnly, true)
      assert.equal(options.sameSite, 'lax')
      assert.equal(options.secure, name.startsWith('__Host-'))
      assert.equal(options.path, '/')
      if (options.maxAge === 0) values.delete(name)
      else {
        assert.equal(options.maxAge, 14 * 86_400)
        values.set(name, value)
      }
    },
  }
  const request = () => new Request(origin, {
    headers: { cookie: ['unrelated=1', ...Array.from(values, ([name, value]) => name + '=' + value)].join('; ') },
  })
  return { jar, values, request }
}

// Stub only the Admin SDK boundary. This process uses an ephemeral key and no
// live Firebase project, database or Google account.
function provider(t: TestContext) {
  const client = getAuth(getFirebaseApp())
  const state = { user: claims(), revoked: false, reads: 0, exchanges: 0 }
  t.mock.method(client, 'verifyIdToken', async (value: string, check: boolean) => {
    if (value !== idToken || check !== true || state.revoked) throw new Error('Invalid token')
    return state.user
  })
  t.mock.method(client, 'createSessionCookie', async (value: string, options: { expiresIn: number }) => {
    assert.equal(value, idToken)
    assert.equal(options.expiresIn, 14 * 86_400_000)
    state.exchanges++
    return cookie
  })
  t.mock.method(client, 'verifySessionCookie', async (value: string, check: boolean) => {
    state.reads++
    if (value !== cookie || check !== true || state.revoked) throw new Error('Invalid cookie')
    return state.user
  })
  return state
}

test('Firebase only accepts dedicated project credentials, no emulator or ambient fallback', () => {
  assert.ok(authReady())
  assert.equal(getFirebaseApp().options.projectId, project)
  assert.equal(getFirebaseApp(), getFirebaseApp())
  for (const invalid of [
    { APP_ORIGIN: 'https://user@host.invalid' }, { APP_ORIGIN: origin + '/account' },
    { APP_ORIGIN: 'http://example.invalid' }, { FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099' },
    { FIREBASE_APP_ID: '1:123:ios:112233445566' }, { FIREBASE_WEB_API_KEY: '' },
    { FIREBASE_PRIVATE_KEY: 'damaged' }, { FIREBASE_CLIENT_EMAIL: 'bot@other.iam.gserviceaccount.com' },
    { FIREBASE_PROJECT_ID: 'dynamic-prints', FIREBASE_CLIENT_EMAIL: 'bot@dynamic-prints.iam.gserviceaccount.com' },
    { FIREBASE_PROJECT_ID: '', FIREBASE_CLIENT_EMAIL: '', FIREBASE_PRIVATE_KEY: '' },
  ]) {
    Object.assign(process.env, values, invalid)
    assert.equal(firebaseConfig(), null)
    assert.throws(getFirebaseApp)
  }
})

test('production pins both the Angry Words project ID and web sender number', () => {
  Object.assign(process.env, { NODE_ENV: 'production' })
  assert.equal(authReady(), false)
  Object.assign(process.env, {
    FIREBASE_PROJECT_ID: 'angry-words-game-7a39',
    FIREBASE_CLIENT_EMAIL: 'bot@angry-words-game-7a39.iam.gserviceaccount.com',
  })
  assert.equal(authReady(), false)
  process.env.FIREBASE_APP_ID = '1:302721909309:web:11223344556677889900aa'
  assert.equal(authReady(), true)
})

test('keyless auth requires the exact Vercel production identity, even when an old private key exists', () => {
  Object.assign(process.env, keyless)
  assert.ok(authReady())
  assert.equal(getFirebaseApp().options.projectId, keyless.FIREBASE_PROJECT_ID)
  for (const invalid of [
    { NODE_ENV: 'development' }, { VERCEL_ENV: 'preview' }, { VERCEL_ENV: '' },
    { FIREBASE_CLIENT_EMAIL: 'another@angry-words-game-7a39.iam.gserviceaccount.com' },
    { FIREBASE_PROJECT_ID: project, FIREBASE_CLIENT_EMAIL: values.FIREBASE_CLIENT_EMAIL },
    { FIREBASE_APP_ID: values.FIREBASE_APP_ID }, { FIREBASE_USE_VERCEL_OIDC: 'TRUE' },
  ]) {
    Object.assign(process.env, keyless, { FIREBASE_PRIVATE_KEY: values.FIREBASE_PRIVATE_KEY }, invalid)
    assert.equal(authReady(), false)
    assert.throws(getFirebaseApp)
  }
})

test('keyless auth wraps a short-lived Google access token for Firebase Admin with the correct expiry', async t => {
  Object.assign(process.env, keyless)
  t.mock.method(IdentityPoolClient.prototype, 'getAccessToken', async function (this: IdentityPoolClient) {
    assert.equal(this.projectNumber, '302721909309')
    assert.equal(this.getServiceAccountEmail(), keyless.FIREBASE_CLIENT_EMAIL)
    assert.deepEqual(this.scopes, ['https://www.googleapis.com/auth/identitytoolkit', 'https://www.googleapis.com/auth/firebase.messaging'])
    this.credentials = { expiry_date: Date.now() + 600_000 }
    return { token: 'mock-access' }
  })
  const token = await getFirebaseApp().options.credential!.getAccessToken()
  assert.equal(token.access_token, 'mock-access')
  assert.ok(token.expires_in >= 599 && token.expires_in <= 600)
})

test('failed or expired identity exchanges never leak upstream error details or fall back to a certificate', async t => {
  Object.assign(process.env, keyless, { FIREBASE_USE_VERCEL_OIDC: 'false', FIREBASE_PRIVATE_KEY: values.FIREBASE_PRIVATE_KEY })
  const previous = getFirebaseApp()
  process.env.FIREBASE_USE_VERCEL_OIDC = 'true'
  const current = getFirebaseApp()
  assert.notEqual(current, previous)
  let attempts = 0
  t.mock.method(IdentityPoolClient.prototype, 'getAccessToken', async function (this: IdentityPoolClient) {
    attempts++
    if (attempts === 1) throw new Error('sensitive upstream details')
    this.credentials = { expiry_date: Date.now() - 10_000 }
    return { token: 'mock-expired' }
  })
  for (let i = 0; i < 2; i++) {
    await assert.rejects(current.options.credential!.getAccessToken(), { message: 'Firebase identity exchange failed.' })
  }
  assert.equal(attempts, 2)
})

test('the browser receives only web options on the configured hostname', async () => {
  process.env.FIREBASE_MEASUREMENT_ID = 'G-123ABC789'
  const response = webOptions(new Request(origin))
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(await response.json(), {
    projectId: project, appId: values.FIREBASE_APP_ID, apiKey: values.FIREBASE_WEB_API_KEY,
    authDomain: project + '.firebaseapp.com', messagingSenderId: '123456789012', measurementId: 'G-123ABC789',
  })
  assert.equal(webOptions(new Request('https://preview.example.invalid')).status, 403)
  process.env.FIREBASE_CLIENT_EMAIL = ''
  assert.equal(webOptions(new Request(origin)).status, 503)
  assert.equal(await getAccount(), null)
})

test('sign-in rejects foreign origins, untrusted hosts, non-JSON, invalid and oversized tokens', async t => {
  const state = provider(t)
  const { jar, values } = browser()
  const login = (request: Request) => signInGoogle(request, jar, async () => assert.fail('Unexpected registration'))
  assert.equal((await login(post({}, { origin: 'https://other.example.invalid' }))).status, 403)
  assert.equal((await login(post({}, { host: 'preview.example.invalid' }))).status, 403)
  assert.equal((await login(post({}, { 'content-type': 'text/plain' }))).status, 415)
  assert.equal((await login(post({ idToken: 'x'.repeat(8193) }))).status, 413)
  assert.equal((await login(post({ uid: id, admin: true }))).status, 400)
  assert.equal((await login(post({ idToken: 'forged.fake.token' }))).status, 401)
  process.env.FIREBASE_WEB_API_KEY = ''
  assert.equal((await login(post())).status, 503)
  assert.equal(values.size, 0)
  assert.equal(state.exchanges, 0)
})

test('session exchange requires recent verified Google sign-in in this project', async t => {
  const state = provider(t)
  const { jar, values } = browser()
  for (const patch of [
    { email_verified: false }, { email: '' }, { uid: 'OtherUid' }, { aud: 'dynamic-prints' },
    { firebase: { sign_in_provider: 'password' } }, { auth_time: now() - 300 }, { auth_time: now() + 120 },
  ]) {
    state.user = { ...claims(), ...patch }
    const res = await signInGoogle(post(), jar, async () => assert.fail('Unexpected registration'))
    assert.equal(res.status, 401)
  }
  assert.equal(values.size, 0)
  assert.equal(state.exchanges, 0)
})

test('failed registration never commits a browser session', async t => {
  provider(t)
  const { jar, values } = browser()
  const res = await signInGoogle(post(), jar, async () => { throw new Error('Storage unavailable') })
  assert.equal(res.status, 503)
  assert.equal(values.size, 0)
})

test('server checks each session and grants admin to exact case-sensitive Firebase UIDs only', async t => {
  const state = provider(t)
  const { jar, values, request } = browser()
  assert.equal(await getAccount(jar), null)
  assert.equal(hasAccountCookie(request()), false)
  const registered: string[] = []
  const res = await signInGoogle(post({ idToken, uid: 'Fake', admin: true }), jar, async uid => registered.push(uid))
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true })
  assert.match(res.headers.get('cache-control')!, /no-store/)
  assert.deepEqual(registered, [id])
  assert.deepEqual([...values.values()], [cookie])
  assert.ok(hasAccountCookie(request()))
  for (const invalid of [id.toLowerCase(), '', id + ',', email, id + ', *']) {
    process.env.ADMIN_USER_IDS = invalid
    assert.deepEqual(await getAccount(jar), { id, email, admin: false })
  }
  process.env.ADMIN_USER_IDS = 'OtherUid, ' + id
  assert.deepEqual(await getAccount(jar), { id, email, admin: true })
  state.user.email_verified = false
  assert.equal(await getAccount(jar), null)
  state.user.email_verified = true
  state.revoked = true
  assert.equal(await getAccount(jar), null)
  assert.equal(state.reads, 8)
})

test('signing out clears only this browser and rejects other origins', async t => {
  provider(t)
  const first = browser(), second = browser()
  for (const { jar } of [first, second]) {
    const res = await signInGoogle(post(), jar, async () => {})
    assert.equal(res.status, 200)
  }
  assert.equal((await logout(post({}, { origin: 'https://other.invalid' }), first.jar)).status, 403)
  assert.ok(hasAccountCookie(first.request()))
  assert.equal((await logout(post(), first.jar)).status, 200)
  assert.equal(await getAccount(first.jar), null)
  assert.ok(await getAccount(second.jar))
})
