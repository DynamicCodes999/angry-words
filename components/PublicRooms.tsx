'use client'

import { useEffect, useState, type SyntheticEvent } from 'react'
import type { PublicRoom } from '@/lib/publicRooms'
import { ratedTableLabel, type RankedEntry, type RankProfile } from '@/lib/rankTiers'
import { formatTurnTime } from '@/lib/roomSettings'
import { Mark } from './Menu'

type Props = {
  busy: boolean
  refresh: number
  error?: string
  onJoin: (e: SyntheticEvent, listing: string) => void
}

export function PublicRooms({ busy, refresh, error, onJoin }: Props) {
  const [tab, setTab] = useState<'rooms' | 'ranked'>('rooms')
  const [rooms, setRooms] = useState<PublicRoom[]>()
  const [ranked, setRanked] = useState<{ me: RankProfile; top: RankedEntry[] } | null>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let request: AbortController | undefined

    async function update() {
      clearTimeout(timer)
      request?.abort()
      if (document.hidden) return
      const current = request = new AbortController()
      setPending(true)
      try {
        const [roomsRes, rankedRes] = await Promise.all([
          fetch('/api/party/rooms', { signal: current.signal, cache: 'no-store' }),
          fetch('/api/party/ranked', { signal: current.signal, cache: 'no-store' }).catch(() => null),
        ])
        if (!roomsRes.ok) throw new Error()
        const data = await roomsRes.json()
        if (current.signal.aborted) return
        setRooms(data.rooms)
        if (rankedRes?.ok) {
          const rankData = await rankedRes.json() as { me: RankProfile; top: RankedEntry[] }
          if (!current.signal.aborted) setRanked(rankData)
        } else setRanked(null)
        setFailed(false)
      } catch {
        if (!current.signal.aborted) setFailed(true)
      } finally {
        if (!current.signal.aborted) {
          setPending(false)
          timer = setTimeout(update, 10_000)
        }
      }
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      request?.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [refresh, retry])

  const me = ranked?.me
  return (
    <aside className="public-rooms" aria-label="Rooms and rankings">
      <div className="public-heading">
        <div className="board-tabs" role="tablist" aria-label="Hot Head board" onKeyDown={e => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
          e.preventDefault()
          const next = e.key === 'Home' ? 'rooms' : e.key === 'End' ? 'ranked' : tab === 'rooms' ? 'ranked' : 'rooms'
          e.currentTarget.querySelector<HTMLButtonElement>(`#${next}-tab`)?.focus()
          setTab(next)
        }}>
          <button type="button" role="tab" id="rooms-tab" aria-controls="rooms-panel" tabIndex={tab === 'rooms' ? 0 : -1} aria-selected={tab === 'rooms'} onClick={() => setTab('rooms')}>
            Rooms
          </button>
          <button type="button" role="tab" id="ranked-tab" aria-controls="ranked-panel" tabIndex={tab === 'ranked' ? 0 : -1} aria-selected={tab === 'ranked'} onClick={() => setTab('ranked')}>
            Top Ranked
          </button>
        </div>
        <button type="button" className="refresh-rooms" aria-label="Refresh rooms and rankings" disabled={pending} onClick={() => setRetry(n => n + 1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 10a8.5 8.5 0 1 0-.8 6M21 3l-.3 7-7-1" />
          </svg>
        </button>
      </div>
      <span className="sr-only" role="status">{!failed && rooms && rooms.length > 0 ? `${rooms.length} public ${rooms.length === 1 ? 'room' : 'rooms'} open` : ''}</span>
      {error && <p className="oops" role="alert">{error}</p>}
      <div role="tabpanel" id="rooms-panel" aria-labelledby="rooms-tab" hidden={tab !== 'rooms'}>
        {failed || !rooms?.length ? (
          <div className="empty-rooms" role="status">
            <OpenSeat />
            {failed ? <><strong>Can’t load rooms</strong><p>Try refreshing or join with a code.</p></> :
              rooms ? <><strong>No open rooms yet</strong><p>Start a <b>Ranked 1v1</b> or switch a room to <b>Public</b> in settings.</p></> :
                <strong>Checking for rooms…</strong>}
          </div>
        ) : (
          <ul>
            {rooms.map(({ listing, host, count, settings, rating }) => (
              <li key={listing} data-rated={settings.rated || undefined}>
                <div>
                  <strong>
                    {host}
                    {settings.rated && <em className="rated-badge">RANKED · {ratedTableLabel(settings.seats)}{rating !== undefined ? ` · ${rating}` : ''}</em>}
                  </strong>
                  <span><Mark name="people" /> {count}/{settings.seats} · {formatTurnTime(settings.turnSeconds)} · {settings.lives} ♥</span>
                </div>
                <button type="button" aria-label={`Join ${host}’s ${settings.rated ? 'ranked ' : ''}room`} disabled={busy}
                  onClick={e => onJoin(e, listing)}>Join <Mark name="arrow" /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div role="tabpanel" id="ranked-panel" aria-labelledby="ranked-tab" hidden={tab !== 'ranked'}>
        {me && (
          <div className="my-rank-strip">
            <strong>
              Your rating {me.rating}
              <em className="tier-pill" data-tier={me.tier.id}>{me.tier.name}</em>
            </strong>
            <span>
              {me.games ? `${me.wins}W-${me.games - me.wins}L${me.rank ? ` · #${me.rank}` : ''}` : 'Unranked'}
              {me.streak >= 3 && <span title={`${me.streak} Ranked wins in a row`}> 🔥{me.streak}</span>}
            </span>
          </div>
        )}
        {ranked === null || (!ranked && failed) ? (
          <div className="empty-rooms" role="status"><strong>Can’t load rankings</strong><p>Try refreshing the board.</p></div>
        ) : !ranked ? (
          <div className="empty-rooms" role="status"><strong>Loading rankings…</strong></div>
        ) : !ranked.top.length ? (
          <div className="empty-rooms" role="status">
            <OpenSeat />
            <strong>No ranked players yet</strong>
            <p>Finish a <b>Ranked</b> Hot Head match to claim #1 on the board.</p>
          </div>
        ) : (
          <ol className="ranked-list" tabIndex={0} aria-label="Top ranked players">
            {ranked.top.map((entry) => (
              <li key={`${entry.rank}-${entry.name}`}>
                <span className="rank-pos">#{entry.rank}</span>
                <div>
                  <strong>{entry.name}{entry.streak && entry.streak >= 3 ? ` 🔥${entry.streak}` : ''}</strong>
                  <small>
                    <em className="tier-pill" data-tier={entry.tier.id}>{entry.tier.name}</em>
                    {' '}{entry.wins}W-{entry.games - entry.wins}L
                  </small>
                </div>
                <b className="rank-score">{entry.rating}</b>
              </li>
            ))}
          </ol>
        )}
      </div>
    </aside>
  )
}

/** A spare seat at the rooftop table, with Norm's tie draped over it. */
function OpenSeat() {
  return (
    <svg className="open-seat" viewBox="0 0 174 130" aria-hidden="true" stroke="#261e1a" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="91" cy="116" rx="68" ry="6" fill="#f0dfbb" stroke="none" />
      <path d="M46 76l-6 35h9l7-32m62-8 10 37 8-2-9-37M97 81l3 34-9 1-4-34M73 74l-1 29-8 1-1-30" fill="#fff8e1" />
      <path d="M48 74 41 25 50 23l8 52m39 1-6-52 9-3 7 51" fill="#ffb53f" />
      <path d="M32 27Q33 18 91 13q20-2 21 7l1 19Q80 39 37 51Q30 41 32 27" fill="#ef4533" />
      <path d="M43 30q13-5 28-6" fill="none" stroke="#ffad71" />
      <path d="M45 75Q45 68 102 62l31 10-1 10-43 10-44-9Z" fill="#cd3422" />
      <path d="M45 73Q55 65 103 62l30 10q-14 5-46 9Z" fill="#ff8147" />
      <path d="m87 12 14 0-2 15-11 2-6-10Zm0 17 12-3 8 31-9 10-12-8Z" fill="#3a9849" />
      <path d="m89 50 14-11m-13 18 14-11" stroke="#cef290" strokeWidth="3" />
      <path d="m129 28 10-12m-6 24 19-5M22 59l-11-4m16 15-10 5" strokeWidth="5" />
    </svg>
  )
}
