// Bookmarked sign-in links from the old provider must never exchange codes.
export function GET() {
  return new Response(null, {
    status: 303,
    headers: { Location: '/account', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}
