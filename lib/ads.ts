/** Units are independent so their actual earnings can be compared in AdSense. */
export type Units = { top?: string; bottom?: string; left?: string; right?: string }

const unit = (id?: string) => id && /^\d{10}$/.test(id) ? id : undefined

export function adSettings(env: Record<string, string | undefined>) {
  const id = env.NEXT_PUBLIC_ADSENSE_CLIENT
  const client = id && /^ca-pub-\d{16}$/.test(id) ? id : undefined
  const units: Units = {
    left: unit(env.NEXT_PUBLIC_ADSENSE_LEFT),
    right: unit(env.NEXT_PUBLIC_ADSENSE_RIGHT),
    top: unit(env.NEXT_PUBLIC_ADSENSE_TOP),
    bottom: unit(env.NEXT_PUBLIC_ADSENSE_BOTTOM),
  }
  const production = env.NODE_ENV === 'production' && (!env.VERCEL || env.VERCEL_ENV === 'production')
  const autoAds = production && env.ADSENSE_ENABLED === 'true' && !!client
  const enabled = autoAds && Object.values(units).some(Boolean)
  return { enabled, autoAds, client, units }
}

/** One assignment per page, independent of any player or game state. */
export function chooseRail(units: Units, draw: number): 'left' | 'right' | undefined {
  if (units.left && units.right) return draw < 0.5 ? 'left' : 'right'
  return units.left ? 'left' : units.right ? 'right' : undefined
}
