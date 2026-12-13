import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
import { PrivacyProvider } from '@/components/Privacy'
import { headers } from 'next/headers'
import type { Metadata } from 'next'
import { Shantell_Sans } from 'next/font/google'
import './globals.css'
import './menu.css'
import './choices.css'

const handwritten = Shantell_Sans({ subsets: ['latin'], variable: '--handwritten' })

// Link previews need the site's full address. Vercel provides it, and dev falls back to localhost.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL

const ads = adSettings(process.env)

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : 'http://localhost:3000'),
  title: 'Angry Words',
  other: ads.client ? { 'google-adsense-account': ads.client } : {},
  description: 'A five-letter word game where every answer is an angry word and the game lies to you.',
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
      </body>
    </html>
  )
}
