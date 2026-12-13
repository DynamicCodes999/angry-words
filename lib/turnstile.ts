import 'server-only'
import { seal, unseal } from './secret.ts'

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const PRODUCTION = process.env.NODE_ENV === 'production'
export const HUMAN_COOKIE = PRODUCTION ? '__Host-hh-human' : 'hh-human'
const PASS_TTL_MS = 10 * 60 * 1000
export const TURNSTILE_ACTION = 'hothead'

export function turnstileRequired(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.TURNSTILE_SECRET?.trim())
}

function allowedHostnames(env: Record<string, string | undefined>): Set<string> {
  return new Set(
    (env.TURNSTILE_HOSTNAMES ?? '')
      .split(',')
      .map(h => h.trim().toLowerCase())
      .filter(Boolean),
  )
}

/** Verify a Cloudflare Turnstile token server-side via canonical Siteverify. Fail closed on any error. */
export async function verifyTurnstile(
  token: unknown,
  remoteip?: string,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET?.trim()
  const hostnames = allowedHostnames(env)
  if (!secret || hostnames.size === 0) return false
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return false

  try {
    const body = new URLSearchParams({
      secret,
      response: token,
      ...(remoteip && remoteip !== 'unknown' ? { remoteip } : {}),
    })
    const res = await fetcher(SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body,
    })
    if (!res.ok) return false
    const result = await res.json() as { success?: unknown; action?: unknown; hostname?: unknown }
    return (
      result.success === true &&
      result.action === TURNSTILE_ACTION &&
      typeof result.hostname === 'string' &&
      hostnames.has(result.hostname.toLowerCase())
    )
  } catch {
    return false
  }
}

export function hasHumanPass(cookieValue: string | undefined, now = Date.now()): boolean {
  if (!cookieValue) return false
  const payload = unseal(cookieValue) as { ok?: unknown; exp?: unknown } | null
  return payload?.ok === true && typeof payload.exp === 'number' && payload.exp > now
}

export function createHumanPass(now = Date.now()) {
  return {
    name: HUMAN_COOKIE,
    value: seal({ ok: true, exp: now + PASS_TTL_MS }),
    options: {
      httpOnly: true,
      secure: PRODUCTION,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: Math.floor(PASS_TTL_MS / 1000),
    },
  }
}
