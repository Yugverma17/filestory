import { expect, test } from 'vitest'
import { axisTicks, pickAxisUnit, toChartPoints } from '../src/charts/chartData.ts'
import { buildCompanyView } from '../src/processing/index.ts'
import { parseDate, parseFinancialYear, toMoney } from '../src/processing/normalize.ts'
import { accounts, build, buildFrom, rawText } from './helpers.ts'

test('bad files give a message, not a crash', () => {
  for (const text of ['', '{', '[]', 'null', '{}', '{"company":"A"}', '{"company":"A","filings":{}}']) {
    const result = buildCompanyView(text)
    expect(result.ok, text).toBe(false)
  }
})

test('an empty list of filings is valid', () => {
  const view = buildFrom([])
  expect(view.years).toEqual([])
  expect(view.highlights.latestYear).toBeNull()
  expect(view.story[0].text).toContain('no accounts')
})

test('dates', () => {
  expect(parseDate('2019-10-29')).toEqual({ ok: true, iso: '2019-10-29' })
  expect(parseDate('29/10/2019')).toEqual({ ok: true, iso: '2019-10-29' })
  expect(parseDate('05/05/2019')).toEqual({ ok: true, iso: '2019-05-05' })
  expect(parseDate('05/06/2019')).toEqual({ ok: false, reason: 'ambiguous' })
  expect(parseDate('31/02/2019')).toEqual({ ok: false, reason: 'invalid' })
  expect(parseDate('2019-02-30')).toEqual({ ok: false, reason: 'invalid' })
  expect(parseDate('soon')).toEqual({ ok: false, reason: 'invalid' })
  expect(parseDate(undefined)).toEqual({ ok: false, reason: 'missing' })
})

test('financial years', () => {
  expect(parseFinancialYear('1999-00')).toBe('1999-00')
  expect(parseFinancialYear('2019-21')).toBeNull()
  expect(parseFinancialYear(null)).toBeNull()
})

test('units convert to whole rupees', () => {
  expect(toMoney(1124.6, 'lakhs')?.inr).toBe(112460000)
  expect(toMoney(4.1, 'lakhs')?.inr).toBe(410000)
  expect(toMoney(6.38, 'crores')?.inr).toBe(63800000)
  expect(toMoney(-22.6, 'lakhs')?.inr).toBe(-2260000)
  expect(toMoney(5, 'millions')).toBeNull()
  expect(toMoney('96.4', 'lakhs')).toBeNull()
})

test('missing fields are reported and never turned into zero', () => {
  const view = buildFrom([accounts(2020, 100, 5, { profit: undefined }), {}, { id: 'X', form: 'Loan registered' }])
  expect(view.years[0].profit).toBeNull()
  expect(view.years[0].marginPct).toMatchObject({ ok: false, reason: 'invalid-value' })
  expect(view.register.every((f) => f.status === 'needs-review')).toBe(true)
  expect(view.charges).toEqual([])
})

test('unknown units are kept but not converted', () => {
  const view = buildFrom([accounts(2020, 100, 5, { unit: 'millions' })])
  expect(view.years[0].revenue).toBeNull()
  expect(view.years[0].marginPct).toMatchObject({ ok: false, reason: 'unknown-unit' })
  expect(view.register[0].raw.revenue).toBe(100)
})

test('zero revenue has no margin', () => {
  const view = buildFrom([accounts(2020, 0, -5), accounts(2021, 10)])
  expect(view.years[0].marginPct).toMatchObject({ ok: false, reason: 'zero-revenue' })
  expect(view.years[1].revenueGrowthPct).toMatchObject({ ok: false, reason: 'zero-revenue' })
})

test('unknown filing types are listed under their own name', () => {
  const view = buildFrom([{ id: 'X', form: 'Auditor changed', filed: '2020-01-01', financial_year: null }])
  expect(view.events[0].title).toBe('Auditor changed')
  expect(view.register[0].status).toBe('counted')
})

test('unclear dates go to the end of the timeline', () => {
  const view = buildFrom([accounts(2020, 100, 5, { filed: '05/06/2021' }), accounts(2021, 100)])
  expect(view.events.at(-1)!.filed.ok).toBe(false)
  expect(view.register[0].status).toBe('needs-review')
})

test('a forty year history works', () => {
  const filings = Array.from({ length: 40 }, (_, i) => accounts(1980 + i, 100 + i))
  const view = buildFrom(filings)
  expect(view.years).toHaveLength(40)
  expect(view.events.filter((e) => e.isKeyMoment).length).toBeLessThanOrEqual(8)
})

test('chart data keeps the gap as null', () => {
  const points = toChartPoints(build(rawText).years)
  const gap = points.find((p) => p.state === 'missing')!
  expect([gap.revenueInr, gap.profitInr]).toEqual([null, null])
  expect(points.filter((p) => p.revenueInr === 0)).toEqual([])
})

test('axis ticks always include zero', () => {
  const profits = toChartPoints(build(rawText).years).map((p) => p.profitInr)
  const ticks = axisTicks(profits, pickAxisUnit(profits))
  expect(ticks).toContain(0)
  expect(ticks[0]).toBeLessThanOrEqual(-2260000)
  expect(ticks.at(-1)).toBeGreaterThanOrEqual(10230000)
})
