import type { MetadataRoute } from 'next'

/** Lets people add the game to their home screen, so it is one tap away tomorrow. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Angry Words',
    short_name: 'Angry Words',
    description: 'Guess the angry word in six tries. Norm lies to you the whole time.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
