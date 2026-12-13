import { getMessaging } from 'firebase-admin/messaging'
import { getFirebaseApp } from '@/lib/firebaseAdmin'
import { authorizedCron, remindersReady, sendReminders } from '@/lib/reminders'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: Request) {
  if (!authorizedCron(request)) return new Response(null, { status: 401, headers })
  if (!remindersReady()) return new Response(null, { status: 503, headers })
  try {
    const messaging = getMessaging(getFirebaseApp())
    const counts = await sendReminders(message => messaging.sendEachForMulticast(message))
    return Response.json(counts, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
