import { PrivacyButton } from './Privacy'

export function RemoveAds() {
  return (
    <details className="remove-ads">
      <summary>Remove ads · $5 <small>Coming soon</small></summary>
      <p>We’re planning a $5 ad-free option. It’s not for sale yet. You can already turn off optional ads for free in Settings.</p>
      <PrivacyButton label="Open settings" />
    </details>
  )
}
