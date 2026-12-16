import type { Metadata } from 'next'
import { LockerPage, type LockerTab } from '@/components/LockerPage'
import './locker-page.css'

export const metadata: Metadata = {
  title: 'Player Locker · Customize Your 3D Character',
  description: 'Customize your 3D Hot Head character, pick your 3-trap loadout, and equip Daily streak rewards and Conrad’s Legit Shop cosmetics.',
  alternates: {
    canonical: '/locker',
  },
}

type Props = { searchParams: Promise<{ from?: string | string[]; tab?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { from, tab } = await searchParams
  const origin = typeof from === 'string' ? from : undefined
  const initialTab: LockerTab = tab === 'cosmetics' || tab === 'traps' || tab === 'rewards' ? tab : 'look'
  return <LockerPage from={origin} initialTab={initialTab} />
}
