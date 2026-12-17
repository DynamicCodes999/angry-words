import { useEffect, useMemo, useRef, useState } from 'react'
import { RememberChoice } from '@/components/Privacy'
import type { Calls } from '@/lib/calls'
import { evaluateChallenges, shareDramaLine } from '@/lib/challenges'
import { points, totalOf } from '@/lib/copy'
import { today, untilNextWord, wordNumber } from '@/lib/days'
import { eventOn } from '@/lib/events'
import { creditRage } from '@/lib/shop'
import { streakOn, type Tally } from '@/lib/tally'
import type { View } from '@/lib/types'
import { Leaderboard } from './Leaderboard'
import { AnswerTiles, Mark } from './Menu'
import { DailyReward } from './Rewards'
import { ShopButton, useShopPersistence } from './Shop'
import * as sound from './sound'

const SQUARES = { hit: '🟩', near: '🟨', miss: '⬜', lie: '🟥' }

type Props = {
  view: View
  tally: Tally | null
  rageQuits: number
  calls: Calls
  record: string
  onAgain: () => void
  onNoApology: () => void
  busy: boolean
}

export function Results({ view, tally, rageQuits, calls, record, onAgain, onNoApology, busy }: Props) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  const [owesApology, setOwesApology] = useState(false)
  const actions = useRef<HTMLDivElement>(null)
  const persistShop = useShopPersistence()

  const challenges = useMemo(
    () => (view.daily ? evaluateChallenges(view, calls, rageQuits) : []),
    [view, calls, rageQuits],
  )
  const challengeBonus = challenges.reduce((sum, c) => sum + (c.done ? c.reward : 0), 0)

  useEffect(() => {
    if (!view.daily) return
    for (const item of challenges) {
      if (item.done) creditRage(`challenge:${view.day}:${item.id}`, item.reward, persistShop)
    }
  }, [view.daily, view.day, challenges, persistShop])

  // On a phone the card starts below the bottom of the screen.
  useEffect(() => {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
    actions.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2400)
    return () => clearTimeout(timer)
  }, [copied])

  /** Phones get the share sheet, so the result goes straight into a group chat. Computers copy it. */
  async function share() {
    setManual('')
    const text = resultText(view, calls, rageQuits, record, challengeBonus)
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      sound.tap(5)
      setCopied(true)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setManual(text)
    }
  }

  /** Losers have to say sorry before they get another word. */
  function again() {
    if (view.status === 'won' || owesApology) return onAgain()
    setOwesApology(true)
    onNoApology()
  }

  return (
    <section className="results" aria-label="Results" data-outcome={view.status}>
      <div className="receipt">
        <span>{view.daily ? `Daily word #${wordNumber(view.day)}` : 'Practice word'}</span>
        <b><Mark name="bolt" /> {points(totalOf(view) + challengeBonus)} Heat</b>
      </div>
      <h2>{view.status === 'won' ? `You got it in ${view.rows.length}!` : 'Norm wins this one'}</h2>
      {view.answer && <AnswerTiles word={view.answer} />}
      <p>{view.clue}</p>
      {view.wild && <p className="wild-reveal">Your wild letter was <strong>{view.wild.toUpperCase()}</strong>.</p>}
      {record && <strong className="bluff-record">{record}</strong>}
      {challenges.length > 0 && (
        <ul className="results-challenges" aria-label="Daily challenges">
          {challenges.map((item) => (
            <li key={item.id} data-done={item.done || undefined}>
              <span>{item.done ? '✓' : '○'} {item.goal}</span>
              <b>{item.done ? `+🔥 ${item.reward}` : `🔥 ${item.reward}`}</b>
            </li>
          ))}
        </ul>
      )}
      <div className="actions" ref={actions}>
        <button type="button" className="primary" onClick={again} disabled={busy}>
          {owesApology ? 'Sorry, Norm' : view.daily ? 'Play practice' : 'Next word'}
        </button>
        <button type="button" onClick={share} aria-live="polite">
          <Mark name={copied ? 'check' : 'share'} />{copied ? 'Copied!' : 'Share'}
        </button>
      </div>
      <div className="results-shop">
        <ShopButton initialTab="powerups" />
      </div>
      {manual && (
        <label>Copy your result
          <textarea autoFocus readOnly onFocus={(e) => e.target.select()} rows={view.rows.length + 2} value={manual} />
        </label>
      )}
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
      {view.daily && tally && <DailyReward best={tally.best} streak={streakOn(tally, view.day)} />}
      <RememberChoice kind="stats" />
      {view.daily && <Leaderboard view={view} />}
      <dl>
        {view.score.map(({ label, points: amount }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{points(amount)}</dd>
          </div>
        ))}
        <div className="total">
          <dt>Heat this game</dt>
          <dd>{points(totalOf(view))}</dd>
        </div>
        {tally && (
          <div>
            <dt>All your Heat</dt>
            <dd>{points(tally.total)}</dd>
          </div>
        )}
      </dl>
      <a className="results-friends" href="/friends"><Mark name="people" /> Friends <Mark name="arrow" /></a>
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
function resultText(view: View, calls: Calls, rageQuits: number, record: string, challengeBonus: number) {
  const tries = view.status === 'won' ? view.rows.length : 'X'
  const name = view.daily ? `Angry Words #${wordNumber(view.day)}` : 'Angry Words practice'
  const event = eventOn(view.day)
  const heat = totalOf(view) + challengeBonus
  const drama = shareDramaLine(view, calls, rageQuits)
  const grid = view.rows.map(({ marks, lies }) => marks.map((m, i) => SQUARES[lies.some(({ at }) => at === i) ? 'lie' : m]).join(''))
  const tail: string[] = []
  if (!drama && record) tail.push(record)
  if (view.status === 'lost') tail.push('I had to say sorry to Norm.')
  return [
    `${name} ${tries}/6 · ${points(heat)} Heat${event ? ` (${event.name})` : ''}`,
    ...(drama ? [drama] : []),
    ...grid,
    ...tail,
    location.origin,
  ].join('\n')
}
