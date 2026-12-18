import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import robots from '../app/robots.ts'
import sitemap from '../app/sitemap.ts'
import { jsonLd, pageMetadata, pages, preview, publicOrigin, publicPaths, site } from '../lib/seo.ts'

test('public URLs use the configured HTTPS origin and drop paths and query strings', () => {
  for (const value of [undefined, 'broken', 'http://localhost:3000', '//example.org', 'https://name@example.org/']) {
    assert.equal(publicOrigin(value), 'https://angrywords.io')
  }
  assert.equal(publicOrigin(' https://www.example.org/path?q=1#top '), 'https://www.example.org')
})

test('the sitemap includes all public sections and no account, invite, API or game state URLs', () => {
  const urls = sitemap().map(entry => entry.url)
  const paths = ['/', '/party', '/faq', '/five-letter-angry-words', '/hot-head-guide', '/shop', '/locker', '/privacy']
  assert.deepEqual(urls.sort(), paths.map(path => site + path).sort())
  assert.equal(robots().sitemap, site + '/sitemap.xml')
  assert.deepEqual(robots().rules, { userAgent: '*', allow: '/', disallow: '/api/' })
})

test('every public page has unique copy and its own canonical and share metadata', () => {
  const titles = new Set<string>()
  const descriptions = new Set<string>()
  for (const path of publicPaths) {
    const metadata = pageMetadata(path)
    const { title, description } = pages[path]
    titles.add(title)
    descriptions.add(description)
    assert.deepEqual(metadata.title, { absolute: title })
    assert.equal(metadata.description, description)
    assert.equal(metadata.alternates?.canonical, site + path)
    assert.equal(metadata.openGraph?.url, site + path)
    for (const card of [metadata.openGraph, metadata.twitter]) {
      assert.equal(card?.title, title)
      assert.equal(card?.description, description)
      assert.deepEqual(card?.images, [preview(path)])
    }
  }
  assert.equal(titles.size, publicPaths.length)
  assert.equal(descriptions.size, publicPaths.length)
})

test('room invites stay out of search and always share the public lobby', () => {
  const invite = pageMetadata('/party', true)
  assert.deepEqual(invite.robots, { index: false, follow: false })
  assert.deepEqual(invite.openGraph, pageMetadata('/party').openGraph)
  assert.equal(invite.alternates?.canonical, site + '/party')
})

test('the declared social images exist with the advertised dimensions', () => {
  const daily = preview('/')
  const party = preview('/party')
  assert.notEqual(daily.url, party.url)
  for (const image of [daily, party]) {
    const folder = image === daily ? 'app' : 'public'
    const png = readFileSync(new URL('../' + folder + new URL(image.url).pathname, import.meta.url))
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(png.readUInt32BE(16), image.width)
    assert.equal(png.readUInt32BE(20), image.height)
  }
})

test('JSON-LD preserves the original text without introducing HTML tags', () => {
  const example = { name: 'A < B & C > D', note: '</script>' }
  const encoded = jsonLd(example)
  assert.ok(!encoded.includes('<'))
  assert.deepEqual(JSON.parse(encoded), example)
})
