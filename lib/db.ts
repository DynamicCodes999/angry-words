import 'server-only'
import { createHash } from 'node:crypto'
import { neon } from '@neondatabase/serverless'

// Intentionally ignore shared DATABASE_URL variables from other integrations.
const connection = process.env.ANGRY_WORDS_DATABASE_URL?.trim()

export function dbReady(): boolean {
  if (!connection || !URL.canParse(connection)) return false
  const url = new URL(connection)
  return ['postgres:', 'postgresql:'].includes(url.protocol) &&
    !!url.hostname && !!url.username && !!url.password && url.pathname.length > 1
}

/** Local play can use temporary profiles. Billing and push must use dbReady(). */
export const dbOrDev = dbReady() || (!connection && process.env.NODE_ENV !== 'production')

/** Never normalize provider IDs. Firebase UIDs are case sensitive. */
export function profileKey(uid: string) {
  return createHash('sha256').update('angry-words:profile:' + uid).digest('hex').slice(0, 32)
}

/** Supply values separately as $1, $2, ... parameters. Each HTTP call is independent. */
export async function sql<Row = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<Row[]> {
  if (!connection || !dbReady()) throw new Error('Account database is not configured.')
  const client = neon(connection, { fetchOptions: { cache: 'no-store', signal: AbortSignal.timeout(10_000) } })
  return await client.query(text, params) as Row[]
}
