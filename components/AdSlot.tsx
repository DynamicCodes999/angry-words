'use client'

import Script from 'next/script'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AD_SIZES, type Placement, type Units } from '@/lib/ads'
import { useCanRequestAds } from './RemoveAds'
import { reloadIfAdsLoaded, usePrivacy } from './Privacy'

declare global {
  interface Window {
    adsbygoogle?: { push: (request: object) => unknown; requestNonPersonalizedAds?: number }
  }
}

type Props = { client: string; units: Units; nonce?: string }

export function AdSlots(props: Props) {
  const path = usePathname()
  const { availability, documentAllowsAds, ready, storageAvailable, choices } = usePrivacy()
  if (!ready || !storageAvailable || !choices.ads || !documentAllowsAds || path !== '/' || availability !== 'available') return null
  return <ApprovedSlots {...props} />
}

function ApprovedSlots({ client, units, nonce }: Props) {
  const allowed = useCanRequestAds()
  const [safeTab, setSafeTab] = useState(false)
  const [script, setScript] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  const load = useCallback(() => setScript(state => state === 'idle' ? 'loading' : state), [])
  useEffect(() => {
    // Back can restore a document whose ad script loaded before joining a room.
    function checkSeat() {
      let safe = false
      try { safe = !sessionStorage.getItem('hot-head-seat') } catch { /* Keep ads off. */ }
      setSafeTab(safe)
      if (!safe) reloadIfAdsLoaded()
    }
    checkSeat()
    window.addEventListener('pageshow', checkSeat)
    window.addEventListener('focus', checkSeat)
    return () => {
      window.removeEventListener('pageshow', checkSeat)
      window.removeEventListener('focus', checkSeat)
    }
  }, [])
  if (!safeTab || script === 'failed' || !window.IntersectionObserver) return null
  return <>
    {script !== 'idle' && (allowed || script === 'ready') && (
      <Script
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`}
        crossOrigin="anonymous"
        data-privacy-treatments="disablePersonalization"
        nonce={nonce}
        onReady={() => setScript('ready')}
        onError={() => setScript('failed')}
      />
    )}
    {(Object.keys(AD_SIZES) as Placement[]).map(place => {
      const unit = units[place]
      return unit && <AdSlot key={place} client={client} place={place} unit={unit} load={load} ready={script === 'ready'} />
    })}
  </>
}

type SlotProps = { client: string; unit: string; place: Placement; load: () => void; ready: boolean }

function AdSlot({ client, unit, place, load, ready }: SlotProps) {
  const allowed = useCanRequestAds()
  const box = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  const sent = useRef(false)
  const [blocked, setBlocked] = useState(false)
  const size = AD_SIZES[place]

  useEffect(() => {
    const el = box.current
    if (!allowed || !el || sent.current || visible) return
    // Only ask for a unit when its reserved space actually reaches the viewport.
    // Recheck after the script arrives in case the player rotated or left the board.
    const observer = new IntersectionObserver(([entry]) => {
      if (sent.current || !entry.isIntersecting || el.offsetWidth < size.width || el.offsetHeight < size.height) return
      if (!ready) return load()
      setVisible(true)
      observer.disconnect()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [allowed, load, ready, size, visible])

  useEffect(() => {
    if (!visible || sent.current) return
    if (!allowed || !box.current?.offsetWidth) {
      setVisible(false)
      return
    }
    sent.current = true
    try {
      const queue = window.adsbygoogle
      if (!queue) return setBlocked(true)
      queue.requestNonPersonalizedAds = 1
      queue.push({})
    } catch {
      // The queue scans for the first unused ins. Retire this failed target
      // before the other rail dispatches in the same React effect batch.
      box.current.querySelector('ins')?.classList.remove('adsbygoogle')
      setBlocked(true)
    }
  }, [allowed, visible])

  if (blocked) return null
  return (
    <aside ref={box} className="ad" data-place={place} aria-label="Advertisement">
      <span>Advertisements</span>
      {visible && <ins className="adsbygoogle" style={{ display: 'block', ...size }} data-ad-client={client} data-ad-slot={unit} />}
    </aside>
  )
}
