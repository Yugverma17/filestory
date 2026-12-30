import { EMPTY } from '../copy.ts'
import { formatFiled, formatFy, formatIso, formatNumber, formatWords } from '../format/format.ts'
import type {
  Allotment,
  PeopleAndOwnership as People,
  ShareholderCount,
  TimelineEvent,
} from '../types.ts'
import { Paged } from './Paged.tsx'
import { Section } from './Section.tsx'
import { SourceChip, SourceList } from './SourceChip.tsx'

const PAGE = 10

function DirectorChange({ event }: { event: TimelineEvent }) {
  return (
    <li>
      <p className="fact-main">{event.title}</p>
      <p className="fact-meta">
        Filed on {formatFiled(event.filed, event.filedRaw)}{' '}
        <SourceList ids={[event.filingId!, ...event.linkedFilingIds]} />
      </p>
    </li>
  )
}

function NewShares({ item }: { item: Allotment }) {
  return (
    <li>
      <p className="fact-main">
        {formatNumber(item.shares)} {item.shares === 1 ? 'share' : 'shares'}, raising{' '}
        {formatWords(item.raisedInr)}
      </p>
      {item.perShareInr !== null && <p>About ₹{formatNumber(item.perShareInr)} a share.</p>}
      <p className="fact-meta">
        {item.filed.ok && `Filed on ${formatIso(item.filed.iso)} `}
        <SourceChip id={item.filingId} />
      </p>
    </li>
  )
}

function ShareholderCounts({ counts }: { counts: ShareholderCount[] }) {
  return (
    <Paged items={counts} size={8}>
      {(shown) => (
        <ul className="holders">
          {shown.map((item) => (
            <li key={item.recordKey}>
              <span className="holders-count">{formatNumber(item.count)}</span>
              <span>{formatFy(item.financialYear)}</span>
              <SourceChip id={item.filingId} />
            </li>
          ))}
        </ul>
      )}
    </Paged>
  )
}

export function PeopleAndOwnership({ people }: { people: People }) {
  const { directorChanges, allotments, shareholderCounts } = people
  const nothing = directorChanges.length + allotments.length + shareholderCounts.length === 0

  return (
    <Section id="people" title="Directors and ownership">
      {nothing && <p className="empty">{EMPTY.noPeople}</p>}
      <div className="facts">
        {directorChanges.length > 0 && (
          <div>
            <h3>Director changes</h3>
            <Paged items={directorChanges} size={PAGE}>
              {(shown) => (
                <ul>
                  {shown.map((event) => (
                    <DirectorChange key={event.recordKey} event={event} />
                  ))}
                </ul>
              )}
            </Paged>
          </div>
        )}
        {allotments.length > 0 && (
          <div>
            <h3>New shares</h3>
            <Paged items={allotments} size={PAGE}>
              {(shown) => (
                <ul>
                  {shown.map((item) => (
                    <NewShares key={item.recordKey} item={item} />
                  ))}
                </ul>
              )}
            </Paged>
          </div>
        )}
        {shareholderCounts.length > 0 && (
          <div>
            <h3>Shareholders, from annual returns</h3>
            <ShareholderCounts counts={shareholderCounts} />
            <p className="fact-meta">Only the years with a return in this file.</p>
          </div>
        )}
      </div>
    </Section>
  )
}
