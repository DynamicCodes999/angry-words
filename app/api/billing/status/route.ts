import { authReady, getAccount, hasAccountCookie } from '@/lib/auth'
import { dbReady } from '@/lib/db'
import { isFlooding } from '@/lib/guard'
import { isAdFree, paymentConfig } from '@/lib/payments'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: Request) {
  if (isFlooding(request, 'billing-status', 120)) return new Response(null, { status: 429, headers })
  try {
    const config = authReady() && paymentConfig()
    const enabled = config && new URL(config.origin).host === request.headers.get('host')
    const mode = enabled ? config.live ? 'live' : 'test' : 'off'
    const session = hasAccountCookie(request)
    const account = session ? await getAccount() : null
    const adFree = !!account && dbReady() && await isAdFree(account.id)
    // On an auth or storage failure, keep the ad provider off until we
    // can establish whether the player already paid.
    const allowAds = !session || (!!account && dbReady() && !adFree)
    return Response.json({ mode, signedIn: !!account, adFree, allowAds }, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
