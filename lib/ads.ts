/** The matching containers in globals.css reserve these sizes before a request. */
export const AD_SIZES = {
  left: { width: 160, height: 600 },
  right: { width: 160, height: 600 },
  bottom: { width: 728, height: 90 },
  mobile: { width: 320, height: 50 },
} as const

export type Placement = keyof typeof AD_SIZES
export type Units = Partial<Record<Placement, string>>

function unit(id?: string) {
  const value = id?.trim()
  return value && /^\d{10}$/.test(value) ? value : undefined
}

export function adSettings(env: Record<string, string | undefined>) {
  const id = env.NEXT_PUBLIC_ADSENSE_CLIENT?.trim()
  const client = id && /^ca-pub-\d{16}$/.test(id) ? id : undefined
  const bottom = unit(env.NEXT_PUBLIC_ADSENSE_BOTTOM)
  const mobile = env.NEXT_PUBLIC_ADSENSE_MOBILE?.trim()
  const units: Units = {
    left: unit(env.NEXT_PUBLIC_ADSENSE_LEFT),
    right: unit(env.NEXT_PUBLIC_ADSENSE_RIGHT),
    bottom,
    // Only one bottom size is visible at a time. A responsive unit can serve both.
    mobile: mobile ? unit(mobile) : bottom,
  }
  const production = env.NODE_ENV === 'production' && env.VERCEL === '1' && env.VERCEL_ENV === 'production'
  const enabled = production && env.ADSENSE_ENABLED === 'true' && !!client && Object.values(units).some(Boolean)
  return { enabled, client, units }
}
