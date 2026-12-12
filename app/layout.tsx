import { adSettings } from '@/lib/ads'
import type { Metadata } from 'next'
import { Shantell_Sans } from 'next/font/google'
import './globals.css'
import './menu.css'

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

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={handwritten.variable}>
      <body>{children}</body>
    </html>
  )
}
