import type { ReactNode } from 'react'
import { formatFiled, formatInr, formatNumber, formatPct, formatPoints } from '../format/format.ts'
import type { Filing, Revision } from '../types.ts'
import { Movement } from './Movement.tsx'
import { SourceChip } from './SourceChip.tsx'

const none = <span className="quiet">Not available</span>

export function RevisionCompare({ revision }: { revision: Revision }) {
  const { original, revised, daysLater } = revision
  const inr = (value: number | undefined) => (value === undefined ? none : formatInr(value))
  const moved = (value: number | null) =>
    value === null ? none : <Movement change={value}>{formatInr(value, true)}</Movement>
  const pct = (value: number | null) => (value === null ? none : formatPct(value))
  const filed = (filing: Filing) => formatFiled(filing.filed, filing.filedRaw)

  const rows: [string, ReactNode, ReactNode, ReactNode][] = [
    ['Filed on', filed(original), filed(revised), daysLater === null ? none : `${formatNumber(daysLater)} ${daysLater === 1 ? 'day' : 'days'} later`],
    ['Revenue', inr(original.revenue?.inr), inr(revised.revenue?.inr), moved(revision.revenueDiffInr)],
    ['Profit', inr(original.profit?.inr), inr(revised.profit?.inr), moved(revision.profitDiffInr)],
    [
      'Margin',
      pct(revision.originalMarginPct),
      pct(revision.revisedMarginPct),
      revision.marginDiffPoints === null ? none : formatPoints(revision.marginDiffPoints),
    ],
  ]

  return (
    <table className="compare">
      <caption className="sr-only">Original and revised accounts compared</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">
            {original.markedRevised ? 'Earlier revised' : 'Original'} <SourceChip id={original.id} />
          </th>
          <th scope="col">
            Revised <SourceChip id={revised.id} />
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, before, after, difference]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{before}</td>
            <td>
              {after}
              <small>{difference}</small>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
