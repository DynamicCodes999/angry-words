import { adSettings } from '@/lib/ads'

/** AdSense checks this file to confirm who may sell ads here. */
export function GET() {
  const { client } = adSettings(process.env)
  if (!client) return new Response(null, { status: 404 })
  return new Response(`google.com, ${client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`)
}
