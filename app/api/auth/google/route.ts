import { cookies } from 'next/headers'
import { signInGoogle, webOptions } from '@/lib/auth'
import { registerAccount } from '@/lib/social'

export function GET(request: Request) {
  return webOptions(request)
}

export async function POST(request: Request) {
  return signInGoogle(request, await cookies(), registerAccount)
}
