import type { MetadataRoute } from 'next'

const origin = process.env.APP_ORIGIN?.trim()
const site = origin && URL.canParse(origin) && new URL(origin).protocol === 'https:'
  ? new URL(origin).origin
  : 'https://angrywords.io'

const DISALLOW = ['/api/', '/admin', '/account', '/friends']

/** Welcome search engines, social preview bots, and AI discovery crawlers to index and promote Angry Words. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: DISALLOW,
      },
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
          'DuckDuckBot',
          'Applebot',
          'Twitterbot',
          'facebookexternalhit',
          'Discordbot',
          'Slackbot',
          'GPTBot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'ClaudeBot',
          'PerplexityBot',
          'Google-Extended',
        ],
        allow: '/',
        disallow: DISALLOW,
      },
    ],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  }
}
