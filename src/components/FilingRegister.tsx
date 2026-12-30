import { Fragment, useMemo, useState } from 'react'
import { EMPTY, FILE_NAME, STATUS_LABEL } from '../copy.ts'
import { formatCompact, formatFiled, formatFy, formatInr, formatNumber, formatWords } from '../format/format.ts'
import { compareDates } from '../processing/events.ts'
import { asFiled } from '../processing/rawText.ts'
import type { Filing, FilingStatus } from '../types.ts'
import { FlagBadge, StatusBadge } from './Badge.tsx'
import { Icon } from './Icon.tsx'
import { RawRecord } from './RawRecord.tsx'
import { Section } from './Section.tsx'
import { SourceChip } from './SourceChip.tsx'

const PAGE = 25

interface Filters {
  text: string
  form: string
  status: FilingStatus | ''
}

interface FilterBarProps {
  filters: Filters
  forms: string[]
  statuses: FilingStatus[]
  onChange: (filters: Filters) => void
}

function FilterBar({ filters, forms, statuses, onChange }: FilterBarProps) {
  return (
    <div className="register-filters">
      <input
        type="search"
        className="field"
        placeholder="Search filings"
        aria-label="Search filings"
        value={filters.text}
        onChange={(event) => onChange({ ...filters, text: event.target.value })}
      />
      <select
        className="field"
        aria-label="Filing type"
        value={filters.form}
        onChange={(event) => onChange({ ...filters, form: event.target.value })}
      >
        <option value="">All types</option>
        {forms.map((form) => (
          <option key={form}>{form}</option>
        ))}
      </select>
      <select
        className="field"
        aria-label="Status"
        value={filters.status}
        onChange={(event) =>
          onChange({ ...filters, status: event.target.value as FilingStatus | '' })
        }
      >
        <option value="">All statuses</option>
        {statuses.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABEL[status]}
          </option>
        ))}
      </select>
    </div>
  )
}

function FilingRow({ filing }: { filing: Filing }) {
  const [open, setOpen] = useState(false)
  const detailId = `record-${filing.recordKey}`
  return (
    <Fragment>
      <tr className={open ? 'is-open' : undefined}>
        <td className="cell-toggle">
          <button
            type="button"
            className="expand"
            aria-expanded={open}
            aria-controls={detailId}
            aria-label={`${open ? 'Hide' : 'Show'} the original record of ${filing.id}`}
            onClick={() => setOpen(!open)}
          >
            <Icon name="chevron" />
          </button>
        </td>
        <td className="cell-id">
          <SourceChip id={filing.id} />
        </td>
        <td className="cell-type">
          {filing.label}
          {filing.mcaForm && <small>{filing.mcaForm}</small>}
        </td>
        <td className="cell-year">
          {filing.financialYear ? (
            formatFy(filing.financialYear)
          ) : (
            <span className="quiet">No year</span>
          )}
        </td>
        <td className="cell-date">
          {formatFiled(filing.filed, filing.filedRaw)}
          {filing.filed.ok && filing.filed.iso !== filing.filedRaw && (
            <small>written as {filing.filedRaw}</small>
          )}
        </td>
        <td className={`cell-status status-${filing.status}`}>
          <span className="badges">
            <StatusBadge status={filing.status} />
            {filing.flagged && <FlagBadge />}
          </span>
        </td>
      </tr>
      {open && (
        <tr id={detailId} className="detail-row">
          <td colSpan={6}>
            <p className="detail-title">Original record</p>
            <RawRecord source={filing.source} />
            {(filing.revenue || filing.profit) && (
              <p className="quiet">
                Converted:{' '}
                {[
                  filing.revenue && `revenue ${formatInr(filing.revenue.inr)}`,
                  filing.profit && `profit ${formatInr(filing.profit.inr)}`,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
            {filing.problems.map((problem) => (
              <p key={problem} className="caution">
                {problem}
              </p>
            ))}
          </td>
        </tr>
      )}
    </Fragment>
  )
}

// the words you can search a filing by. field names are left out, or "lender" would match every loan
function searchText(filing: Filing): string {
  const { amount_inr: charge, raised_inr: raised } = filing.raw
  const amounts = [filing.revenue?.inr, filing.profit?.inr, charge, raised].filter((n) => typeof n === 'number')
  const parts = [
    filing.id,
    filing.label,
    filing.mcaForm,
    filing.financialYear && formatFy(filing.financialYear),
    formatFiled(filing.filed, filing.filedRaw),
    STATUS_LABEL[filing.status],
    filing.flagged && 'flagged',
    filing.profit && filing.profit.inr < 0 && 'loss',
    ...amounts.flatMap((n) => [formatInr(n), formatCompact(n), formatWords(n)]),
    ...filing.source.fields.map((field) => asFiled(filing, field.name)),
  ]
  return parts.filter(Boolean).join(' ').toLowerCase()
}

export function FilingRegister({ filings }: { filings: Filing[] }) {
  const [filters, setFilters] = useState<Filters>({ text: '', form: '', status: '' })
  const [newestFirst, setNewestFirst] = useState(true)
  const [limit, setLimit] = useState(PAGE)

  // sorting and preparing the search text once keeps typing quick with thousands of filings
  const rows = useMemo(
    () =>
      filings
        .toSorted((a, b) => {
          const order = compareDates(a.filed, b.filed)
          // unclear dates stay at the end in both directions
          return newestFirst && a.filed.ok && b.filed.ok ? -order : order
        })
        .map((filing) => ({ filing, text: searchText(filing) })),
    [filings, newestFirst],
  )
  const words = filters.text.toLowerCase().split(/\s+/).filter(Boolean)
  const isFiltered = words.length > 0 || filters.form !== '' || filters.status !== ''
  const found = rows
    .filter(({ filing, text }) => {
      if (filters.form && filing.label !== filters.form) return false
      if (filters.status && filing.status !== filters.status) return false
      return words.every((word) => text.includes(word))
    })
    .map((row) => row.filing)
  const forms = useMemo(() => [...new Set(filings.map((f) => f.label))].sort(), [filings])
  const statuses = useMemo(() => [...new Set(filings.map((f) => f.status))], [filings])
  const total = formatNumber(filings.length)

  return (
    <Section
      id="register"
      title="Filing register"
      intro="Every record in the file, including repeats and older versions."
    >
      <FilterBar
        filters={filters}
        forms={forms}
        statuses={statuses}
        onChange={(next) => {
          setFilters(next)
          setLimit(PAGE)
        }}
      />
      <p className="register-count" role="status">
        {isFiltered
          ? `Showing ${Math.min(limit, found.length)} of ${formatNumber(found.length)} matching records, ${total} in total`
          : `Showing ${Math.min(limit, found.length)} of ${total} records`}
      </p>
      <div className="card table-card">
        <table className="register">
          <caption className="sr-only">Filing register</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Original record</span>
              </th>
              <th scope="col">Filing ID</th>
              <th scope="col">Type</th>
              <th scope="col">Year</th>
              <th scope="col" aria-sort={newestFirst ? 'descending' : 'ascending'}>
                <button
                  type="button"
                  className="sort"
                  onClick={() => setNewestFirst(!newestFirst)}
                >
                  Filed on <Icon name="sort" size={14} />
                  <span className="sort-order">{newestFirst ? 'newest first' : 'oldest first'}</span>
                </button>
              </th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {found.slice(0, limit).map((filing) => (
              <FilingRow key={filing.recordKey} filing={filing} />
            ))}
          </tbody>
        </table>
        {filings.length === 0 && <p className="no-matches">{EMPTY.noFilings}</p>}
        {filings.length > 0 && found.length === 0 && (
          <div className="no-matches">
            <p>{EMPTY.noMatches}</p>
            <button
              type="button"
              className="text-button"
              onClick={() => setFilters({ text: '', form: '', status: '' })}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      <div className="register-end">
        {found.length > limit && (
          <button type="button" className="button" onClick={() => setLimit(limit + PAGE)}>
            Show more
          </button>
        )}
        <a className="button" href={`${import.meta.env.BASE_URL}data/${FILE_NAME}`} download={FILE_NAME}>
          Download the original file ({FILE_NAME})
        </a>
      </div>
    </Section>
  )
}
