import { FILE_NAME } from '../copy.ts'
import { CRORE, formatFiled, formatFy, formatInr, formatNumber, LAKH } from '../format/format.ts'
import type {
  Filing,
  FilingKind,
  Money,
  ParsedDate,
  RawFiling,
  RecordText,
  Unit,
} from '../types.ts'
import { asFiled } from './rawText.ts'
import { record, type Trace } from './trace.ts'
import {
  expectedFields,
  findFieldProblems,
  isExact,
  isNumber,
  isText,
  readTextNumbers,
} from './validate.ts'

export const UNIT_SIZE: Record<Unit, number> = { rupees: 1, lakhs: LAKH, crores: CRORE }

const UNIT_NAMES: Record<string, Unit> = {
  rupee: 'rupees',
  rupees: 'rupees',
  lakh: 'lakhs',
  lakhs: 'lakhs',
  lac: 'lakhs',
  lacs: 'lakhs',
  crore: 'crores',
  crores: 'crores',
  cr: 'crores',
  crs: 'crores',
}

// also "Rs. in lakhs", "INR crore" or just "Rs."
export function readUnit(value: unknown): Unit | null {
  if (!isText(value)) return null
  const match = /^(inr|rs\.?|₹)?\s*(?:in\s+)?([a-z]*)\.?$/.exec(value.trim().toLowerCase())
  if (!match) return null
  const [, currency, name] = match
  if (currency && !name) return 'rupees'
  return Object.hasOwn(UNIT_NAMES, name) ? UNIT_NAMES[name] : null
}

// the oldest companies in india date from the 1850s, so an earlier year is a typing mistake
const EARLIEST_YEAR = 1850

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

interface FormInfo {
  kind: FilingKind
  label: string
  mcaForm: string | null
}

// the file uses plain names. the mca form names are our own mapping,
// which is why they are shown as "usually ..."
const FORMS: Record<string, FormInfo> = {
  accounts: { kind: 'accounts', label: 'Accounts', mcaForm: 'usually AOC-4' },
  'annual return': {
    kind: 'annual-return',
    label: 'Annual return',
    mcaForm: 'usually MGT-7 or MGT-7A',
  },
  incorporation: { kind: 'incorporation', label: 'Incorporation', mcaForm: null },
  'share allotment': {
    kind: 'share-allotment',
    label: 'Share allotment',
    mcaForm: 'usually PAS-3',
  },
  'loan registered': {
    kind: 'charge-registered',
    label: 'Charge registered',
    mcaForm: 'usually CHG-1',
  },
  'loan repaid': { kind: 'charge-satisfied', label: 'Charge satisfied', mcaForm: 'usually CHG-4' },
  'director left': { kind: 'director-left', label: 'Director left', mcaForm: 'usually DIR-12' },
  'director joined': {
    kind: 'director-joined',
    label: 'Director joined',
    mcaForm: 'usually DIR-12',
  },
}

function toIso(year: number, month: number, day: number): string | null {
  if (year < EARLIEST_YEAR) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  // 31/02 would roll over to march, so check it is still the same day
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date.toISOString().slice(0, 10)
}

export function parseDate(value: unknown): ParsedDate {
  if (!isText(value)) return { ok: false, reason: 'missing' }
  const text = value.trim()
  const read = (year: string, month: number, day: string): ParsedDate => {
    const iso = toIso(Number(year), month, Number(day))
    return iso ? { ok: true, iso } : { ok: false, reason: 'invalid' }
  }

  // 2019-10-29 or 2019/10/29
  const yearFirst = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(text)
  if (yearFirst) return read(yearFirst[1], Number(yearFirst[3]), yearFirst[4])

  // 29/10/2019, 29-10-2019 or 29.10.2019
  const yearLast = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4})$/.exec(text)
  if (yearLast) {
    const [, first, , second, year] = yearLast
    const [a, b] = [Number(first), Number(second)]
    // 05/06/2019 could be 5 june or 6 may, so we don't pick one
    if (a <= 12 && b <= 12 && a !== b) return { ok: false, reason: 'ambiguous' }
    return a > 12 ? read(year, b, first) : read(year, a, second)
  }

  // 29 Oct 2019, or Oct 29, 2019
  const dayMonth = /^(\d{1,2})[ -]([a-z]{3,})[ -](\d{4})$/i.exec(text)
  if (dayMonth) return read(dayMonth[3], monthNumber(dayMonth[2]), dayMonth[1])
  const monthDay = /^([a-z]{3,}) (\d{1,2}),? (\d{4})$/i.exec(text)
  if (monthDay) return read(monthDay[3], monthNumber(monthDay[1]), monthDay[2])

  return { ok: false, reason: 'invalid' }
}

// 0 when it isn't a month, which no date can have
function monthNumber(name: string): number {
  return MONTHS.findIndex((month) => month.startsWith(name.toLowerCase())) + 1
}

// 2021-22, 2021-2022, 2021/22 or FY2021-22. "FY22" gives one year where two are needed,
// and people use it for either, so it is not guessed
export function parseFinancialYear(value: unknown): string | null {
  if (!isText(value)) return null
  const match = /^(?:FY ?)?(\d{4})[-/\u2013](\d{2}|\d{4})$/i.exec(value.trim())
  if (!match) return null
  const start = Number(match[1])
  const end = match[2].length === 4 ? start + 1 : (start + 1) % 100
  if (start < EARLIEST_YEAR || Number(match[2]) !== end) return null
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`
}

// "Not revised" is the opposite of a revision, but it has the same word in it
function saysRevised(note: unknown): boolean {
  return isText(note) && /\brevis/i.test(note) && !/\b(not|no|non|never)\b[^.;]*\brevis/i.test(note)
}

export function toMoney(value: unknown, unit: unknown, filedText?: string | null): Money | null {
  const knownUnit = readUnit(unit)
  if (!isNumber(value) || !knownUnit) return null
  // 1124.6 * 100000 gives 112459999.99999999, so this has to be rounded
  const inr = Math.round(value * UNIT_SIZE[knownUnit])
  if (!isExact(inr)) return null
  return { inr, originalText: filedText ?? String(value), unit: knownUnit }
}

export function normalizeFiling(
  rawFiling: RawFiling,
  index: number,
  source: RecordText,
  today: string,
  trace: Trace,
): Filing {
  const formName = isText(rawFiling.form) ? rawFiling.form.trim() : ''
  const key = formName.toLowerCase()
  const form: FormInfo = Object.hasOwn(FORMS, key)
    ? FORMS[key]
    : { kind: 'unknown', label: formName || 'Type not given', mcaForm: null }

  const [raw, textNumbers] = readTextNumbers(rawFiling, form.kind)
  const filed = parseDate(raw.filed)
  let financialYear = parseFinancialYear(raw.financial_year)
  const problems = findFieldProblems(raw, form.kind)

  if (!filed.ok) {
    if (filed.reason === 'missing') problems.push('The filing date is missing.')
    if (filed.reason === 'invalid') problems.push('The filing date is not a date we can read.')
    if (filed.reason === 'ambiguous') {
      problems.push('The day and month in the filing date could be read either way.')
    }
  }
  if (isText(raw.financial_year) && !financialYear) {
    problems.push('The financial year could not be read.')
  }
  if (financialYear && `${financialYear.slice(0, 4)}-04-01` > today) {
    problems.push('The financial year has not started yet, so these details are not used.')
    financialYear = null
  }
  const isAccounts = form.kind === 'accounts'
  if (isAccounts && isText(raw.unit) && !readUnit(raw.unit)) {
    problems.push('Unit not recognised. Shown as filed and not converted.')
  }

  const filing: Filing = {
    recordKey: String(index),
    // half of an emoji can't go in a link, so it is replaced
    id: isText(raw.id) ? raw.id.trim().toWellFormed() : `No ID (record ${index + 1})`,
    kind: form.kind,
    label: form.label,
    mcaForm: form.mcaForm,
    filedRaw: isText(raw.filed) ? raw.filed : '',
    filed,
    financialYear,
    revenue: null,
    profit: null,
    markedRevised: saysRevised(raw.note),
    textNumbers,
    problems,
    status: problems.length > 0 ? 'needs-review' : 'counted',
    flagged: false,
    duplicateOf: null,
    supersededBy: null,
    raw,
    source,
  }
  if (isAccounts) {
    filing.revenue = toMoney(raw.revenue, raw.unit, asFiled(filing, 'revenue'))
    filing.profit = toMoney(raw.profit, raw.unit, asFiled(filing, 'profit'))
    for (const field of ['revenue', 'profit'] as const) {
      if (filing[field] || !isNumber(raw[field]) || !readUnit(raw.unit)) continue
      problems.push(`The ${field} is too large to convert exactly. Shown as filed.`)
      filing.status = 'needs-review'
    }
  }
  traceRecord(filing, trace)
  return filing
}

function traceRecord(filing: Filing, trace: Trace): void {
  const { source, problems, filed, filedRaw, financialYear, kind } = filing
  const filings = [filing]
  const isAccounts = kind === 'accounts'
  const names = source.fields.map((f) => f.name)
  const expected = ['id', 'form', 'filed', ...expectedFields(kind)]

  record(trace, {
    stage: 'original',
    what: 'Record in the file',
    input: `${FILE_NAME}, lines ${source.firstLine} to ${source.lastLine}`,
    output: `${names.length} fields read`,
    detail: names.length > 0 ? `Fields: ${names.join(', ')}.` : null,
    main: true,
    filings,
  })
  record(trace, {
    stage: 'validation',
    what: 'Expected fields',
    input: `${expected.length} expected fields`,
    output: problems.length === 0 ? 'All present and readable' : problems.join(' '),
    detail: `We check that these are there and can be read: ${expected.join(', ')}. Nothing is filled in.`,
    main: true,
    tone: problems.length === 0 ? 'plain' : 'check',
    filings,
  })

  const mcaForm = filing.mcaForm ? `${filing.label} (${filing.mcaForm})` : filing.label
  record(trace, {
    stage: 'normalization',
    what: 'Filing type',
    input: asFiled(filing, 'form') || 'Not given',
    output: mcaForm,
    main: !isAccounts,
    filings,
  })
  const dateChanged = filed.ok && filed.iso !== filedRaw
  record(trace, {
    stage: 'normalization',
    what: 'Filed date',
    input: filedRaw || 'Not given',
    output: formatFiled(filed, filedRaw),
    detail: dateChanged ? 'This date can only be read one way.' : null,
    main: !isAccounts || !filed.ok || dateChanged,
    tone: filed.ok ? 'plain' : 'check',
    filings,
  })
  const yearText = asFiled(filing, 'financial_year')
  if (yearText) {
    record(trace, {
      stage: 'normalization',
      what: 'Financial year',
      input: yearText,
      output: financialYear ? formatFy(financialYear) : 'Not used',
      tone: financialYear ? 'plain' : 'check',
      filings,
    })
  }
  if (!isAccounts) return
  for (const field of ['revenue', 'profit'] as const) {
    const money = filing[field]
    const unit = asFiled(filing, 'unit') || '(no unit)'
    record(trace, {
      stage: 'normalization',
      what: field === 'revenue' ? 'Revenue' : 'Profit',
      input: `${asFiled(filing, field) || 'Not given'} ${unit}`,
      output: money ? formatInr(money.inr) : 'Not converted',
      detail: money
        ? `${money.originalText} × ${formatNumber(UNIT_SIZE[money.unit])} = ${formatInr(money.inr)}`
        : null,
      main: true,
      tone: money ? 'plain' : 'check',
      filings,
    })
  }
}
