import { Analytics } from '@vercel/analytics/next'
import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
import { GoogleAnalytics } from '@/components/GoogleAnalytics'
import { PrivacyProvider } from '@/components/Privacy'
import { headers } from 'next/headers'
import type { Metadata, Viewport } from 'next'
import { Shantell_Sans } from 'next/font/google'
import './globals.css'
import './menu.css'
import './choices.css'
import './shop.css'

const handwritten = Shantell_Sans({ subsets: ['latin'], variable: '--handwritten' })

// Use the same canonical host for shared images and Google sign-in after a domain change.
const origin = process.env.APP_ORIGIN?.trim()
const site = origin && URL.canParse(origin) && new URL(origin).protocol === 'https:'
  ? new URL(origin).origin
  : process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
    : 'https://angrywords.io'

const ads = adSettings(process.env)
const rawGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || process.env.FIREBASE_MEASUREMENT_ID?.trim() || ''
const gaMeasurementId = /^G-[A-Z0-9]{6,20}$/.test(rawGaId) ? rawGaId : undefined

const TITLE = 'Angry Words · Daily Lying Word Game'
const DESCRIPTION = 'Six tries. Every answer is an angry word, and Norm lies on one tile per row. Play the free daily word puzzle or battle friends in 3D Hot Head multiplayer and Ranked 1v1.'
const OG_IMAGE = {
  url: '/opengraph-image.png',
  width: 1200,
  height: 630,
  alt: 'Norm with his head on fire next to Angry Words tiles',
}

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Angry Words',
      url: site,
      description: DESCRIPTION,
    },
    {
      '@type': 'VideoGame',
      name: 'Angry Words',
      alternateName: 'Hot Head by Angry Words',
      url: site,
      image: `${site}/opengraph-image.png`,
      description: DESCRIPTION,
      genre: ['Word Game', 'Puzzle', 'Party Game'],
      playMode: ['SinglePlayer', 'MultiPlayer'],
      applicationCategory: 'Game',
      operatingSystem: 'Web Browser',
      inLanguage: 'en',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
      publisher: {
        '@type': 'Organization',
        name: 'Angry Words',
        url: site,
        sameAs: ['https://www.instagram.com/playangrywords/'],
      },
    },
  ],
}

export const viewport: Viewport = {
  themeColor: '#fffcf5',
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  metadataBase: new URL(site),
  applicationName: 'Angry Words',
  title: {
    default: TITLE,
    template: '%s | Angry Words',
  },
  description: DESCRIPTION,
  keywords: [
    'angry words',
    'daily word game',
    '5 letter word game',
    'wordle alternative',
    'free browser word game',
    'lying word game',
    'hot head multiplayer',
    'ranked word game',
    'party word game',
    'funny word puzzle',
    'norm angry words',
  ],
  category: 'games',
  alternates: {
    canonical: '/',
  },
  verification: {
    google: 'mrhtQlNK4heJlS8OTHJGc4Y0eYBKzPmzDUmZ6G2hRig',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  other: ads.client ? { 'google-adsense-account': ads.client } : {},
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
    type: 'website',
    siteName: 'Angry Words',
    locale: 'en_US',
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/opengraph-image.png'],
  },
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers()
  const nonce = requestHeaders.get('x-nonce') ?? undefined
  const eligibility = adRegion(requestHeaders, process.env.VERCEL === '1')
  const loadAutoAds = requestHeaders.get('x-ads-eligible') === '1' && Boolean(ads.client)
  return (
    <html lang="en" className={handwritten.variable}>
      <head>
        {loadAutoAds && ads.client && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ads.client}`}
            crossOrigin="anonymous"
            nonce={nonce}
          />
        )}
      </head>
      <body>
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <PrivacyProvider analyticsEnabled={Boolean(gaMeasurementId)}
          availability={eligibility === 'signal' || ads.enabled || ads.autoAds ? eligibility : 'off'}>
          <GoogleAnalytics measurementId={gaMeasurementId} nonce={nonce} />
          {children}
        </PrivacyProvider>
        <Analytics />
      </body>
    </html>
  )
}
