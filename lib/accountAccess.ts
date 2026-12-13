import 'server-only'
import { authReady, getAccount } from './auth.ts'
import { isFlooding, isSameOrigin } from './guard.ts'
import { redisOrDev } from './redis.ts'
import { SocialError } from './social.ts'

const reply = (status: number, data: unknown) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

type Member = NonNullable<Awaited<ReturnType<typeof getAccount>>>
type Permission = 'account' | 'friends' | 'admin'

/** One authentication boundary for private reads and writes. No permissions
 * come from the request body, profile nickname or client-side flags. */
export async function privateApi(request: Request, permission: Permission, run: (member: Member) => Promise<unknown>) {
  const write = request.method === 'POST'
  if (write && !isSameOrigin(request)) return reply(403, { error: 'Open the game again to make changes.' })
  if (isFlooding(request, write ? 'account-write' : 'account-read', write ? 30 : 90)) {
    return reply(429, { error: 'Please wait a minute and try again.' })
  }
  try {
    const enabled = authReady() && redisOrDev
    const member = enabled ? await getAccount() : null
    if (!member) {
      if (permission === 'account' && !write) return reply(200, { enabled, profile: null })
      return reply(401, { error: 'Sign in to continue.' })
    }
    if (permission === 'admin' && !member.admin) return reply(403, { error: 'Admin access required.' })
    return reply(200, await run(member))
  } catch (error) {
    if (error instanceof SocialError) return reply(400, { error: error.message })
    return reply(503, { error: 'Couldn’t reach the game server. Please try again.' })
  }
}

export async function readAction(request: Request) {
  const text = await request.text()
  if (text.length <= 256) {
    try {
      const { type, value = '' } = JSON.parse(text)
      if (typeof type === 'string' && typeof value === 'string' && value.length <= 40) return { type, value }
    } catch { /* malformed request */ }
  }
  throw new SocialError('Invalid request.')
}
