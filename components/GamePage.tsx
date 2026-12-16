import { headers } from 'next/headers'
import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
import { PrivacyLinks } from './Privacy'
import { AdSlots } from './AdSlot'
import { BillingGate } from './RemoveAds'
import { PlayAnalytics } from './PlayAnalytics'

export async function GamePage({ children }: { children: React.ReactNode }) {
  const { enabled, autoAds, client, units } = adSettings(process.env)
  const request = await headers()
  const nonce = request.get('x-nonce') ?? undefined
  const eligible = (enabled || autoAds) && adRegion(request, process.env.VERCEL === '1') === 'available'
  return (
    <div className="page">
      <PlayAnalytics />
      <BillingGate ads={eligible && client && <AdSlots client={client} units={units} nonce={nonce} />}>
        {children}
      </BillingGate>
      <PrivacyLinks />
    </div>
  )
}
