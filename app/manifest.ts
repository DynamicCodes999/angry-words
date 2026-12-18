import type { MetadataRoute } from 'next'

/** Lets people add the game to their home screen, so it is one tap away tomorrow. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Angry Words',
    short_name: 'Angry Words',
    description: 'Play the daily five-letter word puzzle or pass Norm to friends in Hot Head.',
    lang: 'en',
    categories: ['games'],
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
