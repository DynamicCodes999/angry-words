export const INSTAGRAM_URL = 'https://www.instagram.com/playangrywords/'

function InstagramIcon() {
  return (
    <svg className="instagram-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="5" ry="5" />
      <circle cx="12" cy="12" r="4.1" />
      <circle cx="17.3" cy="6.7" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function InstagramButton({ iconOnly = false }: { iconOnly?: boolean }) {
  return (
    <a
      href={INSTAGRAM_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={iconOnly ? 'instagram-button' : 'instagram-link'}
      aria-label="Follow Angry Words on Instagram"
      title="Follow @playangrywords on Instagram"
    >
      <InstagramIcon />
      {!iconOnly && <span>Instagram</span>}
    </a>
  )
}
