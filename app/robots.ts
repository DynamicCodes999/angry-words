import type { MetadataRoute } from 'next'
import { site } from '../lib/seo.ts'

export default function robots(): MetadataRoute.Robots {
  return {
    // Account pages must be crawlable for their noindex directive to be seen.
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: site + '/sitemap.xml',
  }
}
