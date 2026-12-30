import { expect, test } from 'vitest'
import { compareRecords } from '../src/processing/rawText.ts'
import { accounts, build, buildFrom, rawText } from './helpers.ts'

// things the independent review found that the other tests had missed

const history = (first: number, ...revenue: number[]) =>
  buildFrom(revenue.map((value, i) => accounts(first + i, value, value / 10)))
const largeChanges = (view: ReturnType<typeof build>) =>
  view.issues.filter((i) => i.code === 'large-change').map((i) => i.financialYears)

test('a 99% fall in the latest year reaches the first screen', () => {
  const view = history(2019, 600, 700, 800, 900, 10)
  const first = view.issues.find((i) => i.id === view.priorityIssueId)
  expect(first?.code).toBe('large-change')
  expect(first?.financialYears).toEqual(['2022-23', '2023-24'])
  // only one side can be checked, so it is still not flagged
  expect(view.years.some((y) => y.flagged)).toBe(false)
})

test('two unusual years in a row are noticed on both sides', () => {
  const view = history(2017, 500, 600, 7, 8, 900, 1000)
  expect(largeChanges(view)).toEqual([
    ['2018-19', '2019-20'],
    ['2020-21', '2021-22'],
  ])
  expect(view.priorityIssueId).not.toBeNull()
})

test('only a note that says revised marks a revision', () => {
  const isRevised = (note: string) => buildFrom([accounts(2020, 100, 1, { note })]).register[0].markedRevised
  for (const note of ['Revised', 'revised accounts', 'Second revision']) expect(isRevised(note), note).toBe(true)
  for (const note of ['Not revised, copy of original', 'No revision', 'Unrevised', 'Non-revised']) {
    expect(isRevised(note), note).toBe(false)
  }
})

test('a note saying "Not revised" never replaces the first accounts', () => {
  const copy = accounts(2020, 200, 1, { id: 'B', filed: '2021-12-01', note: 'Not revised, copy of original' })
  const [year] = buildFrom([accounts(2020, 100), copy]).years
  expect([year.state, year.revenue]).toEqual(['conflict', null])
})

test('common ways of writing lakh, crore and rupees are read', () => {
  const inr = (unit: string) => buildFrom([accounts(2020, 2, 1, { unit })]).years[0].revenue?.inr ?? null
  for (const unit of ['Lacs', 'lac', 'INR lakhs', 'Rs. in Lakhs', '₹ lakh']) expect(inr(unit), unit).toBe(200_000)
  for (const unit of ['Cr', 'cr.', 'Crs', 'Rs crore', '₹ in crores']) expect(inr(unit), unit).toBe(20_000_000)
  for (const unit of ['INR', 'Rs.', '₹']) expect(inr(unit), unit).toBe(2)
  for (const unit of ['bags', 'thousands', 'USD', 'USD lakhs', 'c', 'Rs. in', 'lakh crore']) {
    expect(inr(unit), unit).toBeNull()
  }
})

test('a field that is not in the record is not shown as part of it', () => {
  const filing = build(rawText).register.find((f) => f.id === 'S1239')!
  const inRecord = filing.source.fields.map((f) => f.name)
  expect(compareRecords([filing]).map((f) => f.name)).toEqual(inRecord)
})

test('the note on a flagged year says when another unit would fit, and that nothing proves it', () => {
  const { uncertain, finding } = build(rawText).issues.find((i) => i.code === 'flagged-year')!
  expect(uncertain).toContain('If they were meant in crores, revenue would be ₹8.91 crore, between the two years around it')
  expect(uncertain).toContain('Nothing in this file settles it')
  expect(finding).toContain('about 72 and 126 times lower')
  // 8 crore is far above both neighbours here, so there is nothing to suggest
  const other = history(2020, 100, 8, 110).issues.find((i) => i.code === 'flagged-year')!
  expect(other.uncertain).not.toContain('If they were meant')
})

test('a source is given for every sentence in the notes that names an amount', () => {
  for (const issue of build(rawText).issues) {
    if (/₹/.test(issue.finding + issue.uncertain)) expect(issue.filingIds.length, issue.title).toBeGreaterThan(0)
  }
})

// found by the second review

test('a profit larger than the revenue is noticed', () => {
  for (const place of [1, 2]) {
    const view = buildFrom(
      [100, 120, 140].map((revenue, i) => accounts(2019 + i, revenue, i === place ? revenue * 10 : 9)),
    )
    const first = view.issues.find((i) => i.id === view.priorityIssueId)
    expect(first?.code).toBe('profit-above-revenue')
    expect(first?.filingIds).toEqual([`A${2019 + place}`])
  }
  // a profit equal to the revenue, or a large loss, can be ordinary
  const view = buildFrom([accounts(2020, 100, 100), accounts(2021, 100, -500)])
  expect(view.issues.filter((i) => i.code === 'profit-above-revenue')).toEqual([])
})

const loan = (id: string, form: string, filed: string, lender: string) => ({
  id, form, filed, lender, amount_inr: 5000000,
})

test('a lender typed in capitals or with extra spaces is the same lender', () => {
  const view = buildFrom([
    loan('C1', 'Loan registered', '2020-01-01', 'First Bank'),
    loan('C2', 'Loan repaid', '2021-01-01', ' FIRST  BANK '),
  ])
  expect(view.charges.map((c) => [c.status, c.filingIds])).toEqual([['satisfied', ['C1', 'C2']]])
})

test('a loan is never said to have no repayment when one in the file might be its own', () => {
  const view = buildFrom([
    loan('C1', 'Loan registered', '2020-01-01', 'First Bank'),
    loan('C2', 'Loan repaid', '2021-01-01', 'First Bank Ltd'),
  ])
  // two names could be two lenders, so they aren't joined
  expect(view.charges).toHaveLength(2)
  expect(view.charges.map((c) => c.status)).toEqual(['unclear', 'unclear'])
  expect(view.charges[0].reason).not.toContain('no satisfaction')
})

test('a change too small to see is not told as a rise or a fall', () => {
  const [first] = buildFrom([accounts(2020, 100), accounts(2021, 100.01)]).story
  expect(first.text).toBe('Filed revenue was about level at ₹1 crore from FY2020-21 to FY2021-22.')
})

test('the register knows which filing is flagged', () => {
  const flagged = build(rawText).register.filter((f) => f.flagged).map((f) => f.id)
  expect(flagged).toEqual(['S1239'])
})
