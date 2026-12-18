'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import Script from 'next/script'
import { usePrivacy } from './Privacy'

let canReport = false

declare global {
  interface Window {
    [key: `ga-disable-${string}`]: boolean | undefined
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/** Fires a safe GA4 event (never pass PII, typed letters, or Hot Head invite codes). */
export function sendGaEvent(name: string, params: Record<string, string | number | boolean>) {
  if (!canReport || typeof window === 'undefined' || typeof window.gtag !== 'function') return
  try {
    window.gtag('event', name, params)
  } catch {
    // Blocked tags must never interrupt gameplay.
  }
}

export function GoogleAnalytics({ measurementId, nonce }: { measurementId?: string; nonce?: string }) {
  const { availability, ready, storageAvailable, choices } = usePrivacy()
  const pathname = usePathname() || '/'
  // Match the solo event logger. Keep accounts and invite URLs out of GA.
  const enabled = ready && storageAvailable && choices.analytics && availability !== 'signal' &&
    pathname === '/' && !location.hash && (!location.search || location.search === '?menu=1')

  useEffect(() => {
    if (!enabled || !measurementId) return
    canReport = true
    window[`ga-disable-${measurementId}`] = false
    return () => {
      canReport = false
      window[`ga-disable-${measurementId}`] = true
    }
  }, [enabled, measurementId])

  useEffect(() => {
    if (!enabled || !measurementId) return
    // Strip query parameters (such as Hot Head invite codes) before sending pageviews.
    sendGaEvent('page_view', {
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
gtag('consent', 'default', {
  analytics_storage: 'granted',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied'
});
gtag('js', new Date());
gtag('config', ${JSON.stringify(measurementId)}, {
  send_page_view: false,
  page_location: window.location.origin + window.location.pathname,
  page_referrer: '',
  cookie_prefix: 'awstats',
  cookie_domain: window.location.hostname,
  cookie_expires: 180 * 86400,
  anonymize_ip: true,
  allow_google_signals: false,
  allow_ad_personalization_signals: false
});`}
      </Script>
    </>
  )
}
