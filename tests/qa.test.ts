import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { buildCompanyView } from '../src/processing/index.ts'
import type { CompanyView } from '../src/types.ts'
import { fixtures, LARGE } from './fixtures/index.ts'
import { accounts, build, buildFrom, rawText } from './helpers.ts'

const open = (name: string) => build(fixtures[name])
const year = (view: CompanyView, fy: string) => view.years.find((y) => y.financialYear === fy)!
const filing = (view: CompanyView, id: string) => view.register.find((f) => f.id === id)!
const story = (view: CompanyView, fy: string) => {
  const found = view.yearStories.find((s) => s.financialYear === fy)!
  return `${found.headline}. ${found.sentences.map((s) => s.text).join(' ')}`
}
const summary = (view: CompanyView) => view.story.map((s) => s.text).join(' ')
const codes = (view: CompanyView) => view.issues.map((i) => i.code)

// goes through everything the page can show. the raw record is left out, since
// that is the user's own text and may well say "null"
function badValues(value: unknown, path = 'view'): string[] {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [`${path} = ${value}`]
  if (typeof value === 'string') {
    // a list or an object where text should be is quoted back exactly as it was written
    if (/^[[{](?!object)/.test(value)) return []
    return /\b(NaN|Infinity|undefined|null)\b|∞|\[object/.test(value) ? [`${path} = ${value}`] : []
  }
  if (typeof value !== 'object' || value === null) return value === undefined ? [`${path} is undefined`] : []
  return Object.entries(value).flatMap(([key, inner]) =>
    key === 'raw' || key === 'source' ? [] : badValues(inner, `${path}.${key}`),
  )
}

const working = Object.keys(fixtures).filter(
  (name) => !['empty-object', 'missing-company', 'invalid-json'].includes(name),
)

test.each(working)('%s: nothing broken in the processed data', (name) => {
  const view = open(name)
  expect(badValues(view)).toEqual([])
  expect(view.story.length).toBeGreaterThan(0)
  // each filing is on the timeline exactly once
  const shown = view.events.filter((e) => e.kind !== 'gap').flatMap((e) => [e.filingId, ...(e.kind.startsWith('director') ? e.linkedFilingIds : [])])
  const unique = view.register.filter((f) => f.status !== 'duplicate').map((f) => f.id)
  expect(shown.sort()).toEqual(unique.sort())
  // a figure that isn't there stays empty, it never turns into 0
  for (const y of view.years) {
    for (const field of ['revenue', 'profit'] as const) {
      if (y[field]?.inr !== 0) continue
      const source = view.register.find((f) => f.id === y.sourceFilingId)!
      expect(Number(source.raw[field]), `${y.financialYear} ${field}`).toBe(0)
    }
  }
})

test.each([
  ['empty-object', 'The file has no company name.'],
  ['missing-company', 'The file has no company name.'],
  ['invalid-json', 'The file is not valid JSON.'],
])('%s: gives a clear message', (name, message) => {
  expect(buildCompanyView(fixtures[name])).toEqual({ ok: false, message })
})

test('a file saved with a byte order mark still opens', () => {
  expect(build(`\uFEFF${rawText}`).register).toHaveLength(19)
})

test('missing ids get a name of their own', () => {
  const view = open('missing-ids')
  expect(view.register.map((f) => f.id)).toEqual(
    [1, 2, 3, 4].map((n) => `No ID (record ${n})`),
  )
  // the number 1081 is there, it just isn't text
  expect(view.register[3].problems).toEqual(['The filing ID could not be read.'])
  // 120 / 100 - 1
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 20 })
})

test('copies are counted once', () => {
  const view = open('duplicates')
  expect(view.company).toMatchObject({ totalRecords: 6, uniqueFilings: 3 })
  expect(year(view, '2020-21').revenue!.inr).toBe(10_000_000)
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 50 })
  // 12 / 150
  expect(year(view, '2021-22').marginPct).toMatchObject({ value: 8 })
})

test('impossible dates are never corrected', () => {
  const view = open('invalid-dates')
  const dates = view.register.map((f) => (f.filed.ok ? f.filed.iso : f.filed.reason))
  // 0022 used to come out as 1922
  expect(dates).toEqual(['invalid', 'invalid', 'invalid', 'invalid', 'invalid', 'missing', '2025-10-30'])
  expect(view.company.firstFiled).toBe('2025-10-30')
  // the figures don't depend on the filing date
  expect(view.years.filter((y) => y.revenue)).toHaveLength(7)
})

test('dates that can be read one way are read, the others are not guessed', () => {
  const dates = open('date-formats').register.map((f) => (f.filed.ok ? f.filed.iso : f.filed.reason))
  expect(dates).toEqual([
    ...Array(9).fill('2019-10-29'),
    'ambiguous',
    'ambiguous',
    '2019-05-05',
  ])
})

test('unknown types keep their own name', () => {
  const view = open('unknown-types')
  const labels = view.register.map((f) => f.label)
  expect(labels).toEqual(['Auditor changed', 'Accounts', 'Type not given', 'constructor', 'Accounts'])
})

test('units: capital letters are fine, unknown ones are not converted', () => {
  const view = open('unknown-units')
  expect(view.years.map((y) => y.revenue?.inr ?? null)).toEqual([null, 10_000_000, 12_000_000, null, null])
  // 12,000,000 / 10,000,000 - 1
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 20 })
  expect(filing(view, 'A1').problems.join()).toContain('Unit not recognised')
})

test('missing revenue', () => {
  const view = open('missing-revenue')
  const gap = year(view, '2021-22')
  expect([gap.revenue, gap.marginPct.ok, gap.revenueGrowthPct.ok]).toEqual([null, false, false])
  expect(gap.profit!.inr).toBe(1_200_000)
  // 12 - 10 lakh, which doesn't need the revenue
  expect(gap.profitChangeInr).toMatchObject({ value: 200_000 })
  expect(story(view, '2021-22')).toContain('a profit of ₹12 lakh')
  // FY2022-23 isn't the latest set of accounts, only the latest with revenue
  expect(summary(view)).not.toContain('The latest accounts, for FY2022-23')
  expect(summary(view)).toContain('FY2022-23')
})

test('missing profit', () => {
  const view = open('missing-profit')
  expect(year(view, '2021-22').profit).toBeNull()
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 20 })
  expect(year(view, '2022-23').revenueGrowthPct).toMatchObject({ value: 25 })
  expect(story(view, '2021-22')).toContain('revenue of ₹1.2 crore')
})

test('zero revenue', () => {
  const view = open('zero-revenue')
  expect(view.years.map((y) => y.marginPct.ok)).toEqual([false, false, true, true])
  expect(year(view, '2022-23').revenueGrowthPct).toMatchObject({ ok: false, reason: 'zero-revenue' })
  expect(year(view, '2021-22').profitChangeInr).toMatchObject({ value: 500_000 })
  expect(year(view, '2022-23').marginPct).toMatchObject({ value: 10 })
  expect(story(view, '2021-22')).not.toMatch(/A profit/)
})

test('negative profit and negative revenue', () => {
  const view = open('negative-values')
  expect(year(view, '2020-21').marginPct).toMatchObject({ value: -10 })
  expect(year(view, '2021-22').marginPct.ok).toBe(false)
  // -20 against 100 would say -120%, which means nothing
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ ok: false, reason: 'negative-revenue' })
  // -5 / 80 is exactly -6.25%, and rounds the same way as a profit would
  expect(year(view, '2022-23').marginPct).toMatchObject({ value: -6.3 })
  expect(year(view, '2022-23').revenueGrowthPct.ok).toBe(false)
  // -5 - -30
  expect(year(view, '2022-23').profitChangeInr).toMatchObject({ value: 2_500_000 })
  // 90 / 80 - 1 = 12.5%, 4 / 90 = 4.4%
  expect(year(view, '2023-24').revenueGrowthPct).toMatchObject({ value: 12.5 })
  expect(year(view, '2023-24').marginPct).toMatchObject({ value: 4.4 })
  const note = view.issues.find((i) => i.code === 'negative-revenue')
  expect(note?.filingIds).toEqual(['A2'])
})

test('amounts too large to be exact are shown as filed and not converted', () => {
  const view = open('huge-values')
  expect(view.years.map((y) => y.revenue?.inr ?? null)).toEqual([9_000_000_000_000_000, null, null, null])
  for (const id of ['A2', 'A3', 'A4', 'C1', 'S1']) {
    expect(filing(view, id).problems.join(), id).toContain('too large')
  }
  expect(view.charges).toEqual([])
  const card = view.issues.find((i) => i.filingIds.includes('C1'))!
  expect(card.contains.map((c) => c.value)).toContain('123456789012345678901')
})

test('three versions, two of them revised', () => {
  const view = open('three-versions')
  expect(year(view, '2021-22')).toMatchObject({ state: 'revised', sourceFilingId: 'B3' })
  // 220 / 100 - 1, and 19 / 220
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 120 })
  expect(year(view, '2021-22').marginPct).toMatchObject({ value: 8.6 })
  const texts = view.yearStories[1].sentences.map((s) => s.text)
  expect(new Set(texts).size).toBe(texts.length)
  expect(codes(view).filter((c) => c === 'revised-accounts')).toHaveLength(1)
})

test('three versions with none marked are not called two', () => {
  const view = open('unmarked-versions')
  expect(year(view, '2021-22')).toMatchObject({ state: 'conflict', revenue: null })
  expect(year(view, '2022-23').revenueGrowthPct.ok).toBe(false)
  const text = JSON.stringify([view.yearStories, view.issues, view.register.map((f) => f.problems)])
  expect(text).not.toMatch(/two versions/i)
  expect(text).toMatch(/three versions/i)
})

test('a revised copy filed before the original is not used', () => {
  expect(year(open('early-revision'), '2021-22')).toMatchObject({ state: 'conflict', revenue: null })
})

test('missing years: two in a row and the latest', () => {
  const view = open('missing-years')
  const states = view.years.map((y) => [y.financialYear, y.state])
  expect(states).toEqual([
    ['2016-17', 'reported'],
    ['2017-18', 'reported'],
    ['2018-19', 'missing'],
    ['2019-20', 'missing'],
    ['2020-21', 'reported'],
    ['2021-22', 'reported'],
    ['2022-23', 'missing'], // there is an annual return for this year, but no accounts
  ])
  expect(year(view, '2017-18').revenueGrowthPct).toMatchObject({ value: 50 })
  expect(year(view, '2020-21').revenueGrowthPct).toMatchObject({ ok: false, reason: 'missing-year' })
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 20 })
  expect(year(view, '2021-22').profitChangeInr).toMatchObject({ value: 1_500_000 })
  expect(year(view, '2021-22').marginPct).toMatchObject({ value: 12.5 })
  expect(view.highlights).toMatchObject({ yearsWithAccounts: 4, yearsInRange: 7, latestYear: '2021-22' })
  expect(summary(view)).toContain('FY2018-19, FY2019-20 and FY2022-23')
})

test('numbers stored as text', () => {
  const view = open('text-numbers')
  expect(view.years.map((y) => y.revenue?.inr ?? null)).toEqual([9_640_000, 12_050_000, null, null])
  expect(year(view, '2021-22').profit!.inr).toBe(-600_000)
  // 120.5 / 96.4 - 1
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 25 })
  expect(year(view, '2020-21').profit!.originalText).toBe('4.10')
  expect(view.people.shareholderCounts).toMatchObject([{ count: 3 }])
  expect(codes(view)).toContain('text-numbers')
})

test('the same id on different filings', () => {
  const view = open('same-id')
  expect(view.register.every((f) => f.status === 'needs-review')).toBe(true)
  expect(view.company.uniqueFilings).toBe(6)
  expect(year(view, '2021-22').revenueGrowthPct).toMatchObject({ value: 50 })
  expect(view.people.allotments.map((a) => a.perShareInr)).toEqual([10, 25])
})

test('financial years written in other ways', () => {
  const view = open('year-formats')
  expect(view.years.map((y) => y.financialYear)).toEqual(['2019-20', '2020-21', '2021-22', '2022-23'])
  expect(filing(view, 'A5').financialYear).toBeNull() // FY24 names one year, not two
  expect(filing(view, 'A5').status).toBe('needs-review')
  expect(year(view, '2022-23').revenueGrowthPct).toMatchObject({ value: 8.3 })
})

test('accounts without a clear year are not reported as missing', () => {
  const view = open('only-fy22')
  expect(summary(view)).not.toMatch(/has no accounts/)
  expect(view.years).toEqual([])
})

test('dates in the future are pointed out', () => {
  const view = open('future-dates')
  const notes = view.issues.filter((i) => i.code === 'future-date').flatMap((i) => i.filingIds)
  expect(notes.sort()).toEqual(['A2', 'D1'])
  expect(view.years.map((y) => y.financialYear)).toEqual(['2020-21', '2021-22'])
  expect(filing(view, 'A3').problems.join()).toMatch(/financial year/)
})

test('a filing dated today is not in the future', () => {
  const text = JSON.stringify({ company: 'T', filings: [accounts(2020, 5, 1, { filed: '2024-02-29' })] })
  const view = (today: string) => {
    const result = buildCompanyView(text, today)
    if (!result.ok) throw new Error()
    return codes(result.view)
  }
  expect(view('2024-02-29')).not.toContain('future-date')
  expect(view('2024-02-28')).toContain('future-date')
})

test('one mistyped year does not add centuries of gaps', () => {
  const view = open('mistyped-year')
  expect(view.years.map((y) => y.financialYear)).toEqual(['2019-20', '2020-21'])
  expect(filing(view, 'A1').status).toBe('needs-review')
  expect(filing(view, 'A4').status).toBe('needs-review')
})

test('a long gap is one note and a short list of names', () => {
  const view = buildFrom([accounts(1950, 100), accounts(2020, 200)])
  expect(codes(view).filter((c) => c === 'missing-accounts')).toHaveLength(1)
  expect(summary(view).length).toBeLessThan(600)
})

test('level years are not described as a rise or a fall', () => {
  const view = open('level-years')
  expect(story(view, '2020-21')).toMatch(/^No profit or loss/)
  expect(story(view, '2021-22')).not.toMatch(/\b(fell|rose)\b/)
  expect(story(view, '2023-24')).not.toMatch(/\b(fell|rose)\b/)
  // 0 to 5 lakh of profit on the same revenue
  expect(story(view, '2022-23')).toContain('profit rose by ₹5 lakh')
})

test('html in the file is kept as plain text', () => {
  const view = open('html')
  expect(view.company.name).toBe('<script>window.hacked=1</script> & Sons "Test" Private Limited')
  expect(view.register[0].id).toBe('<b>A1</b>')
})

test('counts must be whole numbers above zero or zero', () => {
  const base = { form: 'Annual return', filed: '2021-12-01', financial_year: '2020-21' }
  const view = buildFrom([{ id: 'A', ...base, shareholders: -5 }, { id: 'B', ...base, shareholders: 2.5 }])
  expect(view.people.shareholderCounts).toEqual([])
  expect(view.register.every((f) => f.status === 'needs-review')).toBe(true)
})

test('thousands of records in one note are listed in short', () => {
  const view = build(LARGE)
  expect(badValues({ ...view, trace: [] })).toEqual([])
  expect(view.company.uniqueFilings).toBe(5000)
  for (const issue of view.issues) {
    expect(issue.contains.length, issue.code).toBeLessThan(15)
    expect(issue.check.length, issue.code).toBeLessThan(500)
  }
})

// fuzzing: 500 damaged copies of the real file

const weird = fc.constantFrom<unknown>(
  undefined, null, '', ' ', 0, -1, 1e-7, 1e21, 9e15, -9e15, 1.5, true, [], {}, ['a', null], '5', '-3.20',
  '31/02/2019', '05/06/2019', '2019-10-29', '0001-01-01', '9999-12-31', '2019-20', '1999-00', '9998-99', 'FY22',
  'lakhs', 'crores', 'Crores', 'bags', 'Accounts', 'Annual return', 'Incorporation', 'Loan repaid', 'Share allotment',
  'Director left', 'Revised', '__proto__', '\ud800', '<b>', '%', '#/?&', 'S1081',
)
const count = JSON.parse(rawText).filings.length
const change = fc.record({
  at: fc.nat(count - 1),
  field: fc.constantFrom(
    'id', 'form', 'filed', 'financial_year', 'unit', 'revenue', 'profit', 'shareholders', 'shares', 'raised_inr',
    'lender', 'amount_inr', 'name', 'directors', 'capital_inr', 'note',
  ),
  value: weird,
  how: fc.constantFrom('set', 'set', 'set', 'remove', 'drop', 'repeat', 'replace'),
})

function damage(changes: { at: number; field: string; value: unknown; how: string }[]): string {
  const file = JSON.parse(rawText)
  for (const { at, field, value, how } of changes) {
    const index = at % Math.max(file.filings.length, 1)
    const target = file.filings[index]
    if (how === 'replace') file.filings[index] = value ?? null
    else if (how === 'repeat') file.filings.push(structuredClone(target ?? null))
    else if (how === 'drop') file.filings.splice(index, 1)
    else if (typeof target !== 'object' || target === null) continue
    else if (how === 'remove') delete target[field]
    else target[field] = value
  }
  return JSON.stringify(file)
}

test('500 damaged copies of the file never crash or show a broken value', async () => {
  // fast-check 5 returns a promise, and without the await a failure goes unnoticed
  await fc.assert(
    fc.property(fc.array(change, { minLength: 1, maxLength: 12 }), (changes) => {
      const view = build(damage(changes))
      expect(badValues(view)).toEqual([])
      expect(view.years.length).toBeLessThan(200)
      expect(view.story.length).toBeGreaterThan(0)
    }),
    { numRuns: 500, seed: 20190630 },
  )
})

test('numbers written in odd ways never crash', async () => {
  const numbers = [...rawText.matchAll(/: (-?\d+(?:\.\d+)?)/g)]
  await fc.assert(
    fc.property(fc.nat(numbers.length - 1), fc.constantFrom('1e400', '-1e400', '-0', '0.0', '1E5', '1e-9', '4.10'), (i, text) => {
      const at = numbers[i].index + 2
      const file = rawText.slice(0, at) + text + rawText.slice(at + numbers[i][1].length)
      expect(badValues(build(file))).toEqual([])
    }),
    { numRuns: 200, seed: 1 },
  )
})

test('the revenue sentence goes up to the latest year', () => {
  expect(summary(open('long-500'))).toContain('from ₹1 crore in FY1992-93 to ₹4.1 crore in FY2023-24')
  // a fall in the last year can't be hidden behind an earlier rise
  const view = buildFrom([accounts(2019, 100), accounts(2020, 300), accounts(2021, 50)])
  expect(summary(view)).toContain('Filed revenue fell from ₹1 crore in FY2019-20 to ₹50 lakh in FY2021-22')
})

test('a year without a profit figure is not counted as a year without a loss', () => {
  expect(summary(open('missing-profit'))).toContain(
    'is for FY2020-21, with no later loss in the years that have a profit figure.',
  )
  expect(summary(open('level-years'))).toContain('is for FY2022-23, with no loss after it.')
  expect(story(open('unmarked-versions'), '2021-22')).toContain('none is clearly the latest')
})
