import { privateApi } from '@/lib/accountAccess'
import { paymentConfig, startCheckout } from '@/lib/payments'

export function POST(request: Request) {
  const config = paymentConfig()
  if (!config) return Response.json({ error: 'Checkout is unavailable.' }, { status: 503 })
  if (request.headers.get('origin') !== config.origin) {
    return Response.json({ error: 'Open the game again to continue.' }, { status: 403 })
  }
  return privateApi(request, 'account', ({ id }) => startCheckout(id, config))
}
