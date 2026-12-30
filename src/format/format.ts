import type { ParsedDate } from '../types.ts'

export const LAKH = 100_000
export const CRORE = 10_000_000
export const LAKH_CRORE = LAKH * CRORE

const MINUS = '\u2212'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const upToTwo = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
const oneDecimal = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

function sign(value: number, showPlus: boolean): string {
  if (value < 0) return MINUS
  return showPlus && value > 0 ? '+' : ''
}

// 112460000 -> ₹11,24,60,000
export function formatInr(value: number, showPlus = false): string {
  return `${sign(value, showPlus)}₹${grouped.format(Math.abs(value))}`
}

function scaled(value: number, croreWord: string, lakhWord: string): string {
  const size = Math.abs(value)
  if (size >= LAKH_CRORE) return `₹${upToTwo.format(size / LAKH_CRORE)} lakh ${croreWord}`
  // the small offset stops ₹99,99,999 from showing as "₹100 lakh"
  if (size >= CRORE - 500) return `₹${upToTwo.format(size / CRORE)} ${croreWord}`
  if (size >= LAKH) return `₹${upToTwo.format(size / LAKH)} ${lakhWord}`
  return `₹${grouped.format(size)}`
}

// ₹11.25 Cr, ₹8.91 L
export function formatCompact(value: number, showPlus = false): string {
  return sign(value, showPlus) + scaled(value, 'Cr', 'L')
}

// ₹11.25 crore, ₹8.91 lakh
export function formatWords(value: number): string {
  return sign(value, false) + scaled(value, 'crore', 'lakh')
}

export function formatPct(value: number, showPlus = false): string {
  return `${sign(value, showPlus)}${oneDecimal.format(Math.abs(value))}%`
}

export function formatPoints(value: number): string {
  return `${sign(value, true)}${oneDecimal.format(Math.abs(value))} points`
}

export function formatNumber(value: number): string {
  return upToTwo.format(value)
}

export function formatFy(financialYear: string): string {
  return `FY${financialYear}`
}

export function formatIso(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  return `${day} ${MONTHS[month - 1]} ${year}`
}

export function formatFiled(filed: ParsedDate, raw: string): string {
  if (filed.ok) return formatIso(filed.iso)
  return raw ? `${raw} (date unclear)` : 'Date not given'
}

// the legal ending is set lighter than the name itself
const LEGAL_ENDING = /^(.*?\S)\s+((?:\(?opc\)?\s+)?(?:private\s+|pvt\.?\s+)?(?:limited|ltd\.?)|llp)$/i

export function splitCompanyName(name: string): [name: string, ending: string] {
  const match = LEGAL_ENDING.exec(name.trim())
  return match ? [match[1], match[2]] : [name.trim(), '']
}

// Blue River Traders Private Limited -> BR
export function initials(name: string): string {
  const words = splitCompanyName(name)[0].split(/\s+/)
  const letters = words.flatMap((word) => /[\p{L}\p{N}]/u.exec(word)?.[0] ?? [])
  return letters.slice(0, 2).join('').toUpperCase()
}

export function joinNames(names: string[]): string {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

const LIST_LENGTH = 6

// long lists are cut short, so one note never fills the page
export function shortList(names: string[]): string {
  if (names.length <= LIST_LENGTH) return joinNames(names)
  const shown = names.slice(0, LIST_LENGTH - 1)
  return joinNames([...shown, `${formatNumber(names.length - shown.length)} others`])
}

// in a long list, FY2001-02, FY2002-03, FY2003-04 becomes "FY2001-02 to FY2003-04"
export function listYears(years: string[]): string {
  if (years.length <= LIST_LENGTH) return joinNames(years.map(formatFy))
  const parts: string[] = []
  for (const run of consecutiveRuns(years)) {
    if (run.length < 3) parts.push(...run.map(formatFy))
    else parts.push(`${formatFy(run[0])} to ${formatFy(run[run.length - 1])}`)
  }
  return shortList(parts)
}

export function consecutiveRuns(years: string[]): string[][] {
  const runs: string[][] = []
  for (const year of years) {
    const last = runs.at(-1)?.at(-1)
    if (last && Number(last.slice(0, 4)) + 1 === Number(year.slice(0, 4))) runs.at(-1)!.push(year)
    else runs.push([year])
  }
  return runs
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']

export function countWord(count: number): string {
  return COUNT_WORDS[count] ?? formatNumber(count)
}
