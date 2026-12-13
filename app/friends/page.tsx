import { PageFrame } from '@/components/Account'
import { Friends } from '@/components/Friends'

export const metadata = { title: 'Friends leaderboard | Angry Words', robots: { index: false } }

export default function FriendsPage() {
  return <PageFrame section="friends"><Friends /></PageFrame>
}
