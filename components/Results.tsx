import { useEffect, useRef, useState } from 'react'
import { points, totalOf } from '@/lib/copy'
import { today, untilNextWord, wordNumber } from '@/lib/days'
import { eventOn } from '@/lib/events'
import { streakOn, type Tally } from '@/lib/tally'
import type { View } from '@/lib/types'
import { Leaderboard } from './Leaderboard'

const SQUARES = { hit: '🟩', near: '🟨', miss: '⬜', lie: '🟥' }

type Props = {
  view: View
  tally: Tally | null
  rageQuits: number
  onAgain: () => void
  onNoApology: () => void
  busy: boolean
}

export function Results({ view, tally, rageQuits, onAgain, onNoApology, busy }: Props) {
  const [copied, setCopied] = useState(false)
  const [owesApology, setOwesApology] = useState(false)
  const actions = useRef<HTMLDivElement>(null)

  // On a phone the card starts below the bottom of the screen.
  useEffect(() => {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
    actions.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  /** Phones get the share sheet, so the result goes straight into a group chat. Computers copy it. */
  async function share() {
    const text = resultText(view, rageQuits)
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // Closing the share sheet without sharing ends up here, which is fine.
    }
  }

  /** Losers have to say sorry before they get another word. */
  function again() {
    if (view.status === 'won' || owesApology) return onAgain()
    setOwesApology(true)
    onNoApology()
  }

  return (
    <section className="results" aria-label="Results">
      <p className="word-number">{view.daily ? `Daily word #${wordNumber(view.day)}` : 'Practice word'}</p>
      <h2>{view.status === 'won' ? 'Huge W' : 'Norm crashed out'}</h2>
      <p>
        <strong>{view.answer}</strong> {view.clue}
      </p>
      <div className="actions" ref={actions}>
        <button type="button" className="primary" onClick={again} disabled={busy}>
          {owesApology ? 'Sorry, Norm' : 'Run it back'}
        </button>
        <button type="button" onClick={share}>
          {copied ? 'Copied!' : 'Share'}
        </button>
      </div>
      <NextWord day={view.day} />
      {tally && (
        <dl className="stats">
          <div>
            <dt>Played</dt>
            <dd>{tally.played}</dd>
          </div>
          <div>
            <dt>Won</dt>
            <dd>{tally.played ? Math.round((100 * tally.won) / tally.played) : 0}%</dd>
          </div>
          <div>
            <dt>Streak</dt>
            <dd>{streakOn(tally, view.day)}</dd>
          </div>
          <div>
            <dt>Best</dt>
            <dd>{tally.best}</dd>
          </div>
        </dl>
      )}
      {view.daily && <Leaderboard view={view} />}
      <dl>
        {view.score.map(({ label, points: amount }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{points(amount)}</dd>
          </div>
        ))}
        <div className="total">
          <dt>Points this game</dt>
          <dd>{points(totalOf(view))}</dd>
        </div>
        {tally && (
          <div>
            <dt>All your points</dt>
            <dd>{points(tally.total)}</dd>
          </div>
        )}
      </dl>
    </section>
  )
}

/** Counts down to tomorrow's word, then offers it once it is out. */
function NextWord({ day }: { day: string }) {
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [])

  if (now === null) return null
  if (today(now) !== day) {
    return (
      <p className="next-word">
        The new word is out.{' '}
        <button type="button" className="link" onClick={() => location.reload()}>
          Play it
        </button>
      </p>
    )
  }
  return (
    <p className="next-word">
      New word in <time>{clock(untilNextWord(now))}</time>
    </p>
  )
}

/** 3,723,000 ms becomes "01:02:03". */
const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000)
  return [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')
}

/** The grid people paste to friends. Red squares are where the game lied. */
function resultText(view: View, rageQuits: number) {
  const tries = view.status === 'won' ? view.rows.length : 'X'
  const name = view.daily ? `Angry Words #${wordNumber(view.day)}` : 'Angry Words practice'
  const event = eventOn(view.day)
  const grid = view.rows.map(({ marks, lies }) => marks.map((m, i) => SQUARES[lies.some(({ at }) => at === i) ? 'lie' : m]).join(''))
  const shame = []
  if (view.status === 'lost') shame.push('I had to say sorry to Norm.')
  if (rageQuits) shame.push(`I hit Rage Quit ${rageQuits} ${rageQuits === 1 ? 'time' : 'times'}.`)
  return [`${name} ${tries}/6${event ? ` (${event.name})` : ''}`, ...grid, ...shame, location.origin].join('\n')
}
