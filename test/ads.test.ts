import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adSettings, chooseRail } from '../lib/ads.ts'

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

test('the desktop test splits evenly, using a single side if only one is available', () => {
  for (let i = 0; i < 100; i++) {
    const units = { left: '1234567890', right: '2345678901' }
    assert.equal(chooseRail(units, i / 100), i < 50 ? 'left' : 'right')
    assert.equal(chooseRail({ left: units.left }, i / 100), 'left')
    assert.equal(chooseRail({ right: units.right }, i / 100), 'right')
    assert.equal(chooseRail({}, i / 100), undefined)
  }
})
