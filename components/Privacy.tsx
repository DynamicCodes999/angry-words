'use client'

import { InstagramButton } from './InstagramButton'
import { usePathname } from 'next/navigation'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { clearPlayerOutfitMemory } from '@/lib/outfitStore'
import { persistCurrentGoals, resetGoalProgress } from '@/lib/challenges'
import { clearShopMemory, readShop, writeShop } from '@/lib/shop'
import {
  allowed, syncChoices, LIFETIME, PREFERENCES,
  type Availability, type Choices, type Decisions, type Kind,
} from '@/lib/privacy'

type Privacy = {
  choices: Choices
  availability: Availability
  ready: boolean
  storageAvailable: boolean
  documentAllowsAds: boolean
  open: (focus?: Kind) => void
}

const Context = createContext<Privacy | null>(null)

export function usePrivacy() {
  const context = useContext(Context)
  if (!context) throw new Error('Privacy controls need a provider')
  return context
}

function signalActive() {
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
}

// Removing a script node leaves third-party code running. Consent, billing and seat
// checks may all finish on the same focus event, so request at most one fresh document.
let reloadRequested = false
function reloadIfLoaded(selector: string) {
  if (reloadRequested || !document.querySelector(selector)) return
  reloadRequested = true
  location.reload()
}

export function reloadIfAdsLoaded() {
  reloadIfLoaded('script[src^="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')
}

type Snapshot = { decisions: Decisions; storageAvailable: boolean; availability: Availability }
function readChoices(eligibility: Availability, patch: Partial<Choices> = {}): Snapshot {
  const availability = signalActive() ? 'signal' : eligibility
  try {
    const decisions = syncChoices(localStorage, availability, patch, Date.now())
    return { decisions, availability, storageAvailable: true }
  } catch {
    return { decisions: {}, availability, storageAvailable: false }
  }
}

type ProviderProps = { children: ReactNode; availability: Availability; analyticsEnabled: boolean; adPage: boolean }

export function PrivacyProvider({ children, availability, analyticsEnabled, adPage }: ProviderProps) {
  // Client navigation keeps the original document's CSP, even after a route refresh.
  const [documentAllowsAds] = useState(adPage)
  const pathname = usePathname()
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const previous = useRef<Choices | null>(null)
  const failed = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Partial<Choices>>({})
  const status = snapshot?.availability ?? availability
  const choices = allowed(snapshot?.decisions ?? {}, status)
  if (!analyticsEnabled) choices.analytics = false

  function apply(next: Snapshot) {
    if (failed.current) return
    if (!next.storageAvailable) failed.current = true
    const before = previous.current
    const enabled = allowed(next.decisions, next.availability)
    previous.current = enabled
    // This also covers changes from a second tab. Never re-save a cleared wallet.
    if (before?.stats && !enabled.stats) resetGoalProgress()
    if (before?.player && !enabled.player) clearPlayerOutfitMemory()
    if ((before?.stats || before?.player) && !enabled.stats && !enabled.player) clearShopMemory()
    setSnapshot(next)
    if (!next.decisions.analytics?.allowed || next.availability === 'signal') {
      // Revocation from any page also clears the solo game's analytics cookies.
      try {
        for (const cookie of document.cookie.split(';')) {
          const name = cookie.trim().split('=')[0]
          if (/^awstats[\w-]*$/.test(name)) {
            const expired = name + '=; Path=/; Max-Age=0'
            document.cookie = expired
            document.cookie = expired + '; Domain=' + location.hostname
          }
        }
      } catch { /* Cookie storage may already be blocked. */ }
    }
    if (before?.analytics && !enabled.analytics) reloadIfLoaded('#aw-ga4-init, script[src^="https://www.googletagmanager.com/gtag/js"]')
    if (before?.ads && !enabled.ads) reloadIfAdsLoaded()
  }

  useEffect(() => {
    if (documentAllowsAds && pathname !== '/') reloadIfAdsLoaded()
  }, [documentAllowsAds, pathname])

  useEffect(() => {
    const refresh = () => { if (!failed.current) apply(readChoices(availability)) }
    const sync = (e: StorageEvent) => {
      if (e.key === PREFERENCES || e.key === null) refresh()
    }
    refresh()
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [availability])

  useEffect(() => {
    if (!snapshot) return
    const expiry = Math.min(...Object.values(snapshot.decisions).map(d => d.at + LIFETIME))
    if (!Number.isFinite(expiry)) return
    const timer = setTimeout(() => apply(readChoices(availability)), Math.min(expiry - Date.now(), 2_000_000_000))
    return () => clearTimeout(timer)
  }, [snapshot, availability])

  function open(focus?: Kind) {
    const panel = dialog.current
    if (!panel) return
    setDraft({})
    panel.showModal()
    panel.focus()
    panel.scrollTo(0, 0)
    if (focus) panel.querySelector<HTMLInputElement>(`input[name="${focus}"]`)?.focus()
  }

  function save(patch: Partial<Choices>) {
    if (failed.current) return
    const next = readChoices(availability, patch)
    if (next.storageAvailable) {
      const enabled = allowed(next.decisions, next.availability)
      if (!choices.stats && enabled.stats) persistCurrentGoals()
      // Turning on local saving after a game must also save its existing receipt.
      if (!choices.stats && !choices.player && (enabled.stats || enabled.player)) {
        writeShop(readShop(true), true)
      }
    }
    apply(next)
    if (next.storageAvailable) dialog.current?.close()
    else setDraft({})
  }

  const storageAvailable = !!snapshot?.storageAvailable
  const value = { choices, ready: !!snapshot, availability: status, storageAvailable, documentAllowsAds, open }
  const selected = { ...choices, ...draft }
  const removingShop = (choices.player || choices.stats) && !selected.player && !selected.stats
  const removing = (choices.player && !selected.player) || (choices.stats && !selected.stats)
  return (
    <Context.Provider value={value}>
      {children}
      <dialog className="privacy-dialog" ref={dialog} aria-labelledby="privacy-title" tabIndex={-1}>
        <button type="button" className="link close" aria-label="Close settings" onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5Q13 11 5 19" /></svg>
        </button>
        <h2 id="privacy-title"><Gear /> Settings</h2>
        <p>Essential cookies keep your puzzle, sign-in session, and Hot Head seat working. Sign in to sync streaks and friends across devices.</p>
        <div className="privacy-options">
          {(['stats', 'player', 'analytics', 'ads'] as const).map(kind => {
            if (kind === 'analytics' && !analyticsEnabled) return null
            if (kind === 'ads' && status !== 'available') return null
            const locked = kind === 'analytics' && status === 'signal'
            const checked = storageAvailable && !locked && selected[kind]
            return (
              <label key={kind}>
                <b>{labels[kind]}</b>
                <span className="switch-control">
                  <input type="checkbox" role="switch" name={kind}
                    aria-label={labels[kind]} aria-describedby={`privacy-${kind}`}
                    disabled={locked || !storageAvailable} checked={checked}
                    onChange={e => setDraft({ ...draft, [kind]: e.currentTarget.checked })}
                  />
                  <span className="switch-track" aria-hidden="true">{checked ? 'On' : 'Off'}</span>
                </span>
                <small id={`privacy-${kind}`}>{locked ? explanations[status] : descriptions[kind]}</small>
              </label>
            )
          })}
        </div>
        <p className="privacy-note" role="status">
          {!storageAvailable ? 'This browser can’t save your choices. Optional local saves are off here.'
            : removingShop ? 'Saving clears your saved Heat and shop items along with the local data you switched off.'
            : removing ? 'Saving now clears the local data on this device for the options you turned off.'
            : 'Change these local device choices anytime. Saved preferences last up to 180 days.'}
        </p>
        <div className="privacy-footer-links">
          <a href="/account">Account &amp; sync <span aria-hidden="true">→</span></a>
          <a href="/privacy" target="_blank" rel="noreferrer">Privacy &amp; cookie policy <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a>
        </div>
        <div className="privacy-actions">
          <button type="button" className="primary" onClick={() => save(draft)} disabled={!storageAvailable}>Save choices</button>
          <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </dialog>
    </Context.Provider>
  )
}

const labels = { stats: 'Save local stats & shop', player: 'Remember my player', analytics: 'Share play statistics', ads: 'Allow Google ads' }
const descriptions = {
  stats: "Keep your wins, streaks, goals, Heat and shop items here. Daily streaks unlock Hot Head gear.",
  player: 'Keep your Hot Head name, outfit, Heat and shop items here.',
  analytics: 'Allow Google Analytics to count page views and solo games using cookies and a device identifier. We leave out words and nicknames.',
  ads: 'Allow non-personalized ads in solo games. Google may use cookies to limit repeats and measure ads.',
}
const explanations = {
  signal: 'Your browser sent Global Privacy Control, so optional analytics stay off.',
  off: 'Optional analytics are off.',
  region: 'Not available in your region.',
  available: descriptions.analytics,
}

function Gear() {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#ffcf3e" d="M13 6l.7-4 5-.2.9 4.1 2.2.9 3.5-2.1 3 3.6-2.2 3.1.9 2.3 3.5.7-.3 4.9-3.9.7-1 2.2 1.9 3.1-3.6 3.2-3.1-2.3-2.3.9-.8 3.4-4.8-.3-.6-3.7-2.5-1.2-3.2 1.9-3-3.5 2.3-3.1-.9-2.4-3.3-.8.4-4.8 3.6-.6 1.2-2.3-1.9-3.2 3.6-3 3.1 2.4Z" />
      <path fill="#fffbee" d="M15.6 11.3c6.6-.2 6.8 9.1.4 9.5-6.7.3-6.5-9.2-.4-9.5Z" />
    </svg>
  )
}

export function SettingsButton() {
  const { open } = usePrivacy()
  return (
    <button type="button" className="settings-button" aria-label="Settings" aria-haspopup="dialog" onClick={() => open()}>
      <Gear />
    </button>
  )
}

function PrivacyIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M7 10V7a5 5 0 0 1 10 0v3" />
      <path fill="#ffda59" d="M4 10Q12 9 20 10l-.5 11Q12 22 4 21Z" />
      <path d="M12 14v3" />
    </svg>
  )
}

export function PrivacyButton({ label = 'Privacy settings' }: { label?: string }) {
  const { open } = usePrivacy()
  return <button type="button" className="link privacy-button" aria-haspopup="dialog" onClick={() => open()}><PrivacyIcon />{label}</button>
}

export function PrivacyLinks() {
  return (
    <footer className="privacy-links">
      <InstagramButton />
      <a href="/faq">FAQ</a>
      <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy<span className="sr-only"> (opens in a new tab)</span></a>
      <PrivacyButton />
    </footer>
  )
}

/** Shortcuts focus the relevant option without changing it. */
export function RememberChoice({ kind }: { kind: 'stats' | 'player' }) {
  const { ready, storageAvailable, choices, open } = usePrivacy()
  if (ready && !storageAvailable) return <p className="remember">Saving is off in this browser.</p>
  const manage = kind === 'stats' ? 'Stats settings' : 'Player settings'
  return (
    <button type="button" className="link remember" aria-haspopup="dialog" onClick={() => open(kind)}>
      <Gear />{choices[kind] ? manage : `${labels[kind]} in Settings`}
    </button>
  )
}
