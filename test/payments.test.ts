import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import Stripe from 'stripe'
import { neonConfig } from '@neondatabase/serverless'

// Isolate both transports from deployed credentials before importing lib/db.
process.env.ANGRY_WORDS_DATABASE_URL = 'postgresql://example:example@mock.invalid/test'
const { checkoutParams, paymentConfig, startCheckout, verifyPayment, webhookConfig } = await import('../lib/payments.ts')
const { profileKey } = await import('../lib/db.ts')
const env = {
  NODE_ENV: 'development',
  APP_ORIGIN: 'http://localhost:3000',
  ANGRY_WORDS_STRIPE_SECRET_KEY: 'sk_test_mock',
  ANGRY_WORDS_STRIPE_WEBHOOK_SECRET: 'whsec_mock',
}
const config = paymentConfig(env)!
const order = randomUUID()
const session = {
  object: 'checkout.session', id: 'cs_test_example', livemode: false, mode: 'payment',
  metadata: checkoutParams(order, env.APP_ORIGIN).metadata, client_reference_id: order,
  currency: 'usd', amount_total: 500, status: 'complete', payment_status: 'paid', payment_intent: 'pi_example',
}
const completed = 'checkout.session.completed'
function signed(type: string, object: object, live = false) {
  const payload = JSON.stringify({ type, object: 'event', livemode: live, data: { object } })
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: config.webhook })
  return { payload, signature }
}
function read(type: string, object: object) {
  const { payload, signature } = signed(type, object)
  return verifyPayment(payload, signature, config)
}

test('billing requires app-specific credentials, a database and explicit live opt-in on production', () => {
  assert.equal(config.live, false)
  assert.equal(paymentConfig(env, false), null)
  assert.equal(paymentConfig({ ...env, APP_ORIGIN: 'https://game.example/path' }), null)
  assert.equal(paymentConfig({ ...env, ANGRY_WORDS_STRIPE_WEBHOOK_SECRET: '' }), null)
  assert.equal(paymentConfig({ ...env, ANGRY_WORDS_STRIPE_SECRET_KEY: '', STRIPE_SECRET_KEY: 'sk_test_example' }), null)
  const prod = { ...env, NODE_ENV: 'production', APP_ORIGIN: 'https://game.example', VERCEL: '1', VERCEL_ENV: 'production' }
  assert.equal(paymentConfig(prod), null)
  assert.equal(paymentConfig({ ...prod, VERCEL_ENV: 'preview' })?.live, false)
  const live = { ...prod, ANGRY_WORDS_STRIPE_SECRET_KEY: 'sk_live_mock' }
  assert.equal(paymentConfig(live), null)
  assert.equal(paymentConfig({ ...live, STRIPE_LIVE_ENABLED: 'true' })?.live, true)
  assert.equal(paymentConfig({ ...live, STRIPE_LIVE_ENABLED: 'true', VERCEL_ENV: 'preview' }), null)
})

test('pausing sales or rotating the API key preserves signed live confirmations and refunds', () => {
  const paused = {
    NODE_ENV: 'production', STRIPE_LIVE_ENABLED: 'false',
    ANGRY_WORDS_STRIPE_WEBHOOK_SECRET: env.ANGRY_WORDS_STRIPE_WEBHOOK_SECRET,
  }
  assert.equal(paymentConfig(paused), null)
  assert.equal(webhookConfig(paused, false), null)
  assert.equal(webhookConfig({ ...paused, ANGRY_WORDS_STRIPE_WEBHOOK_SECRET: '' }), null)
  const signing = webhookConfig(paused)!
  const paid = signed(completed, { ...session, livemode: true }, true)
  assert.equal(verifyPayment(paid.payload, paid.signature, signing)?.state, 'paid')
  const refund = signed('charge.refunded', {
    object: 'charge', metadata: session.metadata, amount: 500, currency: 'usd',
    amount_refunded: 500, refunded: true, payment_intent: session.payment_intent, livemode: true,
  }, true)
  assert.equal(verifyPayment(refund.payload, refund.signature, signing)?.state, 'refunded')
  const sandbox = signed(completed, session)
  assert.throws(() => verifyPayment(sandbox.payload, sandbox.signature, signing))
})

test('checkout is one $5 USD card payment and binds both Stripe objects to one server order', () => {
  const params = checkoutParams(order, env.APP_ORIGIN)
  assert.equal(params.mode, 'payment')
  assert.equal(params.line_items?.length, 1)
  assert.equal(params.line_items?.[0].quantity, 1)
  assert.equal(params.line_items?.[0].price_data?.unit_amount, 500)
  assert.equal(params.line_items?.[0].price_data?.currency, 'usd')
  assert.deepEqual(params.allowed_payment_method_types, ['card'])
  assert.deepEqual(params.metadata, params.payment_intent_data?.metadata)
  assert.equal(params.client_reference_id, order)
  assert.equal(params.success_url, env.APP_ORIGIN + '/account?checkout=complete')
})

test('checkout uses the signed-in profile, reuses an open session, and blocks a second purchase', async t => {
  const uid = 'TestCustomer'
  let saved = false
  let paid = false
  const sent: string[] = []
  const previous = neonConfig.fetchFunction
  t.after(() => { neonConfig.fetchFunction = previous })
  neonConfig.fetchFunction = async (_url: unknown, init: RequestInit) => {
    const { query, params } = JSON.parse(String(init?.body))
    if (query.includes('INSERT')) {
      assert.equal(params[0], profileKey(uid))
      return Response.json({
        fields: ['order_id', 'checkout_id', 'state'].map(name => ({ name, dataTypeID: 25 })),
        rows: [[order, saved ? session.id : null, paid ? 'paid' : 'pending']],
      })
    }
    assert.deepEqual(params, [order, session.id])
    saved = true
    return Response.json({ fields: [{ name: 'order_id', dataTypeID: 25 }], rows: [[order]] })
  }
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    sent.push(init.method!)
    assert.equal(new URL(url).hostname, 'api.stripe.com')
    if (init.method === 'POST') {
      assert.equal(new Headers(init.headers).get('idempotency-key'), 'aw-' + order)
      assert.equal(String(init.body).includes(uid), false)
    } else assert.ok(url.endsWith('/' + session.id))
    return Response.json({ ...session, status: 'open', url: 'https://checkout.stripe.com/c/mock' })
  })
  const first = await startCheckout(uid, config)
  assert.equal(first.status, 'open')
  assert.deepEqual(await startCheckout(uid, config), first)
  paid = true
  assert.equal((await startCheckout(uid, config)).status, 'paid')
  assert.deepEqual(sent, ['POST', 'GET'])
})

test('only a signed paid session in the correct mode, amount and product grants removal', () => {
  const { payload, signature } = signed(completed, session)
  const stale = Stripe.webhooks.generateTestHeaderString({ payload, secret: config.webhook, timestamp: 1 })
  assert.throws(() => verifyPayment(payload, stale, config))
  assert.throws(() => verifyPayment(payload + ' ', signature, config))
  assert.throws(() => verifyPayment(payload, signature, { ...config, live: true }))
  for (const invalid of [
    { currency: 'eur' }, { amount_total: 499 }, { mode: 'subscription' }, { payment_status: 'unpaid' },
    { status: 'open' }, { client_reference_id: randomUUID() }, { metadata: {} }, { livemode: true },
    { payment_intent: null },
  ]) assert.equal(read(completed, { ...session, ...invalid }), null)
  assert.equal(read('payment_intent.succeeded', session), null)
  assert.equal(read(completed, session)?.state, 'paid')
  assert.equal(read('checkout.session.expired', { ...session, status: 'expired' })?.state, 'expired')
})

test('partial refunds and unrelated charges cannot revoke the purchase', () => {
  const event = 'charge.refunded'
  const charge = {
    object: 'charge', metadata: session.metadata, amount: 500, currency: 'usd',
    amount_refunded: 500, refunded: true, payment_intent: session.payment_intent, livemode: false,
  }
  assert.equal(read(event, { ...charge, amount_refunded: 250 }), null)
  assert.equal(read(event, { ...charge, metadata: {} }), null)
  assert.equal(read(event, { ...charge, refunded: false }), null)
  assert.deepEqual(read(event, charge), { order, live: false, intent: session.payment_intent, state: 'refunded' })
})
