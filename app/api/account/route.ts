import { privateApi, readAction } from '@/lib/accountAccess'
import { accountStats, rename, SocialError } from '@/lib/social'

export function GET(request: Request) {
  return privateApi(request, 'account', async ({ id, admin, email }) => ({
    enabled: true, admin, email, profile: await accountStats(id),
  }))
}

export function POST(request: Request) {
  return privateApi(request, 'account', async ({ id }) => {
    const { type, value } = await readAction(request)
    if (type !== 'rename') throw new SocialError('Invalid request.')
    await rename(id, value)
    return accountStats(id)
  })
}
