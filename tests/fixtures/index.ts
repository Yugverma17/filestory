import { readdirSync, readFileSync } from 'node:fs'
import { longHistory } from './long.ts'

const folder = 'tests/fixtures/'
const small = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .map((name) => [name.replace('.json', ''), readFileSync(folder + name, 'utf8')] as const)

export const fixtures: Record<string, string> = {
  ...Object.fromEntries(small),
  'long-500': longHistory(500),
}
export const LARGE = longHistory(5000)
