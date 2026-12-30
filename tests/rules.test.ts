import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { findFlaggedYears } from '../src/processing/anomalies.ts'
import { BANNED, accounts, build, buildFrom, rawText } from './helpers.ts'

const flaggedYears = (...filings: object[]) =>
  buildFrom(filings).years.filter((y) => y.flagged).map((y) => y.financialYear)
const codes = (...filings: object[]) => buildFrom(filings).issues.map((i) => i.code)

test('flags a year that is 10x lower or higher than both neighbours', () => {
  expect(flaggedYears(accounts(2020, 100), accounts(2021, 10), accounts(2022, 100))).toEqual(['2021-22'])
  expect(flaggedYears(accounts(2020, 10), accounts(2021, 100), accounts(2022, 10))).toEqual(['2021-22'])
  expect(flaggedYears(accounts(2020, 99), accounts(2021, 10), accounts(2022, 100))).toEqual([])
})

test('steady growth is not flagged', () => {
  expect(flaggedYears(accounts(2020, 1), accounts(2021, 10), accounts(2022, 100))).toEqual([])
})

test('an unusual latest year gets a note instead of a flag', () => {
  const filings = [accounts(2020, 500), accounts(2021, 600), accounts(2022, 8)]
  expect(flaggedYears(...filings)).toEqual([])
  expect(codes(...filings)).toContain('large-change')
})

test('an unusual year beside a gap gets a note instead of a flag', () => {
  const filings = [accounts(2019, 400), accounts(2021, 8), accounts(2022, 1100), accounts(2023, 1200)]
  expect(flaggedYears(...filings)).toEqual([])
  expect(codes(...filings)).toContain('large-change')
})

test('no edge note when the neighbour is already flagged', () => {
  expect(build(rawText).issues.map((i) => i.code)).not.toContain('large-change')
})

test('zero and negative revenue are left out of the 10x check', () => {
  expect(findFlaggedYears([])).toEqual(new Set())
  expect(flaggedYears(accounts(2020, 100), accounts(2021, 0), accounts(2022, 100))).toEqual([])
  expect(flaggedYears(accounts(2020, 100), accounts(2021, -5), accounts(2022, 100))).toEqual([])
})

test('same id with different content is never a duplicate', () => {
  const view = buildFrom([accounts(2020, 100), accounts(2020, 101)])
  expect(view.register.map((f) => f.status)).toEqual(['needs-review', 'needs-review'])
  expect(view.years[0].state).toBe('conflict')
})

test('different ids with the same content are both counted', () => {
  const allotment = { form: 'Share allotment', filed: '2020-01-01', financial_year: null, shares: 1, raised_inr: 1 }
  const view = buildFrom([{ id: 'X1', ...allotment }, { id: 'X2', ...allotment }])
  expect(view.company.uniqueFilings).toBe(2)
  expect(view.issues.map((i) => i.code)).toContain('possible-duplicate')
})

test('two versions with neither marked revised are not resolved', () => {
  const view = buildFrom([
    accounts(2020, 100),
    accounts(2020, 120, 1, { id: 'B', filed: '2021-12-01' }),
    accounts(2021, 130),
  ])
  expect(view.years[0].state).toBe('conflict')
  expect(view.years[0].revenue).toBeNull()
  expect(view.years[1].revenueGrowthPct).toMatchObject({ ok: false, reason: 'version-conflict' })
})

test('a revised copy filed before the original is a conflict', () => {
  const view = buildFrom([
    accounts(2020, 100),
    accounts(2020, 120, 1, { id: 'B', filed: '2021-01-01', note: 'Revised' }),
  ])
  expect(view.years[0].state).toBe('conflict')
})

test('growth is never calculated across a gap', () => {
  const view = buildFrom([accounts(2018, 100), accounts(2020, 200), accounts(2021, 300)])
  expect(view.years[1].state).toBe('missing')
  expect(view.years[1].revenue).toBeNull()
  expect(view.years[2].revenueGrowthPct).toMatchObject({ ok: false, reason: 'missing-year' })
  expect(view.years[3].revenueGrowthPct).toMatchObject({ ok: true, value: 50 })
})

test('charge status', () => {
  const charge = (id: string, form: string, filed: string) => ({
    id, form, filed, financial_year: null, lender: 'Bank', amount_inr: 500000,
  })
  const status = (...filings: object[]) => buildFrom(filings).charges.map((c) => c.status)
  const registered = charge('1', 'Loan registered', '2020-01-01')
  expect(status(registered)).toEqual(['registered'])
  expect(status(registered, charge('2', 'Loan repaid', '2021-01-01'))).toEqual(['satisfied'])
  expect(status(registered, charge('2', 'Loan repaid', '2019-01-01'))).toEqual(['unclear'])
  expect(status(charge('2', 'Loan repaid', '2021-01-01'))).toEqual(['unclear'])
  expect(
    status(registered, charge('3', 'Loan registered', '2020-05-01'), charge('2', 'Loan repaid', '2021-01-01')),
  ).toEqual(['unclear'])
})

test('nothing depends on the filing ids', () => {
  const renamed = build(rawText.replaceAll('"S1', '"ZZ-9'))
  const original = build(rawText)
  const plain = (view: typeof original) => JSON.stringify(view).replaceAll('ZZ-9', 'S1')
  expect(plain(renamed)).toBe(plain(original))
})

const root = fileURLToPath(new URL('../src', import.meta.url))
const sources = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.(ts|tsx|css)$/.test(name))
  .map((name) => ({ name, text: readFileSync(join(root, name), 'utf8') }))

test('no filing ids or company details in the source', () => {
  for (const { name, text } of sources) {
    expect(text, name).not.toMatch(/S1\d{3}/)
    expect(text, name).not.toMatch(/Tarangini|Sample Bank|Meera|Arvind|Farah/)
  }
})

test('every filing id on the page exists in the register', () => {
  const view = build(rawText)
  const known = new Set(view.register.map((f) => f.id))
  const used = [
    ...view.story.flatMap((s) => s.filingIds),
    ...view.issues.flatMap((i) => i.filingIds),
    ...view.events.filter((e) => e.kind !== 'gap').flatMap((e) => [e.filingId!, ...e.linkedFilingIds]),
    ...view.charges.flatMap((c) => c.filingIds),
    ...view.years.flatMap((y) => [y.marginPct, y.revenueGrowthPct, y.profitChangeInr].flatMap((c) => c.filingIds)),
  ]
  expect(used.filter((id) => !known.has(id))).toEqual([])
})

test('the words we agreed not to use are not on the page', () => {
  const banned = BANNED
  const { register: _raw, ...shown } = build(rawText)
  expect(JSON.stringify(shown)).not.toMatch(banned)
  const copy = sources.find((s) => s.name === 'copy.ts')!
  expect(copy.text).not.toMatch(banned)
})
