'use client'

import { useRef, useState, useSyncExternalStore } from 'react'
import { ACCENTS, HAIR_COLORS, preset, SHIRTS, STYLES, TONES, unlockedOutfit, validStreak, type Outfit } from '@/lib/outfit'
import { readTally } from '@/lib/tally'
import { Mark } from './Menu'
import { usePrivacy } from './Privacy'
import { StreakGear } from './Rewards'
import { Stage } from './Stage'

type Props = {
  outfit?: Outfit
  showPlayer?: boolean
  disabled: boolean
  onSave: (outfit: Outfit) => void
}

export const SAVED_OUTFIT = 'hot-head-outfit'

function watchBest(refresh: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === 'angry-words' || event.key === null) refresh()
  }
  window.addEventListener('storage', sync)
  window.addEventListener('pageshow', refresh)
  window.addEventListener('focus', refresh)
  return () => {
    window.removeEventListener('storage', sync)
    window.removeEventListener('pageshow', refresh)
    window.removeEventListener('focus', refresh)
  }
}

const readBest = () => validStreak(readTally().best)
const noStreak = () => 0

/** A Daily win in another tab can unlock gear while the wardrobe is open. */
export function useBestStreak() {
  const { ready, storageAvailable, choices } = usePrivacy()
  const allowed = ready && storageAvailable && choices.stats
  return useSyncExternalStore(watchBest, allowed ? readBest : noStreak, noStreak)
}

export function Customize({ outfit, showPlayer, disabled, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Outfit>()
  const [angle, setAngle] = useState(0)
  const drag = useRef({ x: 0, angle: 0 })
  const back = Math.abs(angle) > 90
  const best = useBestStreak()
  const wearable = draft && unlockedOutfit(draft, best)
  const locked = !!draft?.reward && !wearable?.reward

  function open() {
    setDraft(unlockedOutfit(outfit ?? preset(0), best))
    setAngle(0)
    dialog.current?.showModal()
    dialog.current?.focus()
    dialog.current?.scrollTo(0, 0)
  }

  function changeStyle(delta: number) {
    if (draft) setDraft({ ...draft, style: (draft.style + STYLES.length + delta) % STYLES.length })
  }

  return (
    <>
      <button className="link customize" type="button" aria-label="Customize player" onClick={open} disabled={disabled} aria-haspopup="dialog">
        {showPlayer ? (
          <span className="profile-figure" aria-hidden="true"><Stage rage={0} outfit={outfit ?? preset(0)} /><b>You</b></span>
        ) : <svg aria-hidden="true" viewBox="0 0 36 32" stroke="currentColor" strokeLinejoin="round" strokeWidth="2.4">
          <path fill={outfit ? SHIRTS[outfit.shirt][1] : '#ffbf21'} d="M12 2q6 8 12 0l10 6-4 9-5-2 1 14-18 1 1-15-5 2-3-9Z" />
          <path strokeWidth="1.3" fill="white" d="m17 10-5 8 4-1-1 7 8-10-5 1 3-5Z" />
        </svg>}
        <span>{showPlayer ? 'Customize' : 'Customize player'}</span>
      </button>
      <dialog className="closet" ref={dialog} onClose={() => setDraft(undefined)} tabIndex={-1} aria-label="Customize player">
        <button className="link close" type="button" aria-label="Cancel changes" onClick={() => dialog.current?.close()}>
          <Mark name="close" />
        </button>
        <h2>Your player</h2>
        {draft && wearable && <>
          <div className="fitting" data-gear={draft.reward}>
            <button type="button" aria-label="Previous style" onClick={() => changeStyle(-1)}><Mark name="back" /></button>
            <div className="turntable">
              <Stage rage={0} outfit={draft} angle={angle} />
              <div className="spin-control" tabIndex={0} role="slider" aria-label="Rotate player"
                aria-valuemin={-180} aria-valuemax={180} aria-valuenow={angle}
                aria-valuetext={angle === 0 ? 'Front' : Math.abs(angle) === 180 ? 'Back' : `${Math.abs(angle)} degrees ${angle > 0 ? 'right' : 'left'}`}
                onPointerDown={e => {
                  if (!e.isPrimary || e.button !== 0) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { x: e.clientX, angle }
                }}
                onPointerMove={e => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                  const degrees = drag.current.angle + (e.clientX - drag.current.x) * 1.5
                  setAngle(Math.round(degrees - 360 * Math.floor((degrees + 180) / 360)))
                }}
                onKeyDown={e => {
                  const steps: Record<string, number> = {
                    Home: -180, End: 180, ArrowLeft: angle - 15, ArrowDown: angle - 15,
                    ArrowRight: angle + 15, ArrowUp: angle + 15,
                  }
                  if (!Object.hasOwn(steps, e.key)) return
                  e.preventDefault()
                  setAngle(Math.max(-180, Math.min(180, steps[e.key])))
                }} />
            </div>
            <button type="button" aria-label="Next style" onClick={() => changeStyle(1)}><Mark name="arrow" /></button>
          </div>
          <div className="style-name">
            <strong aria-live="polite">{STYLES[draft.style].name}</strong>
            <button type="button" className="link" onClick={() => setAngle(back ? 0 : 180)}>
              <svg viewBox="0 0 24 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 4C-3 6 1 14 12 14S27 6 18 4M8 10l4 4-4 3" />
              </svg>
              {back ? 'See front' : 'See back'}
            </button>
          </div>
          <Palette label="Skin tone" colors={TONES.map((tone, i) => ['Tone ' + (i + 1), tone])} selected={draft.tone}
            onSelect={(tone) => setDraft({ ...draft, tone })} />
          <Palette label="Hair" colors={HAIR_COLORS} selected={draft.hair ?? -1}
            onSelect={(hair) => setDraft({ ...draft, hair })} />
          <Palette label="Jersey" colors={SHIRTS} selected={draft.shirt}
            onSelect={(shirt) => setDraft({ ...draft, shirt })} />
          <fieldset className="accent-picker">
            <legend>Face</legend>
            <div>
              {ACCENTS.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={(draft.accent ?? 0) === i}
                  onClick={() => {
                    const next = { ...draft }
                    if (i === 0) delete next.accent
                    else next.accent = i
                    setDraft(next)
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </fieldset>
          <StreakGear best={best} selected={draft.reward ?? 0} onSelect={reward => setDraft({ ...draft, reward })} />
          <button className="primary command" type="button" disabled={disabled || locked} onClick={() => {
            onSave(wearable)
            dialog.current?.close()
          }}>{locked ? 'Preview only' : <>Save player <Mark name="check" /></>}</button>
        </>}
      </dialog>
    </>
  )
}

function Palette({ label, colors, selected, onSelect }: {
  label: string; colors: readonly (readonly [string, string])[]; selected: number; onSelect: (value: number) => void
}) {
  return (
    <fieldset className="palette">
      <legend>{label}</legend>
      {colors.map(([name, color], i) => (
        <label key={name} title={name}>
          <input type="radio" name={label} aria-label={name} checked={selected === i} onChange={() => onSelect(i)} />
          <span style={{ backgroundColor: color }}>{selected === i && <Mark name="check" />}</span>
        </label>
      ))}
    </fieldset>
  )
}
