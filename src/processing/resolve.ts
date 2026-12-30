import { countWord, formatFy } from '../format/format.ts'
import type { Filing } from '../types.ts'
import { record, type Trace } from './trace.ts'

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))
    return Object.fromEntries(entries.map(([key, inner]) => [key, sortKeys(inner)]))
  }
  return value
}

// everything in the filing except its id and the way the date was typed
export function contentOf(filing: Filing): string {
  const { id: _id, filed: _filed, ...rest } = filing.raw
  const date = filing.filed.ok ? filing.filed.iso : `as typed: ${filing.filedRaw}`
  return JSON.stringify([date, sortKeys(rest)])
}

function markDuplicates(filings: Filing[], trace: Trace): void {
  const groups = Map.groupBy(filings, (filing) => filing.id)
  for (const group of groups.values()) {
    const sameContent = Map.groupBy(group, contentOf)
    for (const copies of sameContent.values()) {
      // count the copy with the standard date format if there is one
      const counted = copies.find((f) => f.filed.ok && f.filed.iso === f.filedRaw) ?? copies[0]
      for (const copy of copies) {
        if (copy === counted) continue
        copy.status = 'duplicate'
        copy.duplicateOf = counted.recordKey
      }
      if (copies.length > 1) traceCopies(copies, counted, trace)
    }
    if (sameContent.size > 1) {
      for (const filing of group) {
        if (filing.status === 'duplicate') continue
        filing.status = 'needs-review'
        const problem = 'Another filing has the same ID but different details.'
        filing.problems.push(problem)
        record(trace, {
          stage: 'anomaly',
          what: 'Repeated records',
          input: `${group.length} records with ID ${filing.id}`,
          output: 'Different details, so they need review',
          main: true,
          tone: 'check',
          filings: [filing],
        })
      }
    }
    if (group.length === 1) {
      record(trace, {
        stage: 'anomaly',
        what: 'Repeated records',
        input: `1 record with ID ${group[0].id}`,
        output: 'No repeat found',
        filings: group,
      })
    }
  }
}

function traceCopies(copies: Filing[], counted: Filing, trace: Trace): void {
  const sameDateText = copies.every((copy) => copy.filedRaw === counted.filedRaw)
  for (const copy of copies) {
    record(trace, {
      stage: 'anomaly',
      what: 'Repeated records',
      input: `${copies.length} records with ID ${copy.id}, same details`,
      output: copy === counted ? 'This copy is counted' : 'Duplicate, not counted again',
      detail: sameDateText
        ? 'Every field is the same.'
        : `The date is typed differently (here it is ${copy.filedRaw}), but it is the same day.`,
      main: true,
      filings: [copy],
    })
  }
}

function markRevisions(filings: Filing[], trace: Trace): void {
  const accounts = filings.filter(
    (f) => f.kind === 'accounts' && f.financialYear && f.status !== 'duplicate',
  )
  for (const versions of Map.groupBy(accounts, (f) => f.financialYear).values()) {
    const year = formatFy(versions[0].financialYear!)
    if (versions.length < 2) {
      record(trace, {
        stage: 'anomaly',
        what: 'Other versions',
        input: `1 set of accounts for ${year}`,
        output: 'No other version found',
        filings: versions,
      })
      continue
    }
    const latest = findLatestRevision(versions)
    for (const version of versions) {
      if (version === latest) continue
      if (latest) {
        version.status = 'superseded'
        version.supersededBy = latest.recordKey
      } else {
        version.status = 'needs-review'
        version.problems.push(
          `${countWord(versions.length)} versions found for this year. We haven\u2019t chosen one.`,
        )
      }
    }
    for (const version of versions) {
      const outcome = version === latest ? 'used, as the later version' : `superseded by ${latest?.id}`
      record(trace, {
        stage: 'anomaly',
        what: `${versions.length} versions for ${year}`,
        input: version.id,
        output: latest ? outcome : 'no version chosen',
        detail: latest
          ? `${latest.id} is marked \u201cRevised\u201d and was filed after every other version.`
          : 'None is both marked as revised and filed last.',
        main: true,
        tone: latest ? 'plain' : 'unclear',
        filings: [version],
      })
    }
  }
}

// a revised copy only wins if it was clearly filed after every other version
function findLatestRevision(versions: Filing[]): Filing | null {
  for (const candidate of versions) {
    const { filed } = candidate
    if (!candidate.markedRevised || !filed.ok) continue
    const others = versions.filter((other) => other !== candidate)
    if (others.every((other) => other.filed.ok && other.filed.iso < filed.iso)) return candidate
  }
  return null
}

export function resolveFilings(filings: Filing[], trace: Trace): Filing[] {
  const copies = filings.map((filing) => ({ ...filing, problems: [...filing.problems] }))
  markDuplicates(copies, trace)
  markRevisions(copies, trace)
  return copies
}
