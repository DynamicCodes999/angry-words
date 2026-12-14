import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { InstagramButton } from '@/components/InstagramButton'
import '../privacy/privacy.css'

const OG_IMAGE = {
  url: '/opengraph-image.png',
  width: 1200,
  height: 630,
  alt: 'Angry Words daily word game and Hot Head 3D multiplayer',
}

export const metadata: Metadata = {
  title: 'FAQ & How to Play',
  description: 'How Angry Words works: Norm’s lying tiles, calling his bluff, Wild Wednesday, rarity diamonds, Hot Head 3D multiplayer, Ranked Elo, and Conrad’s Legit Shop.',
  alternates: {
    canonical: '/faq',
  },
  openGraph: {
    title: 'FAQ & How to Play | Angry Words',
    description: 'Learn how Norm’s lying tiles, Wild Wednesday, rarity diamonds, Hot Head 3D multiplayer, Ranked 1v1, and Conrad’s Legit Shop work.',
    url: '/faq',
    type: 'website',
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FAQ & How to Play | Angry Words',
    description: 'Learn how Norm’s lying tiles, Wild Wednesday, rarity diamonds, Hot Head 3D multiplayer, Ranked 1v1, and Conrad’s Legit Shop work.',
    images: ['/opengraph-image.png'],
  },
}

const FAQS = [
  {
    q: 'What is Angry Words?',
    a: 'Angry Words is a free daily 5-letter word game where every answer is an angry or hostile word, and Norm, the short-tempered host, lies on one tile per row while pulling pranks on your board and keyboard.',
  },
  {
    q: 'How do Norm’s lying tiles work?',
    a: 'Your first guess is always honest so you have something real to go on. After that, Norm fakes the color of one tile on each new row until your next guess exposes the real color. Tap the tile you think is lying before submitting your next word to call his bluff and earn bonus Heat.',
  },
  {
    q: 'What are Wild Wednesday and No Lies Sunday?',
    a: 'Every week has special daily twists. On No Lies Sunday, every tile color is honest all game. On Wild Wednesday, one secret letter per player stays gray on non-winning guesses so you have to deduce around it.',
  },
  {
    q: 'What do the rarity diamonds next to guesses mean?',
    a: 'Every submitted word in Daily and Practice gets a rarity badge (Common, Uncommon, Rare, Epic, or Legendary) based on how rarely that word appears in everyday English. Rare guesses show off your vocabulary without changing tile colors or lies.',
  },
  {
    q: 'What is Hot Head multiplayer and Ranked 1v1?',
    a: 'Hot Head is a 2 to 8 player 3D rooftop party mode where you pass a furious Norm around by typing 5-letter words before the timer runs out and he blows up. You can join casual rooms with friends or jump into Ranked 1v1 to climb the Elo leaderboard and unlock exclusive high-tier gear.',
  },
  {
    q: 'How do Heat and Conrad’s Legit Shop work?',
    a: 'You earn Heat by finishing Daily puzzles, practicing, and winning Hot Head or Ranked matches. Spend Heat at Conrad’s Legit Shop on 3D cosmetics, swappable Hot Head traps (like Ink Bomb, Cipher Hex, and Time Thief), and Truth Lens or Prank Shield power-ups (up to 3 owned at a time).',
  },
  {
    q: 'When does the daily word reset?',
    a: 'A fresh daily Angry Word and new set of Norm tricks drop every day at midnight UTC. After finishing today’s Daily, you can play unlimited Practice words or jump straight into Hot Head.',
  },
] as const

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map(item => ({
    '@type': 'Question',
    name: item.q,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.a,
    },
  })),
}

export default async function FaqPage() {
  const requestHeaders = await headers()
  const nonce = requestHeaders.get('x-nonce') ?? undefined

  return (
    <main className="policy-page">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="policy-sheet">
        <div className="policy-tools">
          <Link href="/">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5">
              <path d="M21 12Q11 11 3 12m8-8-8 8 8 8" />
            </svg>
            Back to Angry Words
          </Link>
          <InstagramButton />
        </div>

        <article>
          <div className="policy-title">
            <h1>FAQ &amp; How to Play</h1>
            <p>Everything you need to outsmart Norm.</p>
          </div>

          <p className="policy-intro">
            Angry Words is a free browser word game with a daily lying puzzle, 3D rooftop multiplayer in{' '}
            <Link href="/party">Hot Head</Link>, and swappable gear and traps in{' '}
            <Link href="/shop">Conrad&apos;s Legit Shop</Link>.
          </p>

          {FAQS.map(item => (
            <section key={item.q}>
              <h2>{item.q}</h2>
              <p>{item.a}</p>
            </section>
          ))}

          <section>
            <h2>Ready to play?</h2>
            <p>
              Jump into <Link href="/">today&apos;s Daily puzzle</Link>, challenge players in{' '}
              <Link href="/party">Hot Head &amp; Ranked 1v1</Link>, or browse{' '}
              <Link href="/shop">Conrad&apos;s Legit Shop</Link>.
            </p>
          </section>
        </article>
      </div>
    </main>
  )
}
