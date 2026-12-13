'use client'

import { useId, useRef, useState } from 'react'
import { HEART_POINTS, OPTIONS, ratedSettings, type RoomSettings } from '@/lib/roomSettings'
import { Mark } from './Menu'

type Props = {
  settings: RoomSettings
  count: number
  onSave?: (settings: RoomSettings) => Promise<boolean>
  busy: boolean
  error?: string
}

const rules = [
  ['lives', 'Starting lives'],
  ['turnSeconds', 'Turn time'],
  ['seats', 'Seats'],
  ['heartCap', 'Heart cap'],
  ['pointsPerHeart', 'Points per heart'],
] as const

function Sliders() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeLinecap="round" strokeWidth="2.3">
      <path d="M2 7l20-1M2 17l20 1" />
      <circle cx="8" cy="7" r="3.3" fill="#ffd23f" />
      <circle cx="16" cy="18" r="3.3" fill="#ee3928" />
    </svg>
  )
}

export function RoomSettingsButton({ settings, count, onSave, busy, error }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [draft, setDraft] = useState<RoomSettings>()
  const [failed, setFailed] = useState(false)
  const current = onSave && draft ? draft : settings
  const rated = !!current.rated
  const crowded = current.seats < count

  function open() {
    setDraft(onSave ? settings : undefined)
    setFailed(false)
    dialog.current?.showModal()
    dialog.current?.focus()
    dialog.current?.scrollTo(0, 0)
  }

  function setMode(nextRated: boolean) {
    if (nextRated) {
      change(ratedSettings(Math.max(2, count > 2 ? count : current.seats)))
    } else {
      const { rated: _drop, ...casual } = current
      change(casual)
    }
  }

  function change(next: RoomSettings) {
    // Keep both life controls valid even when the user adjusts the cap first.
    if (next.lives > next.heartCap) {
      if (next.lives > current.lives) next.heartCap = next.lives
      else next.lives = next.heartCap
    }
    setDraft(next)
    setFailed(false)
  }

  async function save() {
    if (!onSave || crowded || busy) return
    if (await onSave(current)) dialog.current?.close()
    else setFailed(true)
  }

  return (
    <>
      <button type="button" className="link room-settings-trigger" disabled={busy} onClick={open} aria-haspopup="dialog">
        <Sliders /> Room settings
      </button>
      <dialog className="room-settings" aria-labelledby={title} ref={dialog} tabIndex={-1}>
        <button type="button" className="link close" aria-label="Close room settings" onClick={() => dialog.current?.close()}>
          <Mark name="close" />
        </button>
        <h2 id={title}><Sliders /> Room settings</h2>
        {onSave ? (
          <>
            <div className="access-choice mode-choice" role="group" aria-label="Match mode">
              {[false, true].map(isRated => (
                <button key={String(isRated)} type="button" aria-pressed={rated === isRated}
                  disabled={busy} onClick={() => setMode(isRated)}>
                  {rated === isRated && <Mark name="check" />} {isRated ? 'Rated' : 'Casual'}
                </button>
              ))}
            </div>
            <div className="access-choice" role="group" aria-label="Room visibility">
              {[false, true].map(listed => (
                <button key={String(listed)} type="button" aria-pressed={current.public === listed}
                  disabled={busy || (rated && !listed)} onClick={() => change({ ...current, public: listed })}>
                  {current.public === listed && <Mark name="check" />} {listed ? 'Public' : 'Private'}
                </button>
              ))}
            </div>
          </>
        ) : <strong className="room-access">{settings.rated ? 'Rated public room' : settings.public ? 'Public room' : 'Private room'}</strong>}
        <p className="access-info" role="status">
          {rated
            ? 'Rated matches are public with standard rules (15s, 2 lives) and update your Hot Head rating.'
            : current.public ? 'Public rooms show the host’s nickname and rules. Anyone can join.' : 'Only players with the code or link can join.'}
        </p>
        <dl>
          {rules.map(([key, label]) => {
            const value = current[key]
            const locked = rated && key !== 'seats'
            const options: readonly number[] = OPTIONS[key]
            const allowed = key === 'seats' ? options.filter(n => n >= count) : options
            const lower = allowed.findLast(n => n < value)
            const higher = allowed.find(n => n > value)
            return (
              <div className="rule-row" key={key} data-locked={locked || undefined}>
                <dt>{label}</dt>
                <dd>
                  {onSave && !locked && <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={busy || lower === undefined}
                    onClick={() => lower !== undefined && change({ ...current, [key]: lower })}><Mark name="back" /></button>}
                  <strong aria-live="polite" aria-atomic="true">
                    <span className="sr-only">{label} </span>{value}{key === 'turnSeconds' && 's'}
                  </strong>
                  {onSave && !locked && <button type="button" aria-label={`Increase ${label.toLowerCase()}`} disabled={busy || higher === undefined}
                    onClick={() => higher !== undefined && change({ ...current, [key]: higher })}><Mark name="arrow" /></button>}
                </dd>
              </div>
            )
          })}
        </dl>
        <p className="heart-info">
          <svg aria-hidden="true" viewBox="0 0 26 24"><path d="M13 22Q1 14 1 8C1 1 9-1 13 6C18-1 25 2 25 8Q25 14 13 22Z" stroke="currentColor" strokeWidth="2" fill="#ef4533" /><path d="M5 8Q5 5 8 5" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
          <span>
            {HEART_POINTS.pass} points for a pass, {HEART_POINTS.angry} for an angry pass or {HEART_POINTS.solve} for a solve.
            {' '}{current.heartCap === 1
              ? 'A one‑heart cap turns off extra lives.'
              : 'You only earn points below the heart cap.'}
          </span>
        </p>
        {crowded && <p role="alert">You need at least {count} seats for everyone here.</p>}
        {failed && <p role="alert">{error || 'Couldn’t save the room settings. Try again.'}</p>}
        <button type="button" className="primary" disabled={!!onSave && (busy || crowded)}
          onClick={onSave ? save : () => dialog.current?.close()}>
          {onSave ? 'Save settings' : 'Got it'}
        </button>
      </dialog>
    </>
  )
}
