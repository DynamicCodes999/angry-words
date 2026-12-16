'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { callRecord, judgeCall, type Calls } from '@/lib/calls'
import * as copy from '@/lib/copy'
import { normSays, points, rageOf, totalOf, type Line } from '@/lib/copy'
import { today, untilNextWord } from '@/lib/days'
import { SettingsButton, usePrivacy } from '@/components/Privacy'
import { addGame, EMPTY_TALLY, readTally, saveTally, streakOn, type Tally } from '@/lib/tally'
import { beatsAfter, dealTricks, type Beat, type Prank } from '@/lib/tricks'
import type { Mark, Move, Row, View } from '@/lib/types'
import { Board } from './Board'
import { HowToPlay } from './HowToPlay'
import { editDraft, Keyboard, useGameKeys } from './Keyboard'
import { AnswerTiles, GameTitle } from './Menu'
import { eventOn, wordBonus } from '@/lib/events'
import { Norm } from './Norm'
import { levelsUpTo, scatterBoard, slam, tossNorm } from './rage'
import { Results } from './Results'
import { consumePowerup, creditRage, seedShopFromTally } from '@/lib/shop'
import { useShop, useShopPersistence } from './Shop'
import * as sound from './sound'
import { SoundButton } from './SoundButton'
import { Welcome } from './Welcome'
import { reportGuess } from './PlayAnalytics'

const TURN_OVER = 840
const SPOTLIGHT = 1800

/** What is on screen while a guess plays out. It is not always the truth. */
type Scene = { rows: Row[]; rage: number; effect?: Beat['effect'] }

export function Game({ start, initialMenu }: { start: View; initialMenu?: boolean }) {
  const router = useRouter()
  const [view, setView] = useState(start)
  const [scene, setScene] = useState<Scene | null>(null)
  const [playing, setPlaying] = useState(!initialMenu && start.rows.length > 0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const actionLock = useRef(false)
  const [tally, setTally] = useState<Tally | null>(null)
  const session = useRef(EMPTY_TALLY)
  const { choices, ready, storageAvailable } = usePrivacy()
  const rememberStats = ready && storageAvailable && choices.stats
  const persistShop = useShopPersistence()
  const shop = useShop()

  // Norm
  const [line, setLine] = useState<Line>(() => normSays(start))
  const [nag, setNag] = useState('')
  const [stamp, setStamp] = useState('')
  const [spotlight, setSpotlight] = useState('')
  const [complaints, setComplaints] = useState(0)
  const [doubts, setDoubts] = useState(0)
  const [invalid, setInvalid] = useState(0)
  const [trolled, setTrolled] = useState(false)
  const [rageQuits, setRageQuits] = useState(0)
  const [calls, setCalls] = useState<Calls>({})

  // Pranks
  const { day, daily, id } = view
  const tricks = useMemo(() => dealTricks({ day, daily, id }), [day, daily, id])
  const final = copy.lastGuess(tricks.index)
  const [pulled, setPulled] = useState<{ prank: Prank; guess: number } | null>(null)
  const [seconds, setSeconds] = useState(0)

  const screen = useRef<HTMLElement>(null)

  const guesses = view.rows.length
  const lastGuess = view.rows.at(-1)
  // A call can only be judged once the next accepted word has exposed it.
  // Deriving the reward from that row keeps it through edits and rejected guesses.
  const exposed = view.rows.at(-2)
  const verdict = exposed && judgeCall(exposed, calls[guesses - 2])
  const over = !scene && view.status !== 'playing'
  const pranked = pulled?.guess === guesses
  const prank = !scene && pranked ? pulled.prank : undefined
  const upcoming = scene || pranked || verdict === 'caught' ? undefined : tricks.pranks[guesses + 1]
  const { rows, rage } = scene ?? {
    rows: view.rows,
    rage: view.status === 'playing' ? Math.min(5, rageOf(view) + complaints) : rageOf(view),
  }

  // A result can arrive after a long animation, or be on screen when the player opts in.
  // Count it once in the selected store, never copying a revoked history back from memory.
  const result = view.status === 'playing' ? null : view
  useEffect(() => {
    if (!ready) return
    if (rememberStats) session.current = EMPTY_TALLY
    const before = rememberStats ? readTally() : session.current
    if (before.total > 0) seedShopFromTally(before.total, persistShop)
    if (!result || (result.daily ? before.lastDay >= result.day : before.lastPractice === result.id)) {
      setTally(before)
      return
    }

    // Older builds automatically saved completed practice scores without a round ID.
    // Migrate a pre-existing total when this browser reopens that results screen.
    const legacy = rememberStats && result === start && !result.daily && before.total > 0 && before.lastPractice === undefined
    const earned = legacy ? 0 : totalOf(result)
    const after = addGame(before, result, earned)
    if (rememberStats) saveTally(after)
    else session.current = after
    setTally(after)
    if (earned > 0) creditRage(`solo:${result.id}`, earned, persistShop)

    if (!result.daily) return
    const lost = streakOn(before, result.day)
    if (result.status === 'won' && after.streak > 1) setLine(copy.wonStreak(after.streak))
    else if (result.status === 'lost' && lost > 1) setLine(copy.lostStreak(lost, result.answer!))
    else setLine(normSays(result))
  }, [ready, rememberStats, result, start])

  useGameKeys(press)

  useEffect(() => {
    if (view.status !== 'playing') return
    if (verdict === 'caught') {
      sound.caught()
      tossNorm(screen.current)
    }
    if (verdict === 'missed') {
      sound.missed()
      scatterBoard(screen.current, guesses)
    }
  }, [verdict, guesses, view.status])

  // Sync only when the server delivers a new `start` prop (such as after midnight UTC
  // or a mobile bfcache refresh). Never revert local wins, losses, or Practice games
  // back to the initial `start` prop from when the page first mounted.
  const lastStart = useRef(start)
  useEffect(() => {
    if (start === lastStart.current) return
    lastStart.current = start
    if (scene || actionLock.current) return
    if (start.id !== view.id) {
      setView(start)
      setLine(normSays(start))
      setDraft('')
      setInvalid(0)
      setStamp('')
      setSpotlight('')
      setDoubts(0)
      setPulled(null)
      setCalls({})
      setComplaints(0)
      return
    }
    if (start.rows.length > view.rows.length || (start.status !== 'playing' && view.status === 'playing')) {
      setView(start)
      setLine(normSays(start))
      setDraft('')
      setInvalid(0)
      setStamp('')
      setSpotlight('')
    }
  }, [start, scene, view.id, view.status, view.rows.length])

  // Sleeping tabs can miss midnight, and mobile back/forward cache can restore an older board.
  useEffect(() => {
    if (busy || scene || (playing && over)) return
    const refreshIfDue = () => {
      if (!document.hidden && today() > day) router.refresh()
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted || today() > day) router.refresh()
    }
    refreshIfDue()
    const timer = setTimeout(refreshIfDue, untilNextWord() + 100)
    document.addEventListener('visibilitychange', refreshIfDue)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refreshIfDue)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [day, busy, scene, playing, over, router])

  // He never stays in a good mood for long.
  useEffect(() => {
    if (line.look !== 'laughing' && line.look !== 'smug') return
    const timer = setTimeout(() => setLine({ ...line, look: 'mad' }), SPOTLIGHT)
    return () => clearTimeout(timer)
  }, [line])

  // Norm gets impatient when nobody is typing.
  useEffect(() => {
    if (!playing || busy || over) return
    const timer = setTimeout(() => setNag(copy.NAGS[(Math.abs(tricks.index) + guesses) % copy.NAGS.length]), 20_000)
    return () => {
      clearTimeout(timer)
      setNag('')
    }
  }, [playing, busy, over, guesses, draft, line, tricks.index])

  // The fake timer.
  useEffect(() => {
    if (!playing || prank !== 'timer' || seconds === 0) return
    sound.tick(seconds <= 3)
    const tick = setTimeout(() => {
      setSeconds(seconds - 1)
      if (seconds === 1) setLine(copy.TIMES_UP)
    }, 1000)
    return () => clearTimeout(tick)
  }, [playing, prank, seconds])

  function press(key: string) {
    if (!playing) return key === 'enter' ? setPlaying(true) : undefined
    if (busy || actionLock.current || over || scene) return
    if (key === 'enter') return submit()
    if (invalid) {
      setInvalid(0)
      // Keep the current effect or earned reprieve visible while the player edits.
      const persistent = prank && prank !== 'yoink' && prank !== 'autocorrect' && prank !== 'timer'
      setLine(persistent ? copy.FIRST_LETTER[prank] : normSays(view, calls[guesses - 2]))
    }
    setSpotlight('')
    setDoubts(0)
    const word = editDraft(draft, key, invalid)
    if (word === draft) return
    if (key === 'delete') {
      sound.erase()
      return setDraft(word)
    }
    sound.tap(word.length)
    if (word.length === 1) pullFirstLetterPrank()
    if ((prank === 'quake' || (word.length === 1 && upcoming === 'quake')) && word.length < 5) {
      slam(screen.current?.querySelector('.table') ?? null, 3)
    }
    if (word.length === 5 && upcoming === 'yoink') return yoink(word)
    setDraft(word)
  }

  function complain(complaint: Line) {
    setLine(complaint)
    setComplaints(complaints + 1)
  }

  function callBluff(at: number) {
    if (!lastGuess?.hiddenLies || busy || scene || over) return
    sound.tap(4)
    const row = guesses - 1
    setCalls(current => ({ ...current, [row]: current[row] === at ? undefined : at }))
  }

  /** Makes a move, or complains and returns null if it did not work. */
  async function play(move: Move) {
    setBusy(true)
    try {
      const response = await fetch('/api/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-angry-game': view.id },
        body: JSON.stringify(move),
      })
      if (response.status === 409) {
        const synced = await response.json().catch(() => null) as { view?: View } | null
        if (synced?.view) {
          setScene(null)
          setDraft('')
          setStamp('')
          setSpotlight('')
          setInvalid(0)
          setView(synced.view)
          setLine(normSays(synced.view))
          return null
        }
        window.location.reload()
        return null
      }
      const result = await response.json()
      if (response.ok) {
        const next = result as View
        // Another tab can advance this puzzle. A pick only belongs to its original word.
        if (view.rows.some((row, i) => next.rows[i]?.word !== row.word)) setCalls({})
        return next
      }
      if (move.type === 'guess') {
        sound.nope()
        setInvalid((n) => n + 1)
      }
      complain({ says: result.error, means: "That didn't use up a guess." })
    } catch {
      complain(copy.NO_WIFI)
    } finally {
      setBusy(false)
    }
    return null
  }

  async function submit() {
    if (actionLock.current) return
    if (draft.length < 5) {
      sound.nope()
      setInvalid((n) => n + 1)
      return complain(copy.TOO_SHORT)
    }
    if (upcoming === 'autocorrect' && draft !== copy.AUTOCORRECT) return autocorrect()
    if (guesses === 5 && doubts < final.questions.length) {
      setDoubts(doubts + 1)
      return setLine(final.questions[doubts])
    }
    actionLock.current = true
    try {
      if (guesses === 5 && final.stall.length) await pretendToCheck()
      const next = await play({ type: 'guess', word: draft })
      if (next) {
        reportGuess(next)
        await playOut(next)
      }
    } finally {
      actionLock.current = false
    }
  }

  /** Shows what a guess did one step at a time, so Norm is always talking about what just happened. */
  async function playOut(next: View) {
    try {
      const beats = beatsAfter(next, tricks.bluffs[next.rows.length])
      const guess = { ...next.rows.at(-1)!, hiddenLies: 0, angry: false }
      const act = (marks: Mark[], rage: number, effect?: Beat['effect']) => {
        const row = { ...guess, marks }
        const rows = effect === 'wipe' ? [] : [...view.rows, row]
        if (effect === 'double') rows.push(row)
        setScene({ rows, rage, effect })
      }

      act(beats[0].marks, rage)
      sound.flip(beats[0].marks)
      setInvalid(0)
      setLine({ says: 'let me see that.' })
      setStamp('')
      setSpotlight('')
      setDraft('')
      setDoubts(0)
      setComplaints(0)
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!reduced) await wait(TURN_OVER)

      for (let i = 0; i < beats.length; i++) {
        const beat = beats[i]
        act(beat.marks, beat.rage, beat.effect)
        setLine(beat)
        setStamp(beat.stamp)
        const deadpan = Boolean(beat.effect)
        if (!deadpan) slam(screen.current, beat.rage)
        if (beats.length > 1) {
          if (i === 0 && beat.effect === 'win') sound.win()
          else if (i === 0 && beat.effect === 'loss') sound.lose()
          else if (i === 0 && beat.effect === 'ban') sound.nope()
          else if (i > 0) sound.bluff(true)
          else if (!deadpan) sound.bluff(false)
        }
        if (i === beats.length - 1) {
          if (next.status === 'won') sound.win()
          else if (next.status === 'lost') sound.lose()
        }
        const hold = beat.effect === 'wipe' || beat.effect === 'quit' || beat.effect === 'ban'
          ? (reduced ? 1400 : 3200)
          : beat.effect === 'win' || beat.effect === 'loss' || beat.effect === 'tax' || beat.effect === 'spoiler' || beat.effect === 'double'
            ? (reduced ? 1300 : 2800)
            : beats.length > 1 || next.status !== 'playing'
              ? 1700
              : reduced ? 600 : 1050
        await wait(hold)
      }
    } finally {
      setScene(null)
      setView(next)
      setStamp('')
    }
    const sameRow = next.rows.length === guesses + 1 && next.rows.at(-2)?.word === lastGuess?.word
    setLine(normSays(next, sameRow ? calls[guesses - 1] : undefined))
    if (next.status !== 'playing') return

    // Point at the tiles that just got caught lying.
    const revealed = next.rows.at(-2)
    if (!revealed?.lies.length) return
    if (!(sameRow && judgeCall(revealed, calls[guesses - 1]))) sound.lie()
    setSpotlight('lie')
    await wait(SPOTLIGHT)
    setSpotlight('')
  }

  // Pranks. There is at most one per guess, and Norm always says what he did.

  function pullFirstLetterPrank() {
    if (!upcoming || upcoming === 'yoink' || upcoming === 'autocorrect') return
    complain(copy.FIRST_LETTER[upcoming])
    setPulled({ prank: upcoming, guess: guesses })
    if (upcoming === 'timer') setSeconds(10)
    else sound.prank(upcoming)
  }

  async function yoink(word: string) {
    setPulled({ prank: 'yoink', guess: guesses })
    setBusy(true)
    setDraft(word)
    setSpotlight('typing')
    await wait(500)
    sound.prank('yoink')
    setDraft(word.slice(0, 4))
    complain(copy.yoink(word[4]))
    setBusy(false)
  }

  async function autocorrect() {
    setPulled({ prank: 'autocorrect', guess: guesses })
    setBusy(true)
    setLine(copy.AUTOCORRECTING)
    setSpotlight('typing')
    sound.prank('autocorrect')
    await wait(800)
    for (let n = 1; n <= 5; n++) {
      sound.tap(n)
      setDraft(copy.AUTOCORRECT.slice(0, n) + draft.slice(n))
      await wait(140)
    }
    setLine({ says: 'there, you meant RELAX', look: 'smug' })
    await wait(800)
    setDraft(draft)
    complain(copy.AUTOCORRECTED)
    setBusy(false)
  }

  async function pretendToCheck() {
    setBusy(true)
    for (const progress of final.stall) {
      setLine(progress)
      await wait(470)
    }
  }

  async function rageQuit() {
    if (actionLock.current || busy || scene !== null) return
    // 50% chance Rage Quit actually works and forfeits the round!
    if (Math.random() < 0.5) {
      actionLock.current = true
      try {
        sound.lose()
        const next = await play({ type: 'forfeit' })
        if (next) {
          setView(next)
          setLine({ says: 'WAIT, THAT ACTUALLY WORKED?! BYE THEN.', means: 'Whoa, the 50/50 Rage Quit actually worked.', look: 'laughing' })
          slam(screen.current, 5)
        }
      } finally {
        actionLock.current = false
      }
      return
    }
    sound.rageQuit()
    setRageQuits(rageQuits + 1)
    complain(copy.rageQuit(rageQuits + 1))
    const force = Math.min(6, rageQuits + 2)
    slam(screen.current?.querySelector('.table') ?? null, force)
    scatterBoard(screen.current, force)
  }

  async function askForHint() {
    const next = await play({ type: 'hint' })
    if (!next) return
    sound.tap(5)
    setInvalid(0)
    setView(next)
    setLine(copy.realHint(view.day))
  }

  async function useTruthLens() {
    if (!lastGuess?.hiddenLies || shop.powerups.truth <= 0) return
    const next = await play({ type: 'truth' })
    if (!next) return
    consumePowerup('truth', persistShop)
    sound.caught()
    setView(next)
    setSpotlight('lie')
    setLine({ says: 'hey! no peeking under my tiles!!', means: 'Truth lens exposed Norm’s hidden lie.', look: 'mad' })
  }

  async function useTruthSerum() {
    if (shop.powerups.serum <= 0 || busy || scene !== null) return
    const next = await play({ type: 'serum' })
    if (!next) return
    consumePowerup('serum', persistShop)
    sound.caught()
    setView(next)
    setLine({ says: 'blegh! okay fine, no lies for 2 guesses!!', means: 'Truth serum turned off Norm’s lies for your next 2 guesses.', look: 'mad' })
  }

  function usePrankShield() {
    if (!prank || shop.powerups.shield <= 0) return
    if (!consumePowerup('shield', persistShop)) return
    sound.caught()
    setPulled(null)
    setSeconds(0)
    setLine({ says: 'ugh, you’re no fun.', means: 'Prank shield canceled Norm’s trick for this row.', look: 'mad' })
  }

  async function playAgain() {
    if (actionLock.current || busy) return
    actionLock.current = true
    try {
      const next = await play({ type: 'new' })
      if (!next) return
      setScene(null)
      setDraft('')
      setInvalid(0)
      setStamp('')
      setSpotlight('')
      setDoubts(0)
      setView(next)
      setLine(normSays(next))
      setPulled(null)
      setCalls({})
      setRageQuits(0)
      setTrolled(false)
      setComplaints(0)
      window.scrollTo(0, 0)
    } finally {
      actionLock.current = false
    }
  }

  if (!playing) {
    const resume = over ? 'View results' : !view.daily ? 'Resume practice' : guesses || draft || trolled || view.clue ? 'Resume daily' : null
    return <Welcome day={view.day} resume={resume} tally={tally} onPlay={() => { setPlaying(true); window.scrollTo(0, 0) }} />
  }

  const todayEvent = view.daily ? eventOn(view.day) : undefined
  return (
    <>
      <main className="game" ref={screen} data-rage={levelsUpTo(rage)} data-prank={prank} data-letters={prank ? draft.length : undefined}
        data-bluff={scene?.effect} data-spotlight={spotlight || undefined}>
        <header>
          <div className="game-tools">
            <SettingsButton />
            <SoundButton />
            <HowToPlay />
          </div>
          <GameTitle disabled={busy || !!scene} onMenu={() => setPlaying(false)} />
          <span className="score">
            {scene?.effect === 'tax' ? '-250' : points(scene?.effect === 'wipe' ? 0 : totalOf(view))} <span>Heat</span>
          </span>
        </header>
        {todayEvent && !over && (
          <div className="day-event" role="note" data-event={todayEvent.weekday}>
            <strong>
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 1.5 12.4 7l5.8.6-4.4 3.8 1.3 5.7L10 14l-5.1 3.1 1.3-5.7-4.4-3.8L7.6 7Z" />
              </svg>
              {todayEvent.name}
            </strong>
            <span>{todayEvent.rule}</span>
          </div>
        )}

        <section className="norm" aria-label="Norm">
          <Norm rage={rage} look={nag ? 'mad' : line.look} says={nag || line.says} />
          <div>
            <div className="speech" role="status">
              <p className="says" key={`${nag || line.says}${complaints}`} data-complaint={complaints || undefined}>
                {nag || line.says}
              </p>
              {line.means && <p className="means">{line.means}</p>}
            </div>
            {!over && scene?.effect !== 'win' && scene?.effect !== 'loss' && scene?.effect !== 'quit' && scene?.effect !== 'ban' && (
              <div className="asks">
                <Hint
                  clue={scene?.effect === 'wipe' ? null : view.clue}
                  onAsk={askForHint}
                  cost={wordBonus(view.day)}
                  trolled={scene?.effect === 'wipe' ? false : trolled}
                  onTroll={() => { sound.missed(); setTrolled(true); setLine(copy.fakeHint(tricks.index)) }}
                  disabled={busy || scene !== null}
                />
                <button type="button" className="rage-quit" onClick={rageQuit} disabled={busy || scene !== null}>
                  Rage quit
                </button>
                {(view.honestLeft ?? 0) > 0 && (
                  <span className="honest-pill" role="status">
                    🧪 Honest ({view.honestLeft} left)
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        <div className="table" data-daily="">
          <span role="status" className="sr-only">{lastGuess?.rarity && `${lastGuess.word}, ${lastGuess.rarity}`}</span>
          <Board rows={rows} draft={draft} bonus={wordBonus(view.day)} active={(!scene || scene.effect === 'wipe') && !over} invalid={invalid}
            echo={prank === 'echo'} cipher={prank === 'wingdings' ? tricks.index : undefined}
            calls={calls} onCall={!busy && !scene && !over ? callBluff : undefined} />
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
          {scene?.effect === 'quit' && (
            <div className="bluff-modal bluff-quit" role="status">
              <span className="bluff-spinner" aria-hidden="true" />
              <strong>Host disconnected</strong>
              <p>Norm walked out. Looking for another host…</p>
            </div>
          )}
          {scene?.effect === 'ban' && (
            <div className="bluff-modal bluff-ban" role="alert">
              <span className="bluff-code">ERROR 403 · ACCOUNT SUSPENDED</span>
              <strong>You&apos;ve been banned from Angry Words</strong>
              <p>Reason: That guess was so bad our servers flagged it. Appeal denied.</p>
            </div>
          )}
          {scene?.effect === 'tax' && (
            <div className="bluff-modal bluff-tax" role="status">
              <span className="bluff-code">HEAT GARNISHMENT</span>
              <strong>Balance wiped: -100% Heat</strong>
              <p>Norm took your Heat for rent and emotional damages.</p>
            </div>
          )}
          {scene?.effect === 'spoiler' && (
            <div className="bluff-modal bluff-spoiler" role="status">
              <span className="bluff-code">ROUND VOIDED · WORD LEAKED</span>
              <AnswerTiles word="pizza" />
              <p>Norm spoiled today&apos;s word. Closing puzzle…</p>
            </div>
          )}
        </div>

        {over ? (
          <Results
            view={view}
            tally={tally}
            rageQuits={rageQuits}
            record={callRecord(view.rows, calls)}
            onAgain={playAgain}
            onNoApology={() => { sound.nope(); setLine(copy.NO_APOLOGY) }}
            busy={busy}
          />
        ) : scene?.effect === 'win' || scene?.effect === 'loss' ? (
          <section className="results bluff-results" aria-label="Results" data-outcome={scene.effect === 'win' ? 'won' : 'lost'}>
            <div className="receipt">
              <span>{view.daily ? 'Daily word' : 'Practice word'}</span>
              <b>{scene.effect === 'win' ? '+500 Heat' : '0 Heat'}</b>
            </div>
            <h2>{scene.effect === 'win' ? `You got it in ${rows.length}!` : 'Norm wins this one'}</h2>
            <AnswerTiles word={scene.effect === 'win' ? (rows.at(-1)?.word ?? 'wrath') : 'sloth'} />
            <p>{scene.effect === 'win' ? 'Nice solve. Saving your streak…' : 'Out of tries. Come back tomorrow.'}</p>
            <div className="actions">
              <button type="button" className="primary" disabled>{view.daily ? 'Play practice' : 'Next word'}</button>
              <button type="button" disabled>Share</button>
            </div>
          </section>
        ) : (
          <div className="daily-keys">
            <div className="powerup-dock" role="group" aria-label="Power-ups">
              {shop.powerups.truth > 0 ? (
                <button
                  type="button"
                  className="powerup-btn"
                  data-ready={(lastGuess?.hiddenLies ?? 0) > 0 || undefined}
                  title={(lastGuess?.hiddenLies ?? 0) > 0 ? 'Expose Norm’s hidden lie now' : 'Available once a dashed lying row appears'}
                  onClick={useTruthLens}
                  disabled={busy || scene !== null || (lastGuess?.hiddenLies ?? 0) === 0}
                >
                  🔍 Truth lens ({shop.powerups.truth}/3)
                </button>
              ) : (
                <Link className="powerup-btn powerup-empty" href="/shop?tab=powerups" title="Buy Truth lens in Conrad’s Shop">
                  🔍 Truth lens (0)
                </Link>
              )}
              {shop.powerups.serum > 0 ? (
                <button
                  type="button"
                  className="powerup-btn"
                  data-ready="true"
                  title="Remove all of Norm’s lies for your next 2 guesses"
                  onClick={useTruthSerum}
                  disabled={busy || scene !== null}
                >
                  🧪 Truth serum ({shop.powerups.serum}/3)
                </button>
              ) : (
                <Link className="powerup-btn powerup-empty" href="/shop?tab=powerups" title="Buy Truth serum in Conrad’s Shop">
                  🧪 Truth serum (0)
                </Link>
              )}
              {shop.powerups.shield > 0 ? (
                <button
                  type="button"
                  className="powerup-btn"
                  data-ready={Boolean(prank) || undefined}
                  title={prank ? 'Cancel Norm’s active typing prank now' : 'Available when Norm pulls a typing prank'}
                  onClick={usePrankShield}
                  disabled={busy || scene !== null || !prank}
                >
                  🛡️ Prank shield ({shop.powerups.shield}/3)
                </button>
              ) : (
                <Link className="powerup-btn powerup-empty" href="/shop?tab=powerups" title="Buy Prank shield in Conrad’s Shop">
                  🛡️ Prank shield (0)
                </Link>
              )}
            </div>
            <Keyboard rows={prank === 'blackout' ? [] : rows} dropped={prank === 'keyboard'}
              cipher={prank === 'wingdings' ? tricks.index : undefined}
              scramble={prank === 'scramble' ? tricks.index * 17 + draft.length : undefined}
              onPress={press} ready={draft.length === 5} disabled={busy || !!scene} />
          </div>
        )}
      </main>
      <div className="fire" data-rage={levelsUpTo(rage)} />
    </>
  )
}

type HintProps = { trolled: boolean; cost: number; clue: string | null; onAsk: () => void; onTroll: () => void; disabled: boolean }

/** The first hint is free because it is useless. */
function Hint({ clue, trolled, cost, onAsk, onTroll, disabled }: HintProps) {
  if (clue) return <p className="hint">Hint: {clue}</p>

  return (
    <button type="button" className="link hint" onClick={trolled ? onAsk : onTroll} disabled={disabled}>
      {trolled ? `Real hint (−${cost})` : 'Ask for a hint'}
    </button>
  )
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
