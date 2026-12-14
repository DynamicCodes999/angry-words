import type { MetadataRoute } from 'next'

const origin = process.env.APP_ORIGIN?.trim()
const site = origin && URL.canParse(origin) && new URL(origin).protocol === 'https:'
  ? new URL(origin).origin
  : 'https://angrywords.io'

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date()
  return [
    {
      url: site,
      lastModified,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${site}/party`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${site}/shop`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${site}/faq`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${site}/privacy`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ]
}
