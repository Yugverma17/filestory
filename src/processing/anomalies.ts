import { ISSUE_CATEGORY, NOTES, SEVERITY_LABEL, type NoteText } from '../copy.ts'
import {
  consecutiveRuns,
  formatFy,
  formatInr,
  formatNumber,
  listYears,
  shortList,
} from '../format/format.ts'
import type {
  Charge,
  FiledValue,
  Filing,
  Issue,
  Money,
  Revision,
  Severity,
  ShareholderCount,
  Unit,
} from '../types.ts'
import { asFiled } from './rawText.ts'
import { contentOf } from './resolve.ts'
import { daysBetween, startYear, type YearBase } from './metrics.ts'
import { UNIT_SIZE } from './normalize.ts'
import { record, type Trace } from './trace.ts'
import { isNumber } from './validate.ts'

const LARGE_CHANGE = 10
const LATE_DAYS = 60
const MAX_ROWS = 8
const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'info']

function revenueOf(year: YearBase | undefined): number | null {
  const value = year?.source?.revenue?.inr
  return value !== undefined && value > 0 ? value : null
}

// a year is flagged only if it is 10x away from both neighbours, in the same direction.
// checking the direction stops steady growth like 1, 10, 100 from being flagged
export function findFlaggedYears(years: YearBase[], trace: Trace = []): Set<string> {
  const flagged = new Set<string>()
  years.forEach((year, index) => {
    const value = revenueOf(year)
    const before = revenueOf(years[index - 1])
    const after = revenueOf(years[index + 1])
    if (value === null || before === null || after === null) {
      traceCheck(year, value, 'Not checked. It needs revenue on both sides', false)
      return
    }
    const muchLower = value * LARGE_CHANGE <= before && value * LARGE_CHANGE <= after
    const muchHigher = value >= before * LARGE_CHANGE && value >= after * LARGE_CHANGE
    const isFlagged = muchLower || muchHigher
    if (isFlagged) flagged.add(year.financialYear)
    const result = `At least ten times ${muchLower ? 'lower' : 'higher'} than both, so it is flagged`
    traceCheck(year, value, isFlagged ? result : 'Not ten times away from both, so not flagged', isFlagged, [
      before,
      after,
    ])
  })
  return flagged

  function traceCheck(
    year: YearBase,
    value: number | null,
    output: string,
    main: boolean,
    around: number[] = [],
  ) {
    if (value === null) return
    const beside = around.length > 0 ? ` beside ${around.map((v) => formatInr(v)).join(' and ')}` : ''
    record(trace, {
      stage: 'anomaly',
      what: 'Compared with the years on each side',
      input: formatInr(value) + beside,
      output,
      detail: 'Our screening rule flags a year only when it is ten times away from both neighbours.',
      main,
      tone: main ? 'check' : 'plain',
      filings: year.source ? [year.source] : [],
      years: [year.financialYear],
    })
  }
}

interface LargeChange {
  from: YearBase
  to: YearBase
  oneSided: boolean
}

// the same size of change where no single year can be picked out: at the edge of the data,
// where only one side can be checked, or around two unusual years in a row
function findLargeChanges(years: YearBase[], flagged: Set<string>): LargeChange[] {
  const changes: LargeChange[] = []
  for (let i = 1; i < years.length; i++) {
    const [from, to] = [years[i - 1], years[i]]
    const before = revenueOf(from)
    const after = revenueOf(to)
    if (before === null || after === null) continue
    if (flagged.has(from.financialYear) || flagged.has(to.financialYear)) continue
    const ratio = Math.max(before / after, after / before)
    const oneSided = revenueOf(years[i - 2]) === null || revenueOf(years[i + 1]) === null
    if (ratio >= LARGE_CHANGE) changes.push({ from, to, oneSided })
  }
  return changes
}

// would the same number, in another unit, land between the years on each side?
// this is only ever offered as a possibility. the filed figure is never changed
function unitThatFits(money: Money, before: number, after: number): { unit: Unit; inr: number } | null {
  for (const unit of ['rupees', 'lakhs', 'crores'] as const) {
    if (unit === money.unit) continue
    const inr = Math.round((money.inr / UNIT_SIZE[money.unit]) * UNIT_SIZE[unit])
    if (inr >= Math.min(before, after) && inr <= Math.max(before, after)) return { unit, inr }
  }
  return null
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export interface IssueInput {
  filings: Filing[]
  years: YearBase[]
  flagged: Set<string>
  revisions: Revision[]
  charges: Charge[]
  shareholderCounts: ShareholderCount[]
  today: string
}

// codes that are about one year of accounts, so their audit trail is that year
const YEAR_CODES = ['flagged-year', 'missing-accounts', 'revised-accounts', 'version-conflict']

function row(label: string, value: string, filing?: Filing, highlight = false): FiledValue {
  return { label, value, filingId: filing?.id ?? null, highlight }
}

// a field as it is typed in the file, with the unit where there is one
function filed(filing: Filing, field: string): string {
  const text = asFiled(filing, field) || 'Not given'
  const unit = field === 'revenue' || field === 'profit' ? asFiled(filing, 'unit') : null
  return unit ? `${text} ${unit}` : text
}

const named = (filing: Filing, field: string, highlight = false) =>
  row(
    `${filing.financialYear ? formatFy(filing.financialYear) : filing.label} ${field}`,
    filed(filing, field),
    filing,
    highlight,
  )

// a note can be about thousands of records, so only the first few are listed
function firstRows(rows: FiledValue[]): FiledValue[] {
  if (rows.length <= MAX_ROWS) return rows
  const left = formatNumber(rows.length - MAX_ROWS)
  return [...rows.slice(0, MAX_ROWS), row(`${left} more`, 'In the filing register')]
}

interface NewIssue {
  code: string
  severity: Severity
  text: NoteText
  contains: FiledValue[]
  filings?: Filing[]
  years?: string[]
  about?: string // the one year it is about, when more than one is listed
  traced?: Filing[] // the records it belongs to, when that isn't all of the filings
  trailYears?: string[] // every year whose trail it belongs to
}

export function findIssues(input: IssueInput, trace: Trace): Issue[] {
  const { filings, years, flagged, revisions, charges, shareholderCounts, today } = input
  const issues: Issue[] = []
  const counts = new Map<string, number>()
  const unique = filings.filter((f) => f.status !== 'duplicate')

  function add(issue: NewIssue) {
    const { code, severity, text, contains, filings: cited = [], years: about = [] } = issue
    const number = counts.get(code) ?? 0
    counts.set(code, number + 1)
    const span = about.length > 3 ? [about[0], about[about.length - 1]] : about
    const id = [code, ...span, number].join('-')
    const filingIds = [...new Set(cited.map((f) => f.id))]
    const trailYear = YEAR_CODES.includes(code) ? (issue.about ?? about[0]) : null
    const category = ISSUE_CATEGORY[code]
    issues.push({ id, code, severity, category, contains: firstRows(contains), ...text, filingIds, financialYears: about, trailYear })

    const needsLook = severity === 'critical' || severity === 'high'
    const isUnclear = code === 'missing-accounts' || code === 'charge-order'
    record(trace, {
      stage: 'anomaly',
      what: category,
      input: (issue.traced ?? cited).length > 0
        ? shortList([...new Set((issue.traced ?? cited).map((f) => f.id))])
        : listYears(about),
      output: `${SEVERITY_LABEL[severity]}: ${text.title}`,
      detail: text.finding,
      main: needsLook,
      tone: isUnclear ? 'unclear' : needsLook ? 'check' : 'plain',
      filings: issue.traced ?? cited,
      years: issue.trailYears ?? (trailYear ? [trailYear] : []),
    })
  }

  years.forEach((year, i) => {
    if (!flagged.has(year.financialYear)) return
    const around = [years[i - 1], year, years[i + 1]]
    const names = around.map((y) => y.financialYear)
    const values = around.map((y) => revenueOf(y)!)
    const sources = around.map((y) => y.source!)
    add({
      code: 'flagged-year',
      severity: 'critical',
      text: NOTES.flaggedYear(
        names,
        values,
        filed(sources[1], 'unit'),
        unitThatFits(sources[1].revenue!, values[0], values[2]),
      ),
      contains: sources.map((f) => named(f, 'revenue', f === sources[1])),
      // the flagged filing goes first because it is the one to open
      filings: [sources[1], sources[0], sources[2]],
      years: names,
      about: year.financialYear,
      traced: [sources[1]],
    })
  })

  for (const charge of charges) {
    const { registrationFiled: registered, satisfactionFiled: satisfied } = charge
    if (!registered?.ok || !satisfied?.ok || satisfied.iso >= registered.iso) continue
    const pair = unique.filter((f) => charge.filingIds.includes(f.id))
    add({
      code: 'charge-order',
      severity: 'high',
      text: NOTES.chargeOrder(satisfied.iso, registered.iso, charge.filingIds),
      contains: pair.flatMap((f) => [
        row(`${filed(f, 'form')}, filed`, filed(f, 'filed'), f),
        row(`${filed(f, 'form')}, amount in rupees`, filed(f, 'amount_inr'), f),
      ]),
      filings: pair,
    })
  }

  const missing = years.filter((y) => y.state === 'missing').map((y) => y.financialYear)
  for (const run of consecutiveRuns(missing)) {
    const at = years.findIndex((y) => y.financialYear === run[0])
    const [before, after] = [years[at - 1], years[at + run.length]]
    const latest = (y: YearBase | undefined) =>
      y?.versions.length ? [named(y.versions.at(-1)!, 'revenue')] : []
    add({
      code: 'missing-accounts',
      severity: 'high',
      text: NOTES.missingYears(run, after?.financialYear ?? null),
      contains: [
        ...latest(before),
        ...run.slice(0, 3).map((y) => row(`${formatFy(y)} accounts`, 'No record', undefined, true)),
        ...(run.length > 3 ? [row(`${run.length - 3} more years`, 'No record', undefined, true)] : []),
        ...latest(after),
      ],
      years: run,
      trailYears: run,
    })
  }

  for (const { financialYear, versions } of years.filter((y) => y.state === 'conflict')) {
    add({
      code: 'version-conflict',
      severity: 'high',
      text: NOTES.versionConflict(financialYear, versions.map((v) => v.id)),
      contains: versions.map((v) => named(v, 'revenue')),
      filings: versions,
      years: [financialYear],
    })
  }

  // with three or more versions, the note compares the last two
  for (const all of Map.groupBy(revisions, (r) => r.financialYear).values()) {
    const { financialYear, original, revised, revenueDiffInr, profitDiffInr } = all[all.length - 1]
    const versions = [...all.map((r) => r.original), revised]
    const nameOf = (f: Filing) => {
      if (f === revised) return 'Revised'
      return f.markedRevised ? 'Earlier revised' : 'Original'
    }
    add({
      code: 'revised-accounts',
      severity: 'high',
      text: NOTES.revised(
        financialYear,
        revenueDiffInr,
        profitDiffInr,
        original.id,
        revised.id,
        versions.length,
      ),
      contains: ['revenue', 'profit'].flatMap((field) =>
        versions.map((f) => row(`${nameOf(f)} ${field}`, filed(f, field), f, f === revised)),
      ),
      filings: versions,
      years: [financialYear],
    })
  }

  for (const { source } of years) {
    if (!source?.revenue || source.revenue.inr >= 0) continue
    add({
      code: 'negative-revenue',
      severity: 'high',
      text: NOTES.negativeRevenue(source.id, source.financialYear!, source.revenue.inr),
      contains: [named(source, 'revenue', true), named(source, 'profit')],
      filings: [source],
      years: [source.financialYear!],
    })
  }

  // a large loss is left out, because it can be ordinary in a small company's early years
  for (const { source } of years) {
    if (!source?.revenue || !source.profit || source.revenue.inr <= 0) continue
    if (source.profit.inr <= source.revenue.inr) continue
    add({
      code: 'profit-above-revenue',
      severity: 'high',
      text: NOTES.profitAboveRevenue(source.id, source.financialYear!, source.revenue.inr, source.profit.inr),
      contains: [named(source, 'revenue'), named(source, 'profit', true)],
      filings: [source],
      years: [source.financialYear!],
    })
  }

  const inFuture = unique.filter((f) => f.filed.ok && f.filed.iso > today)
  if (inFuture.length > 0) {
    add({
      code: 'future-date',
      severity: 'high',
      text: NOTES.futureDate(inFuture.map((f) => f.id)),
      contains: inFuture.map((f) => row(`${f.label}, filed`, filed(f, 'filed'), f, true)),
      filings: inFuture,
    })
  }

  const accounts = unique.filter((f) => f.kind === 'accounts')
  const unitCounts = Map.groupBy(
    accounts.filter((f) => f.revenue),
    (f) => f.revenue!.unit,
  )
  if (unitCounts.size > 1) {
    const mostUsed = [...unitCounts].sort((a, b) => b[1].length - a[1].length)[0]
    const units = ['rupees', 'lakhs', 'crores'].filter((u) => unitCounts.has(u as never))
    const others = accounts.filter((f) => f.revenue && f.revenue.unit !== mostUsed[0])
    const count = mostUsed[1].length
    add({
      code: 'mixed-units',
      severity: 'high',
      text: NOTES.mixedUnits(units, others.flatMap((f) => f.financialYear ?? [])),
      contains: [
        ...others.map((f) => named(f, 'revenue')),
        row(`${count} other ${count === 1 ? 'set' : 'sets'} of accounts`, `in ${mostUsed[0]}`),
      ],
      filings: others,
    })
  }

  for (const filing of unique.filter((f) => f.problems.length > 0)) {
    // a year with two versions already has its own note
    if (years.some((y) => y.state === 'conflict' && y.versions.includes(filing))) continue
    const fields = filing.source.fields.map((f) => row(f.name, filed(filing, f.name), filing))
    add({
      code: 'needs-review',
      severity: 'high',
      text: NOTES.needsReview(filing.id, filing.label, filing.problems),
      contains: fields.length > 0 ? fields : [row('Record', 'Empty', filing)],
      filings: [filing],
    })
  }

  for (const { from, to, oneSided } of findLargeChanges(years, flagged)) {
    add({
      code: 'large-change',
      severity: 'high',
      text: NOTES.largeChange(
        [from.financialYear, to.financialYear],
        [revenueOf(from)!, revenueOf(to)!],
        oneSided,
      ),
      contains: [from, to].map((y) => named(y.source!, 'revenue')),
      filings: [from.source!, to.source!],
      years: [from.financialYear, to.financialYear],
    })
  }

  const copiesOf = Map.groupBy(filings, (f) => f.duplicateOf ?? f.recordKey)
  for (const filing of unique) {
    const copies = copiesOf.get(filing.recordKey) ?? []
    if (copies.length < 2) continue
    const sameDateText = copies.every((copy) => copy.filedRaw === filing.filedRaw)
    add({
      code: 'duplicate',
      severity: 'medium',
      text: NOTES.duplicate(filing.id, copies.length, sameDateText),
      contains: copies.map((copy, i) =>
        row(`Copy ${i + 1}, line ${copy.source.firstLine}, filed`, filed(copy, 'filed'), copy),
      ),
      filings: [filing],
      traced: copies,
    })
  }

  for (const matches of Map.groupBy(unique, contentOf).values()) {
    if (matches.length < 2) continue
    const ids = matches.map((f) => f.id)
    if (new Set(ids).size === 1) continue
    add({
      code: 'possible-duplicate',
      severity: 'medium',
      text: NOTES.possibleDuplicate(ids, matches.some((f) => !f.source.fields.length || f.id.startsWith('No ID ('))),
      contains: matches.map((f) => row(`${f.label}, filed`, filed(f, 'filed'), f)),
      filings: matches,
    })
  }

  addReturnNotes()

  const otherStyles = filings.filter((f) => f.filed.ok && f.filed.iso !== f.filedRaw.trim())
  if (otherStyles.length > 0) {
    const [first] = otherStyles
    const one = otherStyles.length === 1 && first.filed.ok ? first.filed.iso : null
    add({
      code: 'date-format',
      severity: 'medium',
      text: one
        ? NOTES.dateFormat(first.id, first.filedRaw, one)
        : NOTES.dateFormats(otherStyles.map((f) => f.id)),
      contains: otherStyles.map((f) => row('Filed', filed(f, 'filed'), f)),
      filings: otherStyles,
    })
  }

  const asText = unique.filter((f) => f.textNumbers.length > 0)
  if (asText.length > 0) {
    add({
      code: 'text-numbers',
      severity: 'medium',
      text: NOTES.textNumbers(asText.map((f) => f.id)),
      // the quotes are the point here, so they stay on
      contains: asText.flatMap((f) =>
        f.source.fields
          .filter((field) => f.textNumbers.includes(field.name))
          .map((field) => row(`${f.label}, ${field.name.replaceAll('_', ' ')}`, field.text, f)),
      ),
      filings: asText,
    })
  }

  addContextNotes()

  return issues.sort(
    (a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity),
  )

  function addReturnNotes() {
    if (years.length === 0) return
    const byKey = new Map(unique.map((f) => [f.recordKey, f]))
    const returns = shareholderCounts.map((s) => byKey.get(s.recordKey)!)
    const found = shareholderCounts.map((s) => s.financialYear)
    const inFile =
      returns.length > 0
        ? returns.map((f) => named(f, 'shareholders'))
        : [row('Annual returns', 'No record')]
    const lastYear = years[years.length - 1].financialYear
    const missing = years
      .map((y) => y.financialYear)
      .filter((year) => !found.includes(year) && year !== lastYear)
    if (missing.length > 0) {
      const lastTwo = shareholderCounts.slice(-2).map((s) => s.count)
      const changed = lastTwo.length === 2 && lastTwo[0] !== lastTwo[1]
      add({
        code: 'missing-returns',
        severity: 'medium',
        text: NOTES.missingReturns(missing, found, changed ? [lastTwo[0], lastTwo[1]] : null),
        contains: inFile,
        filings: returns,
        years: missing,
      })
    }
    if (!found.includes(lastYear)) {
      add({
        code: 'last-return',
        severity: 'info',
        text: NOTES.lastReturn(lastYear),
        contains: [inFile[inFile.length - 1], row(`${formatFy(lastYear)} annual return`, 'No record')],
        years: [lastYear],
      })
    }
  }

  function addContextNotes() {
    const jumpsBack = unique.flatMap((filing, i) => {
      const before = unique[i - 1]
      const isBack = before?.filed.ok && filing.filed.ok && filing.filed.iso < before.filed.iso
      return isBack ? [{ filing, before }] : []
    })
    if (jumpsBack.length > 0) {
      const moved = jumpsBack.map((j) => j.filing)
      add({
        code: 'out-of-order',
        severity: 'info',
        text: NOTES.outOfOrder(moved.map((f) => f.id)),
        contains: jumpsBack.flatMap(({ filing, before }) => [
          row(`Line ${before.source.firstLine}, filed`, filed(before, 'filed'), before),
          row(`Line ${filing.source.firstLine}, filed`, filed(filing, 'filed'), filing, true),
        ]),
        filings: moved,
      })
    }

    for (const filing of accounts) {
      if (filing.revenue?.unit !== 'crores') continue
      const decimals = /\.(\d+)/.exec(filing.revenue.originalText)?.[1].length ?? 0
      const step = 10 ** (7 - decimals)
      if (step < 100_000) continue
      add({
        code: 'rounding',
        severity: 'info',
        text: NOTES.rounding(filing.financialYear, step),
        contains: [named(filing, 'revenue'), named(filing, 'profit')],
        filings: [filing],
      })
    }

    const shortDays = shortFirstYearDays(unique, years)
    if (shortDays !== null) {
      const incorporation = unique.find((f) => f.kind === 'incorporation')!
      const next = years[1]?.source ? years[1].financialYear : null
      const first = years[0]
      add({
        code: 'short-first-year',
        severity: 'info',
        text: NOTES.shortFirstYear(first.financialYear, shortDays, next),
        contains: [
          row('Incorporation, filed', filed(incorporation, 'filed'), incorporation),
          ...first.versions.slice(-1).map((f) => row('First accounts, year', filed(f, 'financial_year'), f)),
        ],
        filings: [incorporation, ...(first.source ? [first.source] : [])],
        years: [first.financialYear],
      })
    }

    // revised copies are left out, they are always later than the first filing
    const waits = accounts
      .filter((f) => f.financialYear && f.filed.ok && !f.markedRevised)
      .map((filing) => {
        const yearEnd = `${startYear(filing.financialYear!) + 1}-03-31`
        const filedOn = filing.filed.ok ? filing.filed.iso : yearEnd
        return { filing, days: daysBetween(yearEnd, filedOn) }
      })
    if (waits.length >= 4) {
      const usual = median(waits.map((w) => w.days))
      for (const { filing, days } of waits) {
        if (days - usual <= LATE_DAYS) continue
        add({
          code: 'later-than-usual',
          severity: 'info',
          text: NOTES.laterThanUsual(filing.financialYear!, days, usual),
          contains: [named(filing, 'filed')],
          filings: [filing],
          years: [filing.financialYear!],
        })
      }
    }

    for (const filing of unique) {
      if (filing.kind === 'incorporation' && isNumber(filing.raw.capital_inr)) {
        add({
          code: 'capital-type',
          severity: 'info',
          text: NOTES.capitalType(filing.id, filing.raw.capital_inr),
          contains: [row('Capital, in rupees', filed(filing, 'capital_inr'), filing)],
          filings: [filing],
        })
      }
    }
    const unknown = unique.filter((f) => f.kind === 'unknown')
    for (const [label, group] of Map.groupBy(unknown, (f) => f.label)) {
      add({
        code: 'unknown-type',
        severity: 'info',
        text: NOTES.unknownType(group.map((f) => f.id), label),
        contains: group.map((f) => row('Form', filed(f, 'form'), f)),
        filings: group,
      })
    }
  }
}

// how many days the first year could have had, if the company started partway through it
export function shortFirstYearDays(filings: Filing[], years: YearBase[]): number | null {
  const incorporation = filings.find((f) => f.kind === 'incorporation')
  if (!incorporation?.filed.ok || years.length === 0) return null
  const start = startYear(years[0].financialYear)
  const filed = incorporation.filed.iso
  if (filed <= `${start}-04-01` || filed > `${start + 1}-03-31`) return null
  return daysBetween(filed, `${start + 1}-03-31`) + 1
}
