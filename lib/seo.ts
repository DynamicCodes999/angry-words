import type { Metadata } from 'next'

// A deploy alias or an incoming Host header must never become the public address.
export function publicOrigin(configured?: string) {
  const url = configured?.trim()
  if (url && URL.canParse(url)) {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return parsed.origin
  }
  return 'https://angrywords.io'
}

export const site = publicOrigin(process.env.APP_ORIGIN)

// The sitemap and previews share this allowlist. No game state, invite codes or user input.
export const pages = {
  '/': {
    title: 'Angry Words – Free Daily 5-Letter Word Game',
    description: 'Guess the angry five-letter word in six tries. Spot Norm’s fake tile colors, play unlimited practice rounds or challenge friends in Hot Head.',
  },
  '/party': {
    title: 'Hot Head – Multiplayer Word Game for 2–8 Players | Angry Words',
    description: 'Play a free word game with friends online. Type a five-letter word to pass Norm before he blows up. Host a room, join Quickplay or try Ranked 1v1.',
  },
  '/faq': {
    title: 'How to Play Angry Words – Tile Colors, Tricks & FAQ',
    description: 'See how to catch Norm lying with a worked example. Learn which words count, how Heat and streaks work, and when the daily word resets.',
  },
  '/five-letter-angry-words': {
    title: '45 Five-Letter Angry Words for Your First Guess | Angry Words',
    description: 'Find a five-letter word for anger, a fight or a sharp reply. Browse 45 accepted guesses and learn how to choose a starting word for the Daily puzzle.',
  },
  '/hot-head-guide': {
    title: 'How to Play Hot Head With Friends | Angry Words',
    description: 'Learn how to make a room private, pass Norm with a five-letter guess and read the shared board. Find out when to play an angry word and how to keep your last heart.',
  },
  '/shop': {
    title: 'Conrad’s Legit Shop – Gear, Traps & Power-Ups | Angry Words',
    description: 'Spend the Heat you earn in Angry Words on Hot Head outfits, traps for your next match and Daily power-ups like Truth Lens and Prank Shield.',
  },
  '/locker': {
    title: 'Player Locker – Hot Head Outfits & Streak Rewards | Angry Words',
    description: 'Customize your Hot Head character, equip up to three traps and try on the gear you unlock with a Daily win streak in Angry Words.',
  },
  '/privacy': {
    title: 'Privacy Policy & Cookie Settings | Angry Words',
    description: 'See what Angry Words saves, what other players can see in Hot Head and how to change your choices for cookies, ads and game statistics.',
  },
} as const

export type PublicPath = keyof typeof pages
export const publicPaths = Object.keys(pages) as PublicPath[]

export function preview(path: PublicPath) {
  const party = path === '/party' || path === '/hot-head-guide'
  return {
    url: site + (party ? '/hot-head.png' : '/opengraph-image.png'),
    width: 1200,
    height: 630,
    alt: party ? 'Hot Head with a fiery Norm and three players on a rooftop at sunset' : 'Norm with his head on fire beside the Angry Words title and letter tiles',
  }
}

export function pageMetadata(path: PublicPath, invite = false): Metadata {
  const { title, description } = pages[path]
  const url = site + path
  const images = [preview(path)]
  const index = !invite && process.env.VERCEL_ENV !== 'preview'
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: index
      ? { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 }
      : { index: false, follow: false },
    openGraph: { type: 'website', siteName: 'Angry Words', locale: 'en_US', title, description, url, images },
    twitter: { card: 'summary_large_image', title, description, images },
  }
}

export function jsonLd(data: object) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
