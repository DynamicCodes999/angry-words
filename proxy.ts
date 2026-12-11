import { NextResponse, type NextRequest } from 'next/server'

const DEV = process.env.NODE_ENV === 'development'
const ADS = Boolean(process.env.NEXT_PUBLIC_ADSENSE_CLIENT)

/** Gives every page view its own Content Security Policy, so injected scripts cannot run. */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const policy = contentSecurityPolicy(nonce)

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', policy)

  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

function contentSecurityPolicy(nonce: string) {
  // Ads need more room: AdSense uses eval, inline styles, and frames and images from many domains.
  const elsewhere = ADS ? ' https:' : ''
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV || ADS ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' ${DEV || ADS ? `'unsafe-inline'` : `'nonce-${nonce}'`}`,
    `img-src 'self' data:${elsewhere}`,
    `connect-src 'self'${elsewhere}`,
    `frame-src ${ADS ? 'https:' : `'none'`}`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

export const config = { matcher: '/((?!api|_next/static|icon.svg|ads.txt).*)' }
