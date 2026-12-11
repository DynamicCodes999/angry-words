import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

function keyed(purpose: string) {
  return createHmac('sha256', sessionSecret()).update(purpose).digest()
}

function sessionSecret() {
  const secret = process.env.SESSION_SECRET
  if (secret && secret.length >= 32) return secret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Set SESSION_SECRET to at least 32 characters. Make one with: openssl rand -hex 32')
  }
  return 'only-for-local-development'
}

/** A fixed but unguessable number for a label. Same label, same number. */
export function roll(...label: (string | number)[]) {
  return keyed(`roll:${label.join(':')}`).readUInt32BE(0)
}

/** Encrypts data so the player can carry it in a cookie without reading or editing it. */
export function seal(data: unknown) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyed('seal'), iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

/** Returns null for anything we did not seal ourselves. */
export function unseal(token: string): unknown {
  try {
    const bytes = Buffer.from(token, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', keyed('seal'), bytes.subarray(0, 12), { authTagLength: 16 })
    decipher.setAuthTag(bytes.subarray(12, 28))
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString())
  } catch {
    return null
  }
}
