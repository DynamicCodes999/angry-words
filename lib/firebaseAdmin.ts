import 'server-only'
import { createPrivateKey } from 'node:crypto'
import { getVercelOidcToken } from '@vercel/oidc'
import { cert, getApps, initializeApp, type App, type Credential } from 'firebase-admin/app'
import { IdentityPoolClient } from 'google-auth-library'

type Config = {
  origin: string
  web: {
    projectId: string
    apiKey: string
    appId: string
    authDomain: string
    messagingSenderId: string
    measurementId?: string
  }
}

const PRODUCTION_PROJECT = 'angry-words-game-7a39'
const PRODUCTION_SENDER = '302721909309'
const WEB_ACCOUNT = 'angry-words-web@' + PRODUCTION_PROJECT + '.iam.gserviceaccount.com'
const PROVIDER = '//iam.googleapis.com/projects/' + PRODUCTION_SENDER +
  '/locations/global/workloadIdentityPools/angry-words-vercel/providers/production'

/** Google STS expects the full resource name. The Vercel-issued JWT uses its
 * HTTPS URL as audience. Only the short-lived impersonated token reaches Admin. */
function vercelCredential(): Credential {
  const client = new IdentityPoolClient({
    type: 'external_account',
    audience: PROVIDER,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    subject_token_supplier: {
      getSubjectToken: () => getVercelOidcToken({ audience: 'https:' + PROVIDER }),
    },
    service_account_impersonation_url: 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
      WEB_ACCOUNT + ':generateAccessToken',
    scopes: ['https://www.googleapis.com/auth/identitytoolkit', 'https://www.googleapis.com/auth/firebase.messaging'],
  })
  return {
    async getAccessToken() {
      try {
        const { token } = await client.getAccessToken()
        const seconds = Math.floor(((client.credentials.expiry_date ?? 0) - Date.now()) / 1000)
        if (token && Number.isFinite(seconds) && seconds > 0) return { access_token: token, expires_in: seconds }
      } catch {
        // An upstream error can contain the subject token or request headers.
      }
      throw new Error('Firebase identity exchange failed.')
    },
  }
}

function appOrigin(value?: string) {
  if (!value || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return
  const local = process.env.NODE_ENV !== 'production' && url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol === 'https:' || local) return url.origin
}

// A pasted JSON key can have either escaped or literal line breaks. Validate
// once per process so a damaged key leaves the sign-in button disabled.
let validKey: string | undefined
function serviceAccount(projectId: string) {
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim()
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim().replace(/\\n/g, '\n')
  if (!clientEmail || !/^[a-z][a-z0-9-]+@/.test(clientEmail) ||
      clientEmail.slice(clientEmail.indexOf('@') + 1) !== projectId + '.iam.gserviceaccount.com') return
  if (!privateKey?.startsWith('-----BEGIN PRIVATE KEY-----')) return
  if (privateKey !== validKey) {
    try {
      if (createPrivateKey(privateKey).asymmetricKeyType !== 'rsa') return
      validKey = privateKey
    } catch {
      return
    }
  }
  return { clientEmail, privateKey, projectId }
}

// No ambient credentials. Once OIDC is selected a failure must never send the
// request through an old service account key, even if one is still present.
function credentials(projectId: string) {
  const mode = process.env.FIREBASE_USE_VERCEL_OIDC
  if (mode === 'true') {
    if (process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV !== 'production' ||
        projectId !== PRODUCTION_PROJECT || process.env.FIREBASE_CLIENT_EMAIL !== WEB_ACCOUNT) return
    return { kind: 'oidc', create: vercelCredential }
  }
  if (mode && mode !== 'false') return
  const account = serviceAccount(projectId)
  if (account) return { kind: 'cert', create: () => cert(account) }
}

function settings(): { config: Config; provider: { kind: string; create: () => Credential } } | null {
  const origin = appOrigin(process.env.APP_ORIGIN)
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim()
  const appId = process.env.FIREBASE_APP_ID?.trim()
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim()
  const measurementId = process.env.FIREBASE_MEASUREMENT_ID?.trim()
  const sender = appId?.match(/^1:(\d{1,20}):web:[a-f0-9]{10,64}$/)?.[1]
  if (!origin || !projectId || projectId.length > 30 || !/^angry-?words(?:-[a-z0-9]+)*$/.test(projectId) ||
      (process.env.NODE_ENV === 'production' && (projectId !== PRODUCTION_PROJECT || sender !== PRODUCTION_SENDER)) ||
      projectId.replaceAll('-', '').includes('dynamicprints') || process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      !appId || !sender || !apiKey || !/^AIza[\w-]{35}$/.test(apiKey)) return null
  const provider = credentials(projectId)
  if (!provider) return null
  const config = {
    origin,
    web: {
      projectId, apiKey, appId, authDomain: projectId + '.firebaseapp.com', messagingSenderId: sender,
      ...(measurementId && /^G-[A-Z0-9]{6,20}$/.test(measurementId) ? { measurementId } : {}),
    },
  }
  return { config, provider }
}

/** Only public browser options leave this module. */
export function firebaseConfig(): Config | null {
  return settings()?.config ?? null
}

export function getFirebaseApp(): App {
  const configured = settings()
  if (!configured) throw new Error('Angry Words Firebase is unavailable.')
  const { config: { web: { projectId } }, provider } = configured
  const name = 'angry-words:' + provider.kind + ':' + projectId
  const existing = getApps().find(app => app.name === name)
  if (existing) {
    if (existing.options.projectId !== projectId) throw new Error('Firebase project mismatch.')
    return existing
  }
  return initializeApp({ projectId, credential: provider.create() }, name)
}
