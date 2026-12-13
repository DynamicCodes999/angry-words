import { Analytics } from '@vercel/analytics/next'
import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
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
  : process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL

const ads = adSettings(process.env)

export const viewport: Viewport = {
  themeColor: '#fffcf5',
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  metadataBase: new URL(site || 'http://localhost:3000'),
  title: 'Angry Words',
  other: ads.client ? { 'google-adsense-account': ads.client } : {},
  description: 'A five-letter word game where every answer is an angry word and the game lies to you.',
  openGraph: {
    title: 'Angry Words',
    description: 'A five-letter word game where every answer is an angry word and the game lies to you.',
    type: 'website',
    siteName: 'Angry Words',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Angry Words',
    description: 'A five-letter word game where every answer is an angry word and the game lies to you.',
  },
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const eligibility = adRegion(await headers(), process.env.VERCEL === '1')
  return (
    <html lang="en" className={handwritten.variable}>
      <body>
        <PrivacyProvider analyticsEnabled={/^G-[A-Z0-9]{6,20}$/.test(process.env.FIREBASE_MEASUREMENT_ID ?? '')}
          availability={eligibility === 'signal' || ads.enabled ? eligibility : 'off'}>
          {children}
        </PrivacyProvider>
        <Analytics />
      </body>
    </html>
  )
}
