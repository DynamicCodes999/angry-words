import { PageFrame } from '@/components/Account'
import { Dashboard } from '@/components/Dashboard'

export const metadata = { title: 'Game stats | Angry Words', robots: { index: false } }

export default function AdminPage() {
  return <PageFrame section="admin"><Dashboard /></PageFrame>
}
