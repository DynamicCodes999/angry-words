import { welcomeBack } from '@/lib/copy'
import { wordNumber } from '@/lib/days'
import { eventOn, nextEvent } from '@/lib/events'
import type { Tally } from '@/lib/tally'
import { HowToPlay } from './HowToPlay'
import { Cover, GameTitle, Mark } from './Menu'

type Props = { resume: string | null; day: string; tally: Tally | null; onPlay: () => void }

export function Welcome({ day, tally, onPlay, resume }: Props) {
  const greeting = !resume && tally ? welcomeBack(tally, day) : null
  const intro = eventOn(day)?.weekday === 0
    ? 'Six tries. Only angry words count. Today you can trust the colors.'
    : 'Six tries. Only angry words count. Watch out for Norm’s fake colors.'
  return (
    <main className="game welcome cover-menu">
      <Cover />
      <div className="choices">
        <GameTitle />
        <p className="intro">{greeting ?? intro}</p>
        <div className="menu">
          <button type="button" className="primary command" onClick={onPlay}>
            <Mark name="play" />
            {resume ?? `Play daily #${wordNumber(day)}`}
            <Mark name="arrow" />
          </button>
          <a href="/party" className="friends command">
            <Mark name="people" />
            Play with friends
            <Mark name="arrow" />
          </a>
        </div>
        <ThisWeek day={day} />
        <HowToPlay menu />
      </div>
    </main>
  )
}

function ThisWeek({ day }: { day: string }) {
  const event = eventOn(day)
  const next = nextEvent(day)!
  return (
    <p className="event">
      <strong><Mark name="bolt" />{event?.name ?? next.event.name}</strong>
      {event ? event.rule : next.ahead === 1 ? 'Starts tomorrow.' : `Starts in ${next.ahead} days.`}
    </p>
  )
}
