'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { points } from '@/lib/copy'
import { preset, unlockedOutfit, type Outfit } from '@/lib/outfit'
import { readPlayerOutfit, writePlayerOutfit } from '@/lib/outfitStore'
import {
  buyGear,
  buyPowerup,
  buyTrap,
  equipGear,
  equipTrap,
  POWERUP_CAP,
  SHOP_GEAR,
  SHOP_POWERUPS,
  SHOP_TRAPS,
  type PowerupId,
  type TrapId,
} from '@/lib/shop'
import type { ConMood } from './conModel'
import { useBestStreak } from './Customize'
import { Mark } from './Menu'
import { PlayerPortrait } from './PlayerPortrait'
import { usePrivacy } from './Privacy'
import { useShop, useShopPersistence } from './Shop'
import type { PreviewItem, ShopCue, ShopTab, ShopWorld } from './shopWorld'
import * as sound from './sound'
import { SoundButton } from './SoundButton'
import { InstagramButton } from './InstagramButton'

const TAB_QUIPS: Record<ShopTab, string> = {
  gear: "Try it on. The mirror’s free.",
  traps: "For Ranked, stick to duck, ink or quake.",
  powerups: "Norm asked me to stop selling these.",
}

const SALE_QUIPS = [
  "Sold. I’ll put the Heat somewhere safe.",
  "There goes my favorite one.",
  "All yours. You didn’t get it from me.",
  "I was saving that for myself.",
]

const STINGY_QUIPS = [
  "Not enough Heat. Go win a round.",
  "You’re short on Heat. I can wait.",
]

/** Hand-inked cartoon preview thumbnail icons for every item in Conrad's Legit Shop. */
export function ShopIcon({ kind }: { kind: string }) {
  switch (kind) {
    case 'gear:1': // Devil horns
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M9 24C5 20 5 11 10 6c-1 5 1 9 4 11Z" fill="#d92b24" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M23 24c4-4 4-13-1-18 1 5-1 9-4 11Z" fill="#d92b24" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <ellipse cx="16" cy="23" rx="9" ry="3.5" fill="#3a2c2b" stroke="#231917" strokeWidth="2" />
        </svg>
      )
    case 'gear:2': // Boxing gloves
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 14c0-5 4-8 9-8s8 3 8 8c0 4-2 7-5 8v4H12v-4c-2-1-4-4-4-8Z" fill="#d92b24" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M7 14c0-2 2-4 4-3v6c-2 1-4-1-4-3Z" fill="#b7201b" stroke="#231917" strokeWidth="2" />
          <rect x="11" y="21" width="10" height="5" rx="1.5" fill="#fff7e6" stroke="#231917" strokeWidth="2" />
        </svg>
      )
    case 'gear:3': // Viking helm
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 16C4 14 3 9 6 6c0 4 2 6 5 7" fill="#fff6df" stroke="#231917" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M24 16c4-2 5-7 2-10 0 4-2 6-5 7" fill="#fff6df" stroke="#231917" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M8 22c0-7 3.5-12 8-12s8 5 8 12Z" fill="#8992a0" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <rect x="7" y="20" width="18" height="4.5" rx="1.5" fill="#ffcb47" stroke="#231917" strokeWidth="2" />
        </svg>
      )
    case 'gear:4': // Flame shoulders
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M6 23c-1-6 2-11 6-14 0 4 2 5 4 2 1-3 3-5 5-5-1 4 1 6 4 6 2 3 2 7 1 11Z" fill="#f44a1e" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M11 23c0-4 2-7 5-8 1 2 3 3 4 2 1 2 1 4 0 6Z" fill="#ffcf44" stroke="#231917" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )
    case 'gear:5': // Gold boombox
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M10 11V7h12v4" fill="none" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <rect x="4" y="11" width="24" height="14" rx="2.5" fill="#ffca3a" stroke="#231917" strokeWidth="2.3" />
          <circle cx="10" cy="18" r="3.6" fill="#2c2432" stroke="#231917" strokeWidth="1.6" />
          <circle cx="22" cy="18" r="3.6" fill="#2c2432" stroke="#231917" strokeWidth="1.6" />
          <rect x="14.5" y="14" width="3" height="7" rx="1" fill="#fff4cf" stroke="#231917" strokeWidth="1.4" />
        </svg>
      )
    case 'gear:6': // Royal crown
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M5 23 3 10l7 5 6-8 6 8 7-5-2 13Z" fill="#ffd034" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <rect x="6" y="23" width="20" height="4" rx="1.5" fill="#f09d18" stroke="#231917" strokeWidth="2" />
          <circle cx="16" cy="18" r="2.2" fill="#e62b46" />
          <circle cx="10.5" cy="19" r="1.6" fill="#32a4ff" />
          <circle cx="21.5" cy="19" r="1.6" fill="#32a4ff" />
        </svg>
      )
    case 'gear:7': // Cyber visor
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 12V7M24 12V7" stroke="#231917" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="8" cy="6.5" r="2" fill="#ff3b7f" stroke="#231917" strokeWidth="1.4" />
          <circle cx="24" cy="6.5" r="2" fill="#ff3b7f" stroke="#231917" strokeWidth="1.4" />
          <rect x="4" y="12" width="24" height="10" rx="5" fill="#45f6ff" stroke="#231917" strokeWidth="2.4" />
          <path d="M9 15.5h8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )
    case 'gear:8': // Rocket pack
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="7" y="10" width="7" height="12" rx="3" fill="#df2920" stroke="#231917" strokeWidth="2.2" />
          <rect x="18" y="10" width="7" height="12" rx="3" fill="#df2920" stroke="#231917" strokeWidth="2.2" />
          <path d="M10.5 6 7.5 11h6ZM21.5 6 18.5 11h6Z" fill="#d5dce6" stroke="#231917" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8.5 22l2 6 2-6M19.5 22l2 6 2-6" fill="#ff9224" stroke="#231917" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M14 14h4M14 18h4" stroke="#231917" strokeWidth="2.2" />
        </svg>
      )
    case 'gear:9': // Demon wings
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 17 5 7c-1 5 1 9 4 11-2 1-3 3-2 6 3-1 6-2 9-4Z" fill="#c91e2a" stroke="#231917" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M16 17 27 7c1 5-1 9-4 11 2 1 3 3 2 6-3-1-6-2-9-4Z" fill="#c91e2a" stroke="#231917" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="16" cy="18" r="2.5" fill="#2a1526" />
        </svg>
      )
    case 'duck':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M6 19c0-3 3-5 6-5 1-4 4-7 8-7 3.5 0 6 2.5 6 5.5 0 2-1 3.5-2.5 4.5 1.5 1.5 2 4 1 6.5C23 26 19 27 14 27c-5 0-8-3-8-8Z" fill="#ffda3b" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M24 12.5h4.5c0 2-1.5 3.5-4.5 3.5" fill="#ff7c24" stroke="#231917" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="21" cy="11.5" r="1.5" fill="#231917" />
        </svg>
      )
    case 'ink':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 9c2-4 6-4 8-2" fill="none" stroke="#231917" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="25" cy="7.5" r="2.8" fill="#ff8c24" stroke="#231917" strokeWidth="1.6" />
          <rect x="12.5" y="8.5" width="7" height="4.5" rx="1" fill="#3a2357" stroke="#231917" strokeWidth="2" />
          <circle cx="16" cy="19.5" r="8.5" fill="#3a2357" stroke="#231917" strokeWidth="2.3" />
          <path d="M12 17c1-2 3-3 5-2.5" fill="none" stroke="#b97cff" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )
    case 'cipher':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="6" y="6" width="20" height="20" rx="4" fill="#2e243f" stroke="#231917" strokeWidth="2.3" />
          <path d="M16 10l5 10H11Z" fill="none" stroke="#52f2ff" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="16" cy="17" r="1.8" fill="#ffcf44" />
        </svg>
      )
    case 'steal':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M7 10l4-4M25 10l-4-4" stroke="#231917" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="16" cy="17.5" r="9.5" fill="#d93424" stroke="#231917" strokeWidth="2.3" />
          <circle cx="16" cy="17.5" r="6.8" fill="#fff9e8" stroke="#231917" strokeWidth="1.8" />
          <path d="M16 13v4.5l3 2" fill="none" stroke="#231917" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'quake':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M6 21 9 8h14l3 13Z" fill="#ff8f24" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="m16 10-3 6h3.5l-1.5 4.5 5.5-7H17l2-3.5Z" fill="#ffe663" stroke="#231917" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M5 26l4-2.5 4 2.5 3-2.5 3 2.5 4-2.5 4 2.5" fill="none" stroke="#231917" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'blind':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M5 16q11-10 22 0-11 10-22 0Z" fill="#31243d" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="4.5" fill="#ffd954" stroke="#231917" strokeWidth="1.8" />
          <path d="M7 25 25 7" stroke="#d92b24" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      )
    case 'scramble':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="4" y="7" width="10" height="10" rx="2" fill="#ffcf43" stroke="#231917" strokeWidth="2" transform="rotate(-10 9 12)" />
          <rect x="18" y="7" width="10" height="10" rx="2" fill="#ff8f3a" stroke="#231917" strokeWidth="2" transform="rotate(10 23 12)" />
          <rect x="11" y="17" width="10" height="10" rx="2" fill="#fffaf0" stroke="#231917" strokeWidth="2" transform="rotate(-5 16 22)" />
        </svg>
      )
    case 'truth':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M19 19l7 7" stroke="#7a4321" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M19 19l7 7" stroke="#231917" strokeWidth="2" strokeLinecap="round" />
          <circle cx="13.5" cy="13.5" r="8" fill="#92f0ff" stroke="#ffcb47" strokeWidth="3.2" />
          <circle cx="13.5" cy="13.5" r="9" fill="none" stroke="#231917" strokeWidth="2" />
          <path d="M10 11.5a4 4 0 0 1 4-2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'serum':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="13" y="4" width="6" height="4.5" rx="1" fill="#c28342" stroke="#231917" strokeWidth="2" />
          <path d="M12.5 8.5h7v4l5.5 7.5c1.4 2 0 5-2.5 5h-13c-2.5 0-3.9-3-2.5-5l5.5-7.5Z" fill="#23d67d" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <circle cx="13" cy="20" r="1.8" fill="#c8ffe1" />
          <circle cx="18.5" cy="18.5" r="1.3" fill="#c8ffe1" />
        </svg>
      )
    default: // shield
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 5l10 3.5V16c0 6-4.2 9.5-10 11.5C10.2 25.5 6 22 6 16V8.5Z" fill="#2f7fd4" stroke="#231917" strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M17 10l-5 7h4l-1 6 5-7h-4Z" fill="#ffcf44" stroke="#231917" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )
  }
}

/** Still show the selected outfit and item if the scene chunk or both
 * canvas renderers are unavailable. This path needs neither canvas nor GPU. */
export function IllustratedPreview({ outfit, angle, item }: { outfit: Outfit; angle: number; item?: PreviewItem }) {
  return (
    <div className="illustrated-preview" role="status">
      <span className="sr-only">3D unavailable. Showing an illustrated preview.</span>
      {item ? <ShopIcon kind={item} /> : <>
        <PlayerPortrait outfit={outfit} back={Math.abs(angle) > 90} />
        {!!outfit.shopGear && <ShopIcon kind={`gear:${outfit.shopGear}`} />}
      </>}
    </div>
  )
}

function ShopStage(cue: ShopCue) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<ShopWorld | null>(null)
  const latest = useRef(cue)
  const [ready, setReady] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (attempt >= 2) {
      const retry = () => setAttempt(0)
      window.addEventListener('online', retry)
      return () => window.removeEventListener('online', retry)
    }
    let gone = false
    let failed = false
    function fail() {
      if (gone || failed) return
      failed = true
      setReady(false)
      setAttempt(attempt + 1)
    }
    function show() {
      if (!gone && !failed) setReady(true)
    }
    import('./shopWorld').then(({ createShopWorld }) => {
      if (gone || !box.current) return
      world.current = createShopWorld(box.current, show, fail, attempt === 1)
      world.current.show(latest.current)
    }).catch(fail)
    return () => {
      gone = true
      world.current?.dispose()
      world.current = null
    }
  }, [attempt])

  const { tab, outfit, previewItem, angle, mood, reactAt, saleAt } = cue
  useEffect(() => {
    latest.current = { tab, outfit, previewItem, angle, mood, reactAt, saleAt }
    world.current?.show(latest.current)
  }, [tab, outfit, previewItem, angle, mood, reactAt, saleAt])

  if (attempt >= 2) {
    return <IllustratedPreview outfit={outfit} angle={angle} item={tab === 'gear' ? undefined : previewItem} />
  }

  return (
    <div className="shop-world" ref={box} data-ready={ready ? '' : undefined} aria-hidden="true" />
  )
}

/** Both the showroom and the locker use the same turntable controls. */
export function PreviewRotation({ className, label, angle, setAngle }: {
  className: string; label: string; angle: number; setAngle: (angle: number) => void
}) {
  const drag = useRef({ x: 0, angle: 0 })
  return (
    <div
      className={className}
      tabIndex={0}
      role="slider"
      aria-label={label}
      aria-valuemin={-180}
      aria-valuemax={180}
      aria-valuenow={angle}
      aria-valuetext={`${angle} degrees`}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, angle }
      }}
      onPointerMove={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const deg = drag.current.angle + (e.clientX - drag.current.x) * 1.4
        setAngle(Math.round(deg - 360 * Math.floor((deg + 180) / 360)))
      }}
      onKeyDown={e => {
        const steps: Record<string, number> = {
          Home: -180, End: 180, ArrowLeft: angle - 15, ArrowDown: angle - 15,
          ArrowRight: angle + 15, ArrowUp: angle + 15, PageUp: angle + 45, PageDown: angle - 45,
        }
        if (!Object.hasOwn(steps, e.key)) return
        e.preventDefault()
        setAngle(Math.max(-180, Math.min(180, steps[e.key])))
      }}
    />
  )
}

export function CatalogTabs<T extends string>({ page, active, onSelect, items }: {
  page: 'shop' | 'locker'
  active: T
  onSelect: (tab: T) => void
  items: { id: T; label: string; count?: string }[]
}) {
  return (
    <div className={`${page}-tabs`} role="tablist" aria-label={page === 'shop' ? 'Shop categories' : 'Locker sections'}>
      {items.map(({ id, label, count }, index) => (
        <button type="button" role="tab" key={id} id={`${page}-tab-${id}`} aria-controls={`${page}-items`}
          aria-selected={id === active} tabIndex={id === active ? 0 : -1} onClick={() => onSelect(id)}
          onKeyDown={event => {
            const last = items.length - 1
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
              : event.key === 'ArrowRight' ? (index + 1) % items.length
              : event.key === 'ArrowLeft' ? (index + last) % items.length : null
            if (next === null) return
            event.preventDefault()
            document.getElementById(`${page}-tab-${items[next].id}`)?.focus()
            onSelect(items[next].id)
          }}>
          {label}{count && <span className="tab-count">{count}</span>}
        </button>
      ))}
    </div>
  )
}

export function ShopPage({ from, initialTab = 'gear' }: { from?: string; initialTab?: ShopTab }) {
  const { choices, ready: privacyReady, storageAvailable, documentAllowsAds } = usePrivacy()
  const best = useBestStreak()
  const persistShop = useShopPersistence()
  const persistPlayer = privacyReady && storageAvailable && choices.player
  const shop = useShop()

  const [savedOutfit, setSavedOutfit] = useState<Outfit>(preset(0))
  const [tab, setTab] = useState<ShopTab>(initialTab)
  const [previewGear, setPreviewGear] = useState<number>(shop.equippedGear ?? SHOP_GEAR[0].id)
  const [previewTrap, setPreviewTrap] = useState<TrapId>(shop.equippedTrap)
  const [previewPowerup, setPreviewPowerup] = useState<PowerupId>('truth')
  const [angle, setAngle] = useState(0)
  const [mood, setMood] = useState<ConMood>('idle')
  const [reactAt, setReactAt] = useState(0)
  const [saleAt, setSaleAt] = useState(0)
  const [quip, setQuip] = useState("Come on in. Norm thinks this is a broom closet.")
  const counter = useRef(0)

  useEffect(() => {
    const parsed = readPlayerOutfit(persistPlayer)
    if (parsed) {
      setSavedOutfit(parsed)
      const initialGear = shop.equippedGear === null ? 0 : (shop.equippedGear ?? parsed.shopGear ?? 0)
      if (initialGear) setPreviewGear(initialGear)
    }
  }, [persistPlayer, shop.equippedGear])

  const equippedGearId = shop.equippedGear === null
    ? undefined
    : (shop.equippedGear ?? (savedOutfit.shopGear && shop.gear.includes(savedOutfit.shopGear) ? savedOutfit.shopGear : undefined))

  function equipShopGear(gearId: number | undefined) {
    equipGear(gearId ?? null, persistShop)
    const latest = readPlayerOutfit(persistPlayer) ?? savedOutfit
    const next: Outfit = { ...latest, shopGear: gearId }
    if (!gearId) delete next.shopGear
    setSavedOutfit(next)
    writePlayerOutfit(next, persistPlayer)
  }

  function react(nextMood: ConMood, line: string, isSale = false) {
    counter.current += 1
    setMood(nextMood)
    setReactAt(counter.current)
    if (isSale) setSaleAt(counter.current)
    setQuip(line)
  }

  function onSale() {
    sound.caught()
    react('deal', SALE_QUIPS[counter.current % SALE_QUIPS.length], true)
  }

  function onBroke() {
    sound.nope()
    react('stingy', STINGY_QUIPS[counter.current % STINGY_QUIPS.length])
  }

  function switchTab(next: ShopTab) {
    sound.tap(1)
    setTab(next)
    setAngle(0)
    setQuip(TAB_QUIPS[next])
  }

  const baseOutfit = unlockedOutfit(savedOutfit, best)
  const previewOutfit: Outfit = previewGear ? { ...baseOutfit, shopGear: previewGear } : { ...baseOutfit, shopGear: undefined }
  const activeProp: PreviewItem = tab === 'powerups' ? previewPowerup : previewTrap
  const back = Math.abs(angle) > 90
  const activeLabel = tab === 'gear'
    ? (SHOP_GEAR.find(g => g.id === previewGear)?.name ?? 'No cosmetic')
    : tab === 'traps'
      ? (SHOP_TRAPS.find(t => t.id === previewTrap)?.name ?? 'Duck trap')
      : (SHOP_POWERUPS.find(p => p.id === previewPowerup)?.name ?? 'Truth lens')
  const backHref = from === 'party' ? '/party' : from === 'locker' ? '/locker' : '/?menu=1'
  // A standalone dressing room has a stricter document policy than Daily.
  const BackLink = backHref === '/?menu=1' && choices.ads && !documentAllowsAds ? 'a' : Link
  const backLabel = from === 'party' ? 'Hot Head' : from === 'locker' ? 'Locker' : 'Daily'

  return (
    <main className="shop-page">
      <ShopStage
        tab={tab}
        outfit={previewOutfit}
        previewItem={activeProp}
        angle={angle}
        mood={mood}
        reactAt={reactAt}
        saleAt={saleAt}
      />

      <header className="shop-topbar">
        <BackLink className="shop-back" href={backHref} aria-label={`Back to ${backLabel}`}>
          <Mark name="back" />
          <span>{backLabel}</span>
        </BackLink>
        <div className="shop-top-right">
          {from !== 'locker' && (
            <Link className="shop-back" href={from === 'party' ? '/locker?from=party' : '/locker'}>Locker</Link>
          )}
          <span className="shop-wallet" aria-live="polite">
            {points(shop.rage)} Heat
          </span>
          <SoundButton />
        </div>
      </header>

      <section className="shop-sightline" aria-label="Conrad's Legit Shop 3D showroom">
        <p className="con-bubble" aria-live="polite">
          <span className="con-line" key={`${reactAt}:${quip}`}>
            <strong>Conrad:</strong> &ldquo;{quip}&rdquo;
          </span>
        </p>

        {saleAt > 0 && (
          <p className="sold-stamp" key={saleAt} aria-hidden="true">SOLD!</p>
        )}

        <PreviewRotation className="podium-spin" label="Rotate the 3D preview" angle={angle} setAngle={setAngle} />

        <div className="podium-hud">
          <span className="podium-label">{activeLabel}</span>
          {tab === 'gear' && equippedGearId && (
            <button
              type="button"
              className="podium-flip"
              onClick={() => {
                sound.tap(2)
                setPreviewGear(0)
                equipShopGear(undefined)
                setQuip("Going plain? Suit yourself.")
              }}
            >
              Take off
            </button>
          )}
          {tab === 'gear' && (
            <button type="button" className="podium-flip" onClick={() => setAngle(back ? 0 : 180)}>
              {back ? 'See front' : 'See back'}
            </button>
          )}
        </div>
      </section>

      <aside className="shop-ledger" aria-label="Conrad's Legit Shop catalog">
        <div className="ledger-awning">
          <h1>Conrad&apos;s Legit Shop</h1>
          <p className="ledger-sub">Cosmetics, traps, and power-ups. No refunds.</p>
        </div>

        <CatalogTabs page="shop" active={tab} onSelect={switchTab} items={[
          { id: 'gear', label: 'Cosmetics', count: `${shop.gear.length}/${SHOP_GEAR.length}` },
          { id: 'traps', label: 'Traps', count: `${shop.traps.length}/${SHOP_TRAPS.length}` },
          { id: 'powerups', label: 'Power-ups' },
        ]} />

        <div className="ledger-scroll" key={tab} role="tabpanel" id="shop-items" aria-labelledby={`shop-tab-${tab}`}>
          {tab === 'gear' && (
            <ul className="shop-list">
              {SHOP_GEAR.map((item) => {
                const owned = shop.gear.includes(item.id)
                const equipped = equippedGearId === item.id
                const canAfford = shop.rage >= item.cost
                return (
                  <li className="shop-card has-thumb" key={item.id} data-selected={previewGear === item.id}>
                    <button
                      type="button"
                      className="shop-thumb"
                      aria-label={`Preview ${item.name}`}
                      onClick={() => {
                        sound.tap(2)
                        setPreviewGear(item.id)
                        setQuip(`${item.name}. ${points(item.cost)} Heat.`)
                      }}
                    >
                      <ShopIcon kind={`gear:${item.id}`} />
                    </button>
                    <div
                      className="shop-card-info"
                      onClick={() => {
                        sound.tap(2)
                        setPreviewGear(item.id)
                        setQuip(`${item.name}. ${points(item.cost)} Heat.`)
                      }}
                    >
                      <span className="shop-card-title">{item.name}</span>
                      <p>{item.blurb}</p>
                    </div>
                    {owned ? (
                      <button
                        type="button"
                        className="shop-action"
                        data-equipped={equipped || undefined}
                        onClick={() => {
                          const nextId = equipped ? undefined : item.id
                          setPreviewGear(nextId ?? 0)
                          sound.tap(4)
                          equipShopGear(nextId)
                          setQuip(equipped ? "Back to the old look, then." : `${item.name} equipped.`)
                        }}
                      >
                        {equipped ? 'Equipped ✓' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="shop-action"
                        data-buy="true"
                        data-short={!canAfford || undefined}
                        aria-disabled={!canAfford}
                        onClick={() => {
                          setPreviewGear(item.id)
                          if (!canAfford) return onBroke()
                          const res = buyGear(item.id, persistShop)
                          if (res.ok) {
                            equipShopGear(item.id)
                            onSale()
                          } else {
                            onBroke()
                          }
                        }}
                      >
                        🔥 {points(item.cost)}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {tab === 'traps' && (
            <ul className="shop-list">
              {SHOP_TRAPS.map((item) => {
                const owned = shop.traps.includes(item.id)
                const slotIndex = shop.trapLoadout.indexOf(item.id)
                const equipped = slotIndex !== -1
                const canAfford = shop.rage >= item.cost
                return (
                  <li className="shop-card has-thumb" key={item.id} data-selected={previewTrap === item.id}>
                    <button
                      type="button"
                      className="shop-thumb"
                      aria-label={`Preview ${item.name}`}
                      onClick={() => {
                        sound.tap(2)
                        setPreviewTrap(item.id)
                        setQuip(`${item.name}. Take a look.`)
                      }}
                    >
                      <ShopIcon kind={item.id} />
                    </button>
                    <div
                      className="shop-card-info"
                      onClick={() => {
                        sound.tap(2)
                        setPreviewTrap(item.id)
                        setQuip(`${item.name}. Take a look.`)
                      }}
                    >
                      <span className="shop-card-title">
                        {item.name}
                        <span className="shop-tag" data-mode={item.ranked ? 'ranked' : 'casual'}>
                          {item.ranked ? 'Ranked OK' : 'Casual only'}
                        </span>
                      </span>
                      <p>{item.blurb}</p>
                    </div>
                    {owned ? (
                      <button
                        type="button"
                        className="shop-action"
                        data-equipped={equipped || undefined}
                        disabled={equipped}
                        onClick={() => {
                          setPreviewTrap(item.id)
                          sound.tap(4)
                          equipTrap(item.id, persistShop)
                          setQuip(`${item.name} is in your loadout.`)
                        }}
                      >
                        {equipped ? `Slot ${slotIndex + 1} ✓` : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="shop-action"
                        data-buy="true"
                        data-short={!canAfford || undefined}
                        aria-disabled={!canAfford}
                        onClick={() => {
                          setPreviewTrap(item.id)
                          if (!canAfford) return onBroke()
                          const res = buyTrap(item.id, persistShop)
                          if (res.ok) onSale()
                          else onBroke()
                        }}
                      >
                        🔥 {points(item.cost)}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {tab === 'powerups' && (
            <ul className="shop-list">
              {SHOP_POWERUPS.map((item) => {
                const count = shop.powerups[item.id] ?? 0
                const maxed = count >= POWERUP_CAP
                const canAfford = !maxed && shop.rage >= item.cost
                return (
                  <li className="shop-card has-thumb" key={item.id} data-selected={previewPowerup === item.id}>
                    <button
                      type="button"
                      className="shop-thumb"
                      aria-label={`Preview ${item.name}`}
                      onClick={() => {
                        sound.tap(2)
                        setPreviewPowerup(item.id)
                        setQuip(`${item.name}. That’ll get on Norm’s nerves.`)
                      }}
                    >
                      <ShopIcon kind={item.id} />
                    </button>
                    <div
                      className="shop-card-info"
                      onClick={() => {
                        sound.tap(2)
                        setPreviewPowerup(item.id)
                        setQuip(`${item.name}. That’ll get on Norm’s nerves.`)
                      }}
                    >
                      <span className="shop-card-title">
                        {item.name}
                        <span className="shop-tag" data-mode="stock">Owned: {count}/{POWERUP_CAP}</span>
                      </span>
                      <p>{item.blurb}</p>
                    </div>
                    {maxed ? (
                      <button
                        type="button"
                        className="shop-action"
                        data-equipped="true"
                        onClick={() => {
                          sound.tap(1)
                          setPreviewPowerup(item.id)
                          setQuip(`You can only hold ${POWERUP_CAP} at a time.`)
                        }}
                      >
                        Max {POWERUP_CAP} ✓
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="shop-action"
                        data-buy="true"
                        data-short={!canAfford || undefined}
                        aria-disabled={!canAfford}
                        onClick={() => {
                          setPreviewPowerup(item.id)
                          if (!canAfford) return onBroke()
                          const res = buyPowerup(item.id, persistShop)
                          if (res.ok) onSale()
                          else onBroke()
                        }}
                      >
                        🔥 {points(item.cost)}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="shop-note">
            Earn Heat in Daily, Practice, and Hot Head. Turn on saved stats or player settings to keep your stuff.
          </p>
          <footer><InstagramButton /></footer>
        </div>
      </aside>
    </main>
  )
}
