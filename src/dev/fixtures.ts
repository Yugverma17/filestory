import { longHistory } from '../../tests/fixtures/long.ts'

// only for development: ?fixture=missing-years opens a test file instead of the real one

const files = import.meta.glob<string>('../../tests/fixtures/*.json', {
  query: '?raw',
  import: 'default',
})

const SHORT_NAMES: Record<string, string> = { empty: 'empty-filings', error: 'invalid-json' }

export async function loadFixture(given: string): Promise<string> {
  const name = SHORT_NAMES[given] ?? given
  // long-5000 and 5000-filings are the same thing
  const long = /^(?:long-(\d+)|(\d+)-filings)$/.exec(name)
  if (long) return longHistory(Number(long[1] ?? long[2]))
  const load = files[`../../tests/fixtures/${name}.json`]
  if (load) return load()
  const names = Object.keys(files).map((path) => path.split('/').at(-1)!.replace('.json', ''))
  throw new Error(`No fixture called "${name}". Try: ${names.join(', ')}, long-500, long-5000`)
}
