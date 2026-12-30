import { STATUS_LABEL } from '../copy.ts'
import type { BuildResult, CompanyView } from '../types.ts'
import { findFlaggedYears, findIssues, shortFirstYearDays } from './anomalies.ts'
import { buildAllotments, buildCharges, buildEvents, buildShareholderCounts } from './events.ts'
import { calculateYears, collectYears, compareRevisions } from './metrics.ts'
import { normalizeFiling } from './normalize.ts'
import { readRecordTexts } from './rawText.ts'
import { resolveFilings } from './resolve.ts'
import { buildSummary, buildYearStories } from './story.ts'
import { record, type Trace } from './trace.ts'
import { parseRawFile } from './validate.ts'

// only what the name itself tells us
function companyType(name: string): string | null {
  return /\bprivate limited$/i.test(name) ? 'Private limited company' : null
}

// the reader's own date, not the date in utc
function dateToday(): string {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

export function buildCompanyView(fileText: string, today = dateToday()): BuildResult {
  // some windows programs put an invisible mark at the start of a file
  const rawText = fileText.replace(/^\uFEFF/, '')
  const parsed = parseRawFile(rawText)
  if (!parsed.ok) return parsed
  const { company, note, filings: rawFilings } = parsed.file

  const trace: Trace = []
  const texts = readRecordTexts(rawText)
  const normalized = rawFilings.map((raw, i) => normalizeFiling(raw, i, texts[i], today, trace))
  const register = resolveFilings(normalized, trace)
  const unique = register.filter((f) => f.status !== 'duplicate')

  const bases = collectYears(register, trace)
  const flagged = findFlaggedYears(bases, trace)
  for (const { financialYear, source } of bases) {
    if (source) source.flagged = flagged.has(financialYear)
  }
  const shortDays = shortFirstYearDays(unique, bases)
  const years = calculateYears(bases, flagged, shortDays !== null, trace)
  const revisions = compareRevisions(bases)
  const charges = buildCharges(register, trace)
  const shareholderCounts = buildShareholderCounts(register, trace)

  const issues = findIssues(
    { filings: register, years: bases, flagged, revisions, charges, shareholderCounts, today },
    trace,
  )
  for (const year of years) {
    year.issueIds = issues
      .filter((issue) => {
        // the note about a flagged year also lists its neighbours, but it belongs to one year
        if (issue.code === 'flagged-year') return issue.filingIds[0] === year.sourceFilingId
        return issue.financialYears.includes(year.financialYear)
      })
      .map((issue) => issue.id)
  }

  const latestYear = years.findLast((y) => y.revenue && !y.flagged)?.financialYear ?? null
  const events = buildEvents(register, years, charges, flagged, latestYear, trace)
  const allotments = buildAllotments(register, trace)
  for (const filing of register) {
    record(trace, {
      stage: 'presentation',
      what: 'Filing register',
      input: filing.id,
      output: STATUS_LABEL[filing.status],
      main: filing.status === 'duplicate' || filing.status === 'needs-review',
      filings: [filing],
    })
  }
  const storyInput = { years, filings: register, revisions, shortFirstYearDays: shortDays, allotments, charges }

  const dates = unique.flatMap((f) => (f.filed.ok ? [f.filed.iso] : [])).sort()
  const withAccounts = years.filter((y) => y.state !== 'missing')
  const missingYears = years.filter((y) => y.state === 'missing').map((y) => y.financialYear)

  const view: CompanyView = {
    company: {
      name: company,
      type: companyType(company),
      isFictional: note !== undefined && /made up|fictional|sample/i.test(note),
      note: note ?? null,
      firstFiled: dates[0] ?? null,
      lastFiled: dates.at(-1) ?? null,
      firstYear: withAccounts[0]?.financialYear ?? null,
      lastYear: withAccounts.at(-1)?.financialYear ?? null,
      totalRecords: register.length,
      uniqueFilings: unique.length,
    },
    story: buildSummary(storyInput),
    yearStories: buildYearStories(storyInput),
    priorityIssueId:
      issues.find((i) => i.severity === 'critical' || i.severity === 'high')?.id ?? null,
    highlights: {
      latestYear,
      yearsWithAccounts: years.length - missingYears.length,
      yearsInRange: years.length,
      missingYears,
    },
    years,
    revisions,
    events,
    people: {
      directorChanges: events.filter(
        (e) => e.kind === 'director-left' || e.kind === 'director-joined',
      ),
      shareholderCounts,
      allotments,
    },
    charges,
    issues,
    register,
    trace,
  }
  return { ok: true, view }
}
