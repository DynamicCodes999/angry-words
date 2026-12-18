import type { MetadataRoute } from 'next'
import { publicPaths, site } from '../lib/seo.ts'

export default function sitemap(): MetadataRoute.Sitemap {
  // A build is not a content change. Omit lastmod until we track revisions by page.
  return publicPaths.map(path => ({ url: site + path }))
}
