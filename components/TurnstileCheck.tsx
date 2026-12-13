'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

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

type ModalProps = {
  open: boolean
  label: string
  onVerified: (token: string) => void
  onClose: () => void
}

/** Popup Cloudflare Turnstile check shown only when entering Ranked 1v1 or joining a room. */
export function TurnstileModal({ open, label, onVerified, onClose }: ModalProps) {
  const container = useRef<HTMLDivElement>(null)
  const widgetId = useRef<TurnstileWidgetId | null>(null)
  const verifiedRef = useRef(false)
  const onVerifiedRef = useRef(onVerified)
  onVerifiedRef.current = onVerified
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [scriptReady, setScriptReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && window.turnstile) setScriptReady(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    if (!open || !SITEKEY || !container.current || !window.turnstile) return
    verifiedRef.current = false
    setFailed(false)
    const id = window.turnstile.render(container.current, {
      sitekey: SITEKEY,
      action: 'hothead',
      theme: 'light',
      size: 'flexible',
      callback: (token: string) => {
        if (!token || verifiedRef.current) return
        verifiedRef.current = true
        onVerifiedRef.current(token)
      },
      'expired-callback': () => setFailed(true),
      'error-callback': () => setFailed(true),
    })
    widgetId.current = id
    return () => {
      if (widgetId.current !== null) {
        try { window.turnstile?.remove?.(widgetId.current) } catch { /* Widget may already be gone. */ }
        widgetId.current = null
      }
    }
  }, [open, scriptReady])

  if (!SITEKEY) return null

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
      />
      {open && (
        <div
          className="turnstile-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="turnstile-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) onClose()
          }}
        >
          <div className="turnstile-modal">
            <h2 id="turnstile-title">Quick human check</h2>
            <p>Verify once to jump into {label}.</p>
            <div className="turnstile-box" ref={container} aria-label="Cloudflare human check" />
            {failed && (
              <p className="oops" role="alert">
                Check timed out. Tap retry or close and try again.
              </p>
            )}
            <div className="turnstile-actions">
              {failed && (
                <button
                  type="button"
                  className="turnstile-retry"
                  onClick={() => {
                    setFailed(false)
                    if (widgetId.current !== null) {
                      try { window.turnstile?.reset(widgetId.current) } catch { /* Ignore */ }
                    }
                  }}
                >
                  Retry
                </button>
              )}
              <button type="button" className="turnstile-cancel" onClick={onClose}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
