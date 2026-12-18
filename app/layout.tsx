import { Analytics } from '@vercel/analytics/next'
import { adSettings } from '@/lib/ads'
import { site } from '@/lib/seo'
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

const ads = adSettings(process.env)
const rawGaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || process.env.FIREBASE_MEASUREMENT_ID?.trim() || ''
const gaMeasurementId = /^G-[A-Z0-9]{6,20}$/.test(rawGaId) ? rawGaId : undefined

export const viewport: Viewport = {
  themeColor: '#fffcf5',
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  metadataBase: new URL(site),
  applicationName: 'Angry Words',
  title: { default: 'Angry Words', template: '%s | Angry Words' },
  category: 'games',
  verification: {
    google: 'mrhtQlNK4heJlS8OTHJGc4Y0eYBKzPmzDUmZ6G2hRig',
  },
  other: ads.client ? { 'google-adsense-account': ads.client } : {},
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers()
  const nonce = requestHeaders.get('x-nonce') ?? undefined
  const eligibility = adRegion(requestHeaders, process.env.VERCEL === '1')
  return (
    <html lang="en" className={handwritten.variable}>
      <body>
        <PrivacyProvider analyticsEnabled={Boolean(gaMeasurementId)}
          adPage={requestHeaders.get('x-ads-eligible') === '1'}
          availability={eligibility === 'signal' || ads.enabled ? eligibility : 'off'}>
          <GoogleAnalytics measurementId={gaMeasurementId} nonce={nonce} />
          {children}
        </PrivacyProvider>
        <Analytics />
      </body>
    </html>
  )
}
