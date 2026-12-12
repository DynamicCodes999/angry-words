import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { test } from 'node:test'

test('subscribe reads messages out of Upstash server-sent events, even when they arrive in pieces', async () => {
  const server = createServer((request, response) => {
    assert.equal(request.url, '/subscribe/party:BCDF')
    assert.equal(request.headers.authorization, 'Bearer secret')
    response.writeHead(200, { 'Content-Type': 'text/event-stream' })
    response.write('data: subscribe,party:BCDF,1\n')
    response.write('data: message,party:BCDF,changed\r\ndata: message,party:BC')
    response.end('DF,{"by":"a","letters":"c,r"}\n')
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const { port } = server.address() as { port: number }
  process.env.UPSTASH_REDIS_REST_URL = `http://localhost:${port}`
  process.env.UPSTASH_REDIS_REST_TOKEN = 'secret'

  const { subscribe } = await import('../lib/redis.ts')
  const heard: string[] = []
  await subscribe('party:BCDF', (message) => heard.push(message), new AbortController().signal)
  server.close()

  assert.deepEqual(heard, ['changed', '{"by":"a","letters":"c,r"}'])
})
