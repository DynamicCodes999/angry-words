import { pageMetadata } from '@/lib/seo'
import { ShopPage } from '@/components/ShopPage'
import './shop-page.css'

export const metadata = pageMetadata('/shop')

type Props = { searchParams: Promise<{ from?: string | string[]; tab?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { from, tab } = await searchParams
  const origin = typeof from === 'string' ? from : undefined
  const initialTab = tab === 'traps' || tab === 'powerups' ? tab : 'gear'
  return <ShopPage from={origin} initialTab={initialTab} />
}
