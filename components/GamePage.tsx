import { headers } from 'next/headers'
import { adSettings } from '@/lib/ads'
import { adRegion } from '@/lib/adRegion'
import { PrivacyLinks } from './Privacy'
import { AdSlots } from './AdSlot'

export async function GamePage({ children }: { children: React.ReactNode }) {
  const { enabled, client, units } = adSettings(process.env)
  const request = await headers()
  const nonce = request.get('x-nonce') ?? undefined
  const eligible = enabled && adRegion(request, process.env.VERCEL === '1') === 'available'
  return (
    <div className="page">
      {children}
      <PrivacyLinks />
      {eligible && client && <AdSlots client={client} units={units} nonce={nonce} />}
    </div>
  )
}
