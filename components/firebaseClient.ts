'use client'

import type { FirebaseApp, FirebaseOptions } from 'firebase/app'
import { api } from './usePrivateApi'

let pending: Promise<FirebaseApp> | undefined

/** Sign-in, opt-in analytics and notifications use the same named web app. */
export function firebaseWebApp(): Promise<FirebaseApp> {
  pending ??= Promise.all([api<FirebaseOptions>('/api/auth/google'), import('firebase/app')])
    .then(([options, { initializeApp }]) => initializeApp(options, 'angry-words'))
    .catch(error => {
      pending = undefined
      throw error
    })
  return pending
}

/** Load the SDK before the click so browsers still allow the popup. Supplying
 * the resolver on click avoids opening a third-party frame on page load. */
export async function prepareGoogleSignIn() {
  const [app, sdk] = await Promise.all([firebaseWebApp(), import('firebase/auth')])
  const auth = sdk.initializeAuth(app, { persistence: sdk.inMemoryPersistence })
  await auth.authStateReady()
  return async () => {
    const result = await sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider(), sdk.browserPopupRedirectResolver)
    try {
      const idToken = await result.user.getIdToken()
      await api('/api/auth/google', { idToken })
    } finally {
      // Only our server's HttpOnly session cookie should survive the exchange.
      await sdk.signOut(auth)
    }
  }
}
