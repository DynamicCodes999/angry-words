import type { Metadata } from 'next'
import { ShopPage } from '@/components/ShopPage'
import './shop-page.css'

export const metadata: Metadata = {
  title: "Conrad's Legit Shop · Gear, Traps & Power-Ups",
  description: "Spend your earned Heat at Conrad's Legit Shop on 3D Hot Head gear, swappable rooftop traps like Ink Bomb and Time Thief, and Truth Lens or Prank Shield power-ups.",
  alternates: {
    canonical: '/shop',
  },
  openGraph: {
    title: "Conrad's Legit Shop | Angry Words",
    description: "Spend earned Heat on 3D character gear, swappable Hot Head traps, and power-ups.",
    url: '/shop',
    type: 'website',
    images: [{ url: '/opengraph-image.png', width: 1200, height: 630, alt: "Conrad's Legit Shop in Angry Words" }],
  },
  twitter: {
    card: 'summary_large_image',
    title: "Conrad's Legit Shop | Angry Words",
    description: "Spend earned Heat on 3D character gear, swappable Hot Head traps, and power-ups.",
    images: ['/opengraph-image.png'],
  },
}

type Props = { searchParams: Promise<{ from?: string | string[]; tab?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { from, tab } = await searchParams
  const origin = typeof from === 'string' ? from : undefined
  const initialTab = tab === 'traps' || tab === 'powerups' ? tab : 'gear'
  return <ShopPage from={origin} initialTab={initialTab} />
}
