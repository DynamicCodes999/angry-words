'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type SyntheticEvent } from 'react'
import { SettingsButton, usePrivacy } from '@/components/Privacy'
import { HECKLES, NO_WIFI, partyLine, points, TOO_SHORT, type Line } from '@/lib/copy'
import { matchRating, ratedTableLabel, STARTING_RATING, tierFor, trickTierFor } from '@/lib/rankTiers'
import { consumePowerup, creditRage, PARTY_CLUE_COST, partyHeatReward, SHOP_POWERUPS, spendHeat, type TrapId } from '@/lib/shop'
import { BOT_CLOCK, DUCK, type Draft, type PartyMove, type PartyView, type Row, type Seat } from '@/lib/types'
import { AnswerTiles, Cover, GameTitle, Mark } from './Menu'
import { preset, readOutfit, STYLES, unlockedOutfit, type Outfit } from '@/lib/outfit'
import { writePlayerOutfit } from '@/lib/outfitStore'
import { Customize, useBestStreak, useSavedOutfit } from './Customize'
import { formatTurnTime, type RoomSettings } from '@/lib/roomSettings'
import { RoomSettingsButton } from './RoomSettings'
import { PublicRooms } from './PublicRooms'
import { Board } from './Board'
import { matchAwards } from '@/lib/awards'
import { isKnockout, isShowdown } from '@/lib/pressure'
import { bestVerifiedGuess } from '@/lib/bestGuess'
import { BestGuess, LastGuess, LiveTyping } from './BestGuess'
import { Heckles } from './Heckles'
import { HowToPlay } from './HowToPlay'
import { editDraft, Keyboard, useGameKeys } from './Keyboard'
import { levelsUpTo, slam } from './rage'
import { ShopButton, useShop, useShopPersistence } from './Shop'
import * as sound from './sound'
import { SoundButton } from './SoundButton'
import { Stage, type Stamp } from './Stage'
import { TURNSTILE_ENABLED, TurnstileModal } from './TurnstileCheck'

const SEAT = 'hot-head-seat'
const NAME = 'hot-head-name'
type RoomError = Line & { field?: 'nickname' }

// A browser can report cookie support while blocking this site. Check before
// requesting a seat so a blocked browser can't become an unreachable host.
function canKeepSeat() {
  const flag = 'hh-check=1'
  const path = 'Path=/party; SameSite=Strict'
  try {
    document.cookie = `${flag}; Max-Age=5; ${path}`
    const available = document.cookie.split(';').some(value => value.trim() === flag)
    document.cookie = `hh-check=; Max-Age=0; ${path}`
    return available
  } catch {
    return false
  }
}

/** Hot Head: pass Norm around a room of friends before he blows up on you. */
export function Party({ code }: { code: string | null }) {
  const player = usePlayerPreferences()
  const shop = useShop()
  const [seat, setSeat] = useState<Seat | null>(null)
  const [view, setView] = useState<PartyView | null>(null)
  const [typing, setTyping] = useState('')
  const [oops, setOops] = useState<RoomError | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingHuman, setPendingHuman] = useState<{ move: PartyMove; label: string } | null>(null)
  const [reconnect, setReconnect] = useState(0)
  const [reconnecting, setReconnecting] = useState(false)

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
    if (!shown.current || shown.current.matchId !== next.matchId || shown.current.holder !== next.holder ||
        shown.current.round !== next.round || shown.current.rows.length !== next.rows.length) setTyping('')
    shown.current = next
    setView(next)
  }

  // The server streams the room: every change, and every letter whoever has Norm types.
  useEffect(() => {
    if (!seat) return
    const room = new EventSource(`/api/party?code=${seat.code}&player=${encodeURIComponent(seat.id)}`)
    room.onopen = () => setReconnecting(false)
    room.onmessage = (event) => {
      setReconnecting(false)
      const next: PartyView = JSON.parse(event.data)
      // A copied tab can still have the seat handle after the original tab leaves.
      if (!next.players.some(p => p.id === seat.id && !p.left)) {
        leaveSeat(null)
        return
      }
      show(next)
    }
    room.addEventListener('draft', (event) => {
      // A bounce starts a new turn without changing who is typing.
      const draft: Draft = JSON.parse(event.data)
      if (draft.by === seat.id) return
      const current = shown.current
      if (!current || (draft.matchId && draft.matchId !== current.matchId)) return
      if (draft.by === current.holder && draft.round === current.round && draft.row === current.rows.length) setTyping(draft.letters)
    })
    room.addEventListener('gone', () => leaveSeat({ says: "that room's gone. start a new one", means: 'Rooms close two hours after the last saved change.' }))
    // The browser reconnects by itself after a dropped stream, but not after an error status like 429.
    let retry: ReturnType<typeof setTimeout> | undefined
    room.onerror = () => {
      setReconnecting(true)
      if (room.readyState === EventSource.CLOSED) retry = setTimeout(() => setReconnect((n) => n + 1), 3000)
    }
    return () => {
      clearTimeout(retry)
      setReconnecting(false)
      room.close()
    }
  }, [seat, reconnect])

  function leaveSeat(why: Line | null) {
    try { sessionStorage.removeItem(SEAT) } catch { /* Storage may be blocked. */ }
    shown.current = null
    setTyping('')
    setSeat(null)
    setView(null)
    setOops(why)
  }

  /** Sends a move. Complains and returns false if it didn't work. */
  async function send(move: PartyMove, turnstileToken?: string) {
    if (!('token' in move) && !canKeepSeat()) {
      setOops({ says: 'Allow cookies for this site so Hot Head can hold your seat.' })
      return false
    }
    const sentFrom = shown.current
    setBusy(true)
    try {
      const payload = turnstileToken ? { ...move, turnstileToken } : move
      const response = await fetch('/api/party', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (response.status === 401) {
        leaveSeat({ says: result.error })
        return false
      }
      if (!response.ok) {
        if ('matchId' in move && move.matchId !== shown.current?.matchId) return false
        if (response.status === 403 && result.field === 'turnstile' && TURNSTILE_ENABLED) {
          const label = move.type === 'ratedQuickplay' ? 'Ranked 1v1' : 'the room'
          setOops(null)
          setPendingHuman({ move, label })
          return false
        }
        setOops({ says: result.error, field: result.field })
        return false
      }
      // The stream can deliver a rebound or another pass before the HTTP reply.
      // Never rewind a turn or restart its countdown with an older snapshot.
      const current = shown.current
      const advanced = current?.matchId !== sentFrom?.matchId || current?.round !== sentFrom?.round || current?.rows.length !== sentFrom?.rows.length ||
        current?.holder !== sentFrom?.holder || current?.status !== sentFrom?.status
      if (result.seat || (move.type === 'heckle' || move.type === 'mapAction' ? current === sentFrom : !advanced)) show(result.view)
      setOops(null)
      if (result.seat) {
        const joined = (result.view as PartyView).players.find(p => p.id === result.seat.id)
        if (joined) player.submitName(joined.name)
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
    if (seat && view && await send({ type: 'outfit', code: seat.code, token: seat.token, matchId: view.matchId, outfit })) player.setOutfit(outfit)
  }

  // Coalesce rapid mobile taps so at most one draft POST is in flight at a time.
  const draftQueue = useRef<{ inFlight: boolean; next: Omit<Draft, 'by'> | null; timer?: ReturnType<typeof setTimeout> }>({
    inFlight: false, next: null,
  })
  const cancelDraft = useCallback(() => {
    clearTimeout(draftQueue.current.timer)
    draftQueue.current.timer = undefined
    draftQueue.current.next = null
  }, [])
  useEffect(() => cancelDraft, [cancelDraft, seat?.code, view?.matchId, view?.round, view?.rows.length, view?.holder])

  const onType = useCallback((letters: string) => {
    const current = shown.current
    if (!seat || !current) return
    draftQueue.current.next = { matchId: current.matchId, round: current.round, row: current.rows.length, letters }
    const flush = () => {
      const state = draftQueue.current
      if (state.inFlight || !state.next) return
      const payload = state.next
      state.next = null
      const live = shown.current
      if (!live || live.matchId !== payload.matchId || live.round !== payload.round ||
          live.rows.length !== payload.row || live.holder !== seat.id) return
      state.inFlight = true
      fetch('/api/party', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'draft', code: seat.code, token: seat.token, ...payload }),
      }).catch(() => {}).finally(() => {
        state.inFlight = false
        if (state.next) flush()
      })
    }
    if (!draftQueue.current.inFlight && !draftQueue.current.timer) {
      draftQueue.current.timer = setTimeout(() => {
        draftQueue.current.timer = undefined
        flush()
      }, 60)
    }
  }, [seat])

  const sendRef = useRef(send)
  sendRef.current = send
  const syncedOutfitKey = useRef<string>('')
  useEffect(() => {
    if (!seat || !view || view.status !== 'lobby') return
    const mePlayer = view.players.find(p => p.id === seat.id)
    if (!mePlayer) return
    const target: Outfit = player.auto
      ? {
        ...mePlayer.outfit,
        ...(shop.equippedGear === null
          ? {}
          : (shop.equippedGear && shop.gear.includes(shop.equippedGear)
            ? { shopGear: shop.equippedGear }
            : (mePlayer.outfit.shopGear ? { shopGear: mePlayer.outfit.shopGear } : {}))),
      }
      : player.outfit
    if (player.auto && shop.equippedGear === null) delete target.shopGear
    const cur = mePlayer.outfit
    const differs = cur.style !== target.style || cur.shirt !== target.shirt || cur.tone !== target.tone ||
      (cur.hair ?? -1) !== (target.hair ?? -1) || (cur.accent ?? 0) !== (target.accent ?? 0) ||
      (cur.reward ?? 0) !== (target.reward ?? 0) || (cur.shopGear ?? 0) !== (target.shopGear ?? 0)
    if (!differs) return
    const key = `${seat.code}:${JSON.stringify(target)}`
    if (syncedOutfitKey.current === key) return
    syncedOutfitKey.current = key
    void sendRef.current({ type: 'outfit', code: seat.code, token: seat.token, matchId: view.matchId, outfit: target })
      .then((ok) => { if (ok) player.setOutfit(target) })
  }, [seat, view, player.auto, player.outfit, player.setOutfit, shop.equippedGear, shop.gear])
  const onHeckle = useCallback((line: number, trap?: TrapId) => {
    const current = shown.current
    if (!seat || !current?.holder) return
    void sendRef.current({
      type: 'heckle',
      code: seat.code,
      token: seat.token,
      matchId: current.matchId,
      round: current.round,
      row: current.rows.length,
      target: current.holder,
      line,
      ...(trap && trap !== 'duck' ? { trap } : {}),
    })
  }, [seat])

  const onMapAction = useCallback(() => {
    const current = shown.current
    if (!seat || !current?.holder) return
    void sendRef.current({
      type: 'mapAction', code: seat.code, token: seat.token, matchId: current.matchId,
      round: current.round, row: current.rows.length, target: current.holder,
    })
  }, [seat])

  const turnstileModal = (
    <TurnstileModal
      open={Boolean(pendingHuman)}
      label={pendingHuman?.label ?? 'Hot Head'}
      onClose={() => setPendingHuman(null)}
      onVerified={(token) => {
        const queued = pendingHuman
        setPendingHuman(null)
        if (queued) void send(queued.move, token)
      }}
    />
  )

  if (!seat) {
    return (
      <>
        <Door key={code} player={player} clearError={() => setOops(null)} code={code} oops={oops} busy={busy} send={send} />
        {turnstileModal}
      </>
    )
  }
  if (!view) {
    return (
      <main className="game welcome party">
        <Stage rage={2} />
        <p>Finding room {seat.code}</p>
      </main>
    )
  }

  const signed = { code: seat.code, token: seat.token, matchId: view.matchId }
  const turn = { round: view.round, row: view.rows.length }
  const leave = async () => {
    cancelDraft()
    if (await send({ type: 'leave', ...signed })) leaveSeat(null)
  }
  const nextRanked = async () => {
    const mePlayer = view.players.find(p => p.id === seat.id)
    const name = mePlayer?.name || player.name || 'Player'
    const outfit = mePlayer?.outfit ?? player.outfit
    cancelDraft()
    if (await send({ type: 'leave', ...signed })) {
      leaveSeat(null)
      await send({ type: 'ratedQuickplay', name, outfit, auto: player.auto })
    }
  }

  return (
    <>
      <Table
        onCustomize={changeOutfit}
        onSettings={(settings) => send({ type: 'settings', ...signed, settings })}
        onStart={() => send({ type: 'start', ...signed })}
        onAddBot={() => send({ type: 'addBot', ...signed })}
        onFillBots={() => send({ type: 'fillBots', ...signed })}
        view={view}
        me={seat.id}
        oops={oops}
        setOops={setOops}
        busy={busy}
        typing={typing}
        onType={onType}
        onGuess={(word) => { cancelDraft(); return send({ type: 'guess', ...signed, ...turn, word }) }}
        onTruth={() => send({ type: 'truth', ...signed, ...turn })}
        onSerum={() => send({ type: 'serum', ...signed, ...turn })}
        onBuyClue={() => send({ type: 'clue', ...signed, ...turn })}
        onHeckle={onHeckle}
        onMapAction={onMapAction}
        onAgain={() => send({ type: 'again', ...signed })}
        onNextRanked={nextRanked}
        onLeave={leave}
        reconnecting={reconnecting}
      />
      {turnstileModal}
    </>
  )
}

/** Keep edits separate from saved defaults so a change of preference never replaces an edit. */
function usePlayerPreferences() {
  const { choices, ready, storageAvailable } = usePrivacy()
  const best = useBestStreak()
  const shop = useShop()
  const remember = ready && storageAvailable && choices.player
  const savedOutfit = useSavedOutfit(remember)
  const [savedName, setSavedName] = useState<string>('')
  const [name, setName] = useState<string>()
  const [starter, setStarter] = useState(preset(0))
  useEffect(() => setStarter(preset(Math.floor(Math.random() * STYLES.length))), [])

  useEffect(() => {
    if (!remember) return setSavedName('')
    const load = () => {
      try {
        setSavedName(localStorage.getItem(NAME) ?? '')
      } catch { /* Local storage can be blocked. */ }
    }
    load()
    const onStorage = (event: StorageEvent) => {
      if (event.key === NAME || event.key === null) load()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', load)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', load)
    }
  }, [remember])

  const setOutfit = useCallback((next: Outfit) => {
    writePlayerOutfit(next, remember)
  }, [remember])

  useEffect(() => {
    if (!remember || !name) return
    try { localStorage.setItem(NAME, name) } catch { /* Keep the name in memory. */ }
  }, [remember, name])

  const selected = savedOutfit
  const baseOutfit = unlockedOutfit(selected ?? starter, best)
  const activeShopGear = shop.equippedGear === null
    ? undefined
    : (shop.equippedGear && shop.gear.includes(shop.equippedGear)
      ? shop.equippedGear
      : (baseOutfit.shopGear && shop.gear.includes(baseOutfit.shopGear) ? baseOutfit.shopGear : undefined))
  const finalOutfit: Outfit = { ...baseOutfit, ...(activeShopGear ? { shopGear: activeShopGear } : {}) }
  if (!activeShopGear) delete finalOutfit.shopGear
  return {
    name: name ?? savedName,
    outfit: finalOutfit,
    auto: !selected,
    setOutfit,
    submitName: setName,
  }
}

function DailyButton() {
  return <a className="daily-return" href="/?menu=1" referrerPolicy="no-referrer"><Mark name="back" />Back to Daily</a>
}

type DoorProps = {
  player: ReturnType<typeof usePlayerPreferences>
  clearError: () => void
  code: string | null
  oops: RoomError | null
  busy: boolean
  send: (move: PartyMove, turnstileToken?: string) => Promise<boolean>
}

// Keep unfinished input only in this tab's memory during a Locker or Shop visit.
// Neither an unsubmitted name nor the invitation belongs in those pages' URLs.
let doorDraft: { code: string | null; editedName?: string; joining: string } | undefined

/** Pick a name, then start a room or join one. */
function Door({ player, clearError, code, oops, busy, send }: DoorProps) {
  const router = useRouter()
  const [editedName, setEditedName] = useState<string>()
  const name = editedName ?? player.name
  const [joining, setJoining] = useState('')
  const [missing, setMissing] = useState(false)
  const [action, setAction] = useState<PartyMove['type']>()
  const usingCode = action === 'join' && !code
  const [refresh, setRefresh] = useState(0)
  const field = useRef<HTMLInputElement>(null)
  const nameProblem = missing || oops?.field === 'nickname'

  function keepDraft() {
    doorDraft = { code, editedName, joining }
  }
  useEffect(() => {
    if (!doorDraft) return
    if (!code && doorDraft.code) {
      router.replace(`/party?code=${doorDraft.code}`)
      return
    }
    if (doorDraft.code === code) {
      setEditedName(doorDraft.editedName)
      setJoining(doorDraft.joining)
    }
    doorDraft = undefined
  }, [code, router])
  useEffect(() => {
    if (busy || oops?.field !== 'nickname') return
    field.current?.focus()
    field.current?.select()
  }, [busy, oops])

  async function go(event: SyntheticEvent, move: Extract<PartyMove, { type: 'create' | 'join' | 'quickplay' | 'playBots' | 'ratedQuickplay' | 'publicJoin' }>) {
    event.preventDefault()
    if (busy) return
    clearError()
    setAction(move.type)
    if (!name.trim()) {
      setMissing(true)
      field.current?.focus()
      return
    }
    const ok = await send(move.type === 'create'
      ? { ...move, outfit: player.outfit }
      : { ...move, outfit: player.outfit, auto: player.auto })
    if (!ok && (move.type === 'quickplay' || move.type === 'ratedQuickplay' || move.type === 'publicJoin')) setRefresh(n => n + 1)
  }

  const error = missing ? 'Enter your name first.' : oops?.says
  const message = error && <p className="oops" id="room-error" role="alert">{error}</p>
  return (
    <main className={`game welcome party cover-menu${code ? ' room-invite' : ' room-door'}`}>
      <nav className="door-bar" aria-label="Hot Head navigation">
        <DailyButton />
        <div className="door-bar-right">
          <SoundButton />
          <SettingsButton />
        </div>
      </nav>

      <div className="door-hero">
        <GameTitle party onMenu={() => {
          clearError()
          setMissing(false)
          setJoining('')
          if (code) router.replace('/party')
        }} />
        <p className="intro">Pass Norm with any new five-letter word before he blows.</p>
      </div>

      <Cover party complaint={oops?.says} />

      <div className="choices door-play-card">
        <div className="room-form">
          <form className="door-identity" onSubmit={e => {
            e.preventDefault()
            if (code || joining.length === 4) go(e, { type: 'join', code: code || joining, name })
            else field.current?.blur()
          }}>
            <Customize showPlayer disabled={busy} outfit={player.outfit} onSave={player.setOutfit} onNavigate={keepDraft} />
            <label className="field">
              Your name
              <span>
                <Mark name="pencil" />
                <input
                  ref={field}
                  value={name}
                  disabled={busy}
                  onChange={(e) => { setEditedName(e.target.value); setMissing(false); clearError() }}
                  maxLength={12}
                  autoComplete="nickname"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint={code || joining.length === 4 ? 'go' : 'done'}
                  placeholder="Nickname"
                  aria-invalid={nameProblem}
                  aria-describedby={nameProblem ? 'room-error' : undefined}
                />
              </span>
            </label>
            {(nameProblem || (!usingCode && action !== 'publicJoin')) && message}
            {code && (
              <button type="submit" className="primary command" disabled={busy}>
                <Mark name="people" />
                {busy ? 'Joining…' : `Join room ${code}`}
                <Mark name="arrow" />
              </button>
            )}
          </form>

          {code ? (
            <Link className="door-alt-link" href="/party">Use a different code</Link>
          ) : (
            <>
              <div className="door-modes" role="group" aria-label="Play modes">
                <button
                  type="button"
                  className="primary mode-card"
                  disabled={busy}
                  onClick={e => go(e, { type: 'quickplay', name })}
                >
                  <span className="mode-title"><Mark name="bolt" /> {busy && action === 'quickplay' ? 'Finding…' : 'Quickplay'}</span>
                  <small>2–8 players</small>
                </button>
                <button
                  type="button"
                  className="rated-play mode-card"
                  disabled={busy}
                  onClick={e => go(e, { type: 'ratedQuickplay', name })}
                >
                  <span className="mode-title">{busy && action === 'ratedQuickplay' ? 'Matching…' : 'Ranked 1v1'}</span>
                  <small>Best of 3</small>
                </button>
              </div>

              <div className="door-friends">
                <div className="door-secondary-row">
                  <button
                    type="button"
                    className="command create-room"
                    aria-describedby="room-visibility"
                    disabled={busy}
                    onClick={e => go(e, { type: 'create', name })}
                  >
                    {busy && action === 'create' ? 'Creating…' : 'Create room'}
                  </button>
                  <button
                    type="button"
                    className="command bots-room"
                    disabled={busy}
                    onClick={e => go(e, { type: 'playBots', name })}
                  >
                    {busy && action === 'playBots' ? 'Starting…' : 'Play vs. Bots'}
                  </button>
                </div>
                <p className="door-visibility" id="room-visibility">
                  <strong>Create room</strong> lists your nickname publicly. Switch to Private in the lobby.
                </p>
                <form className="join" onSubmit={(e) => go(e, { type: 'join', code: joining, name })}>
                  <input
                    aria-label="Room code"
                    value={joining}
                    disabled={busy}
                    aria-describedby={!nameProblem && usingCode && oops ? 'room-error' : undefined}
                    onChange={(e) => {
                      clearError()
                      setJoining(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
                    }}
                    placeholder="CODE"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    enterKeyHint="go"
                    spellCheck={false}
                  />
                  <button disabled={busy || joining.length !== 4}>{busy && usingCode ? 'Joining…' : <>Join <Mark name="arrow" /></>}</button>
                </form>
                {!nameProblem && usingCode && message}
              </div>
            </>
          )}
        </div>
        <div className="door-links">
          <HowToPlay menu party />
          {!code && <ShopButton from="party" disabled={busy} onNavigate={keepDraft} />}
        </div>
      </div>

      {!code && <PublicRooms busy={busy} refresh={refresh}
        error={!nameProblem && action === 'publicJoin' ? oops?.says : undefined}
        onJoin={(e, listing) => go(e, { type: 'publicJoin', listing, name })} />}
    </main>
  )
}

type LobbyProps = Pick<TableProps, 'view' | 'me' | 'onCustomize' | 'onStart' | 'onAddBot' | 'onFillBots' | 'busy' | 'onSettings' | 'oops'>

function LobbyControls({ onCustomize, view, me, busy, onStart, onAddBot, onFillBots, onSettings, oops }: LobbyProps) {
  const [copied, setCopied] = useState<'' | 'link' | 'code'>('')
  const [manual, setManual] = useState(false)
  const host = view.players.find((p) => p.id === view.host)
  const botFillSeconds = useCountdown(view.botFillInMs ?? undefined, `${view.code}:${view.players.length}`)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(''), 2400)
    return () => clearTimeout(timer)
  }, [copied])

  async function invite() {
    setManual(false)
    const url = `${location.origin}/party?code=${view.code}`
    try {
      if (navigator.share) return await navigator.share({ title: 'Hot Head', text: 'Come play Hot Head with me', url })
      await navigator.clipboard.writeText(url)
      sound.tap(5)
      setCopied('link')
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setManual(true)
    }
  }

  async function copyCode() {
    setManual(false)
    try {
      await navigator.clipboard.writeText(view.code)
      sound.tap(5)
      setCopied('code')
    } catch {
      setManual(true)
    }
  }

  const self = view.players.find((p) => p.id === me)
  const myRating = self?.rating ?? STARTING_RATING
  const myTier = tierFor(myRating)
  const trickTier = trickTierFor(matchRating(view.players))
  return (
    <div className="room-actions">
      <div className="ticket">
        <p>Room code <span className="phone-count">{view.players.length} of {view.settings.seats} players</span></p>
        <button type="button" className="code-copy" onClick={copyCode} aria-label={`Copy room code ${view.code}`}>
          <span className="code" aria-hidden="true">{[...view.code].map((letter, i) => <span key={i}>{letter}</span>)}</span>
        </button>
        <button type="button" onClick={invite} aria-live="polite">
          <Mark name={copied ? 'check' : 'share'} /> {copied === 'code' ? 'Code copied!' : copied === 'link' ? 'Link copied!' : 'Send the link'}
        </button>
        {manual && <p role="status">Share the four letters above to invite your friends.</p>}
      </div>
      <div className="lobby-controls">
        {view.settings.rated && (
          <div className="rated-hud" aria-label="Ranked match info">
            <div>
              <span>Ranked table</span>
              <strong>{ratedTableLabel(view.settings.seats)}</strong>
            </div>
            <div>
              <span>Your rating</span>
              <strong>{myRating} <em className="tier-pill" data-tier={myTier.id}>{myTier.name}</em></strong>
            </div>
            <div>
              <span>Format</span>
              <strong>Best of 3</strong>
            </div>
          </div>
        )}
        <div className="room-options">
          {view.settings.rated ? (
            <strong>{formatTurnTime(view.settings.turnSeconds)} · Tricks: {trickTier.label}</strong>
          ) : (
            <>
              <strong>{view.settings.public ? 'Public' : 'Private'} · {formatTurnTime(view.settings.turnSeconds)} · {view.settings.lives} ♥</strong>
              <RoomSettingsButton settings={view.settings} count={view.players.length} busy={busy}
                onSave={view.host === me ? onSettings : undefined} error={oops?.says} />
            </>
          )}
        </div>
        {view.host === me ? (
          <>
            {!view.settings.rated && view.botFillInMs != null && view.players.length === 1 && (
              <p className="bot-fill-note" role="status">
                No humans yet · Bots join in <strong>{botFillSeconds}s</strong>
              </p>
            )}
            <div className="lobby-start-row">
              {!view.settings.rated && view.players.length < 2 ? (
                <button type="button" className="primary start" onClick={onFillBots} disabled={busy}>
                  Play vs. Bots now <Mark name="arrow" />
                </button>
              ) : (
                <button type="button" className="primary start" onClick={onStart} disabled={busy || view.players.length < 2}>
                  {view.players.length < 2
                    ? 'Waiting for opponent…'
                    : <>{view.settings.rated ? 'Start ranked match' : 'Start game'} <Mark name="arrow" /></>}
                </button>
              )}
              {!view.settings.rated && view.players.length < view.settings.seats && (
                <button type="button" className="add-bot-btn" onClick={onAddBot} disabled={busy}>
                  + Bot
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="waiting">Waiting for {host?.name} to start.</p>
        )}
        <div className="lobby-links">
          <Customize disabled={busy} outfit={view.players.find((p) => p.id === me)?.outfit} onSave={onCustomize} />
          <ShopButton from="party" disabled={busy} />
          <HowToPlay menu party />
        </div>
      </div>
    </div>
  )
}

type TableProps = {
  onSettings: (settings: RoomSettings) => Promise<boolean>
  onStart: () => void
  onAddBot: () => void
  onFillBots: () => void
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
  onTruth: () => Promise<boolean>
  onSerum: () => Promise<boolean>
  onBuyClue: () => Promise<boolean>
  onHeckle: (line: number, trap?: TrapId) => void
  onMapAction: () => void
  onAgain: () => void
  onNextRanked: () => void
  onLeave: () => void
  reconnecting: boolean
}

/** The game itself, from one player's seat. */
function Table({ view, me, onStart, onAddBot, onFillBots, onSettings, onCustomize, oops, setOops, busy, typing, onType, onGuess, onTruth, onSerum, onBuyClue, onHeckle, onMapAction, onAgain, onNextRanked, onLeave, reconnecting }: TableProps) {
  const [menu, setMenu] = useState(false)
  const seconds = useCountdown(view.nextRound?.inMs, view.round)
  const [draft, setDraft] = useState('')
  const [invalid, setInvalid] = useState(0)
  const [shieldedTurn, setShieldedTurn] = useState<string>()
  const [duelTurn, setDuelTurn] = useState<string>()
  const [stamp, setStamp] = useState<Stamp | null>(null)
  const screen = useRef<HTMLElement>(null)
  const seen = useRef(view)
  const shop = useShop()
  const persistShop = useShopPersistence()

  // Credit dynamic Heat once when a Hot Head or Ranked match finishes.
  const matchHeat = useMemo(() => {
    if (view.status !== 'over') return 0
    const player = view.players.find(p => p.id === me)
    if (!player) return 0
    const myChange = view.ratedResult?.settled ? view.ratedResult.changes[me] : undefined
    return partyHeatReward({
      won: view.winner === me,
      rated: !!view.settings.rated,
      players: view.players.length,
      passes: player.passes,
      solves: player.solves,
      livesLeft: player.out ? 0 : player.lives,
      heartCap: view.settings.heartCap,
      rounds: view.round,
      points: player.points,
      ratingDelta: myChange?.delta,
      winStreak: player.winStreak,
    })
  }, [view.status, view.winner, view.settings.rated, view.settings.heartCap, view.players, view.round, view.ratedResult, me])

  useEffect(() => {
    if (view.status !== 'over' || matchHeat <= 0) return
    creditRage(`party:${view.code}:${view.matchId}`, matchHeat, persistShop)
  }, [view.status, view.code, view.matchId, matchHeat, persistShop])

  const over = view.status === 'over'
  const lobby = view.status === 'lobby'
  const mine = view.status === 'playing' && !view.ended && view.holder === me
  const self = view.players.find(p => p.id === me)
  const holder = view.players.find(p => p.id === view.holder)
  const out = self?.out
  const nameOf = (id: string | null) => view.players.find((p) => p.id === id)?.name
  const allRows = useMemo(() => view.rows.map((row) => ({
    ...row,
    by: view.players.find((p) => p.id === (row.by ?? null))?.name,
  })), [view.rows, view.players])
  const groupBest = useMemo(() => bestVerifiedGuess(allRows), [allRows])
  const lastRoomRow = view.rows.at(-1)
  const lastOtherRow = useMemo(() => {
    if (!lastRoomRow || lastRoomRow.by === me) return undefined
    return allRows.at(-1)
  }, [lastRoomRow, allRows, me])
  const myRows = useMemo(() => view.rows
    .filter((row) => row.by === me)
    .map((row) => ({ ...row, by: undefined })), [view.rows, me])
  const keyboardRows = useMemo(() => {
    const list: Row[] = [...myRows]
    if (groupBest) list.push(groupBest)
    if (lastOtherRow) list.push(lastOtherRow)
    return list
  }, [myRows, groupBest, lastOtherRow])
  const justExposedMine = view.rows.length >= 2 && view.rows.at(-2)?.by === me ? myRows.length - 1 : -1
  const showdown = isShowdown(view)
  const turnKey = `${view.matchId}:${view.round}:${view.rows.length}:${view.holder}`
  const duelIntro = showdown && turnKey === duelTurn
  const shielded = mine && shieldedTurn === turnKey
  const commentary = useMemo(() => partyLine(view, me, shielded), [view, me, shielded])
  const line = oops ?? commentary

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
  }, [menu, lobby, !!view.ended])

  useLayoutEffect(() => {
    const panel = history.current
    if (panel) panel.scrollTop = panel.scrollHeight
  }, [view.rows.length, view.round, mine])

  // Big moments: a pass to you, a blow-up, a solve, a fake-out.
  useEffect(() => {
    const was = seen.current
    seen.current = view
    if (was.matchId !== view.matchId || was.status !== view.status || was.holder !== view.holder || was.round !== view.round || was.rows.length !== view.rows.length || (view.ended && !was.ended)) {
      setInvalid(0)
      setDraft('')
      setShieldedTurn(undefined)
      setOops(null)
      if (view.holder === me && !view.ended) navigator.vibrate?.(80)
    }
    // Keep the turn in sync while the title is open, without queueing a
    // celebration or a fake-out to replay when the stage remounts.
    if (menu) return
    if (lobby && was.status !== 'lobby') setStamp(null)
    const endedNow = !!(view.ended && !(was.ended && was.round === view.round))
    const bouncedNow = view.duck?.phase === 'bounced' && was.duck?.phase !== 'bounced'
    const fakingNow = !!(view.faking && !was.faking)
    const heckledNow = !!(view.heckle && view.heckle.at !== was.heckle?.at)
    const passedNow = view.status === 'playing' && !view.ended &&
      (was.status !== 'playing' || was.round !== view.round || was.holder !== view.holder || was.rows.length !== view.rows.length)

    // Announce the duel once per match, even when a solve starts a new word.
    const opening = showdown && !isShowdown(was) && !duelTurn?.startsWith(view.matchId + ':')
    if (opening) {
      setDuelTurn(turnKey)
      sound.showdown()
    }
    if (view.mapAction && !was.mapAction && view.trick) sound.prank(view.trick)
    if (endedNow && view.ended) {
      const boom = view.ended.how === 'boom'
      setStamp({ text: boom ? 'BOOM' : 'GOT IT', happy: !boom, key: `${view.round}` })
      if (boom) {
        sound.boom()
        slam(screen.current, 6)
      } else {
        sound.win()
      }
    }
    if (bouncedNow && view.duck) {
      sound.quackBounce()
      setStamp({ text: 'QUACK!', happy: view.duck.from === me, key: `duck${view.round}` })
      if (view.holder === me) slam(screen.current, 3)
    } else if (fakingNow) {
      sound.boom()
      setStamp({ text: 'BOOM', happy: false, key: `fake${view.round}` })
      slam(screen.current, 4)
    } else if (!endedNow && passedNow) {
      const newest = view.rows.length > was.rows.length ? view.rows.at(-1) : undefined
      if (newest?.angry) {
        sound.pass(true)
        if (!opening) setStamp({
          text: view.reversed ? 'REVERSED!' : 'HOT PASS!',
          happy: newest.by === me,
          key: `hot${view.round}-${view.rows.length}`,
        })
        slam(screen.current, 3)
      } else if (newest?.by === me) {
        sound.flip(newest.marks)
      }
      if (view.holder === me) {
        if (view.trick) sound.prank(view.trick)
        else sound.yourTurn()
      } else if (newest && !newest.angry && newest.by !== me) {
        sound.pass(false)
      }
    }
    if (heckledNow && !endedNow && !bouncedNow && view.heckle) sound.throwItem(view.heckle.line)
  }, [view, lobby, showdown, duelTurn, turnKey, me, menu, setOops])

  const pressRef = useRef<(key: string) => void>(() => {})
  pressRef.current = async function press(key: string) {
    if (menu || !mine || busy || out) return
    if (key !== 'enter') {
      if (oops) setOops(null)
      setInvalid(0)
      const next = editDraft(draft, key, invalid)
      if (next !== draft) {
        if (key === 'delete') sound.erase()
        else {
          sound.tap(next.length)
          if (activeTrick === 'quake' && next.length < 5) slam(screen.current, 2)
        }
        setDraft(next)
        onType(next)
      }
      return
    }
    if (draft.length < 5) {
      sound.nope()
      setInvalid((n) => n + 1)
      return setOops(TOO_SHORT)
    }
    const accepted = await onGuess(draft)
    if (seen.current.matchId !== view.matchId) return
    if (accepted) setDraft('')
    else {
      sound.nope()
      setInvalid((n) => n + 1)
    }
  }
  const onKeyPress = useCallback((key: string) => pressRef.current(key), [])
  useGameKeys(onKeyPress)

  const timeLeft = useCountdown(
    !lobby && !over && !view.ended ? (view.turnMs ?? undefined) : undefined,
    turnKey,
  )
  useEffect(() => {
    if (!menu && mine && timeLeft > 0 && timeLeft <= 5) sound.tick(timeLeft <= 3)
  }, [menu, mine, timeLeft])

  // Opening the title screen must never surrender a seat or pause the room clock.
  if (menu) return (
    <main className="game welcome party cover-menu">
      <div className="cover-tools">
        <SoundButton />
        <SettingsButton />
      </div>
      <Cover party />
      <div className="choices">
        <GameTitle party />
        <p className="intro">{view.status === 'playing' ? 'The game is still running!' : 'You’re in a room.'}</p>
        <div className="menu">
          <button className="primary command" onClick={() => setMenu(false)}>
            <Mark name="play" />Return to {view.code}<Mark name="arrow" />
          </button>
          <button disabled={busy} onClick={onLeave}>Leave room</button>
          {oops && <p role="alert">{oops.says}</p>}
        </div>
      </div>
    </main>
  )

  const trapped = view.duck?.phase === 'armed'
  const bounced = view.duck?.phase === 'bounced'
  const endedTurn = view.settings.rated ? 'Round over' : view.ended?.how === 'solved' ? 'Word solved!' : 'BOOM!'
  const turn = over ? 'Game over' : view.ended ? endedTurn : mine ? bounced ? 'You again!' : 'Your turn!'
    : holder ? <><span className="turn-holder">{holder.name}</span> is up!</> : 'Passing Norm…'
  const alive = view.players.filter(p => !p.left && !p.out).length
  const bestOfThree = view.settings.rated && view.players.length === 2 && view.round <= 3
  const round = bestOfThree ? `${view.round}/3` : view.round
  const progress = showdown ? 'Final duel' : `${alive} players`
  const knockout = isKnockout(view)
  const lostHeart = view.players.find(p => p.id === view.ended?.lostHeart)
  const eliminated = view.ended?.how === 'boom' && view.players.some(p => p.id === view.ended?.who && p.out)
  const startsKnockout = view.nextRound && !view.settings.rated && (!knockout || eliminated) &&
    isKnockout({ ...view, round: view.round + 1 })
  const first = view.nextRound?.first === me ? 'You’re up' : `${nameOf(view.nextRound?.first ?? null)} starts`
  const thrower = view.heckle && nameOf(view.heckle.from)
  const heckle = view.heckle && HECKLES[view.heckle.line]
  const urgent = mine && timeLeft > 0 && timeLeft <= 5
  const fuseTotalMs = holder?.bot ? BOT_CLOCK : Math.max(1000, view.settings.turnSeconds * 1000)
  const fusePct = view.turnMs ? Math.max(0, Math.min(100, (timeLeft * 1000 / fuseTotalMs) * 100)) : 0
  const visibleRows = myRows.length + (mine && !view.ended ? 1 : 0)
  const denseLevel = visibleRows >= 6 ? '2' : visibleRows >= 4 ? '1' : undefined
  const activeTrick = mine && !shielded ? view.trick : undefined
  const cipherStyle = activeTrick === 'wingdings' ? view.round + view.rows.length : undefined
  const canUseTruth = !view.settings.rated && !view.ended && shop.powerups.truth > 0 && Boolean(lastRoomRow?.hiddenLies)
  const canUseSerum = !view.settings.rated && !view.ended && shop.powerups.serum > 0
  const canUseShield = !view.settings.rated && mine && !view.ended && shop.powerups.shield > 0 && Boolean(activeTrick)
  function usePartyShield() {
    if (!canUseShield) return
    if (!consumePowerup('shield', persistShop)) return
    sound.caught()
    setShieldedTurn(turnKey)
  }
  async function usePartyTruth() {
    if (!canUseTruth || busy) return
    if (await onTruth()) {
      consumePowerup('truth', persistShop)
      sound.caught()
    }
  }
  async function usePartySerum() {
    if (!canUseSerum || busy) return
    if (await onSerum()) {
      consumePowerup('serum', persistShop)
      sound.caught()
    }
  }
  const heldPowerups = SHOP_POWERUPS.filter(({ id }) => shop.powerups[id] > 0)
  const powerups = {
    truth: { ready: canUseTruth, use: usePartyTruth },
    serum: { ready: canUseSerum, use: usePartySerum },
    shield: { ready: canUseShield, use: usePartyShield },
  }
  const canBuyClue = !view.settings.rated && !view.ended && !view.clue && shop.rage >= PARTY_CLUE_COST
  async function buyPartyClue() {
    if (!canBuyClue || busy) return
    if (await onBuyClue()) {
      spendHeat(PARTY_CLUE_COST, persistShop)
      sound.caught()
    }
  }
  function partyRageQuit() {
    if (busy) return
    if (Math.random() < 0.5) {
      sound.boom()
      onLeave()
      return
    }
    sound.rageQuit()
    slam(screen.current, 4)
    setOops({
      says: 'i just had that button fixed.',
      means: 'You’re still in. Each press has a 50% chance of quitting.',
      look: 'laughing',
    })
  }
  const clockLabel = timeLeft >= 60 ? `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}` : `${timeLeft}s`
  return (
    <main className={lobby ? "game party lobby" : "game party match"} data-over={over || undefined} data-showdown={showdown || undefined} ref={screen}
      data-rage={lobby ? undefined : levelsUpTo(view.rage)}
      data-prank={activeTrick}
      data-letters={activeTrick ? draft.length : undefined}>
      <header>
        <div className="leave-group">
          <button type="button" className="leave" disabled={busy} onClick={onLeave}>
            <Mark name="back" /> <span>Leave</span>
          </button>
          {!lobby && !over && (
            <button
              type="button"
              className="rage-quit party-rage-quit"
              disabled={busy}
              title="50% chance of leaving the match"
              onClick={partyRageQuit}
            >
              Rage quit
            </button>
          )}
        </div>
        <GameTitle party onMenu={() => { setStamp(null); setMenu(true) }} />
        <div className="room-tools">
          {lobby ? <span>{view.players.length} of {view.settings.seats}</span> : !over && (
            <span>Round {round} <small>{progress}</small></span>
          )}
          <SoundButton />
          <SettingsButton />
        </div>
      </header>

      <div className="arena">
        {!lobby && <div className="turn" data-mine={mine || undefined} data-urgent={urgent || undefined}>
          <strong role="status">
            {showdown && <span className="sr-only">Final showdown. </span>}
            <Mark name="bolt" />{urgent && 'HURRY! '}{turn}
            {urgent && <span className="sr-only"> Five seconds or less remaining.</span>}
            {view.nextRound && <span className="sr-only">. {first} next.</span>}
          </strong>
          {!over && <span className="phone-count">
            <span className="sr-only">Round </span><span aria-hidden="true">R</span>{round} · {progress}
          </span>}
          {!view.ended && !over && (
            <>
              <span className="turn-clock" role="timer" data-low={timeLeft <= (holder?.bot ? 2 : 5) || undefined}>{clockLabel}</span>
              <div className="temper" role="meter" aria-label="Norm’s temper" aria-valuemin={0} aria-valuemax={6} aria-valuenow={view.rage}>
                <span>Heat</span>
                {[0, 1, 2, 3, 4, 5].map((n) => <i key={n} data-lit={view.rage > n || undefined} />)}
              </div>
              {view.settings.heartCap > 1 && self && !out && (
                <div className="my-hearts" role="status">
                  <strong><span aria-hidden="true">♥</span>{self.lives}<span className="sr-only">{self.lives === 1 ? ' life' : ' lives'}</span></strong>
                  {!knockout && self.lives < view.settings.heartCap && (
                    <span className="heart-pts">{self.points}/{view.settings.pointsPerHeart}</span>
                  )}
                </div>
              )}
              <span className="turn-fuse" key={turnKey} aria-hidden="true" style={{ '--fuse': `${fusePct}%` } as CSSProperties} />
            </>
          )}
        </div>}
        <div className="sightline">
          {reconnecting && <p className="reconnecting" role="status">Reconnecting…</p>}
          {(mine || duelIntro) && (
            <p className="your-turn-sweep" key={turnKey} data-duel={duelIntro || undefined} aria-hidden="true">
              <span>
                {duelIntro && <b>Final showdown</b>}
                {mine ? bounced ? '🦆 YOUR TURN AGAIN!' : '⚡ YOUR TURN!' : 'One heart each'}
              </span>
            </p>
          )}
          {urgent && !oops && !reconnecting && (
            <p className="your-turn-urgent" aria-hidden="true">
              ⏰ HURRY! {timeLeft}s LEFT!
            </p>
          )}
          <div className="quip" role="status" hidden={over} data-complaint={oops ? '' : undefined}>
            <span className="sr-only">Norm says </span>
            <p key={line.says}>{line.says}</p>
          </div>
        </div>
        <Stage rage={view.rage} look={line.look} says={line.says} view={view} me={me} stamp={stamp} />
      </div>
      {!lobby && !over && (
        <div
          className="shared-bar"
          role="group"
          aria-label="Group clues and live typing"
          data-empty={(!view.ended && (groupBest || lastOtherRow || !mine || (view.honestTurns ?? 0) > 0)) ? undefined : 'true'}
        >
          {!view.ended && (
            <>
              <BestGuess rows={allRows} />
              <LastGuess row={lastOtherRow} />
              {(view.honestTurns ?? 0) > 0 && (
                <span className="honest-pill" role="status">
                  No lies · {view.honestTurns} left
                </span>
              )}
              {!mine && <LiveTyping name={holder?.name} letters={typing} />}
            </>
          )}
        </div>
      )}
      {lobby ? (
        <LobbyControls {...{ view, me, busy, onStart, onAddBot, onFillBots, onCustomize, onSettings, oops }} />
      ) : over ? (
        <Standings view={view} me={me} busy={busy} heat={matchHeat} onAgain={onAgain} onNextRanked={onNextRanked} error={oops?.says} />
      ) : (
        <div className="play-area" data-duck={view.duck?.phase} data-mine={mine || undefined} data-urgent={urgent || undefined}>
          <div className="table" data-dense={denseLevel}>
            {!view.ended && <div className="round-help" role="status">
              {view.clue && <p><b>Clue</b> {view.clue}</p>}
              {!view.clue && !view.settings.rated && (
                <button
                  type="button"
                  className="powerup-btn party-clue"
                  disabled={busy || !canBuyClue}
                  data-ready={canBuyClue ? 'true' : undefined}
                  title={canBuyClue ? `Spend ${PARTY_CLUE_COST} Heat to reveal the word's clue` : `Need ${PARTY_CLUE_COST} Heat (you have ${shop.rage})`}
                  onClick={buyPartyClue}
                >
                  💡 Buy clue (🔥 {PARTY_CLUE_COST})
                </button>
              )}
              {trapped || bounced || view.mapAction
                ? <p className="duck-warning">{commentary.means}</p>
                : heckle && !oops && view.heckle?.line !== DUCK
                ? <p key={view.heckle?.at}>{thrower} threw a {heckle.item.toLowerCase()}! “{heckle.shout}”</p>
                : (!view.clue || oops) && line.means && <p>{line.means}</p>}
            </div>}
            <div className="history" ref={history}>
              {myRows.length > 0 || mine ? (
                <>
                  <p className="my-board-label">Your guesses</p>
                  <Board
                    rows={myRows}
                    draft={mine ? draft : ''}
                    room
                    exposedRow={justExposedMine}
                    active={mine}
                    invalid={mine ? invalid : 0}
                    echo={activeTrick === 'echo'}
                    cipher={cipherStyle}
                    size={view.ended ? myRows.length : mine ? myRows.length + 1 : myRows.length}
                  />
                </>
              ) : !view.ended ? (
                <p className="my-board-empty">Your guesses go here.</p>
              ) : null}
            </div>
          </div>
          {view.ended ? (
            <div className="intermission">
              <AnswerTiles word={view.ended.answer} />
              {lostHeart && <strong className="heart-result" role="status">
                {lostHeart.id === me ? 'You' : lostHeart.name} lost a heart · {lostHeart.lives} {lostHeart.lives === 1 ? 'remains' : 'remain'}
              </strong>}
              {startsKnockout && <strong className="heart-result" role="status">Next round, solve to take a heart. No refills.</strong>}
              <p>{view.clue}</p>
              {view.nextRound && <p className="next-round">
                <Mark name="bolt" /> {seconds ? `${first} in ${seconds}s` : 'Starting…'}
              </p>}
            </div>
          ) : mine ? (
            <div className="party-keys">
              {!view.settings.rated && heldPowerups.length > 0 && (
                <div className="party-powerups" role="group" aria-label="Power-ups">
                  {heldPowerups.map(({ id, name, blurb }) => {
                    const { ready, use } = powerups[id]
                    return (
                      <button
                        key={id}
                        type="button"
                        className="powerup-btn party-shield"
                        disabled={busy || !ready}
                        data-ready={ready || undefined}
                        title={blurb}
                        onClick={use}
                      >
                        {name} ×{shop.powerups[id]}
                      </button>
                    )
                  })}
                </div>
              )}
              <Keyboard rows={activeTrick === 'blackout' ? [] : keyboardRows} disabled={busy} ready={draft.length === 5}
                dropped={view.dropped} cipher={cipherStyle}
                scramble={activeTrick === 'scramble' ? view.round * 31 + view.rows.length * 7 + draft.length : undefined}
                onPress={onKeyPress} />
            </div>
          ) : (
            <Heckles view={view} me={me} out={!!out} busy={busy} equippedTrap={shop.equippedTrap} trapLoadout={shop.trapLoadout} onThrow={onHeckle} onMapAction={onMapAction} />
          )}
        </div>
      )}
    </main>
  )
}

function useCountdown(inMs: number | undefined, turn: string | number) {
  const [clock, setClock] = useState({ turn, seconds: Math.ceil((inMs ?? 0) / 1000) })
  useEffect(() => {
    if (!inMs) return setClock({ turn, seconds: 0 })
    const end = performance.now() + inMs
    function tick() {
      const remaining = Math.max(0, end - performance.now())
      const seconds = Math.ceil(remaining / 1000)
      setClock(prev => prev.turn === turn && prev.seconds === seconds ? prev : { turn, seconds })
      if (remaining > 0) timer = setTimeout(tick, remaining % 1000 || 1000)
    }
    let timer: ReturnType<typeof setTimeout>
    tick()
    return () => clearTimeout(timer)
  }, [inMs, turn])
  // On the first frame of a pass, the previous holder's clock may still be red.
  return clock.turn === turn ? clock.seconds : Math.ceil((inMs ?? 0) / 1000)
}

type StandingsProps = { error?: string; view: PartyView; me: string; busy: boolean; heat: number; onAgain: () => void; onNextRanked: () => void }

function Standings({ view, me, busy, heat, onAgain, onNextRanked, error }: StandingsProps) {
  const winner = view.players.find((p) => p.id === view.winner)
  const seconds = useCountdown(view.returnInMs, view.matchId)
  const awards = matchAwards(view.players, view.winner, view)
  const rated = !!view.settings.rated
  const settled = view.ratedResult?.settled ? view.ratedResult.changes : null
  const myChange = settled?.[me]
  const promotedTier = myChange?.promoted ? tierFor(myChange.after) : null
  return (
    <div className="final-panel">
      <div className="reveal" role="status">
        <strong>{winner ? winner.id === me ? 'You win!' : `${winner.name} wins!` : 'Nobody wins'}</strong>
        {heat > 0 && <p className="heat-earned">+🔥 {points(heat)} Heat</p>}
        {promotedTier && (
          <p className="rank-promoted">
            Promoted to <em className="tier-pill" data-tier={promotedTier.id}>{promotedTier.name}</em>!
          </p>
        )}
        {myChange?.bounty && (
          <p className="rank-promoted">Streak broken! +{myChange.bounty} bounty Elo</p>
        )}
        {rated && view.ratedResult && !view.ratedResult.settled && view.ratedResult.reason && (
          <p className="unrated-note">{view.ratedResult.reason}</p>
        )}
        {error && <p role="alert">{error}</p>}
        <p>The word was</p>
        {view.finalWord && <AnswerTiles word={view.finalWord} />}
        <p>{view.clue}</p>
      </div>
      <div className="scores" tabIndex={0} role="region" aria-label="Match awards and scores">
        <table className="standings" aria-label="Final standings">
          <thead>
            <tr>
              <th>Player</th>
              {rated && <th>Rating</th>}
              <th>Passes</th>
              <th>Solves</th>
            </tr>
          </thead>
          <tbody>
            {view.players.toSorted((a, b) => Number(b.id === view.winner) - Number(a.id === view.winner)
              || b.solves - a.solves || b.passes - a.passes).map(p => {
              const change = settled?.[p.id]
              const shownRating = change?.after ?? p.rating
              return (
                <tr key={p.id} data-winner={p.id === view.winner || undefined}>
                  <th scope="row">
                    {p.id === view.winner && <Mark name="bolt" />}
                    {p.name}
                    {p.id === me && ' (you)'}
                    {p.bot && <span className="bot-pill">BOT</span>}
                    {awards.has(p.id) && <span className="match-award"><span className="sr-only">Award, </span>{awards.get(p.id)}</span>}
                  </th>
                  {rated && (
                    <td className="rating-cell">
                      {shownRating ?? STARTING_RATING}
                      {change && (
                        <span className="rating-delta" data-sign={change.delta > 0 ? 'up' : change.delta < 0 ? 'down' : 'flat'}>
                          {change.delta > 0 ? `+${change.delta}` : change.delta}
                        </span>
                      )}
                    </td>
                  )}
                  <td>{p.passes}</td><td>{p.solves}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="rematch">
        <p className="waiting">
          {rated ? 'Private Casual' : 'Same room'}
          <strong role="timer">{seconds ? `Lobby in ${seconds}s` : 'Returning…'}</strong>
        </p>
        {rated ? (
          <button type="button" onClick={onNextRanked} disabled={busy || seconds < 2} aria-label="Leave room for a new Ranked opponent">
            {busy ? 'Matching…' : 'New opponent'}
          </button>
        ) : view.host === me && (
          <button type="button" className="primary" onClick={onAgain} disabled={busy || seconds > 16 || !seconds}>
            Back to lobby
          </button>
        )}
      </div>
    </div>
  )
}
