import type { Metadata } from 'next'
import { ShopPage } from '@/components/ShopPage'
import './shop-page.css'

export const metadata: Metadata = {
  title: "Conrad's Legit Shop | Angry Words",
  description: "Spend your earned Heat at Conrad's Legit Shop on 3D gear, swappable Hot Head traps, and Daily power-ups.",
}

type Props = { searchParams: Promise<{ from?: string | string[]; tab?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { from, tab } = await searchParams
  const origin = typeof from === 'string' ? from : undefined
  const initialTab = tab === 'traps' || tab === 'powerups' ? tab : 'gear'
  return <ShopPage from={origin} initialTab={initialTab} />
}
