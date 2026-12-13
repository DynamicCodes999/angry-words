'use client'

import { useEffect } from 'react'
import type { Analytics } from 'firebase/analytics'
import type { View } from '@/lib/types'
import { firebaseWebApp } from './firebaseClient'
import { sendGaEvent } from './GoogleAnalytics'
import { usePrivacy } from './Privacy'

type EventName = 'puzzle_started' | 'puzzle_finished'
type Report = (name: EventName, parameters: { mode: string; tries?: number; outcome?: string }) => void
let report: Report | undefined
let analyticsInstance: Analytics | undefined

// Only game milestones. Never pass a View, account, typed text or party code to Google.
export function reportGuess(view: View) {
  const mode = view.daily ? 'daily' : 'practice'
  const emit = (name: EventName, params: { mode: string; tries?: number; outcome?: string }) => {
    if (report) {
      report(name, params)
    } else {
      sendGaEvent(name, params as Record<string, string | number | boolean>)
    }
  }
  if (view.rows.length === 1) emit('puzzle_started', { mode })
  if (view.status !== 'playing') emit('puzzle_finished', { mode, tries: view.rows.length, outcome: view.status })
}

/** This component is mounted only in the solo game. The SDK never loads on
 * private pages or a Hot Head invitation, even for an opted-in player. */
export function PlayAnalytics() {
  const { choices, ready } = usePrivacy()
  useEffect(() => {
    if (!ready || !choices.analytics || location.pathname !== '/' || location.hash ||
        (location.search && location.search !== '?menu=1')) return
    let active = true
    let stop: (() => void) | undefined
    async function start() {
      const app = await firebaseWebApp()
      if (!active || !app.options.measurementId) return
      const sdk = await import('firebase/analytics')
      if (!await sdk.isSupported() || !active) return
      // Permission to count games never grants permission for advertising.
      sdk.setConsent({
        analytics_storage: 'granted', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied',
      })
      const analytics = analyticsInstance ??= sdk.initializeAnalytics(app, { config: {
        send_page_view: false, page_location: location.origin + '/', page_referrer: '',
        allow_google_signals: false, allow_ad_personalization_signals: false,
        cookie_prefix: 'awstats', cookie_domain: location.hostname, cookie_expires: 180 * 86400,
      } })
      sdk.setAnalyticsCollectionEnabled(analytics, true)
      report = (name, params) => {
        try { sdk.logEvent(analytics, name, params) } catch { /* A blocked tag cannot interrupt play. */ }
      }
      stop = () => {
        sdk.setAnalyticsCollectionEnabled(analytics, false)
        sdk.setConsent({ analytics_storage: 'denied' })
      }
    }
    void start().catch(() => {})
    return () => {
      active = false
      report = undefined
      stop?.()
    }
  }, [ready, choices.analytics])
  return null
}
