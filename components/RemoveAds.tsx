'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { PrivacyButton, reloadIfAdsLoaded } from './Privacy'
import { api } from './usePrivateApi'
import './billing.css'

type Status = { mode: 'off' | 'test' | 'live'; signedIn: boolean; adFree: boolean; allowAds: boolean }
type State = { status?: Status; message: string; checking?: boolean }
const Billing = createContext<State | null>(null)
const canShowAds = (status?: Status) => status?.allowAds === true && status.adFree === false

// Preserve already served slots across tab focus changes without dispatching
// a new request while the account is being rechecked.
export function useCanRequestAds() {
  const billing = useContext(Billing)
  return !billing?.checking && canShowAds(billing?.status)
}

/** A single account check gates every slot, including those below results.
 * Treat an unconfirmed account as ad-free while waiting for the server. */
export function BillingGate({ children, ads }: { children?: ReactNode; ads?: ReactNode }) {
  const [state, setState] = useState<State>({ message: '' })
  useEffect(() => {
    const checkout = new URLSearchParams(location.search).get('checkout')
    let request: AbortController | undefined
    let timer: number | undefined
    let tries = 0
    async function check() {
      window.clearTimeout(timer)
      request?.abort()
      const current = new AbortController()
      request = current
      setState(previous => ({ ...previous, checking: true }))
      try {
        const status = await api<Status>('/api/billing/status', undefined, current.signal)
        if (current.signal.aborted) return
        if (!canShowAds(status)) reloadIfAdsLoaded()
        let message = ''
        // The signed webhook can arrive after the player's browser returns.
        // The query string alone can never mark the account as paid.
        if (!status.adFree && checkout === 'complete' && status.signedIn) {
          if (tries++ < 6) {
            message = 'Checking your payment with Stripe…'
            timer = window.setTimeout(check, 2000)
          } else message = 'Payment hasn’t been confirmed yet. Refresh in a minute before trying again.'
        } else if (checkout === 'cancelled') message = 'Checkout cancelled.'
        setState({ status, message })
      } catch {
        if (current.signal.aborted) return
        setState({ message: 'Can’t check your ad-free status. Refresh to try again.' })
        reloadIfAdsLoaded()
      }
    }
    function restored(event: PageTransitionEvent) { if (event.persisted) void check() }
    void check()
    window.addEventListener('pageshow', restored)
    window.addEventListener('focus', check)
    return () => {
      window.clearTimeout(timer)
      request?.abort()
      window.removeEventListener('pageshow', restored)
      window.removeEventListener('focus', check)
    }
  }, [])
  return (
    <Billing.Provider value={state}>
      {children ?? <Offer {...state} />}
      {canShowAds(state.status) && ads}
    </Billing.Provider>
  )
}

export function RemoveAds() {
  const state = useContext(Billing)
  return state ? <Offer {...state} /> : <BillingGate />
}

function Offer({ status, message }: State) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const test = status?.mode === 'test'
  async function buy() {
    setBusy(true)
    setError('')
    try {
      const checkout = await api<{ status: string; url?: string }>('/api/billing/checkout', {})
      if (checkout.status === 'paid' || checkout.status === 'pending') {
        location.assign('/account?checkout=complete')
        return
      }
      if (checkout.status === 'expired') setError('That checkout expired. Try again to start a new one.')
      else if (checkout.url && new URL(checkout.url).origin === 'https://checkout.stripe.com') {
        location.assign(checkout.url)
        return
      } else setError('Checkout is unavailable. Try again later.')
    } catch {
      setError('Couldn’t open Stripe. Check that you’re signed in and try again.')
    }
    setBusy(false)
  }

  if (status?.adFree) return <p className="remove-ads paid" role="status">
    {test ? 'Test purchase confirmed' : 'Ads removed'} · This account is ad-free.
  </p>

  return (
    <div className="billing">
      {message && <p role="status">{message}</p>}
      <details className="remove-ads">
        <summary>Remove ads · $5 {test ? <small>Test mode</small> : status?.mode === 'off' && <small>Coming soon</small>}</summary>
        <p>Pay $5 USD once to keep your account ad-free on every device where you sign in.</p>
        {status?.mode === 'off' ? <p>Purchases are currently unavailable.</p>
          : !status ? !message && <p>Checking availability…</p>
          : !status.signedIn ? <a href="/account">Sign in to continue</a>
          : <>
            {test && <p>Test checkout only. No real money will move.</p>}
            <button type="button" className="primary" disabled={busy} onClick={buy}>
              {busy ? 'Opening Stripe…' : test ? 'Try test checkout' : 'Continue to Stripe · $5'}
            </button>
          </>}
        {error && <p role="alert">{error}</p>}
        <p>You can also turn off optional ads for free in Settings.</p>
        <PrivacyButton label="Open settings" />
      </details>
    </div>
  )
}
