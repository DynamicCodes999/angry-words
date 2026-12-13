import { privateApi, readAction } from '@/lib/accountAccess'
import { reminderChoice } from '@/lib/reminders'

export function POST(request: Request) {
  return privateApi(request, 'account', async ({ id }) => {
    const { type, value } = await readAction(request)
    return reminderChoice(id, type, value)
  })
}
