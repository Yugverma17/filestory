import { formatNumber } from '../format/format.ts'
import { filingLink } from '../hooks.ts'

const MAX_CHIPS = 6

export function SourceChip({ id }: { id: string }) {
  return (
    <a className="chip-source" href={filingLink(id)} aria-label={`Open filing ${id}`}>
      <span>{id}</span>
    </a>
  )
}

export function SourceList({ ids }: { ids: string[] }) {
  const unique = [...new Set(ids)]
  const hidden = unique.length - MAX_CHIPS
  return (
    <span className="source-list">
      {unique.slice(0, MAX_CHIPS).map((id) => (
        <SourceChip key={id} id={id} />
      ))}
      {hidden > 0 && <span className="quiet">and {formatNumber(hidden)} more</span>}
    </span>
  )
}
