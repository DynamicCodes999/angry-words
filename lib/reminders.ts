import 'server-only'
import { ECDH, timingSafeEqual } from 'node:crypto'
import type { FidMulticastMessage } from 'firebase-admin/messaging'
import { today } from './days.ts'
import { dbReady, profileKey, sql } from './db.ts'
import { firebaseConfig } from './firebaseAdmin.ts'
import { SocialError } from './social.ts'

export function vapidPublicKey() {
  const value = process.env.FIREBASE_VAPID_PUBLIC_KEY?.trim().replace(/=$/, '')
  if (!value || !/^[\w-]{87}$/.test(value)) return
  try {
    const point = Buffer.from(value, 'base64url')
    if (point[0] === 4 && ECDH.convertKey(point, 'prime256v1').equals(point)) return value
  } catch { /* Malformed public key. Keep reminders disabled. */ }
}

function cronSecret() {
  const secret = process.env.CRON_SECRET
  return secret && /^[!-~]{16,}$/.test(secret) ? secret : undefined
}

export const remindersReady = () => !!(dbReady() && cronSecret() && vapidPublicKey() && firebaseConfig())

export function authorizedCron(request: Request) {
  const secret = cronSecret()
  if (!secret || request.method !== 'GET') return false
  const expected = Buffer.from('Bearer ' + secret)
  const actual = Buffer.from(request.headers.get('authorization') ?? '')
  return actual.length === expected.length && timingSafeEqual(expected, actual)
}

export async function reminderChoice(uid: string, type: string, fid: string) {
  if (!/^[cdef][\w-]{21}$/.test(fid)) throw new SocialError('Invalid browser registration.')
  const params = [fid, profileKey(uid)]
  if (type === 'disable') {
    // Opt-out must still work if the sender configuration has been removed.
    await sql('DELETE FROM public.aw_reminders WHERE fid = $1 AND profile_key = $2', params)
    return { subscribed: false }
  }
  if (type === 'status') {
    const rows = await sql('SELECT 1 FROM public.aw_reminders WHERE fid = $1 AND profile_key = $2 AND expires_at > now()', params)
    return { subscribed: !!rows.length }
  }
  if (type !== 'enable') throw new SocialError('Invalid reminder option.')
  if (!remindersReady()) throw new Error('Reminders are unavailable.')
  const rows = await sql(`
    INSERT INTO public.aw_reminders AS r (fid, profile_key, expires_at) VALUES ($1, $2, now() + interval '90 days')
    ON CONFLICT (fid) DO UPDATE SET profile_key = excluded.profile_key,
      expires_at = excluded.expires_at, registration_id = excluded.registration_id
    WHERE r.profile_key = excluded.profile_key OR r.expires_at <= now() RETURNING 1`, params)
  if (!rows.length) throw new SocialError('This browser already has reminders for another account.')
  return { subscribed: true }
}

type Device = { fid: string; registration_id: string }
type Sender = (message: FidMulticastMessage) => Promise<{ responses: { success: boolean; error?: { code: string } }[] }>
const invalid = new Set([
  'messaging/installation-id-not-registered', 'messaging/invalid-recipient',
  'messaging/registration-token-not-registered', 'messaging/invalid-registration-token',
])

// Claim before dispatch. A crash or transient error can skip a day, but a
// repeated cron invocation cannot deliver the same reminder twice.
export async function sendReminders(send: Sender, day = today()) {
  await sql(`WITH expired AS (DELETE FROM public.aw_reminders WHERE expires_at <= now())
    DELETE FROM public.aw_reminder_claims WHERE day < $1`, [day])
  let sent = 0, failed = 0, cursor = ''
  for (;;) {
    const devices = await sql<Device>(`
      WITH batch AS (
        SELECT fid, registration_id, sha256(convert_to(fid, 'UTF8')) AS fingerprint
        FROM public.aw_reminders r
        WHERE fid > $2 AND expires_at > now()
          AND NOT EXISTS (SELECT 1 FROM public.aw_daily_results d WHERE d.profile_key = r.profile_key AND d.day = $1)
          AND NOT EXISTS (SELECT 1 FROM public.aw_reminder_claims c WHERE c.day = $1 AND c.fingerprint = sha256(convert_to(r.fid, 'UTF8')))
        ORDER BY fid LIMIT 500 FOR UPDATE OF r SKIP LOCKED
      ), claimed AS (
        INSERT INTO public.aw_reminder_claims (day, fingerprint) SELECT $1, fingerprint FROM batch
        ON CONFLICT DO NOTHING RETURNING fingerprint
      )
      SELECT fid, registration_id FROM batch JOIN claimed USING (fingerprint) ORDER BY fid`, [day, cursor])
    if (!devices.length) break
    const { responses } = await send({
      fids: devices.map(d => d.fid), data: { kind: 'daily', day },
      webpush: { headers: { TTL: '21600' } },
    })
    const stale: string[] = []
    responses.forEach(({ success, error }, i) => {
      if (success) sent++
      else failed++
      if (error && invalid.has(error.code)) stale.push(devices[i].registration_id)
    })
    // A fresh opt-in issued during delivery has a different registration ID.
    if (stale.length) await sql('DELETE FROM public.aw_reminders WHERE registration_id = ANY($1::uuid[])', [stale])
    cursor = devices[devices.length - 1].fid
    if (devices.length < 500) break
  }
  return { sent, failed }
}
