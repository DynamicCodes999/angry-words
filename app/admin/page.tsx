import { PageFrame } from '@/components/Account'
import { Dashboard } from '@/components/Dashboard'

export const metadata = { title: 'Game stats', robots: { index: false, follow: false } }

export default function AdminPage() {
  return <PageFrame section="admin"><Dashboard /></PageFrame>
}
