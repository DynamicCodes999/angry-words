// Run with node --conditions=react-server scripts/generate-frequency.ts [local en_full.txt]
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { DICTIONARY } from '../lib/dictionary.ts'

const source = 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/072bbed282316a23651aa7068c7173aa7898cf80/content/2018/en/en_full.txt'
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

async function download() {
  const response = await fetch(source)
  if (!response.ok) throw new Error(`FrequencyWords returned HTTP ${response.status}`)
  return response.text()
}

const data = process.argv[2] ? await readFile(process.argv[2], 'utf8') : await download()
if (sha256(data) !== '7fea67ab954e2c01df6c608c9826e594cf36f8823b3243554f88245fb75dc506') {
  throw new Error('Expected the original FrequencyWords English 2018 file')
}

// The denominator includes the full corpus, even though we only keep dictionary words.
const counts = new Map<string, number>()
let total = 0
for (const [, word, count] of data.matchAll(/^(.+) (\d+)$/gm)) {
  total += Number(count)
  if (DICTIONARY.has(word)) counts.set(word, Number(count))
}
if (total !== 734_777_659) throw new Error('Unexpected corpus size')

function band(word: string) {
  const perMillion = (counts.get(word) ?? 0) * 1_000_000 / total
  if (perMillion >= 3) return 'C'
  if (perMillion >= 0.5) return 'U'
  if (perMillion >= 0.1) return 'R'
  if (perMillion >= 0.01) return 'E'
  return 'L'
}

const words = [...DICTIONARY]
const bands = words.map(band).join('').match(/.{1,100}/g)!
const file = `import 'server-only'

// Generated with node --conditions=react-server scripts/generate-frequency.ts
// Adapted from Hermit Dave's FrequencyWords English 2018 counts, based on OpenSubtitles via OPUS.
// ${source}
// https://opus.nlpl.eu/datasets/OpenSubtitles/v2018
// The original counts and these adapted bands are licensed under CC BY-SA 4.0.
// https://github.com/hermitdave/FrequencyWords#license
// https://creativecommons.org/licenses/by-sa/4.0/
//
// One letter per word in DICTIONARY order. Occurrences per million subtitle tokens
// determine the band. C >= 3, U >= 0.5, R >= 0.1, E >= 0.01, L below that or absent.
export const DICTIONARY_SHA256 = '${sha256(words.join(' '))}'
export const FREQUENCY_BANDS = \`
${bands.join('\n')}
\`.replace(/\\s/g, '')
`
await writeFile(new URL('../lib/frequency.ts', import.meta.url), file)
