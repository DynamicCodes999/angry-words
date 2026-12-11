'use client'

import { useEffect, useRef, useState } from 'react'

declare global {
  interface Window {
    adsbygoogle?: object[]
  }
}

const CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT

// Next only inlines public variables that are written out in full.
const UNITS = {
  top: process.env.NEXT_PUBLIC_ADSENSE_TOP,
  left: process.env.NEXT_PUBLIC_ADSENSE_LEFT,
  right: process.env.NEXT_PUBLIC_ADSENSE_RIGHT,
  bottom: process.env.NEXT_PUBLIC_ADSENSE_BOTTOM,
}

/** A fixed-size ad. Until AdSense is set up it is a marked space in development and nothing in production. */
export function AdSlot({ place }: { place: keyof typeof UNITS }) {
  const unit = UNITS[place]
  const box = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)

  // The side ads are hidden on small screens, and AdSense throws if asked to fill a hidden slot.
  useEffect(() => setVisible((box.current?.offsetWidth ?? 0) > 0), [])
  useEffect(() => {
    if (visible && CLIENT && unit) (window.adsbygoogle ??= []).push({})
  }, [visible, unit])

  const live = CLIENT && unit
  if (!live && process.env.NODE_ENV === 'production') return null

  return (
    <aside ref={box} className="ad" data-place={place} aria-label="Advertisement">
      {live ? visible && <ins className="adsbygoogle" data-ad-client={CLIENT} data-ad-slot={unit} /> : 'Ad space'}
    </aside>
  )
}
