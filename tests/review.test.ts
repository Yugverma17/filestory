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
