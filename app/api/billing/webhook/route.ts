import { applyPayment, verifyPayment, webhookConfig } from '@/lib/payments'

export async function POST(request: Request) {
  const config = webhookConfig()
  if (!config) return new Response(null, { status: 503 })
  const signature = request.headers.get('stripe-signature')
  if (!signature || Number(request.headers.get('content-length')) > 1_000_000) {
    return new Response(null, { status: 400 })
  }
  let payment
  try {
    payment = verifyPayment(await request.text(), signature, config)
  } catch {
    return new Response(null, { status: 400 })
  }
  try {
    if (payment) await applyPayment(payment)
    return new Response(null, { status: 200 })
  } catch {
    // Ask Stripe to retry. Never echo webhook bodies, keys or database errors.
    return new Response(null, { status: 503 })
  }
}
