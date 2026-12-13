'use client'

import { useEffect, useState, type SyntheticEvent } from 'react'
import type { PublicRoom } from '@/lib/publicRooms'
import { Mark } from './Menu'

type Props = {
  busy: boolean
  refresh: number
  error?: string
  onJoin: (e: SyntheticEvent, listing: string) => void
}

export function PublicRooms({ busy, refresh, error, onJoin }: Props) {
  const [rooms, setRooms] = useState<PublicRoom[]>()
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
        const response = await fetch('/api/party/rooms', { signal: current.signal, cache: 'no-store' })
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (current.signal.aborted) return
        setRooms(data.rooms)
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

  return (
    <aside className="public-rooms" aria-labelledby="public-title">
      <div className="public-heading">
        <h2 id="public-title">Public rooms</h2>
        <button type="button" aria-label="Refresh public rooms" disabled={pending} onClick={() => setRetry(n => n + 1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 10a8.5 8.5 0 1 0-.8 6M21 3l-.3 7-7-1" />
          </svg>
        </button>
      </div>
      <span className="sr-only" role="status">{!failed && rooms && rooms.length > 0 ? `${rooms.length} public ${rooms.length === 1 ? 'room' : 'rooms'} open` : ''}</span>
      {error && <p className="oops">{error}</p>}
      {failed || !rooms?.length ? (
        <div className="empty-rooms" role="status">
          <OpenSeat />
          {failed ? <><strong>Can’t load rooms</strong><p>Try refreshing or join with a code.</p></> :
            rooms ? <><strong>No open rooms yet</strong><p>Choose <b>Public</b> and create a room so others can join you.</p></> :
              <strong>Checking for rooms…</strong>}
        </div>
      ) : (
        <ul>
          {rooms.map(({ listing, host, count, settings }) => (
            <li key={listing}>
              <div>
                <strong>{host}</strong>
                <span><Mark name="people" /> {count}/{settings.seats} · {settings.turnSeconds}s · {settings.lives} ♥</span>
              </div>
              <button type="button" aria-label={`Join ${host}’s room`} disabled={busy}
                onClick={e => onJoin(e, listing)}>Join <Mark name="arrow" /></button>
            </li>
          ))}
        </ul>
      )}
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
