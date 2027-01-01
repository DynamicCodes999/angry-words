import { InstagramButton, INSTAGRAM_URL } from './InstagramButton'

const YOUTUBE_URL = 'https://www.youtube.com/@AngryWordsOfficial'
export const socialProfiles = [INSTAGRAM_URL, YOUTUBE_URL]

export function SocialLinks({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <span className="social-links">
      <InstagramButton iconOnly={iconOnly} />
      <a
        href={YOUTUBE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={iconOnly ? 'social-button youtube-button' : 'social-link youtube-link'}
        aria-label="Watch Angry Words on YouTube"
        title="Watch @AngryWordsOfficial on YouTube"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" d="M12 4C3 4 1 4 1 12s2 8 11 8 11 0 11-8-2-8-11-8ZM10 8.5v7l6-3.5Z" />
        </svg>
        {!iconOnly && <span>YouTube</span>}
      </a>
    </span>
  )
}
