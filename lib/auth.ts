import 'server-only'
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth'
import { cookies } from 'next/headers.js'
import { dbOrDev } from './db.ts'
import { firebaseConfig, getFirebaseApp } from './firebaseAdmin.ts'
import { isFlooding } from './guard.ts'

export type Account = { id: string; email: string; admin: boolean }
const production = process.env.NODE_ENV === 'production'
const SESSION = production ? '__Host-aw-firebase' : 'aw-firebase'
const SESSION_SECONDS = 14 * 86_400
const flags = { httpOnly: true, secure: production, sameSite: 'lax' as const, path: '/' }
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }
const jwt = /^[\w-]+\.[\w-]+\.[\w-]+$/

type Jar = {
  get(name: string): { value: string } | undefined
  set(name: string, value: string, options: typeof flags & { maxAge: number }): unknown
}

export const authReady = () => firebaseConfig() !== null

/** Presence only, never authorization. A malformed or expired cookie is still present. */
export function hasAccountCookie(request: Request) {
  return request.headers.get('cookie')?.split(';').some(s => s.trim().startsWith(SESSION + '=')) ?? false
}

function isAdmin(id: string) {
  // Firebase UIDs are case-sensitive. A malformed list grants nobody access.
  const ids = (process.env.ADMIN_USER_IDS ?? '').split(',').map(value => value.trim())
  return ids.every(value => /^[\w-]{1,128}$/.test(value)) && ids.includes(id)
}

function verifiedAccount(claims: DecodedIdToken, projectId: string): Account | null {
  const { uid, email, firebase } = claims
  if (claims.aud !== projectId || !uid || uid !== claims.sub || uid.length > 128 ||
      firebase?.sign_in_provider !== 'google.com' || firebase.tenant ||
      typeof email !== 'string' || !email || claims.email_verified !== true) return null
  return { id: uid, email, admin: isAdmin(uid) }
}

/** Firebase verifies signature, issuer, expiration and audience. The second
 * argument also checks for revoked sessions and disabled or deleted users. */
export async function getAccount(jar?: Jar): Promise<Account | null> {
  const config = firebaseConfig()
  if (!config) return null
  const value = (jar ?? await cookies()).get(SESSION)?.value
  if (!value || value.length > 4000 || !jwt.test(value)) return null
  try {
    const claims = await getAuth(getFirebaseApp()).verifySessionCookie(value, true)
    return verifiedAccount(claims, config.web.projectId)
  } catch {
    return null
  }
}

function atApp(request: Request, origin: string) {
  return (request.headers.get('host') ?? new URL(request.url).host) === new URL(origin).host
}

function reject(status: number) {
  return Response.json({ error: 'Sign-in is unavailable. Please try again.' }, { status, headers })
}

export function webOptions(request: Request) {
  const config = firebaseConfig()
  if (!config) return reject(503)
  if (!atApp(request, config.origin)) return reject(403)
  return Response.json(config.web, { headers })
}

/** Only accept a fresh Google login from our own page. Cross-site forms can't
 * send application/json, and both Origin and Host must match APP_ORIGIN. */
export async function signInGoogle(request: Request, jar: Jar, register: (id: string) => Promise<unknown>) {
  const config = firebaseConfig()
  if (!config || !dbOrDev) return reject(503)
  if (!atApp(request, config.origin) || request.headers.get('origin') !== config.origin) return reject(403)
  if (isFlooding(request, 'sign-in', 20)) return reject(429)
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return reject(415)
  if (Number(request.headers.get('content-length')) > 8192) return reject(413)
  let idToken: unknown
  try {
    const text = await request.text()
    if (text.length > 8192) return reject(413)
    idToken = JSON.parse(text)?.idToken
  } catch {
    return reject(400)
  }
  if (typeof idToken !== 'string' || !jwt.test(idToken)) return reject(400)

  let claims: DecodedIdToken
  try {
    claims = await getAuth(getFirebaseApp()).verifyIdToken(idToken, true)
  } catch {
    return reject(401)
  }
  const account = verifiedAccount(claims, config.web.projectId)
  const age = Date.now() / 1000 - claims.auth_time
  if (!account || !Number.isInteger(claims.auth_time) || age < -30 || age >= 300) return reject(401)
  try {
    const session = await getAuth(getFirebaseApp()).createSessionCookie(idToken, { expiresIn: SESSION_SECONDS * 1000 })
    if (session.length > 4000 || !jwt.test(session)) return reject(503)
    await register(account.id)
    jar.set(SESSION, session, { ...flags, maxAge: SESSION_SECONDS })
    return Response.json({ ok: true }, { headers })
  } catch {
    return reject(503)
  }
}

/** This device only. Other devices keep their sessions. */
export async function logout(request: Request, jar: Jar) {
  const config = firebaseConfig()
  if (!config) return reject(503)
  if (!atApp(request, config.origin) || request.headers.get('origin') !== config.origin) return reject(403)
  jar.set(SESSION, '', { ...flags, maxAge: 0 })
  return Response.json({ ok: true }, { headers })
}
