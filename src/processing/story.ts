import {
  countWord,
  formatFy,
  formatInr,
  formatIso,
  formatNumber,
  formatPct,
  formatWords,
  joinNames,
  listYears,
} from '../format/format.ts'
import type {
  Allotment,
  Charge,
  Filing,
  Revision,
  SentenceTag,
  StorySentence,
  YearResult,
  YearStory,
} from '../types.ts'
import { daysBetween } from './metrics.ts'
import { isCount, isNames, isNumber, isText } from './validate.ts'

// the story is built from templates. every sentence says where it came from and
// what kind of statement it is. it never gives a reason the filings don't give

export interface StoryInput {
  years: YearResult[]
  filings: Filing[]
  revisions: Revision[]
  shortFirstYearDays: number | null
  allotments: Allotment[]
  charges: Charge[]
}

function say(
  tag: SentenceTag,
  text: string,
  filingIds: (string | null | undefined)[],
  formula: string | null = null,
): StorySentence {
  const ids = [...new Set(filingIds.filter((id) => typeof id === 'string'))]
  return { tag, text, filingIds: ids, formula }
}

const fy = (year: YearResult) => formatFy(year.financialYear)

function result(profit: number): string {
  if (profit === 0) return 'no profit or loss'
  return `a ${profit < 0 ? 'loss' : 'profit'} of ${formatWords(Math.abs(profit))}`
}

// brackets around a loss, so "- -" never appears in a formula
function term(value: number): string {
  return value < 0 ? `(${formatInr(value)})` : formatInr(value)
}

function marginFormula(year: YearResult): string {
  const { revenue, profit, marginPct } = year
  if (!revenue || !profit || !marginPct.ok) return ''
  return `Profit ÷ revenue: ${formatInr(profit.inr)} ÷ ${formatInr(revenue.inr)} = ${formatPct(marginPct.value)}`
}

// the nearest years with accounts on each side
function accountsAround(years: YearResult[], index: number): YearResult[] {
  const has = (y: YearResult) => y.sourceFilingId !== null
  const before = years.slice(0, index).findLast(has)
  const after = years.slice(index + 1).find(has)
  return [before, after].filter((y) => y !== undefined)
}

function versionIds(year: YearResult, filings: Filing[]): string[] {
  if (year.sourceFilingId) return [year.sourceFilingId]
  return filings.filter((f) => year.versionKeys.includes(f.recordKey)).map((f) => f.id)
}

// layer 1: the 30-second summary

export function buildSummary(input: StoryInput): StorySentence[] {
  const { years, filings } = input
  if (!years.some((y) => y.versionKeys.length > 0)) {
    const undated = filings.filter((f) => f.kind === 'accounts')
    if (undated.length > 0) {
      const text =
        'This file has accounts, but none of them give a year we can read, so revenue and profit aren\u2019t shown.'
      return [say('missing', text, undated.map((f) => f.id))]
    }
    // with no filings at all there is nothing to cite, and this is the only such case
    const text = 'This file has no accounts, so revenue and profit aren\u2019t known.'
    return [say('missing', text, [filings[0]?.id])]
  }

  const usable = years.filter((y) => y.revenue && !y.flagged)
  const latest = usable.at(-1)
  const sentences = [
    ...revenueTrend(input, usable),
    ...profitRecord(years),
    ...(latest ? [latestPosition(latest, years)] : []),
    ...flaggedYears(years),
    ...missingYears(years, trendSpan(input, usable)),
    ...otherFilings(input),
  ].slice(0, 5)
  if (sentences.length > 0) return sentences
  const text = 'The accounts in this file have no revenue or profit figures we can use.'
  return [say('missing', text, years.flatMap((y) => versionIds(y, filings)))]
}

// the first full year, and the last one before anything unusual
function trendSpan(input: StoryInput, usable: YearResult[]): [YearResult, YearResult] | null {
  const { years, shortFirstYearDays } = input
  const firstFlagged = years.findIndex((y) => y.flagged)
  const start = usable.find((y) => !(shortFirstYearDays !== null && y === years[0]))
  const end = usable.findLast((y) => firstFlagged === -1 || years.indexOf(y) < firstFlagged)
  if (!start?.revenue || !end?.revenue || years.indexOf(start) >= years.indexOf(end)) return null
  return [start, end]
}

function revenueTrend(input: StoryInput, usable: YearResult[]): StorySentence[] {
  const { years } = input
  const span = trendSpan(input, usable)
  if (!span) return []
  const [start, end] = span

  const missing = years
    .slice(years.indexOf(start), years.indexOf(end))
    .filter((y) => y.state === 'missing')
  const gap = missing.length > 0 ? `, with no ${listYears(missing.map((y) => y.financialYear))} accounts in this file` : ''
  const change = end.revenue!.inr - start.revenue!.inr
  const verb = change > 0 ? 'rose from' : change < 0 ? 'fell from' : 'was level, going from'
  const [from, to] = [formatWords(start.revenue!.inr), formatWords(end.revenue!.inr)]
  const text =
    change !== 0 && from === to
      ? `Filed revenue was about level at ${to} from ${fy(start)} to ${fy(end)}${gap}.`
      : `Filed revenue ${verb} ${from} in ${fy(start)} to ${to} in ${fy(end)}${gap}.`
  return [say('fact', text, [start.sourceFilingId, end.sourceFilingId])]
}

function firstProfitYear(years: YearResult[]): YearResult | undefined {
  return years.find((y) => y.profit && y.profit.inr > 0 && !y.flagged)
}

function profitRecord(years: YearResult[]): StorySentence[] {
  const known = years.filter((y) => y.profit && !y.flagged)
  if (known.length === 0) return []
  const first = firstProfitYear(years)
  if (!first) {
    const ids = known.map((y) => y.sourceFilingId)
    const which = known.length === years.length ? 'accounts' : 'usable accounts'
    return [say('fact', `None of the ${which} in this file show a profit.`, ids)]
  }
  const losses = known.filter((y) => y.profit!.inr < 0 && years.indexOf(y) > years.indexOf(first))
  const start = `The first profit in this file is for ${fy(first)}`
  const ids = [first.sourceFilingId, ...losses.map((y) => y.sourceFilingId)]
  if (losses.length === 0) {
    const allKnown = years.slice(years.indexOf(first)).every((y) => known.includes(y))
    const end = allKnown ? 'no loss after it' : 'no later loss in the years that have a profit figure'
    return [say('fact', `${start}, with ${end}.`, ids)]
  }
  const names = listYears(losses.map((y) => y.financialYear))
  const after = losses.length === 1 ? 'one later loss' : `${losses.length} later losses`
  return [say('fact', `${start}, with ${after}, in ${names}.`, ids)]
}

function latestPosition(latest: YearResult, years: YearResult[]): StorySentence {
  const revenue = latest.revenue!.inr
  // newer accounts can be there without a revenue figure we can use
  const isNewest = years.findLast((y) => y.state !== 'missing') === latest
  const what = isNewest ? 'latest accounts' : 'latest accounts with a usable revenue figure'
  const start = `The ${what}, for ${fy(latest)}, show`
  if (!latest.profit || !latest.marginPct.ok) {
    return say('fact', `${start} revenue of ${formatWords(revenue)}.`, [latest.sourceFilingId])
  }
  const profit = latest.profit.inr
  const share = Math.round(Math.abs(profit / revenue) * 100)
  const meaning = share > 0 ? `, or about ₹${share} for every ₹100 of sales` : ''
  return say(
    'calculation',
    `${start} ${result(profit)} on revenue of ${formatWords(revenue)}${meaning}.`,
    [latest.sourceFilingId],
    marginFormula(latest),
  )
}

function flaggedYears(years: YearResult[]): StorySentence[] {
  return years
    .filter((y) => y.flagged && y.revenue)
    .map((year) => {
      const next = years[years.indexOf(year) + 1]
      const low = next.revenue !== null && year.revenue!.inr < next.revenue.inr
      const text = `The ${fy(year)} accounts show revenue of ${low ? 'only ' : ''}${formatWords(year.revenue!.inr)}, which the filings don\u2019t explain, so check the original document.`
      return say('fact', text, [year.sourceFilingId])
    })
}

// left out when the first point has already named every missing year
function missingYears(years: YearResult[], span: [YearResult, YearResult] | null): StorySentence[] {
  const missing = years.filter((y) => y.state === 'missing')
  const isNamed = (y: YearResult) =>
    span !== null && years.indexOf(y) > years.indexOf(span[0]) && years.indexOf(y) < years.indexOf(span[1])
  if (missing.every(isNamed)) return []
  const ids = missing.flatMap((year) =>
    accountsAround(years, years.indexOf(year)).map((y) => y.sourceFilingId),
  )
  const names = listYears(missing.map((y) => y.financialYear))
  const newest = years.findLast((y) => y.state !== 'missing')!
  const range = `The accounts in this file run from ${fy(years[0])} to ${fy(newest)}`
  const text =
    newest === years.at(-1) ? `${range}, with none for ${names}.` : `${range}. There are none for ${names}.`
  return [say('missing', text, ids)]
}

// the shares, directors and charges, so the summary isn't only about the accounts
function otherFilings({ filings, allotments, charges }: StoryInput): StorySentence[] {
  const parts: string[] = []
  if (allotments.length > 0) {
    const shares = allotments.reduce((sum, a) => sum + a.shares, 0)
    const raised = allotments.reduce((sum, a) => sum + a.raisedInr, 0)
    const times = allotments.length > 1 ? ` in ${allotments.length} allotments` : ''
    parts.push(`${formatNumber(shares)} new shares${times} raising ${formatWords(raised)}`)
  }

  const changes = filings.filter(
    (f) => (f.kind === 'director-left' || f.kind === 'director-joined') && f.status !== 'duplicate',
  )
  const left = changes.filter((f) => f.kind === 'director-left').length
  const joined = changes.length - left
  const count = (n: number) => `${countWord(n).toLowerCase()} ${n === 1 ? 'director' : 'directors'}`
  if (left > 0 && joined > 0) {
    parts.push(`${count(left)} leaving and ${countWord(joined).toLowerCase()} joining`)
  } else if (changes.length > 0) {
    parts.push(`${count(changes.length)} ${left > 0 ? 'leaving' : 'joining'}`)
  }

  if (charges.length === 1) {
    const ending = {
      unclear: 'whose status is unclear',
      registered: 'with no satisfaction filing',
      satisfied: 'that was later satisfied',
    }[charges[0].status]
    parts.push(`a ${formatWords(charges[0].amountInr)} charge ${ending}`)
  } else if (charges.length > 1) {
    const unclear = charges.filter((c) => c.status === 'unclear').length
    parts.push(`${charges.length} charges${unclear > 0 ? ` (${unclear} with an unclear status)` : ''}`)
  }

  if (parts.length === 0) return []
  // "one leaving and one joining" has an "and" of its own, so the list needs the comma
  const last = parts.pop()!
  const hasAnd = parts.length > 1 || parts.some((p) => p.includes(' and '))
  const list = parts.length === 0 ? last : `${parts.join(', ')}${hasAnd ? ',' : ''} and ${last}`
  const ids = [
    ...allotments.map((a) => a.filingId),
    ...changes.map((f) => f.id),
    ...charges.flatMap((c) => c.filingIds),
  ]
  return [say('fact', `Outside the accounts, the filings show ${list}.`, ids)]
}

// layer 2: one short paragraph per financial year

export function buildYearStories(input: StoryInput): YearStory[] {
  const { years } = input
  return years.map((year, index) => ({
    financialYear: year.financialYear,
    state: year.state,
    flagged: year.flagged,
    headline: yearHeadline(input, year, index),
    sentences: yearSentences(input, year, index),
  }))
}

function yearSentences(input: StoryInput, year: YearResult, index: number): StorySentence[] {
  const { years, filings } = input
  if (year.state === 'missing') return gapSentences(years, index)
  if (year.state === 'conflict') {
    const none = year.versionKeys.length > 2 ? 'none' : 'neither'
    const text = `This file has more than one version of the ${fy(year)} accounts and ${none} is clearly the latest, so no figure is chosen.`
    return [say('missing', text, versionIds(year, filings))]
  }
  if (year.flagged) return flaggedSentences(years, year, index)
  if (!year.revenue || !year.profit) return partialSentences(year, index)

  return [
    filedFigures(year, index),
    ...firstYearSentences(input, year, index),
    ...milestone(years, year),
    ...yearOnYear(input, year, index),
    ...marginSentence(years, year, index),
    ...highestSoFar(years, year),
    ...revisionSentences(input, year),
    ...noGrowthReason(years, year, index),
  ]
}

function partialSentences(year: YearResult, index: number): StorySentence[] {
  const { revenue, profit, sourceFilingId } = year
  if (!revenue && !profit) {
    const text = 'These accounts have no revenue or profit figure we can use.'
    return [say('missing', text, [sourceFilingId])]
  }
  const text = `The ${revenue ? 'profit' : 'revenue'} is missing or can\u2019t be used, so it is left out.`
  return [filedFigures(year, index), say('missing', text, [sourceFilingId])]
}

function filedFigures(year: YearResult, index: number): StorySentence {
  const start = index === 0 ? 'The first accounts in this file show' : 'The accounts show'
  const figures: string[] = []
  if (year.revenue) figures.push(`revenue of ${formatWords(year.revenue.inr)}`)
  if (year.profit) figures.push(result(year.profit.inr))
  const text = `${start} ${figures.join(' and ')}.`
  return say('fact', text, [year.sourceFilingId])
}

function firstYearSentences(input: StoryInput, year: YearResult, index: number): StorySentence[] {
  if (index !== 0) return []
  const sentences: StorySentence[] = []
  const incorporation = input.filings.find((f) => f.kind === 'incorporation')
  if (input.shortFirstYearDays !== null && incorporation?.filed.ok) {
    const { iso } = incorporation.filed
    const end = `${Number(year.financialYear.slice(0, 4)) + 1}-03-31`
    sentences.push(
      say(
        'calculation',
        `Incorporation was filed on ${formatIso(iso)}, so this year covers ${input.shortFirstYearDays} days at most.`,
        [incorporation.id, year.sourceFilingId],
        `${formatIso(iso)} to ${formatIso(end)}, counting both days = ${input.shortFirstYearDays} days`,
      ),
    )
  }
  const fields = input.filings.flatMap((f) => Object.keys(f.raw)).join(' ')
  if (!/balance|cash|asset|liabilit|borrowing/i.test(fields)) {
    const text =
      'This file has no balance sheet or cash figures, so what the company owned or owed at the start isn\u2019t known.'
    sentences.push(say('missing', text, [year.sourceFilingId]))
  }
  return sentences
}

function milestone(years: YearResult[], year: YearResult): StorySentence[] {
  const index = years.indexOf(year)
  if (index === 0 || firstProfitYear(years) !== year) return []
  const [before] = accountsAround(years, index)
  return [say('fact', 'It is the first profit in this file.', [before?.sourceFilingId, year.sourceFilingId])]
}

function profitMove(before: number, after: number): string {
  const size = formatWords(Math.abs(after - before))
  if (before < 0 && after >= 0) return `the result moved from a loss to a profit, a change of ${size}`
  if (before >= 0 && after < 0) return `the result moved from a profit to a loss, a change of ${size}`
  if (after === before) return 'profit was unchanged'
  if (after < 0) return `the loss ${after > before ? 'narrowed' : 'widened'} by ${size}`
  return `profit ${after > before ? 'rose' : 'fell'} by ${size}`
}

function yearOnYear(input: StoryInput, year: YearResult, index: number): StorySentence[] {
  const { years, filings } = input
  const { revenueGrowthPct: growth, profitChangeInr: change } = year
  if (!growth.ok || !change.ok || growth.usesFlaggedYear) return []
  const previous = years[index - 1]
  const [revenueBefore, revenue] = [previous.revenue!.inr, year.revenue!.inr]
  const [profitBefore, profit] = [previous.profit!.inr, year.profit!.inr]

  const move =
    growth.value === 0
      ? 'was level'
      : `${growth.value > 0 ? 'rose' : 'fell'} ${formatPct(Math.abs(growth.value))}`
  const link = growth.value >= 0 === change.value >= 0 ? 'and' : 'but'
  const formula =
    `Revenue: ${formatInr(revenue)} ÷ ${formatInr(revenueBefore)} − 1 = ${formatPct(growth.value, true)}. ` +
    `Profit: ${term(profit)} − ${term(profitBefore)} = ${formatInr(change.value, true)}`
  const text = `Compared with ${fy(previous)}, revenue ${move} ${link} ${profitMove(profitBefore, profit)}.`
  const sentences = [say('calculation', text, growth.filingIds, formula)]

  const revenueDrop = revenueBefore - revenue
  if (revenueDrop > 0 && -change.value > revenueDrop) {
    sentences.push(
      say(
        'calculation',
        `In rupees, the result fell by more than revenue did: ${formatWords(-change.value)} against ${formatWords(revenueDrop)}.`,
        growth.filingIds,
        `Revenue: ${formatInr(revenueBefore)} − ${formatInr(revenue)} = ${formatInr(revenueDrop)}. Result: ${term(profitBefore)} − ${term(profit)} = ${formatInr(-change.value)}`,
      ),
    )
  }
  if (year.growthFromShortYear) {
    const incorporation = filings.find((f) => f.kind === 'incorporation')
    const text = `${fy(previous)} was a short year, so this doesn\u2019t compare two full years.`
    sentences.push(say('fact', text, [incorporation?.id, previous.sourceFilingId]))
  }
  return sentences
}

function marginSentence(years: YearResult[], year: YearResult, index: number): StorySentence[] {
  const { marginPct } = year
  if (!marginPct.ok) return []
  const previous = years[index - 1]
  const before = previous && !previous.flagged && previous.marginPct.ok ? previous.marginPct : null
  let compared = ''
  let formula = marginFormula(year)
  if (before && before.value !== marginPct.value) {
    const way = marginPct.value > before.value ? 'up' : 'down'
    compared = `, ${way} from ${formatPct(before.value)}`
    formula += `. Year before: ${marginFormula(previous).replace('Profit ÷ revenue: ', '')}`
  }
  const ids = before ? [...before.filingIds, ...marginPct.filingIds] : marginPct.filingIds
  return [say('calculation', `The margin was ${formatPct(marginPct.value)}${compared}.`, ids, formula)]
}

// useful for the latest year, where growth may not be available
function highestSoFar(years: YearResult[], year: YearResult): StorySentence[] {
  const others = years.filter((y) => y !== year && y.revenue && y.profit)
  if (year !== years.findLast((y) => y.revenue) || others.length < 2) return []
  const nextRevenue = others.reduce((a, b) => (b.revenue!.inr > a.revenue!.inr ? b : a))
  const nextProfit = others.reduce((a, b) => (b.profit!.inr > a.profit!.inr ? b : a))
  if (year.revenue!.inr <= nextRevenue.revenue!.inr) return []
  if (year.profit!.inr <= nextProfit.profit!.inr) return []
  return [
    say(
      'calculation',
      'Both figures are the highest of any year in this file.',
      [nextRevenue.sourceFilingId, nextProfit.sourceFilingId, year.sourceFilingId],
      `Next highest revenue: ${formatInr(nextRevenue.revenue!.inr)} (${fy(nextRevenue)}). Next highest profit: ${formatInr(nextProfit.profit!.inr)} (${fy(nextProfit)})`,
    ),
  ]
}

function revisionSentences(input: StoryInput, year: YearResult): StorySentence[] {
  const revisions = input.revisions.filter((r) => r.financialYear === year.financialYear)
  // the last one compares the revised accounts with the version just before them
  const latest = revisions.at(-1)
  if (!latest) return []
  const { original, revised, revenueDiffInr, profitDiffInr } = latest
  const several = revisions.length > 1
  const ids = [original.id, revised.id]
  const sentences: StorySentence[] = []
  if (original.filed.ok && revised.filed.ok) {
    const [before, after] = [formatIso(original.filed.iso), formatIso(revised.filed.iso)]
    const count = countWord(revisions.length + 1).toLowerCase()
    const text = several
      ? `These figures come from the latest of ${count} versions, filed on ${after}. The one before it was filed on ${before}.`
      : `These figures come from a revised version filed on ${after}, after the original was filed on ${before}.`
    sentences.push(say('fact', text, ids))
  }
  if (revenueDiffInr !== null && profitDiffInr !== null) {
    const part = (name: string, diff: number) =>
      diff === 0
        ? `left ${name} unchanged`
        : `${diff > 0 ? 'raised' : 'lowered'} ${name} by ${formatWords(Math.abs(diff))}`
    const formula =
      `Revenue: ${formatInr(revised.revenue!.inr)} − ${formatInr(original.revenue!.inr)} = ${formatInr(revenueDiffInr, true)}. ` +
      `Profit: ${term(revised.profit!.inr)} − ${term(original.profit!.inr)} = ${formatInr(profitDiffInr, true)}`
    const text = `The ${several ? 'latest ' : ''}revision ${part('revenue', revenueDiffInr)} and ${part('profit', profitDiffInr)}.`
    sentences.push(say('calculation', text, ids, formula))
  }
  sentences.push(say('missing', 'The filing gives no reason for the revision.', [revised.id]))
  return sentences
}

function noGrowthReason(years: YearResult[], year: YearResult, index: number): StorySentence[] {
  const previous = years[index - 1]
  if (!previous) return []
  if (previous.state === 'missing') {
    const [before] = accountsAround(years, index - 1)
    const text = `With no ${fy(previous)} accounts in this file, there is no yearly growth figure for ${fy(year)}.`
    return [say('missing', text, [before?.sourceFilingId, year.sourceFilingId])]
  }
  if (previous.flagged) {
    const text = `No growth is worked out for this year, as the ${fy(previous)} figures are flagged.`
    return [say('missing', text, [previous.sourceFilingId, year.sourceFilingId])]
  }
  return []
}

// a gap can be one missing year or several in a row
export function gapSentences(years: YearResult[], index: number, length = 1): StorySentence[] {
  const names = listYears(years.slice(index, index + length).map((y) => y.financialYear))
  const around = accountsAround(years, index)
  const ids = around.map((y) => y.sourceFilingId)
  const text =
    around.length === 2
      ? `This file has accounts for ${joinNames(around.map(fy))}, but none for ${names}.`
      : `There are no ${names} accounts in this file.`
  const unknown =
    `That doesn\u2019t tell us whether they were filed, or how the company did ${length > 1 ? 'in those years' : 'that year'}.`
  return [say('missing', text, ids), say('missing', unknown, ids)]
}

function flaggedSentences(years: YearResult[], year: YearResult, index: number): StorySentence[] {
  const [before, after] = [years[index - 1], years[index + 1]]
  const [value, low, high] = [year, before, after].map((y) => y.revenue!.inr)
  const isLow = value < low
  const times = (other: number) => {
    const ratio = isLow ? other / value : value / other
    return `${formatNumber(Math.round(ratio * 10) / 10)} times`
  }
  const ids = [year.sourceFilingId, before.sourceFilingId, after.sourceFilingId]
  const compare = (other: number) =>
    isLow ? `${formatInr(other)} ÷ ${formatInr(value)}` : `${formatInr(value)} ÷ ${formatInr(other)}`
  return [
    filedFigures(year, index),
    say(
      'calculation',
      `That revenue is ${isLow ? 'a tenth or less' : 'ten times or more'} of what was filed for both ${fy(before)} and ${fy(after)}, so this year is flagged.`,
      ids,
      `${fy(before)}: ${compare(low)} = ${times(low)}. ${fy(after)}: ${compare(high)} = ${times(high)}`,
    ),
    say(
      'missing',
      'The filings don\u2019t explain the difference, so the figures are shown as filed and no growth is worked out from them.',
      [year.sourceFilingId],
    ),
  ]
}

function yearHeadline(input: StoryInput, year: YearResult, index: number): string {
  const { years, shortFirstYearDays } = input
  if (year.state === 'missing') return 'No accounts in this file'
  if (year.state === 'conflict') return `${countWord(year.versionKeys.length)} versions, none chosen`
  if (year.flagged) {
    const low = year.revenue!.inr < years[index - 1].revenue!.inr
    return `Unusually ${low ? 'low' : 'high'} figures, not explained`
  }
  if (!year.revenue || !year.profit) return 'Some figures can\u2019t be used'
  const profit = year.profit.inr
  if (index === 0) {
    return `${resultName(profit)} in ${shortFirstYearDays === null ? 'the first accounts' : 'a short first year'}`
  }
  if (firstProfitYear(years) === year) return 'The first profit'
  const { revenueGrowthPct: growth, profitChangeInr: change } = year
  if (growth.ok && change.ok && !growth.usesFlaggedYear) {
    const revenueMove = direction(growth.value)
    const profitMove = direction(change.value)
    if (profit < 0) return `Revenue ${revenueMove}, with a loss for the year`
    if (revenueMove !== profitMove) return `Revenue ${revenueMove}, profit ${profitMove}`
    return `Revenue and profit both ${revenueMove === 'was level' ? 'stayed level' : revenueMove}`
  }
  if (highestSoFar(years, year).length > 0) return 'The highest revenue and profit in this file'
  if (year.state === 'revised') return 'Revised accounts'
  return `${resultName(profit)} for the year`
}

function direction(change: number): string {
  if (change === 0) return 'was level'
  return change > 0 ? 'rose' : 'fell'
}

function resultName(profit: number): string {
  if (profit === 0) return 'No profit or loss'
  return profit < 0 ? 'A loss' : 'A profit'
}

// layer 3: what each filing on the timeline shows, and what it leaves out

export interface EventContext {
  flagged: Set<string>
  byKey: Map<string, Filing>
  chargeOf: Map<string, Charge>
  replacedBy: Map<string | null, Filing[]> // older versions, by the filing that replaced them
  returns: Filing[] // oldest year first
}

// looked up once here. searching the whole list for every filing took seconds on a long history
export function makeContext(
  filings: Filing[],
  charges: Charge[],
  flagged: Set<string>,
): EventContext {
  return {
    flagged,
    byKey: new Map(filings.map((f) => [f.recordKey, f])),
    chargeOf: new Map(charges.flatMap((c) => c.recordKeys.map((key) => [key, c] as const))),
    replacedBy: Map.groupBy(filings, (f) => f.supersededBy),
    returns: filings
      .filter((f) => f.kind === 'annual-return' && f.financialYear && isCount(f.raw.shareholders))
      .sort((a, b) => a.financialYear!.localeCompare(b.financialYear!)),
  }
}

function filedOn(filing: Filing): string {
  return filing.filed.ok
    ? `filed on ${formatIso(filing.filed.iso)}`
    : 'filed on a date that isn\u2019t clear'
}

export function describeFiling(filing: Filing, context: EventContext): StorySentence[] {
  switch (filing.kind) {
    case 'incorporation':
      return describeIncorporation(filing)
    case 'share-allotment':
      return describeAllotment(filing)
    case 'charge-registered':
    case 'charge-satisfied':
      return describeCharge(filing, context)
    case 'annual-return':
      return describeReturn(filing, context.returns)
    case 'accounts':
      return describeAccounts(filing, context)
    default:
      return [say('fact', `This was ${filedOn(filing)}.`, [filing.id])]
  }
}

function unreadable(filing: Filing): StorySentence[] {
  const text = `This was ${filedOn(filing)}, but some of its details couldn\u2019t be read.`
  return [say('missing', text, [filing.id])]
}

function describeIncorporation(filing: Filing): StorySentence[] {
  const { directors, capital_inr: capital } = filing.raw
  const details: string[] = []
  if (isNames(directors)) {
    details.push(`${joinNames(directors)} as ${directors.length === 1 ? 'director' : 'directors'}`)
  }
  if (isNumber(capital)) details.push(`capital of ${formatWords(capital)}`)
  const withDetails = details.length > 0 ? `, with ${details.join(' and ')}` : ''
  const sentences = [say('fact', `Incorporation was ${filedOn(filing)}${withDetails}.`, [filing.id])]
  if (isNumber(capital)) {
    const text = 'The filing doesn\u2019t say whether that capital is authorised or paid-up.'
    sentences.push(say('missing', text, [filing.id]))
  }
  return sentences
}

function describeAllotment(filing: Filing): StorySentence[] {
  const { shares, raised_inr: raised } = filing.raw
  if (!isCount(shares) || !isNumber(raised)) return unreadable(filing)
  const sentences = [
    say(
      'fact',
      `An allotment of ${formatNumber(shares)} shares, raising ${formatWords(raised)}, was ${filedOn(filing)}.`,
      [filing.id],
    ),
  ]
  if (shares > 0) {
    const each = formatNumber(raised / shares)
    sentences.push(
      say(
        'calculation',
        `That works out at about ₹${each} a share.`,
        [filing.id],
        `${formatInr(raised)} ÷ ${formatNumber(shares)} shares = ₹${each}`,
      ),
    )
  }
  if (!/allott|holder|investor/i.test(Object.keys(filing.raw).join(' '))) {
    sentences.push(say('missing', 'The filing doesn\u2019t say who received the shares.', [filing.id]))
  }
  return sentences
}

function describeCharge(filing: Filing, { byKey, chargeOf }: EventContext): StorySentence[] {
  const { lender, amount_inr: amount } = filing.raw
  if (!isText(lender) || !isNumber(amount)) return unreadable(filing)
  const isRegistration = filing.kind === 'charge-registered'
  const what = isRegistration ? 'A charge' : 'The satisfaction of a charge'
  const sentences = [
    say('fact', `${what} for ${formatWords(amount)} with ${lender} was ${filedOn(filing)}.`, [filing.id]),
  ]

  const charge = chargeOf.get(filing.recordKey)
  const other = byKey.get(charge?.recordKeys.find((key) => key !== filing.recordKey) ?? '')
  if (!charge || !other) {
    const text = isRegistration
      ? 'This file has no satisfaction filing for it.'
      : 'This file has no registration filing for it, so the full history isn\u2019t known.'
    sentences.push(say('missing', text, [filing.id]))
    return sentences
  }

  // the comparison goes on whichever filing came second
  if (!filing.filed.ok || !other.filed.ok || filing.filed.iso < other.filed.iso) return sentences
  const days = daysBetween(other.filed.iso, filing.filed.iso)
  const otherName = other.kind === 'charge-registered' ? 'registration' : 'satisfaction'
  const ids = [other.id, filing.id]
  sentences.push(
    say(
      'calculation',
      `That is ${formatNumber(days)} days after a ${otherName} for the same lender and amount was filed.`,
      ids,
      `${formatIso(other.filed.iso)} to ${formatIso(filing.filed.iso)} = ${formatNumber(days)} days`,
    ),
  )
  if (charge.status === 'unclear') {
    const text =
      'The filings don\u2019t confirm that the two are the same charge, or show whether any charge is still open.'
    sentences.push(say('missing', text, ids))
  }
  return sentences
}

function describeReturn(filing: Filing, returns: Filing[]): StorySentence[] {
  const count = filing.raw.shareholders
  if (!isCount(count) || !filing.financialYear) return unreadable(filing)
  const people = `${formatNumber(count)} ${count === 1 ? 'shareholder' : 'shareholders'}`
  const sentences = [say('fact', `This return, ${filedOn(filing)}, lists ${people}.`, [filing.id])]

  const previous = returns.findLast((f) => f.financialYear! < filing.financialYear!)
  if (previous && previous.raw.shareholders !== count) {
    const text = `The return before it in this file, for ${formatFy(previous.financialYear!)}, lists ${previous.raw.shareholders}, and the filings don\u2019t say when or how that changed.`
    sentences.push(say('missing', text, [previous.id, filing.id]))
  }
  return sentences
}

function describeAccounts(filing: Filing, { byKey, replacedBy, flagged }: EventContext): StorySentence[] {
  if (!filing.revenue || !filing.profit) return unreadable(filing)
  const figures = `revenue of ${formatWords(filing.revenue.inr)} and ${result(filing.profit.inr)}`
  const sentences = [
    say('fact', `These accounts, ${filedOn(filing)}, show ${figures}.`, [filing.id]),
  ]
  const older = replacedBy.get(filing.recordKey) ?? []
  if (older.length === 1) {
    const text = `They replace a version ${filedOn(older[0])}.`
    sentences.push(say('fact', text, [older[0].id, filing.id]))
  } else if (older.length > 1) {
    const text = `They replace ${countWord(older.length).toLowerCase()} earlier versions.`
    sentences.push(say('fact', text, [...older.map((f) => f.id), filing.id]))
  }
  const newer = byKey.get(filing.supersededBy ?? '')
  if (newer) {
    const text = `A revised version was ${filedOn(newer)}, and this page uses that one.`
    sentences.push(say('fact', text, [filing.id, newer.id]))
  }
  if (filing.financialYear && flagged.has(filing.financialYear)) {
    const text = 'The filings don\u2019t explain why the figures are so far from the years around them.'
    sentences.push(say('missing', text, [filing.id]))
  }
  return sentences
}

// changes filed on the same day are told together
export function describeDirectors(
  group: Filing[],
  incorporation: Filing | undefined,
): StorySentence[] {
  const named = group.filter((f) => isText(f.raw.name))
  if (named.length < group.length) return unreadable(group[0])
  const ids = group.map((f) => f.id)
  const changes = named.map(
    (f) => `${f.raw.name} ${f.kind === 'director-left' ? 'leaving' : 'joining'} as a director`,
  )
  const same = group.length === 1 ? 'was' : 'were both'
  const together = group.length > 2 ? 'were all' : same
  const sentences = [say('fact', `${joinNames(changes)} ${together} ${filedOn(group[0])}.`, ids)]

  const founders = isNames(incorporation?.raw.directors) ? incorporation.raw.directors : []
  for (const filing of group) {
    const name = String(filing.raw.name)
    if (filing.kind !== 'director-left' || !founders.includes(name)) continue
    const text = `${name} was one of the directors named at incorporation.`
    sentences.push(say('fact', text, [incorporation!.id, filing.id]))
  }
  const text =
    group.length === 1
      ? 'The filing gives no reason for the change.'
      : 'The filings give no reason for the changes and don\u2019t say they are linked.'
  sentences.push(say('missing', text, ids))
  return sentences
}
