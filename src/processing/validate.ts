import type { FilingKind, RawFile, RawFiling } from '../types.ts'

export type ParseResult = { ok: true; file: RawFile } | { ok: false; message: string }

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// only checks the overall shape. problems inside one filing
// are reported on that filing and never stop the page
export function parseRawFile(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, message: 'The file is not valid JSON.' }
  }
  if (!isObject(data)) {
    return { ok: false, message: 'The file should contain one company record.' }
  }
  if (typeof data.company !== 'string' || data.company.trim() === '') {
    return { ok: false, message: 'The file has no company name.' }
  }
  if (!Array.isArray(data.filings)) {
    return { ok: false, message: 'The file has no list of filings.' }
  }
  const filings = data.filings.map((item) => (isObject(item) ? item : {}) as RawFiling)
  const note = typeof data.note === 'string' ? data.note : undefined
  return { ok: true, file: { note, company: data.company.trim(), filings } }
}

type FieldType = 'number' | 'count' | 'text' | 'names'

const FIELDS: Record<FilingKind, Record<string, FieldType>> = {
  accounts: { financial_year: 'text', unit: 'text', revenue: 'number', profit: 'number' },
  'annual-return': { financial_year: 'text', shareholders: 'count' },
  incorporation: { directors: 'names' },
  'share-allotment': { shares: 'count', raised_inr: 'number' },
  'charge-registered': { lender: 'text', amount_inr: 'number' },
  'charge-satisfied': { lender: 'text', amount_inr: 'number' },
  'director-left': { name: 'text' },
  'director-joined': { name: 'text' },
  unknown: {},
}

// checked when it is there, but not expected
const OPTIONAL: Record<string, FieldType> = { capital_inr: 'number' }

export function expectedFields(kind: FilingKind): string[] {
  return Object.keys(FIELDS[kind])
}

// past this size javascript can't hold every whole number, so the last digits would be wrong
export function isExact(value: number): boolean {
  return Math.abs(value) <= Number.MAX_SAFE_INTEGER
}

export function isNumber(value: unknown): value is number {
  return typeof value === 'number' && isExact(value)
}

export function isCount(value: unknown): value is number {
  return isNumber(value) && Number.isInteger(value) && value >= 0
}

export function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

export function isNames(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(isText)
}

const CHECK: Record<FieldType, (value: unknown) => boolean> = {
  number: isNumber,
  count: isCount,
  text: isText,
  names: isNames,
}

// "96.4" in quotes is still plainly 96.4. anything less plain, like "1,250.5", is left alone
export function readTextNumbers(raw: RawFiling, kind: FilingKind): [RawFiling, string[]] {
  const fields = Object.entries({ ...FIELDS[kind], ...OPTIONAL })
    .filter(([, type]) => type === 'number' || type === 'count')
    .map(([field]) => field)
    .filter((field) => {
      const value = raw[field]
      return typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())
    })
  if (fields.length === 0) return [raw, []]
  return [{ ...raw, ...Object.fromEntries(fields.map((f) => [f, Number(raw[f])])) }, fields]
}

export function findFieldProblems(raw: RawFiling, kind: FilingKind): string[] {
  const problems: string[] = []
  const isEmpty = (value: unknown) => value === undefined || value === null || value === ''

  function check(field: string, name: string, type: FieldType, optional = false) {
    const value = raw[field]
    if (isEmpty(value)) {
      if (!optional) problems.push(`The ${name} is missing.`)
    } else if (typeof value === 'number' && !isExact(value)) {
      problems.push(`The ${name} is too large to show exactly, so it isn\u2019t used.`)
    } else if (!CHECK[type](value)) {
      problems.push(`The ${name} could not be read.`)
    }
  }

  const nameOf = (field: string) => field.replaceAll('_', ' ').replace(' inr', '')
  check('id', 'filing ID', 'text')
  check('form', 'filing type', 'text')
  for (const [field, type] of Object.entries(FIELDS[kind])) check(field, nameOf(field), type)
  for (const [field, type] of Object.entries(OPTIONAL)) check(field, nameOf(field), type, true)
  return problems
}
