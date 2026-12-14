import type { Metadata } from 'next'
import { Party } from '@/components/Party'
import { PrivacyLinks } from '@/components/Privacy'
import { isRoomCode } from '@/lib/guard'
import { partyOn } from '@/lib/party'
import './table.css'
import './rooms.css'
import './room-settings.css'
import './best-guess.css'

export const metadata: Metadata = {
  title: 'Hot Head · 3D Multiplayer Word Game',
  description: 'Pass a furious Norm around the rooftop in 2 to 8 player Hot Head multiplayer or climb the Ranked 1v1 Elo ladder before he blows up. Throw tomatoes, pies, and custom traps in your browser.',
  alternates: {
    canonical: '/party',
  },
  openGraph: {
    title: 'Hot Head · 3D Multiplayer Word Game | Angry Words',
    description: 'Pass Norm around the rooftop with 2 to 8 players or climb the Ranked 1v1 Elo ladder before he explodes.',
    url: '/party',
    type: 'website',
    images: [{ url: '/opengraph-image.png', width: 1200, height: 630, alt: 'Hot Head 3D multiplayer word game by Angry Words' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Hot Head · 3D Multiplayer Word Game | Angry Words',
    description: 'Pass Norm around the rooftop with 2 to 8 players or climb the Ranked 1v1 Elo ladder before he explodes.',
    images: ['/opengraph-image.png'],
  },
}

type Props = { searchParams: Promise<{ code?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { code } = await searchParams
  const linked = typeof code === 'string' ? code.toUpperCase() : null
  return (
    <div className="page">
      {partyOn ? (
        <Party code={isRoomCode(linked) ? linked : null} />
      ) : (
        <main className="game welcome">
          <h1>Hot Head</h1>
          <p>Playing with friends isn&apos;t on yet. Check back soon.</p>
          <a className="daily-return" href="/?menu=1" referrerPolicy="no-referrer">Back to the daily word</a>
        </main>
      )}
      <PrivacyLinks />
    </div>
  )
}
