'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'
import { chooseRail, type Units } from '@/lib/ads'

declare global {
  interface Window {
    adsbygoogle?: object[]
  }
}

type Props = { client: string; units: Units; nonce?: string }

/** Keep the assignment through turns, practice games and rematches. */
export function AdSlots({ client, units, nonce }: Props) {
  const [failed, setFailed] = useState(false)
  const [draw, setDraw] = useState<number>()
  useEffect(() => setDraw(Math.random()), [])
  const rail = draw === undefined ? undefined : chooseRail(units, draw)
  if (failed) return null
  const common = { client, nonce, onFailure: () => setFailed(true) }
  return <>
    {units.top && <AdSlot {...common} place="top" unit={units.top} />}
    {rail && <AdSlot {...common} place={rail} unit={units[rail]!} />}
    {units.bottom && <AdSlot {...common} place="bottom" unit={units.bottom} />}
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
          nonce={nonce}
          onError={onFailure}
        />
        <ins className="adsbygoogle" style={{ display: 'block', width: '100%', height: '100%' }} data-ad-client={client} data-ad-slot={unit} />
      </>}
    </aside>
  )
}
