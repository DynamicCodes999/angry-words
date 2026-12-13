import 'server-only'
import Stripe from 'stripe'
import { dbReady, profileKey, sql } from './db.ts'

const PRICE = 500
const PRODUCT = 'angry_words_ad_free'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
type Env = Record<string, string | undefined>
type WebhookConfig = { live: boolean; webhook: string }
type Config = WebhookConfig & { origin: string; key: string }

// Entitlements outlive Stripe key rotations. Never honor sandbox purchases
// on the live site, even if sales are temporarily disabled.
export function liveSite(env: Env) {
  return env.NODE_ENV === 'production' && (!env.VERCEL || env.VERCEL_ENV === 'production')
}

/** Turning off new sales must not discard refunds or in-flight confirmations. */
export function webhookConfig(env: Env = process.env, connected = dbReady()): WebhookConfig | null {
  const webhook = env.ANGRY_WORDS_STRIPE_WEBHOOK_SECRET?.trim()
  if (!connected || !webhook || !/^whsec_[a-zA-Z0-9]+$/.test(webhook)) return null
  return { live: liveSite(env), webhook }
}

export function paymentConfig(env: Env = process.env, connected = dbReady()): Config | null {
  const signing = webhookConfig(env, connected)
  const key = env.ANGRY_WORDS_STRIPE_SECRET_KEY?.trim()
  const origin = env.APP_ORIGIN?.trim()
  if (!signing || !key || !origin || !URL.canParse(origin)) return null
  const { live } = signing
  if (live ? env.STRIPE_LIVE_ENABLED !== 'true' || !/^sk_live_[a-zA-Z0-9]+$/.test(key)
    : env.STRIPE_LIVE_ENABLED === 'true' || !/^sk_test_[a-zA-Z0-9]+$/.test(key)) return null
  const site = new URL(origin)
  const local = !live && site.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname)
  if (origin !== site.origin || (!local && site.protocol !== 'https:')) return null
  return { ...signing, key, origin }
}

export async function isAdFree(uid: string) {
  const rows = await sql(`SELECT 1 FROM public.aw_ad_payments
    WHERE profile_key=$1 AND live=$2 AND state='paid'`, [profileKey(uid), liveSite(process.env)])
  return rows.length > 0
}

/** No browser data controls the price, account, mode, product or return URL.
 * Only the random order number leaves this server. */
export function checkoutParams(order: string, origin: string): Stripe.Checkout.SessionCreateParams {
  const metadata = { product: PRODUCT, order }
  return {
    mode: 'payment',
    allowed_payment_method_types: ['card'],
    adaptive_pricing: { enabled: false },
    line_items: [{
      quantity: 1,
      price_data: { currency: 'usd', unit_amount: PRICE, product_data: { name: 'Angry Words · Remove ads' } },
    }],
    client_reference_id: order,
    metadata,
    payment_intent_data: { metadata },
    success_url: origin + '/account?checkout=complete',
    cancel_url: origin + '/account?checkout=cancelled',
  }
}

type Order = { order_id: string; checkout_id: string | null; state: 'pending' | 'paid' }

export async function startCheckout(uid: string, config: Config) {
  const stripe = new Stripe(config.key, {
    timeout: 8000, maxNetworkRetries: 1, httpClient: Stripe.createFetchHttpClient(),
  })
  const [order] = await sql<Order>(`
    INSERT INTO public.aw_ad_payments(profile_key, live) VALUES ($1, $2)
    ON CONFLICT (profile_key, live) WHERE state IN ('pending', 'paid')
    DO UPDATE SET profile_key=EXCLUDED.profile_key
    RETURNING order_id, checkout_id, state`, [profileKey(uid), config.live])
  if (order.state === 'paid') return { status: 'paid' }
  const session = order.checkout_id
    ? await stripe.v1.checkout.sessions.retrieve(order.checkout_id)
    : await stripe.v1.checkout.sessions.create(checkoutParams(order.order_id, config.origin), {
      idempotencyKey: 'aw-' + order.order_id,
    })
  if (session.livemode !== config.live || session.client_reference_id !== order.order_id) {
    throw new Error('Mismatched checkout')
  }
  if (session.status === 'complete') return { status: 'pending' }
  if (session.status === 'expired') {
    await sql(`UPDATE public.aw_ad_payments SET state='expired', updated_at=now()
      WHERE order_id=$1 AND state='pending' AND checkout_id=$2`, [order.order_id, session.id])
    return { status: 'expired' }
  }
  if (session.status !== 'open' || !session.url || new URL(session.url).origin !== 'https://checkout.stripe.com') {
    throw new Error('Invalid checkout')
  }
  if (!order.checkout_id) {
    // Never hand out the URL unless a signed webhook can match this exact session.
    const saved = await sql(`UPDATE public.aw_ad_payments SET checkout_id=$2, updated_at=now()
      WHERE order_id=$1 AND state='pending' AND (checkout_id IS NULL OR checkout_id=$2)
      RETURNING order_id`, [order.order_id, session.id])
    if (!saved.length) throw new Error('Order changed')
  }
  return { status: 'open', url: session.url }
}

/** Only signed Stripe events can grant access. A redirect is never a receipt.
 * A full refund arriving before the paid event closes that order permanently. */
export function verifyPayment(body: string, signature: string, config: WebhookConfig) {
  const event = Stripe.webhooks.constructEvent(body, signature, config.webhook)
  if (event.livemode !== config.live) throw new Error('Wrong Stripe mode')
  if (event.type === 'charge.refunded') {
    const charge = event.data.object
    const order = charge.metadata?.order
    const intent = charge.payment_intent
    if (charge.livemode !== config.live || charge.metadata?.product !== PRODUCT || !order || !UUID.test(order) ||
      charge.currency !== 'usd' || charge.amount !== PRICE || charge.amount_refunded !== PRICE ||
      !charge.refunded || typeof intent !== 'string' || !intent.startsWith('pi_')) return null
    return { state: 'refunded', order, intent, live: config.live } as const
  }
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.expired') return null
  const session = event.data.object
  const order = session.metadata?.order
  if (session.livemode !== config.live || session.mode !== 'payment' || session.metadata?.product !== PRODUCT ||
    !order || !UUID.test(order) || session.client_reference_id !== order) return null
  const common = { order, checkout: session.id, live: config.live }
  if (event.type === 'checkout.session.expired' && session.status === 'expired') {
    return { ...common, state: 'expired', intent: null } as const
  }
  const intent = session.payment_intent
  if (event.type !== 'checkout.session.completed' || session.status !== 'complete' || session.payment_status !== 'paid' ||
    session.currency !== 'usd' || session.amount_total !== PRICE || typeof intent !== 'string' || !intent.startsWith('pi_')) return null
  return { ...common, state: 'paid', intent } as const
}

export async function applyPayment(change: NonNullable<ReturnType<typeof verifyPayment>>) {
  const { state, order, intent, live } = change
  if (state === 'refunded') {
    await sql(`UPDATE public.aw_ad_payments SET state='refunded', intent_id=$3, updated_at=now()
      WHERE order_id=$1 AND live=$2 AND checkout_id IS NOT NULL
        AND (state='pending' OR (state='paid' AND intent_id=$3))`, [order, live, intent])
    return
  }
  // Only a pending order can transition. Retries, late success events for
  // refunded orders and expired sessions for other apps are harmless.
  await sql(`UPDATE public.aw_ad_payments SET state=$4, intent_id=$5, updated_at=now()
    WHERE order_id=$1 AND live=$2 AND checkout_id=$3 AND state='pending'`,
  [order, live, change.checkout, state, intent])
}
