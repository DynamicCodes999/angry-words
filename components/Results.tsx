import { useEffect, useMemo, useRef, useState } from 'react'
import { RememberChoice } from '@/components/Privacy'
import type { Calls } from '@/lib/calls'
import {
  activeChallenges,
  advanceGoals,
  evaluateChallenges,
  dailyChallenges,
  shareDramaLine,
} from '@/lib/challenges'
import { points, totalOf } from '@/lib/copy'
import { addDays, today, untilNextWord, wordNumber } from '@/lib/days'
import { eventOn } from '@/lib/events'
import { creditRage } from '@/lib/shop'
import { streakOn, type Tally } from '@/lib/tally'
import type { View } from '@/lib/types'
import { useGoalProgress } from './Goals'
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
  const { progress, persist } = useGoalProgress(view.day)
  // Once shown, freeze the pair this board was scored against. A different tab
  // can finish another round and change the active goals while this card is open.
  const [played, setPlayed] = useState<typeof progress>(null)
  const round = played ?? progress
  const challenges = useMemo(
    () => evaluateChallenges(view, calls, rageQuits, round ?? undefined),
    [view, calls, rageQuits, round],
  )
  const challengeBonus = challenges.reduce((sum, c) => sum + (c.done ? c.reward : 0), 0)
  const scored = progress?.last?.id === view.id
  const nextGoals = scored ? activeChallenges(view.day, progress) : []
  const fresh = nextGoals.filter(goal => !challenges.some(item => item.id === goal.id))

  useEffect(() => {
    if (!progress || played) return
    setPlayed(progress)
    if (!challengeBonus) return
    // Guest wallets are in memory. Reapply the receipt once on reload without rerolling goals.
    if (view.daily) {
      // Retain existing per-goal Daily receipts across the upgrade.
      for (const item of challenges) {
        if (item.done) creditRage(`challenge:${view.day}:${item.id}`, item.reward, persistShop)
      }
    } else {
      creditRage(`challenge:${view.id}`, challengeBonus, persistShop)
    }
    if (!scored) advanceGoals(view.day, challenges.filter(c => c.done).map(c => c.id), persist, view.id)
  }, [view.id, view.day, view.daily, challenges, challengeBonus, persistShop, persist, progress, played, scored])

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
      <div className="actions" ref={actions}>
        <button type="button" className="primary" onClick={again} disabled={busy}>
          {owesApology ? 'Sorry, Norm' : view.daily ? 'Play practice' : 'Next word'}
        </button>
        <button type="button" onClick={share} aria-live="polite">
          <Mark name={copied ? 'check' : 'share'} />{copied ? 'Copied!' : 'Share'}
        </button>
      </div>
      {manual && (
        <label>Copy your result
          <textarea autoFocus readOnly onFocus={(e) => e.target.select()} rows={view.rows.length + 2} value={manual} />
        </label>
      )}
      <details className="heat-details">
        <summary>Heat breakdown · {challenges.filter(item => item.done).length}/{challenges.length} goals</summary>
        <ul className="results-challenges" aria-label="Round goals">
          {challenges.map(item => (
            <li key={item.id} data-done={item.done || undefined}>
              <span>{item.done && <Mark name="check" />}{item.goal}</span>
              <b>{item.done ? `+${item.reward} Heat` : 'Missed'}</b>
            </li>
          ))}
        </ul>
        {fresh.length > 0 && <p className="goals-shuffled">Next round · {fresh[0].goal}</p>}
        <dl>
          {view.score.map(({ label, points: amount }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{points(amount)}</dd>
            </div>
          ))}
          {challengeBonus > 0 && <div><dt>Goals</dt><dd>+{challengeBonus}</dd></div>}
          <div className="total">
            <dt>Heat this game</dt>
            <dd>{points(totalOf(view) + challengeBonus)}</dd>
          </div>
          {tally && (
            <div>
              <dt>Lifetime game scores</dt>
              <dd>{points(tally.total)}</dd>
            </div>
          )}
        </dl>
      </details>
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
      <div className="result-links">
        <a className="results-friends" href="/friends"><Mark name="people" /> Friends</a>
        <ShopButton initialTab="powerups" />
      </div>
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
  const tomorrow = addDays(day, 1)
  const event = eventOn(tomorrow)
  return (
    <div className="next-word">
      <p>Next Daily in <time>{clock(untilNextWord(now))}</time></p>
      <p>{event ? <><b>{event.name}</b> · {event.rule}</> : <>Tomorrow’s goal · {dailyChallenges(tomorrow)[0].goal}</>}</p>
    </div>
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
