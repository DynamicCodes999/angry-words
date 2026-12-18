import { headers } from 'next/headers'
import { adSettings } from '@/lib/ads'
import { PrivacyLinks } from './Privacy'
import { AdSlots } from './AdSlot'
import { BillingGate } from './RemoveAds'
import { PlayAnalytics } from './PlayAnalytics'

export async function GamePage({ children }: { children: React.ReactNode }) {
  const { enabled, client, units } = adSettings(process.env)
  const request = await headers()
  const nonce = request.get('x-nonce') ?? undefined
  const eligible = enabled && request.get('x-ads-eligible') === '1'
  return (
    <div className="page solo-page">
      <PlayAnalytics />
      {eligible && client ? (
        <BillingGate ads={<AdSlots client={client} units={units} nonce={nonce} />}>
          {children}
        </BillingGate>
      ) : children}
      <PrivacyLinks />
    </div>
  )
}
