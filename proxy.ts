import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
import { NextResponse, type NextRequest } from 'next/server'

const DEV = process.env.NODE_ENV === 'development'
const ADS = adSettings(process.env).enabled

/** Gives every page view its own Content Security Policy, so injected scripts cannot run. */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const eligible = ADS && request.nextUrl.pathname === '/' && adRegion(request.headers, process.env.VERCEL === '1') === 'available'
  const policy = contentSecurityPolicy(nonce, eligible)

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', policy)

  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

function contentSecurityPolicy(nonce: string, ads: boolean) {
  // Ads need more room: AdSense uses eval, inline styles, and frames and images from many domains.
  const elsewhere = ads ? ' https:' : ''
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV || ads ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' ${DEV || ads ? `'unsafe-inline'` : `'nonce-${nonce}'`}`,
    `img-src 'self' data:${elsewhere}`,
    `connect-src 'self'${elsewhere}`,
    `frame-src ${ads ? 'https:' : `'none'`}`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

export const config = { matcher: '/((?!api|_next/static|icon.svg|ads.txt).*)' }
