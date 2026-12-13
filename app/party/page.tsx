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
  title: 'Hot Head | Angry Words',
  description: 'Pass Norm around with your friends before he blows up.',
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
