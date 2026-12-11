import { welcomeBack } from '@/lib/copy'
import { wordNumber } from '@/lib/days'
import { eventOn, nextEvent } from '@/lib/events'
import type { Tally } from '@/lib/tally'
import { HowToPlay } from './HowToPlay'
import { Norm } from './Norm'

type Props = { day: string; tally: Tally | null; onPlay: () => void }

export function Welcome({ day, tally, onPlay }: Props) {
  const greeting = tally && welcomeBack(tally, day)
  return (
    <main className="game welcome">
      <Norm rage={4} />
      <h1>Angry Words</h1>
      <p className="word-number">Daily word #{wordNumber(day)}</p>
      <p>{greeting ?? 'You get six tries to guess the angry word. Norm is going to lie to you the whole time.'}</p>
      <ThisWeek day={day} />
      <button type="button" className="primary" onClick={onPlay}>
        Play
      </button>
      <HowToPlay />
    </main>
  )
}

/** Today's event, or when the next one is, so there is a reason to come back. */
function ThisWeek({ day }: { day: string }) {
  const event = eventOn(day)
  if (event) {
    return (
      <p className="event">
        <strong>Today is {event.name}.</strong> {event.rule}
      </p>
    )
  }
  const next = nextEvent(day)!
  return (
    <p className="event">
      <strong>{next.event.name}</strong> is {next.ahead === 1 ? 'tomorrow' : `in ${next.ahead} days`}.
    </p>
  )
}
