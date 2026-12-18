import { pages, site } from '@/lib/seo'
import { InstagramButton } from './InstagramButton'
import { StructuredData } from './StructuredData'
import '@/app/privacy/privacy.css'
import './guide.css'

const guides = {
  '/faq': 'How to play',
  '/five-letter-angry-words': 'Word finder',
  '/hot-head-guide': 'Hot Head guide',
} as const

type Props = {
  path: keyof typeof guides
  title: string
  intro: string
  children: React.ReactNode
  questions?: readonly { q: string; a: string }[]
}

export function Guide({ path, title, intro, children, questions }: Props) {
  const party = path === '/hot-head-guide'
  const url = site + path
  const crumbs = [
    { name: 'Angry Words', item: site + '/' },
    { name: guides[path], item: url },
  ]
  const page = {
    '@type': questions ? 'FAQPage' : 'WebPage',
    '@id': url + '#page',
    name: title,
    url,
    inLanguage: 'en',
    isPartOf: { '@id': site + '/#website' },
    about: { '@id': site + (party ? '/party#game' : '/#game') },
    description: pages[path].description,
    breadcrumb: { '@id': url + '#breadcrumbs' },
    mainEntity: questions?.map(({ q, a }) => ({
      '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  }
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    '@id': url + '#breadcrumbs',
    itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })),
  }
  return (
    <main className="policy-page game-guide">
      <StructuredData nodes={[page, breadcrumb]} />
      <div className="policy-sheet">
        <div className="policy-tools">
          <nav aria-label="Breadcrumb">
            <a href="/">Angry Words</a>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{guides[path]}</span>
          </nav>
          <InstagramButton iconOnly />
        </div>
        <article>
          <header>
            <h1>{title}</h1>
            <img src="/icon.svg" width="88" height="88" alt="" />
            <p className="policy-intro">{intro}</p>
          </header>
          {children}
        </article>
        <nav className="guide-links" aria-label="More from Angry Words">
          <a className="guide-play" href={party ? '/party' : '/'}>{party ? 'Play Hot Head' : 'Play Daily'} <span aria-hidden="true">→</span></a>
          {Object.entries(guides).filter(([href]) => href !== path).map(([href, text]) => (
            <a key={href} href={href}>{href === '/five-letter-angry-words' ? 'Five-letter angry words' : text}</a>
          ))}
        </nav>
      </div>
    </main>
  )
}
