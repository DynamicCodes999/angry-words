import { PageFrame } from '@/components/Account'

export const metadata = { title: 'My account', robots: { index: false, follow: false } }

export default function Account() {
  return <PageFrame section="account" />
}
