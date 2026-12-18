import { PageFrame } from '@/components/Account'
import { Friends } from '@/components/Friends'

export const metadata = { title: 'Friends leaderboard', robots: { index: false, follow: false } }

export default function FriendsPage() {
  return <PageFrame section="friends"><Friends /></PageFrame>
}
