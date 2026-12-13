import { privateApi } from '@/lib/accountAccess'
import { activitySummary } from '@/lib/activity'
import { accountOverview, SocialError } from '@/lib/social'

export function GET(request: Request) {
  return privateApi(request, 'admin', async () => {
    const query = new URL(request.url).searchParams
    const word = query.get('word')?.toLowerCase() || undefined
    const page = Number(query.get('page') ?? 0)
    if (word && !/^[a-z]{5}$/.test(word)) throw new SocialError('Enter a five-letter word.')
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new SocialError('Invalid page.')
    const [activity, accounts] = await Promise.all([activitySummary(word), accountOverview(page)])
    return { activity, accounts, page, word, asOf: Date.now() }
  })
}
