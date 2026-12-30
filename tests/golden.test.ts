import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import type { Calc } from '../src/types.ts'
import { build, RAW_PATH, rawText } from './helpers.ts'

const view = build(rawText)
const short = (calc: Calc) => (calc.ok ? calc.value : calc.reason)

test('raw file is unchanged', () => {
  const before = createHash('sha256').update(readFileSync(RAW_PATH)).digest('hex')
  expect(before).toBe('ba2e47f2f4185975d3f34483f1397baf8e0a6db06c57d84d1baddd862dadff1c')
  build(rawText)
  const original = JSON.parse(rawText).filings
  expect(view.register.map((f) => f.raw)).toEqual(original)
})

// year, source, revenue, profit, margin, growth, profit change
type Cell = string | number | null
const GOLDEN: [Cell, Cell, Cell, Cell, Cell, Cell, Cell][] = [
  ['2016-17', 'S1014', 1840000, -310000, -16.8, 'first-year', 'first-year'],
  ['2017-18', 'S1042', 9640000, 410000, 4.3, 423.9, 720000],
  ['2018-19', 'S1081', 21470000, 1820000, 8.5, 122.7, 1410000],
  ['2019-20', 'S1129', 19830000, -2260000, -11.4, -7.6, -4080000],
  ['2020-21', null, null, null, 'missing-year', 'missing-year', 'missing-year'],
  ['2021-22', 'S1171', 41290000, 2980000, 7.2, 'missing-year', 'missing-year'],
  ['2022-23', 'S1204', 63800000, 5400000, 8.5, 54.5, 2420000],
  ['2023-24', 'S1239', 891000, 77000, 8.6, -98.6, -5323000],
  ['2024-25', 'S1266', 112460000, 10230000, 9.1, 12521.8, 10153000],
]

test.each(GOLDEN)('golden values for FY%s', (year, source, revenue, profit, margin, growth, change) => {
  const row = view.years.find((y) => y.financialYear === year)!
  expect(row.sourceFilingId).toBe(source)
  expect(row.revenue?.inr ?? null).toBe(revenue)
  expect(row.profit?.inr ?? null).toBe(profit)
  expect(short(row.marginPct)).toBe(margin)
  expect(short(row.revenueGrowthPct)).toBe(growth)
  expect(short(row.profitChangeInr)).toBe(change)
})

test('covers exactly the nine years', () => {
  expect(view.years.map((y) => y.financialYear)).toEqual(GOLDEN.map((row) => row[0]))
})

test('growth that touches the flagged year says so', () => {
  const uses = view.years
    .filter((y) => y.revenueGrowthPct.ok && y.revenueGrowthPct.usesFlaggedYear)
    .map((y) => y.financialYear)
  expect(uses).toEqual(['2023-24', '2024-25'])
})

test('record counts', () => {
  const count = (status: string) => view.register.filter((f) => f.status === status).length
  expect(view.company.totalRecords).toBe(19)
  expect(view.company.uniqueFilings).toBe(18)
  expect([count('duplicate'), count('superseded'), count('needs-review')]).toEqual([1, 1, 0])
})

test('only one year is flagged', () => {
  expect(view.years.filter((y) => y.flagged).map((y) => y.financialYear)).toEqual(['2023-24'])
})

test('original text and unit are kept', () => {
  for (const filing of view.register.filter((f) => f.kind === 'accounts')) {
    expect(rawText).toContain(`"revenue": ${filing.revenue!.originalText}`)
    expect(rawText).toContain(`"profit": ${filing.profit!.originalText}`)
    expect(filing.revenue!.unit).toBe(filing.raw.unit)
  }
})

test('both copies of the repeated filing stay in the register', () => {
  const copies = view.register.filter((f) => f.id === 'S1081')
  expect(copies.map((f) => f.status).sort()).toEqual(['counted', 'duplicate'])
  expect(copies.find((f) => f.status === 'duplicate')!.filedRaw).toBe('29/10/2019')
})

test('revision comparison', () => {
  expect(view.revisions).toHaveLength(1)
  const [revision] = view.revisions
  expect([revision.original.id, revision.revised.id]).toEqual(['S1166', 'S1171'])
  expect(revision.daysLater).toBe(49)
  expect(revision.revenueDiffInr).toBe(1000000)
  expect(revision.profitDiffInr).toBe(-170000)
  expect(revision.marginDiffPoints).toBe(-0.6)
})

test('the charge status is unclear', () => {
  expect(view.charges).toHaveLength(1)
  expect(view.charges[0].status).toBe('unclear')
  expect(view.charges[0].registrationId).toBe('S1102')
  expect(view.charges[0].satisfactionId).toBe('S1190')
})

test('the summary at the top reads as expected', () => {
  expect(view.story.map((s) => s.text)).toEqual([
    'Filed revenue rose from ₹96.4 lakh in FY2017-18 to ₹6.38 crore in FY2022-23, with no FY2020-21 accounts in this file.',
    'The first profit in this file is for FY2017-18, with one later loss, in FY2019-20.',
    'The latest accounts, for FY2024-25, show a profit of ₹1.02 crore on revenue of ₹11.25 crore, or about ₹9 for every ₹100 of sales.',
    'The FY2023-24 accounts show revenue of only ₹8.91 lakh, which the filings don’t explain, so check the original document.',
    'Outside the accounts, the filings show 15,000 new shares raising ₹45 lakh, one director leaving and one joining, and a ₹1.2 crore charge whose status is unclear.',
  ])
})

test('issues match the audit', () => {
  const codes = (severity: string) =>
    view.issues.filter((i) => i.severity === severity).map((i) => i.code)
  expect(codes('critical')).toEqual(['flagged-year'])
  expect(codes('high').sort()).toEqual([
    'charge-order',
    'missing-accounts',
    'mixed-units',
    'revised-accounts',
  ])
  expect(codes('medium').sort()).toEqual([
    'date-format',
    'duplicate',
    'missing-returns',
  ])
  const byCode = (code: string) => view.issues.find((i) => i.code === code)!
  expect(byCode('mixed-units').filingIds).toEqual(['S1014', 'S1204'])
  expect(byCode('out-of-order').filingIds).toEqual(['S1130', 'S1190'])
  expect(byCode('later-than-usual').filingIds).toEqual(['S1129'])
  expect(byCode('missing-returns').financialYears).toHaveLength(5)
  expect(view.priorityIssueId).toBe(byCode('flagged-year').id)
})

test('ten key moments out of all the events', () => {
  expect(view.events.filter((e) => e.isKeyMoment)).toHaveLength(10)
  const covered = view.events.filter((e) => e.filingId).length + 1 // the two director changes share one event
  expect(covered).toBe(view.company.uniqueFilings)
})
