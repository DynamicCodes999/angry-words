'use client'

import { useEffect, useState } from 'react'
import type { accountHistory } from '@/lib/social'
import { api } from './usePrivateApi'
import { firebaseWebApp } from './firebaseClient'

type Scores = Awaited<ReturnType<typeof accountHistory>>

export function History({ recent, total }: Omit<Scores, 'page'>) {
  const [past, setPast] = useState<Scores>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const page = past?.page ?? 0
  async function load(next: number) {
    setBusy(true)
    setError('')
    try {
      setPast(next === 0 ? undefined : await api<Scores>('/api/account/history?page=' + next))
    } catch { setError('Couldn’t load those scores. Try again.') }
    finally { setBusy(false) }
  }
  if (!recent.length) return null
  return <>
    <table>
      <thead><tr><th>Date (UTC)</th><th>Tries</th><th>Points</th></tr></thead>
      <tbody>{(past?.recent ?? recent).map(r => <tr key={r.day}><td>{r.day}</td><td>{r.won ? r.guesses + '/6' : 'Missed'}</td><td>{r.points}</td></tr>)}</tbody>
    </table>
    {total > recent.length && <div className="club-row">
      <button disabled={busy || !page} onClick={() => load(page - 1)}>Newer</button>
      <span aria-live="polite">{page + 1} / {Math.ceil(total / recent.length)}</span>
      <button disabled={busy || (page + 1) * recent.length >= total} onClick={() => load(page + 1)}>Older</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </>
}

const deviceKey = 'aw-reminder-device'
const deviceLifetime = 90 * 86_400_000
const request = (type: 'enable' | 'disable' | 'status', value: string) =>
  api<{ subscribed: boolean }>('/api/reminders', { type, value })

function rememberDevice(fid: string) {
  localStorage.setItem(deviceKey, fid + ':' + (Date.now() + deviceLifetime))
}

function rememberedDevice() {
  const saved = localStorage.getItem(deviceKey)
  if (!saved) return
  const [fid, expiry] = saved.split(':')
  if (!/^[cdef][\w-]{21}$/.test(fid) || (expiry !== undefined && !(Number(expiry) > Date.now()))) {
    localStorage.removeItem(deviceKey)
    return
  }
  // Older versions stored only the ID. Give it a deadline once, without
  // renewing the subscription or losing opt-out when storage is full.
  if (expiry === undefined) {
    try { rememberDevice(fid) } catch { /* Read-only storage. */ }
  }
  return fid
}

async function registerDevice(vapidKey: string) {
  // Request permission directly in the click handler, before any module fetch.
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are off in your browser settings.')
  const [app, sdk] = await Promise.all([firebaseWebApp(), import('firebase/messaging')])
  if (!await sdk.isSupported()) throw new Error('This browser doesn’t support reminders.')
  const messaging = sdk.getMessaging(app)
  return new Promise<string>((resolve, reject) => {
    const finish = (fid?: string) => {
      clearTimeout(timer)
      stop()
      if (fid) resolve(fid)
      else reject(new Error('Couldn’t register this device. Try again.'))
    }
    const timer = setTimeout(() => finish(), 20000)
    const stop = sdk.onRegistered(messaging, fid => finish(fid))
    // Let FCM register the dedicated worker and wait for its first activation.
    sdk.register(messaging, { vapidKey }).catch(() => finish())
  })
}

export function Reminders({ vapidKey }: { vapidKey?: string }) {
  const [device, setDevice] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(true)
  const [supported, setSupported] = useState(false)
  const [retry, setRetry] = useState(0)
  const [checkFailed, setCheckFailed] = useState(false)
  useEffect(() => {
    let active = true
    async function read() {
      setCheckFailed(false)
      setMessage('')
      setBusy(true)
      setSupported('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && window.isSecureContext)
      try {
        const fid = rememberedDevice()
        if (fid && (await request('status', fid)).subscribed && active) {
          setDevice(fid)
          if (!('Notification' in window) || Notification.permission !== 'granted') {
            setMessage('Reminders are on, but your browser is blocking notifications. Allow them in your browser settings.')
          }
        }
      } catch {
        if (active) {
          setCheckFailed(true)
          setMessage('Couldn’t check this device’s reminders. Check your connection and browser storage settings.')
        }
      }
      if (active) setBusy(false)
    }
    void read()
    return () => { active = false }
  }, [retry])

  async function change() {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      if (device) {
        await request('disable', device)
        setDevice('')
        setMessage('Reminders are off.')
        // Server opt-out takes effect even if browser cleanup fails.
        const cleanup = async () => {
          if (rememberedDevice() !== device) return
          localStorage.removeItem(deviceKey)
          const sdk = await import('firebase/messaging')
          await sdk.unregister(sdk.getMessaging(await firebaseWebApp()))
        }
        await cleanup().catch(() => {})
      } else if (vapidKey) {
        const fid = await registerDevice(vapidKey)
        if (!(await request('enable', fid)).subscribed) throw new Error('Couldn’t save the reminder.')
        setDevice(fid)
        try { rememberDevice(fid) } catch {
          setMessage('Reminders are on, but this browser couldn’t save the setting. Turn them off here before leaving.')
          return
        }
        setMessage('Reminders are on for this device.')
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Try again later.') }
    finally { setBusy(false) }
  }

  if (!vapidKey && !device && !checkFailed) return null
  return <section className="sheet">
    <h2>Daily reminder</h2>
    <p>One alert around 15:00 UTC if you haven’t finished the Daily on your account. It lasts 90 days on this device, even after you sign out.</p>
    {checkFailed ? <button type="button" onClick={() => setRetry(n => n + 1)}>Retry reminder check</button>
      : supported || device
      ? <button type="button" disabled={busy} onClick={change}>{device ? 'Turn off reminders' : 'Remind me'}</button>
      : <p>Use a browser with notifications. On iPhone, open the game from your Home Screen.</p>}
    <p role="status">{message}</p>
  </section>
}
