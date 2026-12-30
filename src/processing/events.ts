import { CHARGE_LABEL, CHARGE_REASON, EVENTS } from '../copy.ts'
import { consecutiveRuns, formatFy, formatInr, formatIso, formatNumber, shortList } from '../format/format.ts'
import type {
  Allotment,
  Charge,
  Filing,
  ParsedDate,
  ShareholderCount,
  TimelineEvent,
  YearResult,
} from '../types.ts'
import { startYear } from './metrics.ts'
import { describeDirectors, describeFiling, gapSentences, makeContext, type EventContext } from './story.ts'
import { record, type Trace } from './trace.ts'
import { isCount, isNumber, isText } from './validate.ts'

const MAX_KEY_MOMENTS = 10
const MAX_LINKED = 10

export function compareDates(a: ParsedDate, b: ParsedDate): number {
  // unclear dates always go to the end
  if (!a.ok || !b.ok) return Number(!a.ok) - Number(!b.ok)
  if (a.iso === b.iso) return 0
  return a.iso < b.iso ? -1 : 1
}

export function buildCharges(filings: Filing[], trace: Trace): Charge[] {
  const chargeFilings = filings.filter(
    (f) =>
      (f.kind === 'charge-registered' || f.kind === 'charge-satisfied') &&
      f.status !== 'duplicate' &&
      isText(f.raw.lender) &&
      isNumber(f.raw.amount_inr),
  )
  // capitals and spacing don't make a different lender, but a different word might
  const lenderOf = (f: Filing) => String(f.raw.lender).trim().replace(/\s+/g, ' ').toLowerCase()
  const groups = Map.groupBy(chargeFilings, (f) => `${lenderOf(f)}|${f.raw.amount_inr}`)
  const hasUnmatched = [...groups.values()].some((g) => g.every((f) => f.kind === 'charge-satisfied'))

  const charges: Charge[] = []
  for (const group of groups.values()) {
    const registered = group.filter((f) => f.kind === 'charge-registered')
    const satisfied = group.filter((f) => f.kind === 'charge-satisfied')
    if (satisfied.length === 0) {
      charges.push(...registered.map((f) => makeCharge([f], f, null, hasUnmatched)))
    } else {
      charges.push(makeCharge(group, registered[0] ?? null, satisfied[0]))
    }
  }
  const byKey = new Map(chargeFilings.map((f) => [f.recordKey, f]))
  for (const charge of charges) {
    record(trace, {
      stage: 'presentation',
      what: 'Charge status',
      input: shortList(charge.filingIds),
      output: CHARGE_LABEL[charge.status],
      detail: charge.reason,
      main: true,
      tone: charge.status === 'unclear' ? 'unclear' : 'plain',
      filings: charge.recordKeys.map((key) => byKey.get(key)!),
    })
  }
  return charges
}

function makeCharge(
  group: Filing[],
  registered: Filing | null,
  satisfied: Filing | null,
  hasUnmatched = false,
): Charge {
  const { status, reason } =
    !satisfied && hasUnmatched
      ? { status: 'unclear' as const, reason: CHARGE_REASON.possibleMatch }
      : chargeStatus(group.length, registered, satisfied)
  return {
    recordKeys: group.map((f) => f.recordKey),
    lender: String(group[0].raw.lender),
    amountInr: Number(group[0].raw.amount_inr),
    registrationId: registered?.id ?? null,
    registrationFiled: registered?.filed ?? null,
    satisfactionId: satisfied?.id ?? null,
    satisfactionFiled: satisfied?.filed ?? null,
    filingIds: group.map((f) => f.id),
    status,
    reason,
  }
}

function chargeStatus(
  count: number,
  registered: Filing | null,
  satisfied: Filing | null,
): Pick<Charge, 'status' | 'reason'> {
  if (!satisfied) return { status: 'registered', reason: CHARGE_REASON.registered }
  if (!registered) return { status: 'unclear', reason: CHARGE_REASON.noRegistration }
  if (count > 2) return { status: 'unclear', reason: CHARGE_REASON.severalMatches }
  if (!registered.filed.ok || !satisfied.filed.ok) {
    return { status: 'unclear', reason: CHARGE_REASON.dateUnclear }
  }
  if (satisfied.filed.iso < registered.filed.iso) {
    return { status: 'unclear', reason: CHARGE_REASON.order }
  }
  return { status: 'satisfied', reason: CHARGE_REASON.satisfied }
}

export function buildShareholderCounts(filings: Filing[], trace: Trace): ShareholderCount[] {
  const returns = filings
    .filter((f) => f.kind === 'annual-return' && f.status !== 'duplicate')
    .filter((f) => f.financialYear !== null && isCount(f.raw.shareholders))
  for (const filing of returns) {
    record(trace, {
      stage: 'presentation',
      what: 'Shareholders',
      input: String(filing.raw.shareholders),
      output: `${filing.raw.shareholders} for ${formatFy(filing.financialYear!)}`,
      main: true,
      filings: [filing],
    })
  }
  return returns
    .map((f) => ({
      recordKey: f.recordKey,
      financialYear: f.financialYear as string,
      count: f.raw.shareholders as number,
      filingId: f.id,
    }))
    .sort((a, b) => a.financialYear.localeCompare(b.financialYear))
}

export function buildAllotments(filings: Filing[], trace: Trace): Allotment[] {
  return filings
    .filter((f) => f.kind === 'share-allotment' && f.status !== 'duplicate')
    .filter((f) => isCount(f.raw.shares) && isNumber(f.raw.raised_inr))
    .map((f) => {
      const shares = f.raw.shares as number
      const raisedInr = f.raw.raised_inr as number
      const perShareInr = shares > 0 ? raisedInr / shares : null
      if (perShareInr !== null) {
        record(trace, {
          stage: 'presentation',
          what: 'Price per share',
          input: `${formatInr(raisedInr)} ÷ ${formatNumber(shares)} shares`,
          output: `about ₹${formatNumber(perShareInr)} a share`,
          main: true,
          filings: [f],
        })
      }
      return { recordKey: f.recordKey, shares, raisedInr, perShareInr, filingId: f.id, filed: f.filed }
    })
}

export function buildEvents(
  filings: Filing[],
  years: YearResult[],
  charges: Charge[],
  flagged: Set<string>,
  latestYear: string | null,
  trace: Trace,
): TimelineEvent[] {
  const unique = filings.filter((f) => f.status !== 'duplicate')
  const isDirector = (f: Filing) => f.kind === 'director-left' || f.kind === 'director-joined'

  const context = makeContext(unique, charges, flagged)
  const partsOf = new Map<string, Filing[]>()
  const incorporation = unique.find((f) => f.kind === 'incorporation')
  const turned = turnedToLoss(years)
  const gaps = findGaps(years)
  const events = [
    ...unique.filter((f) => !isDirector(f)).map((f) => makeEvent(f, context, turned)),
    ...gaps.map((gap) => gap.event),
  ]

  // someone leaving and someone joining on the same day reads better as one event
  const directorDays = Map.groupBy(unique.filter(isDirector), (f) =>
    f.filed.ok ? f.filed.iso : f.recordKey,
  )
  for (const group of directorDays.values()) {
    events.push(makeDirectorEvent(group, incorporation))
    partsOf.set(group[0].recordKey, group)
  }

  events.sort((a, b) => compareDates(a.filed, b.filed))
  markKeyMoments(events, context.byKey, latestYear, turned)
  for (const { event, run } of gaps) {
    record(trace, {
      stage: 'presentation',
      what: 'Timeline',
      input: 'No accounts in this file',
      output: event.title,
      main: true,
      tone: 'unclear',
      years: run,
    })
  }
  for (const event of events) {
    if (event.kind === 'gap') continue
    const parts = partsOf.get(event.recordKey) ?? [context.byKey.get(event.recordKey)!]
    record(trace, {
      stage: 'presentation',
      what: 'Timeline',
      input: shortList(parts.map((f) => f.id)),
      output: event.title,
      main: event.kind !== 'accounts',
      filings: parts,
    })
  }
  return events
}

// accounts with a loss, when the accounts before them show a profit
function turnedToLoss(years: YearResult[]): Set<string> {
  const known = years.filter((y) => y.profit && !y.flagged)
  const turned = known.filter((y, i) => y.profit!.inr < 0 && i > 0 && known[i - 1].profit!.inr > 0)
  return new Set(turned.map((y) => y.financialYear))
}

function findGaps(years: YearResult[]): { event: TimelineEvent; run: string[] }[] {
  const missing = years.filter((y) => y.state === 'missing').map((y) => y.financialYear)
  return consecutiveRuns(missing).map((run) => {
    const yearEnd = (year: string) => `${startYear(year) + 1}-03-31`
    const event: TimelineEvent = {
      recordKey: `gap-${run[0]}`,
      filingId: null,
      kind: 'gap',
      filed: { ok: true, iso: yearEnd(run[0]) },
      // spaces that don't break, so the date stays in one piece
      filedRaw: `${run.length > 1 ? 'Years' : 'Year'} to ${formatIso(yearEnd(run.at(-1)!)).replaceAll(' ', '\u00a0')}`,
      title: EVENTS.gap(run),
      sentences: gapSentences(years, years.findIndex((y) => y.financialYear === run[0]), run.length),
      isKeyMoment: false,
      flagged: false,
      linkedFilingIds: [],
    }
    return { event, run }
  })
}

function makeDirectorEvent(group: Filing[], incorporation: Filing | undefined): TimelineEvent {
  const names = (kind: string) =>
    group.filter((f) => f.kind === kind && isText(f.raw.name)).map((f) => String(f.raw.name))
  const title = EVENTS.directorsChanged(names('director-left'), names('director-joined'))
  return {
    ...baseEvent(group[0]),
    title: title || group[0].label,
    sentences: describeDirectors(group, incorporation),
    linkedFilingIds: group.slice(1).map((f) => f.id),
  }
}

function baseEvent(filing: Filing): TimelineEvent {
  return {
    recordKey: filing.recordKey,
    filingId: filing.id,
    kind: filing.kind,
    filed: filing.filed,
    filedRaw: filing.filedRaw,
    title: filing.label,
    sentences: [],
    isKeyMoment: false,
    flagged: false,
    linkedFilingIds: [],
  }
}

function makeEvent(filing: Filing, context: EventContext, turned: Set<string>): TimelineEvent {
  const { financialYear } = filing
  const charge = context.chargeOf.get(filing.recordKey)
  return {
    ...baseEvent(filing),
    title: eventTitle(filing, turned),
    sentences: describeFiling(filing, context),
    flagged:
      filing.kind === 'accounts' && financialYear !== null && context.flagged.has(financialYear),
    linkedFilingIds: charge ? charge.filingIds.filter((id) => id !== filing.id).slice(0, MAX_LINKED) : [],
  }
}

function eventTitle(filing: Filing, turned: Set<string>): string {
  const { financialYear } = filing
  switch (filing.kind) {
    case 'incorporation':
      return EVENTS.incorporated
    case 'share-allotment':
      return EVENTS.allotment
    case 'charge-registered':
      return EVENTS.chargeRegistered
    case 'charge-satisfied':
      return EVENTS.chargeSatisfied
    case 'annual-return':
      return EVENTS.annualReturn(financialYear)
    case 'accounts':
      if (financialYear && filing.status === 'superseded') {
        return filing.markedRevised
          ? EVENTS.earlierRevision(financialYear)
          : EVENTS.originalAccounts(financialYear)
      }
      if (financialYear && filing.markedRevised) return EVENTS.revisedAccounts(financialYear)
      if (financialYear && turned.has(financialYear)) return EVENTS.lossAccounts(financialYear)
      return EVENTS.accounts(financialYear)
    default:
      return filing.label
  }
}

function markKeyMoments(
  events: TimelineEvent[],
  byKey: Map<string, Filing>,
  latestYear: string | null,
  turned: Set<string>,
) {
  const filingOf = (event: TimelineEvent) => byKey.get(event.recordKey)
  const isCurrent = (event: TimelineEvent) => filingOf(event)?.status !== 'superseded'
  // most important first, in case there are more than fit
  const rules: ((event: TimelineEvent) => boolean)[] = [
    (e) => e.kind === 'incorporation',
    (e) => e.flagged,
    (e) => e.kind === 'accounts' && filingOf(e)?.financialYear === latestYear,
    (e) => e.kind === 'accounts' && isCurrent(e) && turned.has(filingOf(e)?.financialYear ?? ''),
    (e) => e.kind === 'gap',
    (e) => e.kind === 'charge-registered' || e.kind === 'charge-satisfied',
    (e) => e.kind === 'accounts' && filingOf(e)?.markedRevised === true,
    (e) => e.kind === 'share-allotment',
    (e) => e.kind === 'director-left' || e.kind === 'director-joined',
  ]
  let left = MAX_KEY_MOMENTS
  for (const rule of rules) {
    for (const event of events) {
      if (left === 0) return
      if (!event.isKeyMoment && rule(event)) {
        event.isKeyMoment = true
        left--
      }
    }
  }
}
