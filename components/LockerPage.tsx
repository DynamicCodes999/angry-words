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
import {
  equipGear,
  removeTrapFromLoadout,
  SHOP_GEAR,
  SHOP_TRAPS,
  toggleTrapLoadout,
  TRAP_LOADOUT_CAP,
  trapById,
  type TrapId,
} from '@/lib/shop'
import { SAVED_OUTFIT, useBestStreak } from './Customize'
import { InstagramButton } from './InstagramButton'
import { Mark } from './Menu'
import { usePrivacy } from './Privacy'
import { useShop, useShopPersistence } from './Shop'
import { ShopIcon } from './ShopPage'
import type { LockerCue, LockerWorld } from './lockerWorld'
import * as sound from './sound'
import { SoundButton } from './SoundButton'

export type LockerTab = 'look' | 'cosmetics' | 'traps' | 'rewards'

function LockerStage({ outfit, angle, hopAt }: LockerCue) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<LockerWorld | null>(null)
  const latest = useRef<LockerCue>({ outfit, angle, hopAt })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    latest.current = { outfit, angle, hopAt }
    world.current?.show(latest.current)
  }, [outfit, angle, hopAt])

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
  const [trapNotice, setTrapNotice] = useState<string | null>(null)
  const drag = useRef({ x: 0, angle: 0 })
  const scrollRef = useRef<HTMLDivElement>(null)

  const hydrated = useRef(false)
  const shopGearRef = useRef({ equipped: shop.equippedGear, owned: shop.gear })
  shopGearRef.current = { equipped: shop.equippedGear, owned: shop.gear }

  useEffect(() => {
    let base: Outfit | null = null
    if (persistPlayer) {
      try {
        base = readOutfit(JSON.parse(localStorage.getItem(SAVED_OUTFIT) ?? 'null'))
      } catch { /* Local storage can be blocked. */ }
    }
    setSavedOutfit((prev) => {
      const source = base ?? (hydrated.current ? prev : preset(0))
      hydrated.current = true
      const unlocked = unlockedOutfit(source, best)
      const { equipped, owned } = shopGearRef.current
      const activeCosmetic = equipped === null
        ? undefined
        : (equipped && owned.includes(equipped)
          ? equipped
          : (unlocked.shopGear && owned.includes(unlocked.shopGear) ? unlocked.shopGear : undefined))
      const merged: Outfit = { ...unlocked, ...(activeCosmetic ? { shopGear: activeCosmetic } : {}) }
      if (!activeCosmetic) delete merged.shopGear
      return merged
    })
  }, [persistPlayer, best])

  useEffect(() => {
    setSavedOutfit((prev) => {
      const activeCosmetic = shop.equippedGear === null
        ? undefined
        : (shop.equippedGear && shop.gear.includes(shop.equippedGear)
          ? shop.equippedGear
          : (prev.shopGear && shop.gear.includes(prev.shopGear) ? prev.shopGear : undefined))
      if (prev.shopGear === activeCosmetic) return prev
      const next: Outfit = { ...prev }
      if (activeCosmetic) next.shopGear = activeCosmetic
      else delete next.shopGear
      return next
    })
  }, [shop.equippedGear, shop.gear])

  useEffect(() => {
    if (!savedNotice) return
    const timer = setTimeout(() => setSavedNotice(false), 1600)
    return () => clearTimeout(timer)
  }, [savedNotice])

  useEffect(() => {
    if (!trapNotice) return
    const timer = setTimeout(() => setTrapNotice(null), 2600)
    return () => clearTimeout(timer)
  }, [trapNotice])

  function commitOutfit(next: Outfit) {
    const clean = unlockedOutfit(next, best)
    const cosmetic = clean.shopGear && shop.gear.includes(clean.shopGear) ? clean.shopGear : undefined
    const final: Outfit = { ...clean, ...(cosmetic ? { shopGear: cosmetic } : {}) }
    if (!cosmetic) delete final.shopGear
    hydrated.current = true
    setSavedOutfit(final)
    setPreviewOutfit(null)
    setHopAt(n => n + 1)
    setSavedNotice(true)
    const nextGear = cosmetic ?? null
    if (nextGear !== (shop.equippedGear ?? null)) {
      equipGear(nextGear, persistShop)
    }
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
    setTrapNotice(null)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }

  function handleTrapToggle(id: TrapId) {
    const res = toggleTrapLoadout(id, persistShop)
    if (!res.ok) {
      sound.nope()
      if (res.reason === 'full') {
        setTrapNotice('All 3 trap slots are full. Tap × on a slot above to swap.')
      }
      return
    }
    sound.tap(4)
    setTrapNotice(null)
    setSavedNotice(true)
  }

  function handleTrapRemove(id: TrapId) {
    sound.tap(2)
    removeTrapFromLoadout(id, persistShop)
    setTrapNotice(null)
    setSavedNotice(true)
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
          <Link className="locker-shop-link" href={from === 'party' ? `/shop?from=party&tab=${tab === 'traps' ? 'traps' : 'gear'}` : `/shop?from=locker&tab=${tab === 'traps' ? 'traps' : 'gear'}`}>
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
          <button type="button" role="tab" aria-selected={tab === 'traps'} onClick={() => switchTab('traps')}>
            Traps <span className="tab-count">{shop.trapLoadout.length}/{TRAP_LOADOUT_CAP}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'rewards'} onClick={() => switchTab('rewards')}>
            Rewards <span className="tab-count">{unlockedRewardCount}/{REWARDS.length}</span>
          </button>
        </div>

        <div className="locker-scroll" ref={scrollRef}>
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

          {tab === 'traps' && (
            <div className="locker-traps">
              <div className="trap-loadout-box">
                <div className="trap-loadout-head">
                  <strong>Hot Head loadout ({shop.trapLoadout.length}/{TRAP_LOADOUT_CAP})</strong>
                  <p>Pick up to 3 traps to bring to the table. You can fire 1 per round.</p>
                </div>
                <div className="trap-loadout-grid" aria-label="Equipped trap slots">
                  {Array.from({ length: TRAP_LOADOUT_CAP }, (_, slotIndex) => {
                    const id = shop.trapLoadout[slotIndex]
                    const meta = id ? trapById(id) : null
                    return (
                      <div className="trap-slot" key={slotIndex} data-filled={meta ? 'true' : undefined}>
                        <span className="trap-slot-num">Slot {slotIndex + 1}</span>
                        {meta ? (
                          <>
                            <button
                              type="button"
                              className="trap-slot-remove"
                              aria-label={`Remove ${meta.name} from slot ${slotIndex + 1}`}
                              title="Remove from loadout"
                              onClick={() => handleTrapRemove(meta.id)}
                            >
                              ×
                            </button>
                            <span className="trap-slot-icon">
                              <ShopIcon kind={meta.id} />
                            </span>
                            <strong>{meta.name}</strong>
                            <span className="trap-mode-dot" data-mode={meta.ranked ? 'ranked' : 'casual'}>
                              {meta.ranked ? 'Ranked OK' : 'Casual'}
                            </span>
                          </>
                        ) : (
                          <div className="trap-slot-empty">
                            <span className="trap-plus" aria-hidden="true">+</span>
                            <span>Pick below</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                {trapNotice && (
                  <p className="trap-full-notice" role="status">{trapNotice}</p>
                )}
              </div>

              <ul className="locker-list">
                {SHOP_TRAPS.map((item) => {
                  const owned = shop.traps.includes(item.id)
                  const slotIndex = shop.trapLoadout.indexOf(item.id)
                  const equipped = slotIndex !== -1
                  const full = !equipped && shop.trapLoadout.length >= TRAP_LOADOUT_CAP
                  return (
                    <li className="locker-card has-thumb" key={item.id} data-selected={equipped || undefined}>
                      <button
                        type="button"
                        className="locker-thumb"
                        aria-label={owned ? `${equipped ? 'Remove' : 'Equip'} ${item.name}` : item.name}
                        onClick={() => { if (owned) handleTrapToggle(item.id) }}
                      >
                        <ShopIcon kind={item.id} />
                      </button>
                      <div
                        className="locker-card-info"
                        onClick={() => { if (owned) handleTrapToggle(item.id) }}
                      >
                        <strong>
                          {item.name}
                          <span className="locker-tag" data-mode={item.ranked ? 'ranked' : 'casual'}>
                            {item.ranked ? 'Ranked OK' : 'Casual only'}
                          </span>
                        </strong>
                        <p>{item.blurb}</p>
                      </div>
                      {owned ? (
                        <button
                          type="button"
                          className="locker-action"
                          data-equipped={equipped || undefined}
                          data-full={full || undefined}
                          onClick={() => handleTrapToggle(item.id)}
                        >
                          {equipped ? `Slot ${slotIndex + 1} ✓` : full ? '3/3 full' : 'Equip'}
                        </button>
                      ) : (
                        <Link className="locker-buy-link" href="/shop?from=locker&tab=traps">
                          🔥 {points(item.cost)}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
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
