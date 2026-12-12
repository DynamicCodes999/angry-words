'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react'
import { HECKLES, NO_WIFI, partyLine, TOO_SHORT, type Line } from '@/lib/copy'
import type { Draft, PartyMove, PartyView, Seat } from '@/lib/types'
import { AnswerTiles, Cover, GameTitle, Mark } from './Menu'
import { readOutfit, type Outfit } from '@/lib/outfit'
import { Customize, SAVED_OUTFIT } from './Customize'
import { Board } from './Board'
import { Heckles } from './Heckles'
import { HowToPlay } from './HowToPlay'
import { editDraft, Keyboard, useGameKeys } from './Keyboard'
import { levelsUpTo, slam } from './rage'
import { Stage, type Stamp } from './Stage'

const SEAT = 'hot-head-seat'
const NAME = 'hot-head-name'

/** Hot Head: pass Norm around a room of friends before he blows up on you. */
export function Party({ code }: { code: string | null }) {
  const [seat, setSeat] = useState<Seat | null>(null)
  const [view, setView] = useState<PartyView | null>(null)
  const [typing, setTyping] = useState<Draft | null>(null)
  const [oops, setOops] = useState<Line | null>(null)
  const [busy, setBusy] = useState(false)
  const [reconnect, setReconnect] = useState(0)

  // A seat is kept per tab, so a reload keeps your place and two tabs can be two players.
  useEffect(() => {
    try {
      const saved: Seat | null = JSON.parse(sessionStorage.getItem(SEAT) ?? 'null')
      if (saved?.id && saved.token && /^[A-Z]{4}$/.test(saved.code) && (!code || saved.code === code)) setSeat(saved)
    } catch {
      // Invalid or unavailable storage should still allow a new game.
    }
  }, [code])

  // Letters someone typed belong to their turn, so a pass or a new row wipes them.
  const shown = useRef<PartyView | null>(null)
  function show(next: PartyView) {
    if (shown.current?.holder !== next.holder || shown.current.rows.length !== next.rows.length) setTyping(null)
    shown.current = next
    setView(next)
  }

  // The server streams the room: every change, and every letter whoever has Norm types.
  useEffect(() => {
    if (!seat) return
    const room = new EventSource(`/api/party?code=${seat.code}`)
    room.onmessage = (event) => show(JSON.parse(event.data))
    room.addEventListener('draft', (event) => setTyping(JSON.parse(event.data)))
    room.addEventListener('gone', () => leaveSeat({ says: "that room's gone. start a new one", means: 'Rooms close two hours after they open.' }))
    // The browser reconnects by itself after a dropped stream, but not after an error status like 429.
    let retry: ReturnType<typeof setTimeout> | undefined
    room.onerror = () => {
      if (room.readyState === EventSource.CLOSED) retry = setTimeout(() => setReconnect((n) => n + 1), 3000)
    }
    return () => {
      clearTimeout(retry)
      room.close()
    }
  }, [seat, reconnect])

  function leaveSeat(why: Line | null) {
    try { sessionStorage.removeItem(SEAT) } catch { /* Storage may be blocked. */ }
    shown.current = null
    setTyping(null)
    setSeat(null)
    setView(null)
    setOops(why)
  }

  /** Sends a move. Complains and returns false if it didn't work. */
  async function send(move: PartyMove) {
    setBusy(true)
    try {
      const response = await fetch('/api/party', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(move),
      })
      const result = await response.json()
      if (!response.ok) {
        setOops({ says: result.error })
        return false
      }
      show(result.view)
      setOops(null)
      if (result.seat) {
        try { sessionStorage.setItem(SEAT, JSON.stringify(result.seat)) } catch { /* This seat lasts until reload. */ }
        setSeat(result.seat)
      }
      return true
    } catch {
      setOops(NO_WIFI)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function changeOutfit(outfit: Outfit) {
    if (seat && await send({ type: 'outfit', code: seat.code, token: seat.token, outfit })) remember(outfit)
  }

  if (!seat) return <Door key={code} clearError={() => setOops(null)} code={code} oops={oops} busy={busy} send={send} />
  if (!view) {
    return (
      <main className="game welcome party">
        <Stage rage={2} />
        <p>Finding room {seat.code}</p>
      </main>
    )
  }

  const signed = { code: seat.code, token: seat.token }
  // Fire and forget: a lost letter just shows up with the next one.
  const onType = (letters: string) =>
    fetch('/api/party', { method: 'POST', body: JSON.stringify({ type: 'draft', ...signed, letters }) }).catch(() => {})
  const leave = async () => {
    await send({ type: 'leave', ...signed })
    leaveSeat(null)
  }

  return (
    <Table
      onCustomize={changeOutfit}
      onStart={() => send({ type: 'start', ...signed })}
      view={view}
      me={seat.id}
      oops={oops}
      setOops={setOops}
      busy={busy}
      typing={typing?.by === view.holder ? typing.letters : ''}
      onType={onType}
      onGuess={(word) => send({ type: 'guess', ...signed, word })}
      onHeckle={(line) => send({ type: 'heckle', ...signed, line })}
      onAgain={() => send({ type: 'again', ...signed })}
      onLeave={leave}
    />
  )
}

function remember(outfit: Outfit) {
  try { localStorage.setItem(SAVED_OUTFIT, JSON.stringify(outfit)) } catch { /* In-memory choices still work. */ }
}

type DoorProps = { clearError: () => void; code: string | null; oops: Line | null; busy: boolean; send: (move: PartyMove) => Promise<boolean> }

/** Pick a name, then start a room or join one. */
function Door({ clearError, code, oops, busy, send }: DoorProps) {
  const [name, setName] = useState('')
  const [outfit, setOutfit] = useState<Outfit>()
  const [joining, setJoining] = useState('')
  const [missing, setMissing] = useState(false)
  const [usingCode, setUsingCode] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      const savedName = localStorage.getItem(NAME) ?? ''
      setName((current) => current || savedName)
      setOutfit(readOutfit(JSON.parse(localStorage.getItem(SAVED_OUTFIT) ?? 'null')) ?? undefined)
    } catch { /* Local storage can be blocked. */ }
  }, [])

  function go(event: SyntheticEvent, move: Extract<PartyMove, { type: 'create' | 'join' }>) {
    event.preventDefault()
    if (busy) return
    clearError()
    setUsingCode(move.type === 'join' && !code)
    if (!name.trim()) {
      setMissing(true)
      field.current?.focus()
      return
    }
    try { localStorage.setItem(NAME, name) } catch { /* Keep the name in this tab. */ }
    send({ ...move, outfit })
  }

  const error = missing ? 'Enter your name first.' : oops?.says
  const message = error && <p className="oops" id="room-error" role="alert">{error}</p>
  return (
    <main className="game welcome party cover-menu">
      <Cover party complaint={oops?.says} companion={outfit} />
      <div className="choices">
        <GameTitle party />
        <p className="intro">Pass Norm before he blows up!<br />2–8 players. One device each.</p>
        <div className="room-form">
          <Customize disabled={busy} outfit={outfit} onSave={(value) => { setOutfit(value); remember(value) }} />
          <form onSubmit={(e) => go(e, code ? { type: 'join', code, name } : { type: 'create', name })}>
            <label className="field">
              Your name
              <span>
                <Mark name="pencil" />
                <input
                  ref={field}
                  value={name}
                  disabled={busy}
                  onChange={(e) => { setName(e.target.value); setMissing(false); clearError() }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && joining.length === 4) go(e, { type: 'join', code: joining, name })
                  }}
                  maxLength={12}
                  autoComplete="nickname"
                  placeholder="Nickname"
                  aria-invalid={missing}
                  aria-describedby={missing ? 'room-error' : undefined}
                />
              </span>
            </label>
            {(missing || !usingCode) && message}
            <button className="primary command" disabled={busy}>
              <Mark name="people" />
              {busy && !usingCode ? (code ? 'Joining…' : 'Starting…') : code ? `Join room ${code}` : 'Start a room'}
              <Mark name="arrow" />
            </button>
          </form>
          {code ? <Link href="/party">Use a different code</Link> : (
            <>
              <p className="or">or join a friend&apos;s room</p>
              <form className="join" onSubmit={(e) => go(e, { type: 'join', code: joining, name })}>
                <input
                  aria-label="Room code"
                  value={joining}
                  disabled={busy}
                  aria-describedby={usingCode && oops ? 'room-error' : undefined}
                  onChange={(e) => {
                    clearError()
                    setJoining(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
                  }}
                  placeholder="CODE"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button disabled={busy || joining.length !== 4}>{busy && usingCode ? 'Joining…' : <>Join <Mark name="arrow" /></>}</button>
              </form>
              {!missing && usingCode && message}
            </>
          )}
        </div>
        <div className="menu-links">
          <a href="/"><Mark name="back" />Daily word</a>
          <HowToPlay menu party />
        </div>
      </div>
    </main>
  )
}

type LobbyProps = Pick<TableProps, 'view' | 'me' | 'onCustomize' | 'onStart' | 'busy'>

function LobbyControls({ onCustomize, view, me, busy, onStart }: LobbyProps) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const host = view.players.find((p) => p.id === view.host)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2400)
    return () => clearTimeout(timer)
  }, [copied])

  async function invite() {
    setManual(false)
    const url = `${location.origin}/party?code=${view.code}`
    try {
      if (navigator.share) return await navigator.share({ title: 'Hot Head', text: 'Come play Hot Head with me', url })
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setManual(true)
    }
  }

  return (
    <div className="room-actions">
      <div className="ticket">
        <p>Room code</p>
        <p className="code" aria-label={view.code}>{[...view.code].map((letter, i) => <span key={i}>{letter}</span>)}</p>
        <button type="button" onClick={invite} aria-live="polite">
          <Mark name={copied ? 'check' : 'share'} /> {copied ? 'Link copied!' : 'Send the link'}
        </button>
        {manual && <p role="status">Share the four letters above to invite your friends.</p>}
      </div>
      {view.host === me ? (
        <button type="button" className="primary start" onClick={onStart} disabled={busy || view.players.length < 2}>
          {view.players.length < 2 ? 'Waiting for friends…' : <>Start game <Mark name="arrow" /></>}
        </button>
      ) : (
        <p className="waiting">Waiting for {host?.name} to start.</p>
      )}
      <div className="lobby-links">
        <Customize disabled={busy} outfit={view.players.find((p) => p.id === me)?.outfit} onSave={onCustomize} />
        <HowToPlay menu party />
      </div>
    </div>
  )
}

type TableProps = {
  onStart: () => void
  onCustomize: (outfit: Outfit) => void
  view: PartyView
  me: string
  oops: Line | null
  setOops: (line: Line | null) => void
  busy: boolean
  /** What whoever has Norm has typed, live. */
  typing: string
  onType: (letters: string) => void
  onGuess: (word: string) => Promise<boolean>
  onHeckle: (line: number) => void
  onAgain: () => void
  onLeave: () => void
}

/** The game itself, from one player's seat. */
function Table({ view, me, onStart, onCustomize, oops, setOops, busy, typing, onType, onGuess, onHeckle, onAgain, onLeave }: TableProps) {
  const [draft, setDraft] = useState('')
  const [invalid, setInvalid] = useState(0)
  const [stamp, setStamp] = useState<Stamp | null>(null)
  const screen = useRef<HTMLElement>(null)
  const seen = useRef(view)

  const lobby = view.status === 'lobby'
  const mine = view.status === 'playing' && !view.ended && view.holder === me
  const out = view.players.find((p) => p.id === me)?.out
  const nameOf = (id: string | null) => view.players.find((p) => p.id === id)?.name
  const rows = view.rows.map((row) => ({ ...row, by: nameOf(row.by ?? null) }))
  const line = oops ?? partyLine(view, me)

  // Follow new guesses, but let players scroll back without snapping down on every letter.
  const history = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = history.current
    if (!panel) return
    const latest = () => { panel.scrollTop = panel.scrollHeight }
    latest()
    const observer = new ResizeObserver(latest)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [lobby, view.rows.length, view.round, mine, !!draft, !!view.ended])

  // Big moments: a pass to you, a blow-up, a solve, a fake-out.
  useEffect(() => {
    const was = seen.current
    seen.current = view
    if (was.holder !== view.holder || was.round !== view.round || (view.ended && !was.ended)) {
      setInvalid(0)
      setDraft('')
      setOops(null)
      if (view.holder === me && !view.ended) navigator.vibrate?.(80)
    }
    if (lobby && was.status !== 'lobby') setStamp(null)
    if (view.ended && !(was.ended && was.round === view.round)) {
      const boom = view.ended.how === 'boom'
      setStamp({ text: boom ? 'BOOM' : 'GOT IT', happy: !boom, key: `${view.round}` })
      if (boom) slam(screen.current, 6)
    }
    if (view.faking && !was.faking) {
      setStamp({ text: 'BOOM', happy: false, key: `fake${view.round}` })
      slam(screen.current, 4)
    }
  }, [view, lobby, me, setOops])

  // Everyone watches you type.
  useEffect(() => {
    if (mine) onType(draft)
    // onType is a new function every render, and only a new draft is news.
  }, [draft, mine])

  useGameKeys(press)

  async function press(key: string) {
    if (!mine || busy || out) return
    if (key !== 'enter') {
      if (oops) setOops(null)
      setInvalid(0)
      return setDraft(editDraft(draft, key, invalid))
    }
    if (draft.length < 5) {
      setInvalid((n) => n + 1)
      return setOops(TOO_SHORT)
    }
    if (await onGuess(draft)) setDraft('')
    else setInvalid((n) => n + 1)
  }

  const turn = view.status === 'over' ? 'Game over' : view.ended ? 'Round over' : mine ? 'Your turn!' : `${nameOf(view.holder)} has Norm`
  const alive = view.players.filter(p => !p.out).length
  const first = view.nextRound?.first === me ? 'You’re up' : `${nameOf(view.nextRound?.first ?? null)} starts`
  const thrower = view.heckle && nameOf(view.heckle.from)
  const heckle = view.heckle && HECKLES[view.heckle.line]
  return (
    <>
      <main className={lobby ? "game party lobby" : "game party match"} ref={screen} data-rage={lobby ? undefined : levelsUpTo(view.rage)}>
        <header>
          <button type="button" className="link" onClick={onLeave}>
            <Mark name="back" /> Leave
          </button>
          <GameTitle party />
          <span>{lobby ? view.players.length + ' of 8' : 'Round ' + view.round}</span>
        </header>

        <div className="arena">
          {!lobby && <div className="turn" data-mine={mine || undefined}>
            <strong role="status">
              <Mark name="bolt" />{turn}
              {view.nextRound && <span className="sr-only">. {first} next.</span>}
            </strong>
            {view.ended || view.status === 'over' ? <span className="survivors">{alive} left</span> : (
              <div className="temper" role="meter" aria-label="Norm’s temper" aria-valuemin={0} aria-valuemax={6} aria-valuenow={view.rage}>
                <span>Heat</span>
                {[0, 1, 2, 3, 4, 5].map((n) => <i key={n} data-lit={view.rage > n || undefined} />)}
              </div>
            )}
          </div>}
          <Stage rage={view.rage} look={line.look} says={line.says} view={view} me={me} typing={typing} stamp={stamp} />
          <Speech line={line} complaint={Boolean(oops)}>
            {heckle && <p className="heckle" key={view.heckle?.at}>{thrower} threw a {heckle.item.toLowerCase()}! “{heckle.shout}”</p>}
            {view.clue && !view.ended && <p className="hint"><b>Clue</b> {view.clue}</p>}
          </Speech>
        </div>
        {lobby ? (
          <LobbyControls {...{ view, me, busy, onStart, onCustomize }} />
        ) : (
          <div className="play-area">
            <div className="table" ref={history}>
              <Board rows={rows} draft={mine ? draft : typing} room active={mine} invalid={mine ? invalid : 0} size={view.ended || view.status === 'over' ? rows.length : Math.max(5, rows.length + 1)} />
            </div>
            {view.status === 'over' ? (
              <Standings view={view} me={me} busy={busy} onAgain={onAgain} />
            ) : view.ended ? (
              <div className="intermission">
                <AnswerTiles word={view.ended.answer} />
                <p>{view.clue}</p>
                {view.nextRound && <RoundCountdown
                  key={view.round}
                  inMs={view.nextRound.inMs}
                  first={first}
                />}
              </div>
            ) : mine ? (
              <Keyboard rows={view.rows} disabled={busy} ready={draft.length === 5} dropped={view.dropped} onPress={press} />
            ) : (
              <Heckles view={view} out={!!out} busy={busy} onThrow={onHeckle} />
            )}
          </div>
        )}
      </main>
      {!lobby && <div className="fire" data-rage={levelsUpTo(view.rage)} />}
    </>
  )
}

/** What Norm says, under the table, pointing up at him. */
function Speech({ line, complaint, children }: { line: Line; complaint: boolean; children?: React.ReactNode }) {
  return (
    <div className="speech below" role="status">
      <p className="says" key={line.says} data-complaint={complaint ? '' : undefined}>
        {line.says}
      </p>
      {line.means && <p className="means">{line.means}</p>}
      {children}
    </div>
  )
}

function RoundCountdown({ inMs, first }: { inMs: number; first: string }) {
  const [seconds, setSeconds] = useState(Math.ceil(inMs / 1000))
  useEffect(() => {
    const end = performance.now() + inMs
    function tick() {
      const remaining = Math.max(0, end - performance.now())
      setSeconds(Math.ceil(remaining / 1000))
      if (remaining > 0) timer = setTimeout(tick, remaining % 1000 || 1000)
    }
    let timer: ReturnType<typeof setTimeout>
    tick()
    return () => clearTimeout(timer)
  }, [inMs])
  return <p className="next-round"><Mark name="bolt" /> {seconds ? `${first} in ${seconds}s` : 'Starting…'}</p>
}

type StandingsProps = { view: PartyView; me: string; busy: boolean; onAgain: () => void }

function Standings({ view, me, busy, onAgain }: StandingsProps) {
  const winner = view.players.find((p) => p.id === view.winner)
  const host = view.players.find((p) => p.id === view.host)
  return (
    <div className="results">
      <strong>{winner ? `${winner.name} wins` : 'Nobody wins'}</strong>
      <table className="standings" aria-label="Final standings">
        <thead><tr><th>Player</th><th>Passes</th><th>Solves</th></tr></thead>
        <tbody>
          {view.players.toSorted((a, b) => Number(b.id === view.winner) - Number(a.id === view.winner)
            || b.solves - a.solves || b.passes - a.passes).map(p => (
            <tr key={p.id} data-winner={p.id === view.winner || undefined}>
              <th scope="row">{p.id === view.winner && <Mark name="bolt" />}{p.name}{p.id === me && ' (you)'}</th>
              <td>{p.passes}</td><td>{p.solves}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {view.host === me ? (
        <button type="button" className="primary" onClick={onAgain} disabled={busy}>
          Play again
        </button>
      ) : (
        <p className="waiting">{host?.name} can start another one.</p>
      )}
      <a href="/">Back to the daily word</a>
    </div>
  )
}
