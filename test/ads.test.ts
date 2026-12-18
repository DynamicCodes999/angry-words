import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adSettings, AD_SIZES } from '../lib/ads.ts'

const live = {
  NODE_ENV: 'production',
  VERCEL: '1',
  VERCEL_ENV: 'production',
  ADSENSE_ENABLED: 'true',
  NEXT_PUBLIC_ADSENSE_CLIENT: 'ca-pub-1234567890123456',
  NEXT_PUBLIC_ADSENSE_BOTTOM: '1234567890',
}

test('ad requests require an explicit production opt-in, publisher and valid unit', () => {
  assert.ok(adSettings(live).enabled)
  for (const [key, value] of Object.entries({
    NODE_ENV: 'development', VERCEL_ENV: 'preview', ADSENSE_ENABLED: 'false',
    NEXT_PUBLIC_ADSENSE_CLIENT: 'not-a-publisher', NEXT_PUBLIC_ADSENSE_BOTTOM: '123',
  })) assert.equal(adSettings({ ...live, [key]: value }).enabled, false)
  assert.equal(adSettings({ ...live, ADSENSE_ENABLED: undefined }).client, live.NEXT_PUBLIC_ADSENSE_CLIENT)
  assert.equal(adSettings({}).enabled, false)
})

test('verification is independent from serving and a publisher ID alone cannot load ads', () => {
  const review = { ...live, NEXT_PUBLIC_ADSENSE_BOTTOM: undefined, NEXT_PUBLIC_ADSENSE_TOP: '1234567890' }
  assert.equal(adSettings(review).client, live.NEXT_PUBLIC_ADSENSE_CLIENT)
  assert.equal(adSettings(review).enabled, false)
  assert.equal(adSettings({ ...live, VERCEL: undefined }).enabled, false)
  assert.equal(adSettings({ ...live, ADSENSE_ENABLED: undefined }).enabled, false)
})

test('each side has its own unit and both banner sizes fit the reserved layout', () => {
  const { units } = adSettings({ ...live, NEXT_PUBLIC_ADSENSE_LEFT: '1111111111', NEXT_PUBLIC_ADSENSE_RIGHT: '2222222222', NEXT_PUBLIC_ADSENSE_MOBILE: ' 3333333333 ' })
  assert.deepEqual(units, { left: '1111111111', right: '2222222222', bottom: '1234567890', mobile: '3333333333' })
  assert.deepEqual(AD_SIZES, {
    left: { width: 160, height: 600 }, right: { width: 160, height: 600 },
    bottom: { width: 728, height: 90 }, mobile: { width: 320, height: 50 },
  })
})

test('mobile can share a responsive bottom unit or be used alone, invalid IDs stay off', () => {
  assert.equal(adSettings(live).units.mobile, live.NEXT_PUBLIC_ADSENSE_BOTTOM)
  assert.equal(adSettings({ ...live, NEXT_PUBLIC_ADSENSE_MOBILE: 'bad' }).units.mobile, undefined)
  const mobile = adSettings({ ...live, NEXT_PUBLIC_ADSENSE_BOTTOM: '', NEXT_PUBLIC_ADSENSE_MOBILE: '9876543210' })
  assert.ok(mobile.enabled)
  assert.equal(mobile.units.bottom, undefined)
})
