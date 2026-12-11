'use client'

import { useEffect, useRef, useState } from 'react'
import * as copy from '@/lib/copy'
import { normSays, points, rageOf, totalOf, type Line } from '@/lib/copy'
import { addGame, readTally, saveTally, streakOn, type Tally } from '@/lib/tally'
import { beatsAfter, dealTricks, type Prank } from '@/lib/tricks'
import type { Mark, Move, Row, View } from '@/lib/types'
import { Board } from './Board'
import { HowToPlay } from './HowToPlay'
import { Keyboard } from './Keyboard'
import { Norm } from './Norm'
import { Results } from './Results'
import { Welcome } from './Welcome'

const TURN_OVER = 1000
const BEAT = 2300
const SPOTLIGHT = 2500

/** What is on screen while a guess plays out. It is not always the truth. */
type Scene = { rows: Row[]; rage: number }

export function Game({ start }: { start: View }) {
  const [view, setView] = useState(start)
  const [scene, setScene] = useState<Scene | null>(null)
  const [playing, setPlaying] = useState(start.rows.length > 0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [tally, setTally] = useState<Tally | null>(null)

  // Norm
  const [line, setLine] = useState<Line>(() => normSays(start))
  const [nag, setNag] = useState('')
  const [stamp, setStamp] = useState('')
  const [spotlight, setSpotlight] = useState('')
  const [complaints, setComplaints] = useState(0)
  const [doubts, setDoubts] = useState(0)
  const [rageQuits, setRageQuits] = useState(0)

  // Pranks
  const [tricks, setTricks] = useState(dealTricks)
  const [pulled, setPulled] = useState<{ prank: Prank; guess: number } | null>(null)
  const [seconds, setSeconds] = useState(0)

  const screen = useRef<HTMLElement>(null)

  const guesses = view.rows.length
  const over = !scene && view.status !== 'playing'
  const pranked = pulled?.guess === guesses
  const prank = !scene && pranked ? pulled.prank : undefined
  // Guess 6 gets its own treatment in submit.
  const upcoming = scene || pranked || guesses === 5 ? undefined : tricks.pranks[guesses - 1]
  const { rows, rage } = scene ?? {
    rows: view.rows,
    rage: view.status === 'playing' ? Math.min(5, rageOf(view) + complaints) : rageOf(view),
  }

  // Saved stats live in this browser, so they can only be read once the page is running.
  useEffect(() => setTally(readTally()), [])

  // Added again after every render, so the handler always sees the current draft and game.
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // He never stays in a good mood for long.
  useEffect(() => {
    if (line.look !== 'laughing' && line.look !== 'smug') return
    const timer = setTimeout(() => setLine({ ...line, look: 'mad' }), SPOTLIGHT)
    return () => clearTimeout(timer)
  }, [line])

  // Norm gets impatient when nobody is typing.
  useEffect(() => {
    if (!playing || busy || over) return
    const timer = setTimeout(() => setNag(copy.NAGS[guesses]), 20_000)
    return () => {
      clearTimeout(timer)
      setNag('')
    }
  }, [playing, busy, over, guesses, draft, line])

  // The fake timer.
  useEffect(() => {
    if (prank !== 'timer' || seconds === 0) return
    const tick = setTimeout(() => {
      setSeconds(seconds - 1)
      if (seconds === 1) setLine(copy.TIMES_UP)
    }, 1000)
    return () => clearTimeout(tick)
  }, [prank, seconds])

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return
    const key = event.key.toLowerCase()
    if (key === 'enter' && event.target instanceof HTMLButtonElement) return
    // A held-down Enter should not waste a guess.
    if (key === 'enter') return event.repeat ? undefined : press(key)
    if (key !== 'backspace' && !/^[a-z]$/.test(key)) return
    // Let go of any clicked button, or Enter would click it again instead of submitting the word.
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
    press(key === 'backspace' ? 'delete' : key)
  }

  function press(key: string) {
    if (!playing) return key === 'enter' ? setPlaying(true) : undefined
    if (busy || over) return
    if (key === 'enter') return scene ? undefined : submit()
    setSpotlight('')
    setDoubts(0)
    if (key === 'delete') return setDraft(draft.slice(0, -1))
    if (draft.length === 5) return

    const word = draft + key
    if (word.length === 1) pullFirstLetterPrank()
    if (word.length === 5 && upcoming === 'yoink') return yoink(word)
    setDraft(word)
  }

  function complain(complaint: Line) {
    setLine(complaint)
    setComplaints(complaints + 1)
  }

  /** Makes a move, or complains and returns null if it did not work. */
  async function play(move: Move) {
    setBusy(true)
    try {
      const response = await fetch('/api/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(move),
      })
      const result = await response.json()
      if (response.ok) return result as View
      complain({ says: result.error, means: "That didn't use up a guess." })
    } catch {
      complain(copy.NO_WIFI)
    } finally {
      setBusy(false)
    }
    return null
  }

  async function submit() {
    if (draft.length < 5) return complain(copy.TOO_SHORT)
    if (upcoming === 'autocorrect' && view.rows.every((row) => row.word !== copy.AUTOCORRECT)) return autocorrect()
    if (guesses === 5 && doubts < copy.DOUBTS.length) {
      setDoubts(doubts + 1)
      return setLine(copy.DOUBTS[doubts])
    }
    if (guesses === 5) await pretendToCheck()

    const next = await play({ type: 'guess', word: draft })
    if (next) await playOut(next)
  }

  /** Shows what a guess did one step at a time, so Norm is always talking about what just happened. */
  async function playOut(next: View) {
    const beats = beatsAfter(next, tricks.bluffs[next.rows.length - 3])
    const guess = { ...next.rows.at(-1)!, hiddenLies: 0, angry: false }
    const act = (marks: Mark[], rage: number) => setScene({ rows: [...view.rows, { ...guess, marks }], rage })

    act(beats[0].marks, rage)
    setLine({ says: '...' })
    setStamp('')
    setSpotlight('')
    setDraft('')
    setDoubts(0)
    setComplaints(0)
    await wait(TURN_OVER)

    for (const beat of beats) {
      act(beat.marks, beat.rage)
      if (beat.wiped) setScene({ rows: [], rage: beat.rage })
      setLine(beat)
      setStamp(beat.stamp)
      slam(beat.rage)
      await wait(BEAT)
    }

    setScene(null)
    setView(next)
    setLine(normSays(next))
    setStamp('')
    if (next.status !== 'playing') return finish(next)

    // Point at the tiles that just got caught lying.
    if (!next.rows.at(-2)?.lies.length) return
    setSpotlight('lie')
    await wait(SPOTLIGHT)
    setSpotlight('')
  }

  function finish(next: View) {
    const before = readTally()
    const after = addGame(before, next, totalOf(next))
    saveTally(after)
    setTally(after)
    setDraft('')
    if (after.played === before.played) return
    const lost = streakOn(before, next.day)
    if (next.status === 'won' && after.streak > 1) setLine(copy.wonStreak(after.streak))
    if (next.status === 'lost' && lost > 1) setLine(copy.lostStreak(lost, next.answer!))
  }

  /** Norm hits the table. Harder every time. */
  function slam(force: number) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const jolts = [0, -1, 1, -0.8, 0.6, -0.3, 0]
    const frames = jolts.map((jolt) => ({
      transform: `translate(${jolt * force * 2}px, ${jolt * force}px) rotate(${jolt * force * 0.25}deg)`,
    }))
    screen.current?.animate(frames, { duration: 450 })
    if (force) navigator.vibrate?.(force * 50)
  }

  // Pranks. There is at most one per guess, and Norm always says what he did.

  function pullFirstLetterPrank() {
    if (upcoming === 'keyboard') complain(copy.DROPPED_KEYBOARD)
    else if (upcoming === 'flip') complain(copy.FLIPPED_BOARD)
    else if (upcoming === 'timer') complain(copy.TIMER)
    else return
    setPulled({ prank: upcoming, guess: guesses })
    setSeconds(10)
  }

  async function yoink(word: string) {
    setPulled({ prank: 'yoink', guess: guesses })
    setBusy(true)
    setDraft(word)
    setSpotlight('typing')
    await wait(500)
    setDraft(word.slice(0, 4))
    complain(copy.yoink(word[4]))
    setBusy(false)
  }

  async function autocorrect() {
    setPulled({ prank: 'autocorrect', guess: guesses })
    setBusy(true)
    setLine(copy.AUTOCORRECTING)
    setSpotlight('typing')
    await wait(1200)
    for (let n = 1; n <= 5; n++) {
      setDraft(copy.AUTOCORRECT.slice(0, n) + draft.slice(n))
      await wait(220)
    }
    complain(copy.AUTOCORRECTED)
    await wait(600)
    setBusy(false)
  }

  async function pretendToCheck() {
    setBusy(true)
    for (const progress of copy.CHECKING) {
      setLine(progress)
      await wait(800)
    }
  }

  function rageQuit() {
    setRageQuits(rageQuits + 1)
    complain(copy.rageQuit(rageQuits + 1))
    slam(Math.min(6, rageQuits + 2))
  }

  async function askForHint() {
    const next = await play({ type: 'hint' })
    if (!next) return
    setView(next)
    setLine(copy.REAL_HINT)
  }

  async function playAgain() {
    const next = await play({ type: 'new' })
    if (!next) return
    setView(next)
    setLine(normSays(next))
    setTricks(dealTricks())
    setPulled(null)
    setRageQuits(0)
  }

  if (!playing) return <Welcome day={view.day} tally={tally} onPlay={() => setPlaying(true)} />

  return (
    <>
      <main className="game" ref={screen} data-rage={levelsUpTo(rage)} data-prank={prank} data-spotlight={spotlight || undefined}>
        <header>
          <HowToPlay />
          <h1>Angry Words</h1>
          <span>{points(totalOf(view))} points</span>
        </header>

        <section className="norm" aria-label="Norm">
          <Norm rage={rage} look={nag ? 'mad' : line.look} says={nag || line.says} />
          <div>
            <div className="speech" role="status">
              <p className="says" key={`${nag || line.says}${complaints}`} data-complaint={complaints || undefined}>
                {nag || line.says}
              </p>
              {line.means && <p className="means">{line.means}</p>}
            </div>
            {!over && (
              <div className="asks">
                <Hint
                  clue={view.clue}
                  onAsk={askForHint}
                  onTroll={() => setLine(copy.FAKE_HINT)}
                  disabled={busy || scene !== null}
                />
                <button type="button" className="rage-quit" onClick={rageQuit} disabled={busy || scene !== null}>
                  Rage quit
                </button>
              </div>
            )}
          </div>
        </section>

        <div className="table">
          <Board rows={rows} draft={draft} />
          {prank === 'timer' && seconds > 0 && (
            <p className="timer" key={seconds} aria-hidden="true">
              {seconds}
            </p>
          )}
          {stamp && (
            <p className="stamp" key={stamp} data-happy={line.look === 'happy' ? '' : undefined} aria-hidden="true">
              {stamp}
            </p>
          )}
        </div>

        {over ? (
          <Results
            view={view}
            tally={tally}
            rageQuits={rageQuits}
            onAgain={playAgain}
            onNoApology={() => setLine(copy.NO_APOLOGY)}
            busy={busy}
          />
        ) : (
          <Keyboard rows={rows} dropped={prank === 'keyboard'} onPress={press} />
        )}
      </main>
      <div className="fire" data-rage={levelsUpTo(rage)} />
    </>
  )
}

type HintProps = { clue: string | null; onAsk: () => void; onTroll: () => void; disabled: boolean }

/** The first hint is free because it is useless. */
function Hint({ clue, onAsk, onTroll, disabled }: HintProps) {
  const [trolled, setTrolled] = useState(false)
  if (clue) return <p className="hint">Hint: {clue}</p>

  function ask() {
    if (trolled) return onAsk()
    setTrolled(true)
    onTroll()
  }

  return (
    <button type="button" className="link hint" onClick={ask} disabled={disabled}>
      {trolled ? 'Real hint (−50 points)' : 'Ask for a hint'}
    </button>
  )
}

/** Rage 3 becomes "1 2 3", so in CSS [data-rage~='2'] means "rage 2 or more". */
const levelsUpTo = (rage: number) => [1, 2, 3, 4, 5, 6].slice(0, rage).join(' ')

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
