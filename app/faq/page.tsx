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
    a: 'Angry Words is a free daily 5-letter word game where every answer is an angry word, and Norm (the short-tempered host) lies on one tile per row while messing with your board and keyboard.',
  },
  {
    q: 'How do Norm’s lying tiles work?',
    a: 'Your first guess is always honest. After that, Norm fakes one tile color on each new row until your next guess exposes it. Tap the tile you think is lying before submitting your next word to catch him and block his next typing trick.',
  },
  {
    q: 'What are Wild Wednesday and No Lies Sunday?',
    a: 'Different days of the week add their own twist. On No Lies Sunday, every tile color is real all game. On Wild Wednesday, one secret letter per player stays gray on non-winning guesses so you have to figure out the word around it.',
  },
  {
    q: 'What do the rarity diamonds next to guesses mean?',
    a: 'Every submitted word in Daily and Practice gets a rarity diamond (Common, Uncommon, Rare, Epic, or Legendary) based on how rarely it shows up in everyday English. It is just for bragging rights and does not change colors or lies.',
  },
  {
    q: 'What is Hot Head multiplayer and Ranked 1v1?',
    a: 'Hot Head is a 2 to 8 player 3D rooftop party mode where you pass a furious Norm around by typing 5-letter words before he blows up. Play casual rooms with friends (1m 15s default clock) or jump into Ranked 1v1 Best of 3 duels to climb the Elo ladder and unlock high-rank cosmetics.',
  },
  {
    q: 'How do Heat and Conrad’s Legit Shop work?',
    a: 'You earn Heat by finishing Daily puzzles, practicing, and playing Hot Head or Ranked matches. Spend Heat at Conrad’s Legit Shop on 3D gear (also swappable in Customize player), Hot Head traps (Ink bomb, Cipher hex, Time thief), and power-ups (Truth lens, Truth serum, and Prank shield, up to 3 each).',
  },
  {
    q: 'When does the daily word reset?',
    a: 'A new daily Angry Word and fresh set of Norm tricks drop every day at midnight UTC. Once you finish today’s Daily, you can play unlimited Practice words or hop into Hot Head.',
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
