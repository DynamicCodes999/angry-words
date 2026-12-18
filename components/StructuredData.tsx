import { headers } from 'next/headers'
import { jsonLd, pages, preview, site } from '@/lib/seo'
import { INSTAGRAM_URL } from './InstagramButton'

export async function StructuredData({ nodes }: { nodes: object[] }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  const data = jsonLd({ '@context': 'https://schema.org', '@graph': nodes })
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: data }} />
}

export function GameSchema({ path }: { path: '/' | '/party' }) {
  const daily = path === '/'
  const url = site + path
  const publisher = {
    '@type': 'Organization',
    '@id': site + '/#publisher',
    name: 'Angry Words',
    url: site + '/',
    sameAs: [INSTAGRAM_URL],
  }
  const website = {
    '@type': 'WebSite',
    '@id': site + '/#website',
    name: 'Angry Words',
    url: site + '/',
    inLanguage: 'en',
    publisher: { '@id': publisher['@id'] },
  }
  const game = {
    '@type': 'VideoGame',
    '@id': url + '#game',
    name: daily ? 'Angry Words' : 'Hot Head',
    url,
    image: preview(path).url,
    description: pages[path].description,
    genre: daily ? ['Word game', 'Puzzle'] : ['Word game', 'Party game'],
    playMode: daily ? 'https://schema.org/SinglePlayer' : 'https://schema.org/MultiPlayer',
    numberOfPlayers: daily
      ? { '@type': 'QuantitativeValue', value: 1 }
      : { '@type': 'QuantitativeValue', minValue: 2, maxValue: 8 },
    gamePlatform: 'Web browser',
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    inLanguage: 'en',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD', url },
    publisher,
    ...(daily ? { hasPart: { '@id': site + '/party#game' } } : { isPartOf: { '@id': site + '/#game' } }),
  }
  return <StructuredData nodes={daily ? [website, game] : [game]} />
}
