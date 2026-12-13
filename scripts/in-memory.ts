// Load before the game modules. Even with deployment variables exported in
// the shell, tests that create players, rooms or results must stay in memory.
delete process.env.UPSTASH_REDIS_REST_URL
delete process.env.UPSTASH_REDIS_REST_TOKEN
delete process.env.KV_REST_API_URL
delete process.env.KV_REST_API_TOKEN
delete process.env.ANGRY_WORDS_DATABASE_URL
