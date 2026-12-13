import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers.js'
import { isFlooding } from './guard.ts'

export type Account = { id: string; email: string; admin: boolean }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const production = process.env.NODE_ENV === 'production'
const SESSION = production ? '__Host-aw-auth' : 'aw-auth'
const VERIFIER = SESSION + '-code-verifier'
const NEXT = SESSION + '-next'
const FLOW_SECONDS = 10 * 60
const SESSION_SECONDS = 30 * 86_400
const cookieFlags = { httpOnly: true, secure: production, sameSite: 'lax' as const, path: '/' }
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

type Jar = {
  getAll(): { name: string; value: string }[]
  set(name: string, value: string, options: typeof cookieFlags & { maxAge: number }): unknown
}
type Settings = { project: string; key: string; origin: string }

/** Only an explicitly configured origin may receive the OAuth redirect. */
function originOf(value?: string) {
  if (!value || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return
  const local = !production && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol === 'https:' || local) return url.origin
}

function settings(): Settings | null {
  const project = originOf(process.env.SUPABASE_URL)
  const origin = originOf(process.env.APP_ORIGIN)
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!project || !origin || !key || !/^sb_publishable_[\w-]+$/.test(key)) return null
  return { project, key, origin }
}

export const authReady = () => settings() !== null

function isAdmin(id: string) {
  const ids = (process.env.ADMIN_USER_IDS ?? '').split(',').map(value => value.trim().toLowerCase())
  return ids.every(value => UUID.test(value)) && ids.includes(id)
}

function sessionCookie(name: string) {
  return name === SESSION || (name.startsWith(SESSION + '.') && /^\d+$/.test(name.slice(SESSION.length + 1)))
}

// Per-request server clients only. Route Handlers can persist refreshed cookies.
function client(config: Settings, jar: Jar) {
  return createServerClient(config.project, config.key, {
    global: {
      async fetch(input, init) {
        const response = await fetch(input, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6000) })
        // Supabase can include Google's API credentials in the exchange. The
        // game doesn't use Google APIs, so discard them before cookie storage.
        const url = new URL(input instanceof Request ? input.url : input)
        if (!response.ok || url.pathname !== '/auth/v1/token') return response
        const body = await response.json()
        delete body.provider_token
        delete body.provider_refresh_token
        return Response.json(body)
      },
    },
    cookieOptions: { name: SESSION },
    cookies: {
      encode: 'tokens-only',
      getAll: () => jar.getAll().filter(c => sessionCookie(c.name) || c.name === VERIFIER),
      setAll(changes) {
        for (const { name, value, options } of changes) {
          // We use a fixed callback, so only the most recent PKCE verifier
          // is needed. Don't save the SDK's parallel-flow copies and index.
          if (name !== VERIFIER && !sessionCookie(name)) continue
          const lifetime = name === VERIFIER ? FLOW_SECONDS : SESSION_SECONDS
          jar.set(name, value, { ...cookieFlags, maxAge: options.maxAge === 0 ? 0 : lifetime })
        }
      },
    },
  }).auth
}

/** Validate with Auth on each protected request. Never trust cookie claims or editable metadata. */
async function verifiedAccount(auth: ReturnType<typeof client>, token?: string): Promise<Account | null> {
  const { data: { user }, error } = await auth.getUser(token)
  if (error || !user || user.is_anonymous || user.app_metadata?.provider !== 'google') return null
  if (!UUID.test(user.id) || typeof user.email !== 'string' || !user.email ||
      !user.email_confirmed_at || !Number.isFinite(Date.parse(user.email_confirmed_at))) return null
  const id = user.id.toLowerCase()
  return { id, email: user.email, admin: isAdmin(id) }
}

/** Route Handlers only. Return private, no-store responses when using this helper. */
export async function getAccount(jar?: Jar): Promise<Account | null> {
  const config = settings()
  if (!config) return null
  const store = jar ?? await cookies()
  if (!store.getAll().some(c => sessionCookie(c.name) && c.value)) return null
  try {
    return await verifiedAccount(client(config, store))
  } catch {
    return null
  }
}

function atApp(request: Request, config: Settings) {
  return (request.headers.get('host') ?? new URL(request.url).host) === new URL(config.origin).host
}

function reject(status: number) {
  return Response.json({ error: 'Sign-in is unavailable. Please try again.' }, { status, headers })
}

export async function startGoogle(request: Request, jar: Jar) {
  const config = settings()
  if (!config) return reject(503)
  if (!atApp(request, config) || request.headers.get('origin') !== config.origin) return reject(403)
  if (isFlooding(request, 'sign-in', 20)) return reject(429)
  try {
    const { data, error } = await client(config, jar).signInWithOAuth({
      provider: 'google',
      options: { redirectTo: config.origin + '/api/auth/callback', skipBrowserRedirect: true },
    })
    if (error || !data.url) return reject(502)
    const url = new URL(data.url)
    if (url.origin !== config.project || url.searchParams.get('code_challenge_method') !== 's256') return reject(502)
    const friends = new URL(request.url).searchParams.get('next') === 'friends'
    jar.set(NEXT, friends ? 'friends' : 'account', { ...cookieFlags, maxAge: FLOW_SECONDS })
    return Response.json({ url: url.href }, { headers })
  } catch {
    return reject(502)
  }
}

function go(location: string) {
  return new Response(null, { status: 303, headers: { ...headers, location } })
}

export async function finishGoogle(request: Request, jar: Jar, register: (id: string) => Promise<unknown>) {
  const config = settings()
  const failed = '/account?error=auth'
  if (!config || !atApp(request, config)) return go(failed)
  const incoming = jar.getAll()
  if (!incoming.some(c => c.name === VERIFIER && c.value)) return go(failed)
  const friends = incoming.some(c => c.name === NEXT && c.value === 'friends')
  const query = new URL(request.url).searchParams
  const [code, extra] = query.getAll('code')
  try {
    if (!code || extra !== undefined || query.has('error') || !/^[\w-]{1,512}$/.test(code)) return go(failed)
    // The SDK writes a session during exchange. Commit it only after the live
    // Google identity has been verified and the account registered successfully.
    const pending: Parameters<Jar['set']>[] = []
    const auth = client(config, { getAll: () => incoming, set: (...args) => pending.push(args) })
    const { data, error } = await auth.exchangeCodeForSession(code)
    if (error || !data.session?.access_token) return go(failed)
    const account = await verifiedAccount(auth, data.session.access_token)
    if (!account) return go(failed)
    await register(account.id)
    for (const change of pending) if (sessionCookie(change[0])) jar.set(...change)
    return go(friends ? '/friends' : '/account')
  } catch {
    return go(failed)
  } finally {
    for (const name of [VERIFIER, NEXT]) jar.set(name, '', { ...cookieFlags, maxAge: 0 })
  }
}

export async function logout(request: Request, jar: Jar) {
  const config = settings()
  if (!config) return reject(503)
  if (!atApp(request, config) || request.headers.get('origin') !== config.origin) return reject(403)
  try {
    if (jar.getAll().some(c => sessionCookie(c.name))) await client(config, jar).signOut({ scope: 'local' })
  } catch {
    // Even an unavailable Auth service must not strand a session on this device.
  } finally {
    for (const { name } of jar.getAll()) {
      if (sessionCookie(name) || name === VERIFIER || name === NEXT) jar.set(name, '', { ...cookieFlags, maxAge: 0 })
    }
  }
  return Response.json({ ok: true }, { headers })
}
