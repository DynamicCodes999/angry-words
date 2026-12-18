'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { callRecord, judgeCall, type Calls } from '@/lib/calls'
import * as copy from '@/lib/copy'
import { normSays, points, rageOf, totalOf, type Line } from '@/lib/copy'
import { today, untilNextWord } from '@/lib/days'
import { SettingsButton, usePrivacy } from '@/components/Privacy'
import { addGame, EMPTY_TALLY, readTally, saveTally, streakOn, type Tally } from '@/lib/tally'
import { beatsAfter, dealTricks, type Beat, type Prank } from '@/lib/tricks'
import type { Move, Row, View } from '@/lib/types'
import { Board } from './Board'
import { HowToPlay } from './HowToPlay'
import { editDraft, Keyboard, useGameKeys } from './Keyboard'
import { GameTitle, Mark } from './Menu'
import { BluffNote, WinBluff } from './BluffNote'
import { eventOn, wordBonus } from '@/lib/events'
import { Norm } from './Norm'
import { levelsUpTo, scatterBoard, slam, tossNorm } from './rage'
import { Results } from './Results'
import { consumePowerup, creditRage, seedShopFromTally } from '@/lib/shop'
import { useShop, useShopPersistence } from './Shop'
import * as sound from './sound'
import { SoundButton } from './SoundButton'
import { Goals } from './Goals'
import { Powerups } from './Powerups'
import { WordIdeas } from './WordIdeas'
import { Welcome } from './Welcome'
import { reportGuess } from './PlayAnalytics'

const TURN_OVER = 560
const SPOTLIGHT = 1350

/** What is on screen while a guess plays out. It is not always the truth. */
type Scene = { rows: Row[]; rage: number; effect?: Beat['effect']; reveal?: Beat['effect']; stamp: string }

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
  const credited = useRef<string | null>(null)
  const { choices, ready, storageAvailable } = usePrivacy()
  const rememberStats = ready && storageAvailable && choices.stats
  const persistShop = useShopPersistence()
  const shop = useShop()

  // Norm
  const [line, setLine] = useState<Line>(() => normSays(start))
  const [nag, setNag] = useState('')
  const stamp = scene?.stamp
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
  const [pulled, setPulled] = useState<{ prank?: Prank; guess: number } | null>(null)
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
  // Keep the deal through edits. Only dress up an unfinished word, never
  // the word the player checks before submitting or a rejected guess.
  const dealt = !scene && !over && pranked ? pulled.prank : undefined
  const typing = dealt === 'yoink' || dealt === 'autocorrect' ? undefined : dealt
  const prank = draft.length > 0 && draft.length < 5 && (typing !== 'timer' || seconds > 0) ? typing : undefined
  const serumReady = eventOn(day)?.weekday !== 0 && (!!lastGuess?.hiddenLies || guesses + (view.honestLeft ?? 0) < 5)
  const blocked = verdict === 'caught' && guesses < 5
  const upcoming = scene || over || pranked || blocked ? undefined : tricks.pranks[guesses + 1]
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
    if (rememberStats && before.total > 0) seedShopFromTally(before.total, persistShop)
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
    if (earned > 0 && credited.current !== result.id) {
      creditRage(`solo:${result.id}`, earned, persistShop)
      credited.current = result.id
    }

    if (!result.daily) return
    const lost = streakOn(before, result.day)
    if (result.status === 'won' && after.streak > 1) setLine(copy.wonStreak(after.streak))
    else if (result.status === 'lost' && lost > 1) setLine(copy.lostStreak(lost, result.answer!))
    else setLine(normSays(result))
  }, [ready, rememberStats, result, start, persistShop])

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

  function syncRound(next: View) {
    setScene(null)
    setView(next)
    setLine(normSays(next))
    setDraft('')
    setInvalid(0)
    setSpotlight('')
    setDoubts(0)
    setPulled(null)
    setSeconds(0)
    setComplaints(0)
    if (next.id !== view.id) {
      setCalls({})
      setTrolled(false)
      setRageQuits(0)
    }
  }

  // A refresh can arrive during a reveal. Wait for it to finish before
  // accepting a new puzzle, and never rewind a local win to its start prop.
  const lastStart = useRef(start)
  useEffect(() => {
    if (start === lastStart.current || scene || busy || actionLock.current) return
    lastStart.current = start
    if (start.id !== view.id || start.rows.length > view.rows.length || (start.status !== 'playing' && view.status === 'playing')) {
      syncRound(start)
    }
  }, [start, scene, busy, view.id, view.status, view.rows.length])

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

  // Highlight the confession without holding the input lock.
  useEffect(() => {
    if (spotlight !== 'lie') return
    const timer = setTimeout(() => setSpotlight(''), SPOTLIGHT)
    return () => clearTimeout(timer)
  }, [spotlight])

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
    const word = editDraft(draft, key, invalid)
    if (word === draft) return
    setInvalid(0)
    setSpotlight('')
    setDoubts(0)
    if (word.length === 5 && (prank || dealt === 'yoink' || dealt === 'autocorrect')) {
      setSeconds(0)
      setLine(prank === 'timer' ? copy.TIMES_UP : {
        says: ['fine, read it back.', 'happy now?', 'that the word you wanted?'][Math.abs(tricks.index + guesses) % 3],
        means: 'Enter to guess. Backspace to edit.',
      })
    } else if (invalid || doubts || (dealt && (!typing || !draft || draft.length === 5 || !word))) {
      const resume = word.length > 0 && word.length < 5 && (typing !== 'timer' || seconds > 0)
      setLine(resume && typing ? copy.prankLine(typing, tricks.index) : normSays(view, calls[guesses - 2]))
    }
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

  function fillOpener(word: string) {
    if (!view.daily || guesses || busy || actionLock.current || over || scene) return
    setInvalid(0)
    setDraft(word)
    setLine({ says: 'that your final answer?', means: 'Enter to guess. Backspace to edit.' })
    screen.current?.querySelector<HTMLElement>('.table')?.focus({ preventScroll: true })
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
          syncRound(synced.view)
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
      const ideas = view.daily && move.type === 'guess' && response.status === 422
      if (ideas && result.suggestion) {
        complain({ says: result.suggestion, means: `${result.error} No try lost.` })
      } else {
        complain({ says: result.error, means: ideas ? 'No try lost. Tap Word ideas if you’re stuck.' : "That didn't use up a guess." })
      }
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
      const act = ({ marks, rage, effect, stamp }: Pick<Beat, 'marks' | 'rage' | 'effect' | 'stamp'>, reveal?: Beat['effect']) => {
        const row = { ...guess, marks }
        // A finished board has no pending bluff call on the previous row.
        const previous = effect === 'win' || reveal === 'win' ? next.rows.slice(0, -1) : view.rows
        const rows = effect === 'wipe' ? [] : [...previous, row]
        if (effect === 'double') rows.push(row)
        setScene({ rows, rage, effect, stamp, reveal })
      }

      act({ marks: beats[0].marks, rage, stamp: '' })
      sound.flip(beats[0].marks)
      setInvalid(0)
      setLine({ says: 'let me see that.' })
      setSpotlight('')
      setDraft('')
      setSeconds(0)
      setDoubts(0)
      setComplaints(0)
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!reduced) await wait(TURN_OVER)

      for (let i = 0; i < beats.length; i++) {
        const beat = beats[i]
        const reveal = beats[i - 1]?.effect
        act(beat, reveal)
        setLine(beat)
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
        if (beat.effect === 'win') await wait(reduced ? 1300 : 2800)
        else if (reveal === 'win') await wait(1350)
        else if (beat.effect) await wait(reduced ? 1000 : 1550)
        else if (beats.length > 1 || next.status !== 'playing') await wait(reduced ? 650 : 1000)
        else await wait(reduced ? 250 : 480)
      }
    } finally {
      setScene(null)
      setView(next)
    }
    const sameRow = next.rows.length === guesses + 1 && next.rows.at(-2)?.word === lastGuess?.word
    setLine(normSays(next, sameRow ? calls[guesses - 1] : undefined))
    if (next.status !== 'playing') return

    // Point at the tiles that just got caught lying.
    const revealed = next.rows.at(-2)
    if (!revealed?.lies.length) return
    const verdict = sameRow ? judgeCall(revealed, calls[guesses - 1]) : null
    if (!verdict) sound.lie()
    setSpotlight('lie')
  }

  // Pranks. There is at most one per guess, and Norm always says what he did.

  function pullFirstLetterPrank() {
    if (!upcoming || upcoming === 'yoink' || upcoming === 'autocorrect') return
    complain(copy.prankLine(upcoming, tricks.index))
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
    await wait(230)
    for (let n = 1; n <= 5; n++) {
      sound.tap(n)
      setDraft(copy.AUTOCORRECT.slice(0, n) + draft.slice(n))
      await wait(90)
    }
    setLine({ says: 'there, you meant RELAX', look: 'smug' })
    await wait(480)
    setDraft(draft)
    complain(copy.AUTOCORRECTED)
    setBusy(false)
  }

  async function pretendToCheck() {
    setBusy(true)
    for (const progress of final.stall) {
      setLine(progress)
      await wait(350)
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
          setLine(normSays(next))
          slam(screen.current, 5)
        }
      } finally {
        actionLock.current = false
      }
      return
    }
    sound.rageQuit()
    setRageQuits(rageQuits + 1)
    complain(copy.rageQuit(rageQuits + 1, tricks.index))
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
    setLine({ says: 'that was a good lie, too.', means: 'Truth lens exposed Norm’s hidden lie.', look: 'mad' })
  }

  async function useTruthSerum() {
    if (!serumReady || shop.powerups.serum <= 0 || busy || scene !== null) return
    const next = await play({ type: 'serum' })
    if (!next) return
    consumePowerup('serum', persistShop)
    sound.caught()
    setView(next)
    setLine({ says: 'two honest guesses. that’s all you get.', means: 'Truth Serum is active for two guesses.', look: 'mad' })
  }

  function usePrankShield() {
    if (!prank || busy || shop.powerups.shield <= 0) return
    if (!consumePowerup('shield', persistShop)) return
    sound.caught()
    // A canceled trick still counts as dealt if the player erases the row.
    setPulled({ guess: guesses })
    setSeconds(0)
    setLine({ says: 'ugh, you’re no fun.', means: 'Prank shield canceled Norm’s trick for this row.', look: 'mad' })
  }

  async function playAgain() {
    if (actionLock.current || busy) return
    actionLock.current = true
    try {
      const next = await play({ type: 'new' })
      if (!next) return
      syncRound(next)
      window.scrollTo(0, 0)
    } finally {
      actionLock.current = false
    }
  }

  if (!playing) {
    const resume = over ? 'View results' : !view.daily ? 'Resume practice' : guesses || draft || trolled || view.clue ? 'Resume daily' : null
    return <Welcome day={view.day} resume={resume} tally={tally} onPlay={() => { setPlaying(true); window.scrollTo(0, 0) }} />
  }

  const showingResults = over || scene?.effect === 'win'
  return (
    <>
      <main className="game" ref={screen} data-rage={levelsUpTo(rage)} data-prank={prank} data-letters={prank ? draft.length : undefined}
        data-recenter={typing === 'seesaw' || typing === 'flip' ? typing : undefined}
        data-bluff={scene?.effect} data-spotlight={spotlight || undefined}>
        <header className="round-header">
          <div className="game-tools daily-options">
            <SoundButton />
            <SettingsButton />
          </div>
          <GameTitle disabled={busy || !!scene} onMenu={() => setPlaying(false)} />
          <div className="game-tools">
            <span className="score" hidden={showingResults} title="Heat">
              <Mark name="bolt" />{points(scene?.effect === 'wipe' ? 0 : totalOf(view))} <span className="sr-only">Heat</span>
            </span>
            <HowToPlay />
          </div>
        </header>

        <section className="norm" aria-label="Norm">
          <Norm rage={rage} look={nag ? 'mad' : line.look} says={nag || line.says} />
          <div>
            <div className="speech" role="status">
              <p className="says" key={`${nag || line.says}${complaints}`} data-complaint={complaints || undefined}>
                {nag || line.says}
              </p>
              {line.means && <p className="means">{line.means}</p>}
              {prank === 'timer' && (
                <span className="prank-clock" key={seconds} aria-hidden="true">{seconds}</span>
              )}
            </div>
            {!showingResults && (
              <div className="asks">
                <Hint
                  clue={view.clue}
                  onAsk={askForHint}
                  cost={wordBonus(view.day)}
                  trolled={trolled}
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

        <div className="table" data-daily="" tabIndex={-1}>
          <span role="status" className="sr-only">{lastGuess?.rarity && `${lastGuess.word}, ${lastGuess.rarity}`}</span>
          <Board prank={prank} rows={rows} size={showingResults ? rows.length : 6} draft={draft} bonus={wordBonus(view.day)} active={(!scene || scene.effect === 'wipe') && !over} invalid={invalid}
            echo={prank === 'echo'} cipher={prank === 'wingdings' ? tricks.index : undefined}
            calls={calls} onCall={!busy && !scene && !over ? callBluff : undefined} />
          {stamp && (
            <p className="stamp" key={stamp} data-reveal={scene?.reveal} data-long={stamp.length > 5 || undefined} data-happy={line.look === 'happy' ? '' : undefined} aria-hidden="true">
              {stamp}
            </p>
          )}
          {scene?.effect && scene.effect !== 'win' && <BluffNote effect={scene.effect} word={rows.at(-1)?.word} />}
        </div>

        {over ? (
          <Results
            key={view.id}
            view={view}
            tally={tally}
            rageQuits={rageQuits}
            calls={calls}
            record={callRecord(view.rows, calls)}
            onAgain={playAgain}
            busy={busy}
          />
        ) : scene?.effect === 'win' ? (
          <WinBluff day={day} daily={daily} rows={rows} />
        ) : (
          <div className="daily-keys" aria-busy={busy || !!scene}>
            <div className="round-actions" role="group" aria-label="Round tools">
              {daily && <WordIdeas day={day} used={view.rows.map(row => row.word)} disabled={busy || !!scene} onPick={fillOpener} />}
              <Goals day={day} disabled={busy || !!scene} />
              <Powerups inventory={shop.powerups} disabled={busy || !!scene} hiddenLie={!!lastGuess?.hiddenLies}
                prank={!!prank} serum={serumReady} actions={{ truth: useTruthLens, serum: useTruthSerum, shield: usePrankShield }} />
            </div>
            <Keyboard prank={prank} rows={prank === 'blackout' ? [] : rows} dropped={prank === 'keyboard'}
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
