'use client'

import Link from 'next/link'
import { useRef, useState, useSyncExternalStore } from 'react'
import { points } from '@/lib/copy'
import { ACCENTS, HAIR_COLORS, preset, SHIRTS, STYLES, TONES, unlockedOutfit, validStreak, type Outfit } from '@/lib/outfit'
import { equipGear, SHOP_GEAR } from '@/lib/shop'
import { readTally } from '@/lib/tally'
import { Mark } from './Menu'
import { usePrivacy } from './Privacy'
import { StreakGear } from './Rewards'
import { useShop, useShopPersistence } from './Shop'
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
  const shop = useShop()
  const persistShop = useShopPersistence()
  const wearable = draft && unlockedOutfit(draft, best)
  const lockedReward = !!draft?.reward && !wearable?.reward
  const lockedShop = !!draft?.shopGear && !shop.gear.includes(draft.shopGear)
  const locked = lockedReward || lockedShop

  function open() {
    const base = unlockedOutfit(outfit ?? preset(0), best)
    const activeShopGear = shop.equippedGear === null
      ? undefined
      : (shop.equippedGear ?? (base.shopGear && shop.gear.includes(base.shopGear) ? base.shopGear : undefined))
    const initial: Outfit = { ...base, ...(activeShopGear ? { shopGear: activeShopGear } : {}) }
    if (!activeShopGear) delete initial.shopGear
    setDraft(initial)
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
          <ShopGearPicker
            owned={shop.gear}
            selected={draft.shopGear ?? 0}
            onSelect={(shopGear) => {
              const next = { ...draft }
              if (!shopGear) delete next.shopGear
              else next.shopGear = shopGear
              setDraft(next)
            }}
          />
          <button className="primary command" type="button" disabled={disabled || locked} onClick={() => {
            equipGear(wearable.shopGear ?? null, persistShop)
            onSave(wearable)
            dialog.current?.close()
          }}>{locked ? 'Preview only' : <>Save player <Mark name="check" /></>}</button>
        </>}
      </dialog>
    </>
  )
}

const SHOP_BADGES: Record<number, React.ReactNode> = {
  0: <g fill="none"><circle cx="24" cy="24" r="15" /><path d="M14 13l20 22" /></g>,
  1: (
    <g>
      <path fill="#c8231a" d="M8 29c-2-10 3-18 10-21-2 6-1 11 4 14l-5 8Z" />
      <path fill="#c8231a" d="M40 29c2-10-3-18-10-21 2 6 1 11-4 14l5 8Z" />
      <path fill="#2d1d17" d="M10 33q14-6 28 0v5q-14-4-28 0Z" />
    </g>
  ),
  2: (
    <g>
      <rect x="13" y="33" width="22" height="9" rx="3" fill="#fffdf6" />
      <path fill="#d7261e" d="M12 18c0-7 6-11 13-11h4c6 0 10 4 10 10v9c0 5-4 9-10 9H19c-5 0-7-4-7-9v-8Z" />
      <path fill="#e83f33" d="M9 21c-2 0-4 2-4 5s2 6 5 6h5V21H9Z" />
      <path fill="none" stroke="#ff9a8b" d="M22 13h8" />
    </g>
  ),
  3: (
    <g>
      <path fill="#fff3d6" d="M10 24c-6-4-7-10-4-16 3 4 6 6 10 6" />
      <path fill="#fff3d6" d="M38 24c6-4 7-10 4-16-3 4-6 6-10 6" />
      <path fill="#7c8798" d="M11 33V23a13 13 0 0 1 26 0v10Z" />
      <rect x="9" y="29" width="30" height="7" rx="2.5" fill="#e6ae2e" />
      <path fill="none" stroke="#e6ae2e" d="M24 10v19" />
    </g>
  ),
  4: (
    <g>
      <path fill="#ff661a" d="M6 36c-1-10 4-19 10-24 0 5 3 7 6 3 1 7 2 15-2 21Z" />
      <path fill="#ffd542" d="M9 36c0-6 3-11 6-14 1 4 3 6 4 14Z" />
      <path fill="#ff661a" d="M42 36c1-10-4-19-10-24 0 5-3 7-6 3-1 7-2 15 2 21Z" />
      <path fill="#ffd542" d="M39 36c0-6-3-11-6-14-1 4-3 6-4 14Z" />
    </g>
  ),
  5: (
    <g>
      <path fill="none" d="M15 16v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4" />
      <rect x="6" y="16" width="36" height="22" rx="4" fill="#f0b624" />
      <circle cx="15" cy="27" r="6" fill="#2b211c" />
      <circle cx="33" cy="27" r="6" fill="#2b211c" />
      <circle cx="15" cy="27" r="2" fill="#ffe47a" stroke="none" />
      <circle cx="33" cy="27" r="2" fill="#ffe47a" stroke="none" />
      <rect x="21" y="21" width="6" height="5" rx="1" fill="#fff3c2" />
    </g>
  ),
}

const SHOP_SHORT_NAMES: Record<number, string> = {
  0: 'Off',
  1: 'Horns',
  2: 'Gloves',
  3: 'Helm',
  4: 'Flames',
  5: 'Boom',
}

function ShopGearPicker({ owned, selected, onSelect }: { owned: number[]; selected: number; onSelect: (id: number) => void }) {
  const options = [{ id: 0, name: 'No shop gear', cost: 0 }, ...SHOP_GEAR]
  const current = SHOP_GEAR.find(g => g.id === selected)
  const hasCurrent = !selected || owned.includes(selected)
  return (
    <fieldset className="streak-gear shop-gear-picker">
      <legend>
        Shop gear
        <span>{owned.length}/{SHOP_GEAR.length} owned</span>
      </legend>
      <div className="gear-options shop-gear-options">
        {options.map(({ id, name, cost }) => {
          const locked = id !== 0 && !owned.includes(id)
          return (
            <label key={id} title={name} data-locked={locked || undefined}>
              <input
                type="radio"
                name="shop-gear"
                checked={selected === id}
                onChange={() => onSelect(id)}
                aria-label={id ? `${name}, ${locked ? `${cost} Heat in shop, preview only` : 'owned'}` : name}
              />
              <span>
                <svg className="gear-badge" aria-hidden="true" viewBox="0 0 48 48" stroke="currentColor"
                  strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  {SHOP_BADGES[id]}
                </svg>
              </span>
              <small aria-hidden="true">
                {locked && <svg viewBox="0 0 12 14" fill="currentColor"><path d="M2 6V4a4 4 0 0 1 8 0v2h1v7H1V6Zm2 0h4V4a2 2 0 1 0-4 0Z" /></svg>}
                {SHOP_SHORT_NAMES[id]}
              </small>
            </label>
          )
        })}
      </div>
      <p role="status">
        {!current ? 'Equip 3D gear bought in Conrad’s Shop.' : (
          <>
            <b>{current.name}</b> · {hasCurrent ? 'Owned!' : (
              <>
                {points(current.cost)} Heat in <Link href="/shop?from=party&tab=gear">Conrad’s Shop</Link>.
              </>
            )}
          </>
        )}
      </p>
    </fieldset>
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
