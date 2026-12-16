'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'
import { chooseRail, type Units } from '@/lib/ads'
import { usePrivacy } from './Privacy'

declare global {
  interface Window {
    adsbygoogle?: object[]
  }
}

type Props = { client: string; units: Units; nonce?: string }

/** Keep the assignment through turns, practice games and rematches. */
export function AdSlots(props: Props) {
  const { availability } = usePrivacy()
  return availability === 'available' ? <ApprovedSlots {...props} /> : null
}

function ApprovedSlots({ client, units, nonce }: Props) {
  const [failed, setFailed] = useState(false)
  const [safeTab, setSafeTab] = useState(false)
  const [draw, setDraw] = useState<number>()
  useEffect(() => {
    // Keep ads out of a room tab even when the player goes back to Daily.
    function checkSeat() {
      let safe = false
      try { safe = !sessionStorage.getItem('hot-head-seat') } catch { /* Stay off if storage is blocked. */ }
      setSafeTab(safe)
      // Back can restore a document whose ad script was loaded before joining.
      if (!safe && document.querySelector('script[src*="pagead2.googlesyndication.com/"]')) location.reload()
    }
    checkSeat()
    setDraw(Math.random())
    window.addEventListener('pageshow', checkSeat)
    return () => window.removeEventListener('pageshow', checkSeat)
  }, [])
  const rail = draw === undefined ? undefined : chooseRail(units, draw)
  if (failed || !safeTab) return null
  const hasManualUnits = Boolean(units.top || rail || units.bottom)
  const common = { client, nonce, onFailure: () => setFailed(true) }
  return <>
    <Script
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
      crossOrigin="anonymous"
      strategy="afterInteractive"
      data-privacy-treatments="disablePersonalization"
      nonce={nonce}
      onError={() => setFailed(true)}
    />
    {hasManualUnits && units.top && <AdSlot {...common} place="top" unit={units.top} />}
    {hasManualUnits && rail && <AdSlot {...common} place={rail} unit={units[rail]!} />}
    {hasManualUnits && units.bottom && <AdSlot {...common} place="bottom" unit={units.bottom} />}
  </>
}

type SlotProps = Omit<Props, 'units'> & { unit: string; place: keyof Units; onFailure: () => void }

function AdSlot({ client, unit, place, nonce, onFailure }: SlotProps) {
  const box = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  const sent = useRef(false)
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el || sent.current) return
    // CSS reserves each unit's size. This also notices a results panel opening
    // or a resized window making a previously hidden placement eligible.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || !el.offsetWidth || !el.offsetHeight || sent.current) return
      setVisible(true)
      observer.disconnect()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || sent.current || !box.current?.offsetWidth) return
    sent.current = true
    try {
      (window.adsbygoogle ??= []).push({})
    } catch {
      setBlocked(true)
    }
  }, [visible])

  if (blocked) return null
  return (
    <aside ref={box} className="ad" data-place={place} aria-label="Advertisement">
      <span>Advertisements</span>
      {visible && <>
        <Script
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
          crossOrigin="anonymous"
          data-privacy-treatments="disablePersonalization"
          nonce={nonce}
          onError={onFailure}
        />
        <ins className="adsbygoogle" style={{ display: 'block', width: '100%', height: '100%' }} data-ad-client={client} data-ad-slot={unit} />
      </>}
    </aside>
  )
}
