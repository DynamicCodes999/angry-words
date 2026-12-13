import { cookies } from 'next/headers'
import { finishGoogle } from '@/lib/auth'
import { registerAccount } from '@/lib/social'

export async function GET(request: Request) {
  return finishGoogle(request, await cookies(), registerAccount)
}
