import { readFileSync } from 'node:fs'
import { buildCompanyView } from '../src/processing/index.ts'
import type { CompanyView } from '../src/types.ts'

export const RAW_PATH = 'src/data/filings.json'
// words we agreed never to use about a company
export const BANNED =
  /fraud|financial distress|non-compliant|misleading|risky|\bdefault|debt-free|collapse/i

export const rawText = readFileSync(RAW_PATH, 'utf8')

export function build(text: string): CompanyView {
  const result = buildCompanyView(text)
  if (!result.ok) throw new Error(result.message)
  return result.view
}

export function buildFrom(filings: unknown[], extra: object = {}): CompanyView {
  return build(JSON.stringify({ company: 'Test Private Limited', filings, ...extra }))
}

export function accounts(year: number, revenue: number, profit = 1, extra: object = {}) {
  return {
    id: `A${year}`,
    form: 'Accounts',
    filed: `${year + 1}-10-30`,
    financial_year: `${year}-${String((year + 1) % 100).padStart(2, '0')}`,
    unit: 'lakhs',
    revenue,
    profit,
    ...extra,
  }
}
