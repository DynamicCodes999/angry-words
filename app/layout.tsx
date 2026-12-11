import type { Metadata } from 'next'
import { Libre_Franklin, Shantell_Sans } from 'next/font/google'
import { headers } from 'next/headers'
import Script from 'next/script'
import './globals.css'

const plain = Libre_Franklin({ subsets: ['latin'], variable: '--plain' })
const handwritten = Shantell_Sans({ subsets: ['latin'], variable: '--handwritten' })

// Link previews need the site's full address. Vercel provides it, and dev falls back to localhost.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : 'http://localhost:3000'),
  title: 'Angry Words',
  description: 'A five-letter word game where every answer is an angry word and the game lies to you.',
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  const adClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT

  return (
    <html lang="en" className={`${plain.variable} ${handwritten.variable}`}>
      <body>
        {children}
        {adClient && (
          <Script
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adClient}`}
            crossOrigin="anonymous"
            nonce={nonce}
          />
        )}
      </body>
    </html>
  )
}
