import { reasonText } from '../copy.ts'
import { formatCompact, formatFy, formatInr, formatPct } from '../format/format.ts'
import type { Calc, Filing, NoValueReason, Revision, YearResult, YearState } from '../types.ts'
import { readUnit } from './normalize.ts'
import { record, type Trace } from './trace.ts'
import { isText } from './validate.ts'

// the values for one year, before anything is calculated from them
export interface YearBase {
  financialYear: string
  state: YearState
  source: Filing | null
  versions: Filing[]
}

export function roundOne(value: number): number {
  // Math.round alone takes -6.25 to -6.2 but 6.25 to 6.3
  return (Math.sign(value) * Math.round(Math.abs(value) * 10)) / 10 || 0
}

export function startYear(financialYear: string): number {
  return Number(financialYear.slice(0, 4))
}

function yearName(start: number): string {
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`
}

// every year from the first accounts to the last filing for a year, including years with nothing in them
export function collectYears(filings: Filing[], trace: Trace): YearBase[] {
  const accounts = filings.filter(
    (f) => f.kind === 'accounts' && f.financialYear && f.status !== 'duplicate',
  )
  if (accounts.length === 0) return []
  // a year with an annual return but no accounts after it is a gap too
  const starts = accounts.map((f) => startYear(f.financialYear as string))
  const returns = filings
    .filter((f) => f.kind === 'annual-return' && f.financialYear && f.status !== 'duplicate')
    .map((f) => startYear(f.financialYear as string))
  const smallest = (a: number, b: number) => Math.min(a, b)
  const largest = (a: number, b: number) => Math.max(a, b)
  const first = starts.reduce(smallest)
  const last = [...starts, ...returns].reduce(largest)

  const byYear = Map.groupBy(accounts, (f) => f.financialYear)
  const years: YearBase[] = []
  for (let start = first; start <= last; start++) {
    const financialYear = yearName(start)
    const versions = byYear.get(financialYear) ?? []
    const current = versions.filter((f) => f.status !== 'superseded')
    let state: YearState = 'reported'
    if (versions.length === 0) state = 'missing'
    else if (current.length > 1) state = 'conflict'
    else if (versions.length > 1) state = 'revised'
    const source = current.length === 1 ? current[0] : null
    years.push({ financialYear, state, source, versions })
    traceYearRecords(financialYear, versions, accounts.length, trace)
  }
  return years
}

function traceYearRecords(year: string, versions: Filing[], total: number, trace: Trace): void {
  const none = versions.length === 0
  record(trace, {
    stage: 'original',
    what: 'Accounts for this year',
    input: `${total} sets of accounts in the file`,
    output: none ? `None for ${formatFy(year)}` : versions.map((v) => v.id).join(', '),
    detail: none ? 'That doesn\u2019t tell us whether they were filed.' : null,
    main: true,
    tone: none ? 'unclear' : 'plain',
    years: [year],
  })
  if (!none) return
  const input = `No ${formatFy(year)} record`
  const shared = { what: 'Nothing to work on', input, main: true, tone: 'unclear' as const, years: [year] }
  record(trace, { ...shared, stage: 'validation', output: 'Nothing to check' })
  record(trace, { ...shared, stage: 'normalization', output: 'Nothing to convert' })
}

export function percentChange(from: number, to: number): number {
  return (to / from - 1) * 100
}

function idsOf(...years: YearBase[]): string[] {
  return years.flatMap((year) => (year.source ? [year.source.id] : year.versions.map((v) => v.id)))
}

function whyNoValue(year: YearBase, field: 'revenue' | 'profit'): NoValueReason | null {
  if (year.state === 'missing') return 'missing-year'
  if (year.state === 'conflict' || !year.source) return 'version-conflict'
  if (year.source[field]) return null
  const { unit } = year.source.raw
  return isText(unit) && !readUnit(unit) ? 'unknown-unit' : 'invalid-value'
}

export function calculateYears(
  bases: YearBase[],
  flagged: Set<string>,
  firstYearIsShort: boolean,
  trace: Trace,
): YearResult[] {
  return bases.map((year, index) => {
    const previous = index > 0 ? bases[index - 1] : null
    const revenue = year.source?.revenue ?? null
    const profit = year.source?.profit ?? null
    const isFlagged = flagged.has(year.financialYear)
    const pairFlagged = isFlagged || (previous !== null && flagged.has(previous.financialYear))

    const result: YearResult = {
      financialYear: year.financialYear,
      state: year.state,
      flagged: isFlagged,
      sourceFilingId: year.source?.id ?? null,
      versionKeys: year.versions.map((v) => v.recordKey),
      revenue,
      profit,
      marginPct: margin(year, isFlagged),
      revenueGrowthPct: revenueGrowth(year, previous, pairFlagged),
      profitChangeInr: profitChange(year, previous, pairFlagged),
      growthFromShortYear: firstYearIsShort && index === 1,
      issueIds: [],
    }
    traceYearResult(year, previous, result, trace)
    return result
  })
}

function traceYearResult(
  year: YearBase,
  previous: YearBase | null,
  result: YearResult,
  trace: Trace,
): void {
  const { source, versions, financialYear } = year
  const { revenue, profit, flagged } = result
  const shared = {
    stage: 'presentation' as const,
    filings: source ? [source] : [],
    years: [financialYear],
  }
  if (!source) {
    const missing = year.state === 'missing'
    record(trace, {
      ...shared,
      what: 'On the page',
      input: missing ? 'No accounts in this file' : `${versions.length} versions, none chosen`,
      output: missing ? 'Shown as a gap, never as zero' : 'No figure is shown',
      main: true,
      tone: 'unclear',
      filings: versions,
    })
    return
  }

  for (const version of versions) {
    const use = `figures for ${formatFy(financialYear)}`
    const flaggedUse = `${use}, marked as flagged and kept out of the highlights`
    record(trace, {
      stage: 'presentation',
      what: 'Where it is used',
      input: version.id,
      output: version === source ? (flagged ? flaggedUse : use) : 'kept in the register, not used in the figures',
      main: true,
      tone: version === source && flagged ? 'check' : 'plain',
      filings: [version],
    })
  }
  for (const [what, money] of [['Revenue', revenue], ['Profit', profit]] as const) {
    if (!money) continue
    const output = formatCompact(money.inr)
    record(trace, { ...shared, what, input: formatInr(money.inr), output, main: true })
  }
  if (revenue && profit) {
    record(trace, {
      ...shared,
      what: 'Margin',
      input: `${formatInr(profit.inr)} ÷ ${formatInr(revenue.inr)}`,
      output: result.marginPct.ok
        ? formatPct(result.marginPct.value)
        : `Not calculated. ${reasonText(result.marginPct.reason, null)}`,
      detail: 'Profit divided by revenue, rounded to one decimal place.',
      main: true,
    })
  }
  if (!previous) return
  const missingYear = previous.state === 'missing' ? previous.financialYear : null
  const before = previous.source
  const pair = (field: 'revenue' | 'profit') => {
    const [now, then] = [result[field], before?.[field]]
    if (!now || !then) return `${formatFy(previous.financialYear)} to ${formatFy(financialYear)}`
    return `${formatInr(then.inr)} to ${formatInr(now.inr)}`
  }
  const growth = result.revenueGrowthPct
  record(trace, {
    ...shared,
    what: 'Revenue growth',
    input: pair('revenue'),
    output: changeText(growth, missingYear, (v) => formatPct(v, true)),
    detail: 'Worked out only between years that follow each other and both have accounts.',
    main: !growth.ok || growth.usesFlaggedYear,
    tone: growth.ok && !growth.usesFlaggedYear ? 'plain' : 'unclear',
  })
  record(trace, {
    ...shared,
    what: 'Change in profit',
    input: pair('profit'),
    output: changeText(result.profitChangeInr, missingYear, (v) => formatCompact(v, true)),
  })
}

// changes that use a flagged year are worked out but never shown
function changeText(calc: Calc, missingYear: string | null, show: (value: number) => string): string {
  if (!calc.ok) return `Not calculated. ${reasonText(calc.reason, missingYear)}`
  return calc.usesFlaggedYear ? 'Not shown, as it uses a flagged year' : show(calc.value)
}

function margin(year: YearBase, usesFlaggedYear: boolean): Calc {
  const filingIds = idsOf(year)
  const reason = whyNoValue(year, 'revenue') ?? whyNoValue(year, 'profit')
  if (reason) return { ok: false, reason, filingIds }
  const revenue = year.source!.revenue!.inr
  const profit = year.source!.profit!.inr
  if (revenue === 0) return { ok: false, reason: 'zero-revenue', filingIds }
  if (revenue < 0) return { ok: false, reason: 'negative-revenue', filingIds }
  return { ok: true, value: roundOne((profit / revenue) * 100), filingIds, usesFlaggedYear }
}

function revenueGrowth(year: YearBase, previous: YearBase | null, usesFlaggedYear: boolean): Calc {
  if (!previous) return { ok: false, reason: 'first-year', filingIds: idsOf(year) }
  const filingIds = idsOf(previous, year)
  const reason = whyNoValue(year, 'revenue') ?? whyNoValue(previous, 'revenue')
  if (reason) return { ok: false, reason, filingIds }
  const before = previous.source!.revenue!.inr
  const now = year.source!.revenue!.inr
  if (before === 0) return { ok: false, reason: 'zero-revenue', filingIds }
  if (before < 0 || now < 0) return { ok: false, reason: 'negative-revenue', filingIds }
  return { ok: true, value: roundOne(percentChange(before, now)), filingIds, usesFlaggedYear }
}

// in rupees, because a percentage makes no sense once a loss is involved
function profitChange(year: YearBase, previous: YearBase | null, usesFlaggedYear: boolean): Calc {
  if (!previous) return { ok: false, reason: 'first-year', filingIds: idsOf(year) }
  const filingIds = idsOf(previous, year)
  const reason = whyNoValue(year, 'profit') ?? whyNoValue(previous, 'profit')
  if (reason) return { ok: false, reason, filingIds }
  const value = year.source!.profit!.inr - previous.source!.profit!.inr
  return { ok: true, value, filingIds, usesFlaggedYear }
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000)
}

export function compareRevisions(bases: YearBase[]): Revision[] {
  const revisions: Revision[] = []
  for (const year of bases) {
    if (year.state !== 'revised' || !year.source) continue
    const revised = year.source
    const dateOf = (f: Filing) => (f.filed.ok ? f.filed.iso : '')
    // the version just before the revised one comes last
    const earlier = year.versions
      .filter((f) => f !== revised)
      .sort((a, b) => (dateOf(a) < dateOf(b) ? -1 : 1))
    for (const original of earlier) {
      const originalMargin = plainMargin(original)
      const revisedMargin = plainMargin(revised)
      revisions.push({
        financialYear: year.financialYear,
        original,
        revised,
        daysLater:
          original.filed.ok && revised.filed.ok
            ? daysBetween(original.filed.iso, revised.filed.iso)
            : null,
        revenueDiffInr:
          original.revenue && revised.revenue ? revised.revenue.inr - original.revenue.inr : null,
        profitDiffInr:
          original.profit && revised.profit ? revised.profit.inr - original.profit.inr : null,
        originalMarginPct: originalMargin === null ? null : roundOne(originalMargin),
        revisedMarginPct: revisedMargin === null ? null : roundOne(revisedMargin),
        marginDiffPoints:
          originalMargin === null || revisedMargin === null
            ? null
            : roundOne(revisedMargin - originalMargin),
      })
    }
  }
  return revisions
}

function plainMargin(filing: Filing): number | null {
  if (!filing.revenue || !filing.profit || filing.revenue.inr <= 0) return null
  return (filing.profit.inr / filing.revenue.inr) * 100
}
