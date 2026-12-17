import 'server-only'

const countries = new Set(['US', 'CA', 'AU', 'NZ'])

/** Eligibility only. Players still have to opt in before any ad code loads. */
export function adRegion(headers: Pick<Headers, 'get'>, vercel: boolean): 'available' | 'signal' | 'region' {
  // Headers.get joins duplicate fields. Any explicit GPC opt-out takes precedence.
  if (headers.get('sec-gpc')?.split(',').some(value => value.trim() === '1')) return 'signal'
  if (!vercel) return 'region'
  const country = headers.get('x-vercel-ip-country') || headers.get('cf-ipcountry') || ''
  return countries.has(country) ? 'available' : 'region'
}
