import { cookies } from 'next/headers'
import { startGoogle } from '@/lib/auth'

export async function POST(request: Request) {
  return startGoogle(request, await cookies())
}
