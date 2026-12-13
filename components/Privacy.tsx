'use client'

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  allowed, syncChoices, LIFETIME, PREFERENCES,
  type Availability, type Choices, type Decisions, type Kind,
} from '@/lib/privacy'

type Privacy = {
  choices: Choices
  availability: Availability
  ready: boolean
  storageAvailable: boolean
  asked: boolean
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

export function PrivacyProvider({ children, availability, analyticsEnabled }: { children: ReactNode; availability: Availability; analyticsEnabled: boolean }) {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const failed = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Partial<Choices>>({})
  const status = snapshot?.availability ?? availability
  const choices = allowed(snapshot?.decisions ?? {}, status)
  if (!analyticsEnabled) choices.analytics = false

  function apply(next: Snapshot) {
    if (failed.current) return
    if (!next.storageAvailable) failed.current = true
    setSnapshot(next)
    if (!next.decisions.analytics?.allowed || next.availability === 'signal') {
      // Revocation from any page also clears the solo game's analytics cookies.
      try {
        for (const cookie of document.cookie.split(';')) {
          const name = cookie.trim().split('=')[0]
          if (/^awstats[\w-]*$/.test(name)) document.cookie = name + '=; Path=/; Max-Age=0'
        }
      } catch { /* Cookie storage may already be blocked. */ }
    }
    // Removing a script node alone leaves third-party code running. Only reload
    // documents where the tag actually loaded, never an active Hot Head room.
    if (!allowed(next.decisions, next.availability).ads && document.querySelector('script[src*="pagead2.googlesyndication.com/"]')) {
      location.reload()
    }
  }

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
    apply(next)
    if (next.storageAvailable) dialog.current?.close()
    else setDraft({})
  }

  const storageAvailable = !!snapshot?.storageAvailable
  const value = { choices, ready: !!snapshot, availability: status, storageAvailable, asked: !!snapshot?.decisions.ads, open }
  const selected = { ...choices, ...draft }
  const removing = (choices.player && !selected.player) || (choices.stats && !selected.stats)
  return (
    <Context.Provider value={value}>
      {children}
      <dialog className="privacy-dialog" ref={dialog} aria-labelledby="privacy-title" tabIndex={-1}>
        <button type="button" className="link close" aria-label="Close settings" onClick={() => dialog.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5Q13 11 5 19" /></svg>
        </button>
        <h2 id="privacy-title"><Gear /> Settings</h2>
        <p>Game cookies save your puzzle and Hot Head seat. The rest is optional.</p>
        <div className="privacy-options">
          {(['stats', 'player', 'analytics', 'ads'] as const).map(kind => {
            if (kind === 'analytics' && !analyticsEnabled) return null
            const locked = kind === 'ads' && status !== 'available' || kind === 'analytics' && status === 'signal'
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
          {!storageAvailable ? 'This browser can’t save your choices. Optional features are off here. Clear this site’s data to remove any earlier choices.'
            : removing ? 'Saving now clears the saved data for the options you turned off.'
            : 'Change these choices anytime. They last up to 180 days here.'}
        </p>
        <a href="/privacy" target="_blank" rel="noreferrer">Privacy &amp; cookie policy <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a>
        <div className="privacy-actions">
          <button type="button" className="primary" onClick={() => save(draft)} disabled={!storageAvailable}>Save choices</button>
          <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </dialog>
    </Context.Provider>
  )
}

const labels = { stats: 'Save my stats', player: 'Remember my player', analytics: 'Share play statistics', ads: 'Allow Google ads' }
const descriptions = {
  stats: 'Keep my points, wins and streak on this device. Daily streaks unlock Hot Head gear.',
  player: 'Save my Hot Head nickname and look for next time.',
  analytics: 'Allow Google Analytics to measure solo games started and finished using cookies and a device identifier. We leave out words and nicknames.',
  ads: 'Google can use cookies, your IP address and browser details to limit repeats, measure ads and prevent fraud. We request non-personalized ads only.',
}
const explanations = {
  signal: 'Your browser sent Global Privacy Control. We keep ads and analytics off.',
  off: 'There are no ads running on Angry Words.',
  region: 'We don’t request ads in your location or when we can’t determine your country.',
  available: descriptions.ads,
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

/** One quiet invitation on the Daily menu, never in a game or room. */
export function AdInvitation() {
  const { availability, asked, open, storageAvailable } = usePrivacy()
  if (availability !== 'available' || asked || !storageAvailable) return null
  return (
    <button type="button" className="link ad-invitation" aria-haspopup="dialog" onClick={() => open('ads')}>
      <Gear />Optional ad settings
    </button>
  )
}
