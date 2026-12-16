'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { points } from '@/lib/copy'
import {
  ACCENTS,
  HAIR_COLORS,
  preset,
  readOutfit,
  REWARDS,
  SHIRTS,
  STYLES,
  TONES,
  unlockedOutfit,
  type Outfit,
} from '@/lib/outfit'
import { equipGear, SHOP_GEAR } from '@/lib/shop'
import { SAVED_OUTFIT, useBestStreak } from './Customize'
import { InstagramButton } from './InstagramButton'
import { Mark } from './Menu'
import { usePrivacy } from './Privacy'
import { useShop, useShopPersistence } from './Shop'
import { ShopIcon } from './ShopPage'
import type { LockerCue, LockerWorld } from './lockerWorld'
import * as sound from './sound'
import { SoundButton } from './SoundButton'

export type LockerTab = 'look' | 'cosmetics' | 'rewards'

function LockerStage(cue: LockerCue) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<LockerWorld | null>(null)
  const latest = useRef(cue)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    latest.current = cue
    world.current?.show(cue)
  }, [cue])

  useEffect(() => {
    if (attempt >= 2) return
    let gone = false
    let failed = false
    function fail() {
      if (gone || failed) return
      failed = true
      setAttempt(a => a + 1)
    }
    import('./lockerWorld').then(({ createLockerWorld }) => {
      if (gone || !box.current) return
      world.current = createLockerWorld(box.current, latest.current, () => {}, fail, attempt === 1)
      world.current.show(latest.current)
    }).catch(fail)
    return () => {
      gone = true
      world.current?.dispose()
      world.current = null
    }
  }, [attempt])

  return <div className="locker-world" ref={box} aria-hidden="true" />
}

export function LockerPage({ from, initialTab = 'look' }: { from?: string; initialTab?: LockerTab }) {
  const { choices, ready: privacyReady, storageAvailable } = usePrivacy()
  const best = useBestStreak()
  const shop = useShop()
  const persistShop = useShopPersistence()
  const persistPlayer = privacyReady && storageAvailable && choices.player

  const [savedOutfit, setSavedOutfit] = useState<Outfit>(preset(0))
  const [previewOutfit, setPreviewOutfit] = useState<Outfit | null>(null)
  const [tab, setTab] = useState<LockerTab>(initialTab)
  const [angle, setAngle] = useState(0)
  const [hopAt, setHopAt] = useState(0)
  const [savedNotice, setSavedNotice] = useState(false)
  const drag = useRef({ x: 0, angle: 0 })

  useEffect(() => {
    let base = preset(0)
    if (persistPlayer) {
      try {
        const parsed = readOutfit(JSON.parse(localStorage.getItem(SAVED_OUTFIT) ?? 'null'))
        if (parsed) base = parsed
      } catch { /* Local storage can be blocked. */ }
    }
    const unlocked = unlockedOutfit(base, best)
    const activeCosmetic = shop.equippedGear === null
      ? undefined
      : (shop.equippedGear && shop.gear.includes(shop.equippedGear)
        ? shop.equippedGear
        : (unlocked.shopGear && shop.gear.includes(unlocked.shopGear) ? unlocked.shopGear : undefined))
    const merged: Outfit = { ...unlocked, ...(activeCosmetic ? { shopGear: activeCosmetic } : {}) }
    if (!activeCosmetic) delete merged.shopGear
    setSavedOutfit(merged)
  }, [persistPlayer, best, shop.equippedGear, shop.gear])

  useEffect(() => {
    if (!savedNotice) return
    const timer = setTimeout(() => setSavedNotice(false), 1600)
    return () => clearTimeout(timer)
  }, [savedNotice])

  function commitOutfit(next: Outfit) {
    const clean = unlockedOutfit(next, best)
    const cosmetic = clean.shopGear && shop.gear.includes(clean.shopGear) ? clean.shopGear : undefined
    const final: Outfit = { ...clean, ...(cosmetic ? { shopGear: cosmetic } : {}) }
    if (!cosmetic) delete final.shopGear
    setSavedOutfit(final)
    setPreviewOutfit(null)
    setHopAt(n => n + 1)
    setSavedNotice(true)
    equipGear(cosmetic ?? null, persistShop)
    if (persistPlayer) {
      try { localStorage.setItem(SAVED_OUTFIT, JSON.stringify(final)) } catch { /* Storage blocked. */ }
    }
  }

  const shownOutfit = previewOutfit ?? savedOutfit
  const lockedPreview = previewOutfit !== null
  const back = Math.abs(angle) > 90
  const activeCosmetic = SHOP_GEAR.find(g => g.id === shownOutfit.shopGear)
  const activeReward = REWARDS.find(r => r.id === shownOutfit.reward)
  const backHref = from === 'party' ? '/party' : from === 'shop' ? '/shop' : '/?menu=1'
  const backLabel = from === 'party' ? 'Back to Hot Head' : from === 'shop' ? 'Back to Shop' : 'Back to Daily'
  const unlockedRewardCount = REWARDS.filter(r => best >= r.days).length

  function switchTab(next: LockerTab) {
    sound.tap(1)
    setTab(next)
    setPreviewOutfit(null)
  }

  function changeStyle(delta: number) {
    sound.tap(3)
    commitOutfit({ ...savedOutfit, style: (savedOutfit.style + STYLES.length + delta) % STYLES.length })
  }

  return (
    <main className="locker-page">
      <LockerStage outfit={shownOutfit} angle={angle} hopAt={hopAt} />

      <header className="locker-topbar">
        <Link className="locker-back" href={backHref}>
          <Mark name="back" />
          <span>{backLabel}</span>
        </Link>
        <div className="locker-top-right">
          <Link className="locker-shop-link" href={from === 'party' ? '/shop?from=party&tab=gear' : '/shop?from=locker&tab=gear'}>
            <span>Shop</span>
            <span className="locker-heat">🔥 {points(shop.rage)}</span>
          </Link>
          <InstagramButton iconOnly />
          <SoundButton />
        </div>
      </header>

      <section className="locker-sightline" aria-label="3D Player Locker preview">
        {lockedPreview && (
          <div className="locker-preview-banner" role="status">
            <span>Previewing locked item</span>
            <button type="button" onClick={() => setPreviewOutfit(null)}>Reset</button>
          </div>
        )}
        {!lockedPreview && savedNotice && (
          <p className="locker-saved-pill" role="status">Saved ✓</p>
        )}

        <div
          className="locker-spin"
          tabIndex={0}
          role="slider"
          aria-label="Drag to spin your 3D player"
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={angle}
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
              ArrowRight: angle + 15, ArrowUp: angle + 15,
            }
            if (!Object.hasOwn(steps, e.key)) return
            e.preventDefault()
            setAngle(Math.max(-180, Math.min(180, steps[e.key])))
          }}
        />

        <div className="locker-hud">
          <span className="locker-label">
            {STYLES[shownOutfit.style].name}
            {activeCosmetic ? ` · ${activeCosmetic.name}` : ''}
            {activeReward ? ` · ${activeReward.name}` : ''}
          </span>
          <button type="button" className="locker-flip" onClick={() => setAngle(back ? 0 : 180)}>
            {back ? 'See front' : 'See back'}
          </button>
        </div>
      </section>

      <aside className="locker-panel" aria-label="Player customization options">
        <div className="locker-head">
          <h1>Your Locker</h1>
          <p>Changes save automatically for Hot Head.</p>
        </div>

        <div className="locker-tabs" role="tablist" aria-label="Locker sections">
          <button type="button" role="tab" aria-selected={tab === 'look'} onClick={() => switchTab('look')}>
            Look
          </button>
          <button type="button" role="tab" aria-selected={tab === 'cosmetics'} onClick={() => switchTab('cosmetics')}>
            Cosmetics <span className="tab-count">{shop.gear.length}/{SHOP_GEAR.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'rewards'} onClick={() => switchTab('rewards')}>
            Rewards <span className="tab-count">{unlockedRewardCount}/{REWARDS.length}</span>
          </button>
        </div>

        <div className="locker-scroll">
          {tab === 'look' && (
            <div className="locker-look">
              <div className="style-stepper">
                <button type="button" aria-label="Previous style" onClick={() => changeStyle(-1)}>
                  <Mark name="back" />
                </button>
                <div>
                  <small>Style</small>
                  <strong>{STYLES[savedOutfit.style].name}</strong>
                </div>
                <button type="button" aria-label="Next style" onClick={() => changeStyle(1)}>
                  <Mark name="arrow" />
                </button>
              </div>

              <SwatchRow
                label="Skin tone"
                colors={TONES.map((tone, i) => [`Tone ${i + 1}`, tone] as const)}
                selected={savedOutfit.tone}
                onSelect={(tone) => { sound.tap(2); commitOutfit({ ...savedOutfit, tone }) }}
              />
              <SwatchRow
                label="Hair color"
                colors={HAIR_COLORS}
                selected={savedOutfit.hair ?? -1}
                onSelect={(hair) => { sound.tap(2); commitOutfit({ ...savedOutfit, hair }) }}
              />
              <SwatchRow
                label="Jersey"
                colors={SHIRTS}
                selected={savedOutfit.shirt}
                onSelect={(shirt) => { sound.tap(2); commitOutfit({ ...savedOutfit, shirt }) }}
              />

              <fieldset className="locker-accents">
                <legend>Face</legend>
                <div>
                  {ACCENTS.map((item, i) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={(savedOutfit.accent ?? 0) === i}
                      onClick={() => {
                        sound.tap(3)
                        const next = { ...savedOutfit }
                        if (i === 0) delete next.accent
                        else next.accent = i
                        commitOutfit(next)
                      }}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {tab === 'cosmetics' && (
            <ul className="locker-list">
              <li className="locker-card" data-selected={!shownOutfit.shopGear || undefined}>
                <div className="locker-card-info" onClick={() => {
                  sound.tap(2)
                  const next = { ...savedOutfit }
                  delete next.shopGear
                  commitOutfit(next)
                }}>
                  <strong>No cosmetic</strong>
                  <p>Keep your look clean with no shop gear.</p>
                </div>
                <button
                  type="button"
                  className="locker-action"
                  data-equipped={!savedOutfit.shopGear || undefined}
                  onClick={() => {
                    sound.tap(2)
                    const next = { ...savedOutfit }
                    delete next.shopGear
                    commitOutfit(next)
                  }}
                >
                  {!savedOutfit.shopGear ? 'Equipped ✓' : 'Equip'}
                </button>
              </li>

              {SHOP_GEAR.map((item) => {
                const owned = shop.gear.includes(item.id)
                const equipped = savedOutfit.shopGear === item.id
                const previewing = shownOutfit.shopGear === item.id
                return (
                  <li className="locker-card has-thumb" key={item.id} data-selected={previewing || undefined}>
                    <button
                      type="button"
                      className="locker-thumb"
                      aria-label={`Preview ${item.name}`}
                      onClick={() => {
                        sound.tap(2)
                        setHopAt(n => n + 1)
                        if (owned) commitOutfit({ ...savedOutfit, shopGear: item.id })
                        else setPreviewOutfit({ ...savedOutfit, shopGear: item.id })
                      }}
                    >
                      <ShopIcon kind={`gear:${item.id}`} />
                    </button>
                    <div
                      className="locker-card-info"
                      onClick={() => {
                        sound.tap(2)
                        setHopAt(n => n + 1)
                        if (owned) commitOutfit({ ...savedOutfit, shopGear: item.id })
                        else setPreviewOutfit({ ...savedOutfit, shopGear: item.id })
                      }}
                    >
                      <strong>{item.name}</strong>
                      <p>{item.blurb}</p>
                    </div>
                    {owned ? (
                      <button
                        type="button"
                        className="locker-action"
                        data-equipped={equipped || undefined}
                        onClick={() => {
                          sound.tap(4)
                          const next = { ...savedOutfit }
                          if (equipped) delete next.shopGear
                          else next.shopGear = item.id
                          commitOutfit(next)
                        }}
                      >
                        {equipped ? 'Equipped ✓' : 'Equip'}
                      </button>
                    ) : (
                      <Link className="locker-buy-link" href="/shop?from=locker&tab=gear">
                        🔥 {points(item.cost)}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {tab === 'rewards' && (
            <ul className="locker-list">
              <li className="locker-card" data-selected={!shownOutfit.reward || undefined}>
                <div className="locker-card-info" onClick={() => {
                  sound.tap(2)
                  const next = { ...savedOutfit }
                  delete next.reward
                  commitOutfit(next)
                }}>
                  <strong>No streak reward</strong>
                  <p>Best Daily streak: {choices.stats ? `${best} ${best === 1 ? 'day' : 'days'}` : 'Stats off in Settings'}.</p>
                </div>
                <button
                  type="button"
                  className="locker-action"
                  data-equipped={!savedOutfit.reward || undefined}
                  onClick={() => {
                    sound.tap(2)
                    const next = { ...savedOutfit }
                    delete next.reward
                    commitOutfit(next)
                  }}
                >
                  {!savedOutfit.reward ? 'Equipped ✓' : 'Equip'}
                </button>
              </li>

              {REWARDS.map((item) => {
                const unlocked = best >= item.days
                const equipped = savedOutfit.reward === item.id
                const previewing = shownOutfit.reward === item.id
                return (
                  <li className="locker-card" key={item.id} data-selected={previewing || undefined}>
                    <div
                      className="locker-card-info"
                      onClick={() => {
                        sound.tap(2)
                        setHopAt(n => n + 1)
                        if (unlocked) commitOutfit({ ...savedOutfit, reward: item.id })
                        else setPreviewOutfit({ ...savedOutfit, reward: item.id })
                      }}
                    >
                      <strong>
                        {item.name}
                        <span className="locker-tag" data-unlocked={unlocked || undefined}>{item.days}d streak</span>
                      </strong>
                      <p>{unlocked ? 'Unlocked from your Daily streak.' : `Win ${item.days} Daily words in a row to unlock.`}</p>
                    </div>
                    {unlocked ? (
                      <button
                        type="button"
                        className="locker-action"
                        data-equipped={equipped || undefined}
                        onClick={() => {
                          sound.tap(4)
                          const next = { ...savedOutfit }
                          if (equipped) delete next.reward
                          else next.reward = item.id
                          commitOutfit(next)
                        }}
                      >
                        {equipped ? 'Equipped ✓' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="locker-action"
                        data-preview="true"
                        onClick={() => {
                          sound.tap(2)
                          setHopAt(n => n + 1)
                          setPreviewOutfit({ ...savedOutfit, reward: item.id })
                        }}
                      >
                        Try on
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </aside>
    </main>
  )
}

function SwatchRow({
  label,
  colors,
  selected,
  onSelect,
}: {
  label: string
  colors: readonly (readonly [string, string])[]
  selected: number
  onSelect: (index: number) => void
}) {
  return (
    <fieldset className="locker-palette">
      <legend>{label}</legend>
      <div>
        {colors.map(([name, color], i) => (
          <label key={name} title={name}>
            <input type="radio" name={label} aria-label={name} checked={selected === i} onChange={() => onSelect(i)} />
            <span style={{ backgroundColor: color }}>{selected === i && <Mark name="check" />}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
