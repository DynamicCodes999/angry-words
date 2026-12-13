import test from 'node:test'
import assert from 'node:assert/strict'

test('production accounts stay off without an Angry Words database even if a shared URL exists', async () => {
  // Each test file runs in its own process. Set the environment before importing the database.
  Object.assign(process.env, {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://test:example@unrelated.invalid/database',
    ANGRY_WORDS_DATABASE_URL: '',
  })
  const { dbReady, dbOrDev } = await import('../lib/db.ts')
  assert.equal(dbReady(), false)
  assert.equal(dbOrDev, false)
  const { registerAccount, accountOverview } = await import('../lib/social.ts')
  await assert.rejects(registerAccount('disabled'), /database is not configured/)
  await assert.rejects(accountOverview(0), /database is not configured/)
})
