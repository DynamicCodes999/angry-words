import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
import { NextResponse, type NextRequest } from 'next/server'

const DEV = process.env.NODE_ENV === 'development'
const ADS_CONFIG = adSettings(process.env)
const ADS = ADS_CONFIG.enabled || ADS_CONFIG.autoAds

/** Gives every page view its own Content Security Policy, so injected scripts cannot run. */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const eligible = ADS && (request.nextUrl.pathname === '/' || request.nextUrl.pathname === '/faq') && adRegion(request.headers, process.env.VERCEL === '1') === 'available'
  const policy = contentSecurityPolicy(nonce, eligible, request.nextUrl.pathname)

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('x-ads-eligible', eligible ? '1' : '0')
  headers.set('Content-Security-Policy', policy)

  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (request.nextUrl.pathname === '/' || request.nextUrl.pathname === '/party' || request.nextUrl.pathname === '/account' || request.nextUrl.pathname === '/friends' || request.nextUrl.pathname === '/admin') {
    response.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate')
  }
  return response
}

function contentSecurityPolicy(nonce: string, ads: boolean, path: string) {
  // Ads need more room: AdSense uses eval, inline styles, and frames and images from many domains.
  const elsewhere = ads ? ' https:' : ''
  const account = ['/account', '/friends', '/admin'].includes(path)
  const party = path === '/party' && !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || process.env.FIREBASE_MEASUREMENT_ID?.trim() || ''
  const analytics = !account && /^G-[A-Z0-9]{6,20}$/.test(gaId)
  const project = process.env.FIREBASE_PROJECT_ID
  const authFrame = account && project && /^angry-?words(-[a-z0-9]+)*$/.test(project)
    ? `https://${project}.firebaseapp.com` : "'none'"
  const frameSrc = ads ? 'https:' : party ? 'https://challenges.cloudflare.com' : authFrame
  const connect = [
    account && 'https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://fcmregistrations.googleapis.com',
    (account || analytics) && 'https://firebaseinstallations.googleapis.com',
    analytics && 'https://firebase.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com',
    party && 'https://challenges.cloudflare.com',
  ].filter(Boolean).join(' ')
  const imgExtra = [
    elsewhere.trim(),
    !ads && analytics ? 'https://*.google-analytics.com https://*.googletagmanager.com' : '',
  ].filter(Boolean).join(' ')
  const adScripts = ads ? ' https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google' : ''
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${party ? ' https://challenges.cloudflare.com' : ''}${analytics ? ' https://www.googletagmanager.com' : ''}${adScripts}${DEV || ads ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' ${DEV || ads ? `'unsafe-inline'` : `'nonce-${nonce}'`}`,
    `font-src 'self' data:${ads ? ' https:' : ''}`,
    `img-src 'self' data:${imgExtra ? ' ' + imgExtra : ''}`,
    `connect-src 'self' ${ads ? 'https:' : connect}`,
    `frame-src ${frameSrc}`,
    `child-src ${ads ? 'https:' : "'self'"}`,
    `worker-src 'self'`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

export const config = { matcher: '/((?!api|_next/static|_vercel|icon.svg|ads.txt|robots.txt|sitemap.xml).*)' }
