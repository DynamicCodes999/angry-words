import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adRegion } from '../lib/adRegion.ts'

test('only supported countries reported by Vercel can opt in', () => {
  for (const country of ['US', 'CA', 'AU', 'NZ']) {
    const headers = new Headers({ 'x-vercel-ip-country': country })
    assert.equal(adRegion(headers, true), 'available', country)
    assert.equal(adRegion(headers, false), 'region', country)
  }
})

test('missing, ambiguous and unsupported locations keep ads off', () => {
  assert.equal(adRegion(new Headers(), true), 'region')
  assert.equal(adRegion(new Headers({ 'cf-ipcountry': 'US' }), true), 'region')
  for (const country of ['', 'ZZ', 'us', 'USA', 'US, CA', 'DE', 'IS', 'LI', 'NO', 'GB', 'CH', 'JP']) {
    const headers = new Headers({ 'x-vercel-ip-country': country, 'cf-ipcountry': 'US' })
    assert.equal(adRegion(headers, true), 'region', country)
  }
})

test('Global Privacy Control overrides eligibility on every host', () => {
  for (const vercel of [true, false]) {
    const headers = new Headers({ 'Sec-GPC': '1' })
    assert.equal(adRegion(headers, vercel), 'signal')
    headers.set('x-vercel-ip-country', 'US')
    assert.equal(adRegion(headers, vercel), 'signal')
  }
})

test('a valid GPC signal survives duplicate fields and ignores partial matches', () => {
  const headers = new Headers({ 'x-vercel-ip-country': 'CA', 'Sec-GPC': '10' })
  assert.equal(adRegion(headers, true), 'available')
  headers.append('Sec-GPC', '1')
  assert.equal(adRegion(headers, true), 'signal')
})
