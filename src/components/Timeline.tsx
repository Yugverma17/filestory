import { useState } from 'react'
import { EMPTY, TIPS } from '../copy.ts'
import { formatFiled, formatNumber } from '../format/format.ts'
import type { TimelineEvent } from '../types.ts'
import { Icon } from './Icon.tsx'
import { Paged } from './Paged.tsx'
import { Section } from './Section.tsx'
import { SourceList } from './SourceChip.tsx'
import { KeepYears, StoryParagraph } from './StoryText.tsx'
import { Tip } from './Tip.tsx'

function LinkedEvents({ ids }: { ids: string[] }) {
  return (
    <span className="linked">
      Related filing <SourceList ids={ids} />
    </span>
  )
}

const yearOf = (event?: TimelineEvent) => (event?.filed.ok ? event.filed.iso.slice(0, 4) : null)

function EventItem({ event, newYear }: { event: TimelineEvent; newYear: string | null }) {
  // most linked filings are already cited in the text
  const cited = event.sentences.flatMap((s) => s.filingIds)
  const related = event.linkedFilingIds.filter((id) => !cited.includes(id))
  return (
    <li className={`event ${event.flagged ? 'event-flagged' : ''} ${event.kind === 'gap' ? 'event-gap' : ''}`}>
      <div className="event-when">
        {newYear && (
          <span className="event-year" aria-hidden="true">
            {newYear}
          </span>
        )}
        {/* a gap was never filed, so it has the year it covers instead of a date */}
        <p className="event-date">
          {event.kind === 'gap' ? event.filedRaw : formatFiled(event.filed, event.filedRaw)}
        </p>
      </div>
      <div className="event-body">
        <h3>
          {event.flagged && <Icon name="alert" />}
          <span>
            <KeepYears text={event.title} />
          </span>
        </h3>
        <StoryParagraph sentences={event.sentences} />
        {related.length > 0 && <LinkedEvents ids={related} />}
      </div>
    </li>
  )
}

export function Timeline({ events, total }: { events: TimelineEvent[]; total: number }) {
  const [showAll, setShowAll] = useState(false)
  const key = events.filter((e) => e.isKeyMoment)
  const shown = showAll || key.length === 0 ? events : key

  return (
    <Section
      id="timeline"
      title="Timeline"
      intro={
        <>
          {showAll ? 'Every filing' : 'Key moments'}, in the order they were{' '}
          <Tip text={TIPS.filedOn}>filed</Tip>.
          {shown.some((e) => e.kind === 'gap') && ' A gap sits where the missing year ended.'}
        </>
      }
    >
      {events.length === 0 && <p className="empty">{EMPTY.noEvents}</p>}
      {/* the key starts the list from its first page when the view changes */}
      <Paged key={String(showAll)} items={shown} size={50}>
        {(page) => (
          <ol className="timeline">
            {page.map((event, i) => (
              <EventItem
                key={event.recordKey}
                event={event}
                newYear={yearOf(event) === yearOf(page[i - 1]) ? null : yearOf(event)}
              />
            ))}
          </ol>
        )}
      </Paged>
      {key.length > 0 && key.length < events.length && (
        <button
          type="button"
          className="button timeline-more"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? 'Show key moments only' : `Show all ${formatNumber(total)} filings`}
        </button>
      )}
    </Section>
  )
}
