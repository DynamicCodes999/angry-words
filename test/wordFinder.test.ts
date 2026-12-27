import '../scripts/in-memory.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mark } from '../lib/game.ts'
import { findWords } from '../lib/wordFinder.ts'
import { WORD_IDEA_GROUPS } from '../lib/wordIdeas.ts'

const matches = (letters: string, greens: string[] = []) =>
  findWords(letters, greens).flatMap(group => group.words).sort()

test('clearing the finder restores the 45 curated guesses in their original groups', () => {
  const groups = findWords('', ['', '', '', '', ''])
  assert.equal(new Set(groups.flatMap(group => group.words)).size, 45)
  assert.deepEqual(groups, WORD_IDEA_GROUPS.map(({ theme, pool }) => ({ theme, words: [...pool].sort() })))
})

test('a green letter counts toward the total requested copies', () => {
  assert.deepEqual(matches('ll'), ['bully', 'yells'])
  assert.deepEqual(matches('ll', ['', '', 'l']), ['bully', 'yells'])
  assert.deepEqual(matches('yll', ['b', '', 'l', 'l']), ['bully'])
  assert.deepEqual(matches('lll'), [])
  assert.deepEqual(matches('ll', ['b', 'r']), [])
})

test('an exact green pattern matches only that public guess', () => {
  for (const word of matches('')) assert.deepEqual(matches('', [...word]), [word])
  assert.deepEqual(matches('', [...'zzzzz']), [])
})

test('the WRATH example leaves four options, only ARGUE moves A out of spot three', () => {
  assert.deepEqual(mark('wrath', 'argue'), ['miss', 'hit', 'near', 'miss', 'miss'])
  const options = matches('a', ['', 'r', '', '', ''])
  assert.deepEqual(options, ['argue', 'brawl', 'irate', 'wrath'])
  assert.deepEqual(options.filter(word => word[2] !== 'a'), ['argue'])
})
