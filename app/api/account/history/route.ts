import { privateApi } from '@/lib/accountAccess'
import { accountHistory, SocialError } from '@/lib/social'

export function GET(request: Request) {
  return privateApi(request, 'account', ({ id }) => {
    const page = Number(new URL(request.url).searchParams.get('page') ?? 0)
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new SocialError('Invalid history page.')
    return accountHistory(id, page)
  })
}
