import { privateApi, readAction } from '@/lib/accountAccess'
import { acceptInvite, createInvite, friendBoard, removeFriend, SocialError } from '@/lib/social'

export function GET(request: Request) {
  return privateApi(request, 'friends', ({ id }) => friendBoard(id))
}

export function POST(request: Request) {
  return privateApi(request, 'friends', async ({ id }) => {
    const { type, value } = await readAction(request)
    if (type === 'invite') return { code: await createInvite(id) }
    if (type === 'join') await acceptInvite(id, value)
    else if (type === 'remove') await removeFriend(id, value)
    else throw new SocialError('Invalid request.')
    return friendBoard(id)
  })
}
