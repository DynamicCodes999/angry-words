'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import Script from 'next/script'
import { usePrivacy } from './Privacy'

const PRIVATE_PREFIXES = ['/account', '/friends', '/admin']

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

function isPrivatePath(path: string): boolean {
  return PRIVATE_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))
}

/** Fires a safe GA4 event (never pass PII, typed letters, or Hot Head invite codes). */
export function sendGaEvent(name: string, params: Record<string, string | number | boolean>) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
  try {
    window.gtag('event', name, params)
  } catch {
    // Blocked tags must never interrupt gameplay.
  }
}

export function GoogleAnalytics({ measurementId, nonce }: { measurementId?: string; nonce?: string }) {
  const { availability } = usePrivacy()
  const pathname = usePathname() || '/'
  const enabled = Boolean(measurementId) && availability !== 'signal' && !isPrivatePath(pathname)

  useEffect(() => {
    if (!enabled || !measurementId || typeof window === 'undefined' || typeof window.gtag !== 'function') return
    // Strip query parameters (such as Hot Head invite codes) before sending pageviews.
    window.gtag('event', 'page_view', {
      page_path: pathname,
      page_location: `${window.location.origin}${pathname}`,
      page_title: document.title,
    })
  }, [enabled, measurementId, pathname])

  if (!enabled || !measurementId) return null

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
        strategy="afterInteractive"
        nonce={nonce}
      />
      <Script id="aw-ga4-init" strategy="afterInteractive" nonce={nonce}>
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('js', new Date());
gtag('config', ${JSON.stringify(measurementId)}, {
  send_page_view: false,
  anonymize_ip: true,
  allow_google_signals: false,
  allow_ad_personalization_signals: false
});
gtag('event', 'page_view', {
  page_path: window.location.pathname,
  page_location: window.location.origin + window.location.pathname,
  page_title: document.title
});`}
      </Script>
    </>
  )
}
