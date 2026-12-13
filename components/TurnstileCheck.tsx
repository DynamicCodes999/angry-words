'use client'

import Script from 'next/script'
import { useEffect, useRef } from 'react'

const SITEKEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || ''

type TurnstileWidgetId = string
type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      action: string
      theme?: 'light' | 'dark' | 'auto'
      size?: 'normal' | 'compact' | 'flexible'
      callback: (token: string) => void
      'expired-callback'?: () => void
      'error-callback'?: () => void
    },
  ) => TurnstileWidgetId
  reset: (widgetId: TurnstileWidgetId) => void
  remove?: (widgetId: TurnstileWidgetId) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

export const TURNSTILE_ENABLED = Boolean(SITEKEY)

type Props = {
  onToken: (token: string) => void
  resetSignal: number
}

/** Managed Cloudflare Turnstile widget shown on the Hot Head door before online/Ranked play. */
export function TurnstileCheck({ onToken, resetSignal }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const widgetId = useRef<TurnstileWidgetId | null>(null)
  const callback = useRef(onToken)
  callback.current = onToken

  function mountWidget() {
    if (!SITEKEY || !container.current || widgetId.current !== null || !window.turnstile) return
    widgetId.current = window.turnstile.render(container.current, {
      sitekey: SITEKEY,
      action: 'hothead',
      theme: 'light',
      size: 'flexible',
      callback: (token: string) => callback.current(token),
      'expired-callback': () => callback.current(''),
      'error-callback': () => callback.current(''),
    })
  }

  useEffect(() => {
    mountWidget()
    return () => {
      if (widgetId.current !== null) {
        try { window.turnstile?.remove?.(widgetId.current) } catch { /* Widget may already be gone. */ }
        widgetId.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!resetSignal || widgetId.current === null) return
    try { window.turnstile?.reset(widgetId.current) } catch { /* Widget may be mid-load. */ }
    callback.current('')
  }, [resetSignal])

  if (!SITEKEY) return null
  return (
    <div className="turnstile-box" aria-label="Human check">
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={mountWidget}
      />
      <div ref={container} />
    </div>
  )
}
