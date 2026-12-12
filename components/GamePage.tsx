import { headers } from 'next/headers'
import { adSettings } from '@/lib/ads'
import { AdSlots } from './AdSlot'

export async function GamePage({ children }: { children: React.ReactNode }) {
  const { enabled, client, units } = adSettings(process.env)
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <div className="page">
      {children}
      {enabled && client && <AdSlots client={client} units={units} nonce={nonce} />}
    </div>
  )
}
