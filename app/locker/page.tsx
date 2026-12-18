import { pageMetadata } from '@/lib/seo'
import { LockerPage, type LockerTab } from '@/components/LockerPage'
import './locker-page.css'

export const metadata = pageMetadata('/locker')

type Props = { searchParams: Promise<{ from?: string | string[]; tab?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { from, tab } = await searchParams
  const origin = typeof from === 'string' ? from : undefined
  const initialTab: LockerTab = tab === 'cosmetics' || tab === 'traps' || tab === 'rewards' ? tab : 'look'
  return <LockerPage from={origin} initialTab={initialTab} />
}
