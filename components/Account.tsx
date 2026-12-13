'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { today } from '@/lib/days'
import type { accountStats } from '@/lib/social'
import { readTally, streakOn, type Tally } from '@/lib/tally'
import { api, usePrivateApi } from './usePrivateApi'
import { PrivacyLinks, RememberChoice, SettingsButton, usePrivacy } from './Privacy'
import { Norm } from './Norm'
import { Mark } from './Menu'
import { RemoveAds } from './RemoveAds'
import { History, Reminders } from './AccountExtras'
import { prepareGoogleSignIn } from './firebaseClient'
import '@/app/account.css'

type Profile = Awaited<ReturnType<typeof accountStats>>
type Session = { enabled: boolean; profile: Profile | null; admin?: boolean; email?: string; vapidKey?: string }
type Section = 'account' | 'friends' | 'admin'

export function PageFrame({ section, children }: { section: Section; children?: ReactNode }) {
  const { data, setData, refresh, error } = usePrivateApi<Session>('/api/account')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [google, setGoogle] = useState<() => Promise<void>>()
  const canSignIn = data?.enabled && !data.profile
  useEffect(() => {
    if (!canSignIn) return
    let active = true
    prepareGoogleSignIn().then(signIn => {
      if (active) setGoogle(() => signIn)
    }).catch(() => {
      if (active) setProblem('Google sign-in couldn’t load. Refresh the page to try again.')
    })
    return () => { active = false }
  }, [canSignIn])

  useEffect(() => {
    function restored(e: PageTransitionEvent) { if (e.persisted) location.reload() }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  async function sign(out: boolean) {
    if (!out && !google) return
    setBusy(true)
    setProblem('')
    try {
      if (out) {
        await api('/api/auth/logout', {})
        location.replace('/account')
      } else {
        await google!()
        location.replace('/' + section)
      }
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
      if (out) setProblem('Sign-out failed. Try again.')
      else if (code === 'auth/popup-blocked') setProblem('Allow pop-ups for Angry Words, then try again.')
      else if (code !== 'auth/popup-closed-by-user') setProblem('Google sign-in didn’t finish. Try again.')
      setBusy(false)
    }
  }

  const heading = section === 'account' ? 'My Angry Words' : section === 'friends' ? 'Friends leaderboard' : 'Game stats'
  return (
    <div className="club-page">
      <main className="club">
        <nav aria-label="Angry Words">
          <a href="/?menu=1"><Mark name="back" /> Menu</a>
          <a aria-current={section === 'account' ? 'page' : undefined} href="/account">Account</a>
          <a aria-current={section === 'friends' ? 'page' : undefined} href="/friends">Friends</a>
          {data?.admin && <a aria-current={section === 'admin' ? 'page' : undefined} href="/admin">Admin</a>}
          <SettingsButton />
        </nav>
        <div className="club-heading">
          <div className="club-norm"><Norm rage={1} look="smug" /></div>
          <div>
            <h1>{heading}</h1>
            <p>{section === 'account' ? 'How often have you beaten Norm?' : section === 'friends'
              ? 'Finish the Daily to see how your friends did.' : 'Admin access only'}</p>
          </div>
        </div>
        {problem && <p className="notice" role="alert">{problem}</p>}
        {error ? <p role="alert">{error} <button onClick={refresh}>Retry</button></p>
          : !data ? <p role="status">Checking your account…</p>
          : !data.profile ? <>
            <section className="sheet join-account">
              <h2>{section === 'friends' ? 'Bring your friends' : 'Play across devices'}</h2>
              <p>{section === 'friends'
                ? 'Sign in to share a one-use friend code. You’ll see each other’s nicknames and Daily scores. Your guesses stay private.'
                : 'Sign in to keep your Daily results across devices and compare scores with friends. Your first sign-in creates an account.'}</p>
              <button disabled={busy || !canSignIn || !google} onClick={() => sign(false)}>
                Continue with Google
              </button>
              {!data.enabled && <p className="fine">Google sign-in isn’t available yet. You can still play as a guest.</p>}
            </section>
            {section === 'account' && <DeviceStats />}
            {section !== 'admin' && <PlayLink />}
          </> : section === 'account' ? <>
            <ProfileSummary profile={data.profile} onChange={profile => setData({ ...data, profile })} />
            <Reminders vapidKey={data.vapidKey} />
            <PlayLink />
            <DeviceStats />
            <div className="sign-out">
              <span>{data.email}</span><button disabled={busy} onClick={() => sign(true)}>Sign out</button>
            </div>
          </> : section === 'admin' && !data.admin ? <p role="alert">This account doesn’t have admin access.</p> : children}
        {section === 'account' && <>
          <a className="club-button yellow" href="/friends"><Mark name="people" />Friends leaderboard<Mark name="arrow" /></a>
          <RemoveAds />
        </>}
      </main>
      <PrivacyLinks />
    </div>
  )
}

export function PlayLink() {
  return <a className="club-button" href="/">Today’s Daily <Mark name="arrow" /></a>
}

function DeviceStats() {
  const { choices, ready } = usePrivacy()
  const [stats, setStats] = useState<Tally>()
  useEffect(() => {
    if (!ready || !choices.stats) return
    function read() { setStats(readTally()) }
    read()
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [ready, choices.stats])
  return (
    <section className="sheet">
      <h2>On this device</h2>
      {choices.stats && stats
        ? <ScoreStrip played={stats.played} wins={stats.won} streak={streakOn(stats, today())} best={stats.best} />
        : <p>Turn on saved stats to track your streak and earn Hot Head gear in this browser.</p>}
      <RememberChoice kind="stats" />
    </section>
  )
}

function ScoreStrip({ played, wins, streak, best }: { played: number; wins: number; streak: number; best: number }) {
  return <dl className="stat-strip">
    <div><dt>Dailies</dt><dd>{played}</dd></div><div><dt>Wins</dt><dd>{wins}</dd></div>
    <div><dt>Streak</dt><dd>{streak}</dd></div><div><dt>Best</dt><dd>{best}</dd></div>
  </dl>
}

function ProfileSummary({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const [name, setName] = useState(profile.name)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function rename() {
    setBusy(true)
    try {
      const result = await api<Profile>('/api/account', { type: 'rename', value: name })
      onChange(result)
      setName(result.name)
      setMessage('Nickname saved.')
    } catch (e) { setMessage((e as Error).message) }
    finally { setBusy(false) }
  }
  return <>
    <section className="sheet">
      <form onSubmit={e => { e.preventDefault(); rename() }}>
        <label htmlFor="alias">Your friends see this nickname</label>
        <div className="club-row">
          <input id="alias" maxLength={12} value={name} onChange={e => { setName(e.target.value); setMessage('') }} />
          <button disabled={busy || !name.trim() || name === profile.name}>Save</button>
        </div>
      </form>
      <p role="status">{message}</p>
      <ScoreStrip {...profile} />
    </section>
    <section className="sheet">
      <h2>Daily history</h2>
      <p>Only your first finish each day while signed in counts. Your points so far total <strong>{profile.points.toLocaleString()}</strong>.</p>
      <History recent={profile.recent} total={profile.played} />
    </section>
  </>
}
