import { useEffect, useState } from 'react'
import { DATA_NOTES_INTRO, EMPTY, SEVERITY_LABEL } from '../copy.ts'
import type { Issue, Severity } from '../types.ts'
import { Collapse } from './Collapse.tsx'
import { Icon } from './Icon.tsx'
import { Section } from './Section.tsx'
import { TrustCard } from './TrustCard.tsx'

const ORDER: Severity[] = ['critical', 'high', 'medium', 'info']
const FIRST = 4
const PAGE = 20
const SLIDE_MS = 280

export function DataNotes({ issues, narrow }: { issues: Issue[]; narrow: boolean }) {
  const [severity, setSeverity] = useState<Severity | 'all'>('all')
  const [showMore, setShowMore] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  // an open note fills a whole phone screen, so there they all start closed
  const [openIds, setOpenIds] = useState(() =>
    narrow ? [] : issues.filter((i) => i.severity === 'critical').map((i) => i.id),
  )

  // a link to a note has to open it, even when it is filtered out or folded away
  useEffect(() => {
    let timer = 0
    const showLinked = () => {
      const id = window.location.hash.slice(1)
      const index = issues.findIndex((i) => i.id === id)
      if (index === -1) return
      setSeverity('all')
      setOpenIds((ids) => (ids.includes(id) ? ids : [...ids, id]))
      if (index >= FIRST) setShowMore(true)
      setLimit((n) => Math.max(n, index + 1))
      timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView?.(), SLIDE_MS)
    }
    showLinked()
    window.addEventListener('hashchange', showLinked)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('hashchange', showLinked)
    }
  }, [issues])

  const present = ORDER.filter((s) => issues.some((i) => i.severity === s))
  // issues arrive with the most important first
  const shown = severity === 'all' ? issues.slice(0, FIRST) : issues.filter((i) => i.severity === severity)
  const more = severity === 'all' ? issues.slice(FIRST) : []

  const toggle = (id: string) =>
    setOpenIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))

  const cards = (list: Issue[], className: string) => (
    <div className={className}>
      {list.slice(0, limit).map((issue) => (
        <TrustCard
          key={issue.id}
          issue={issue}
          open={openIds.includes(issue.id)}
          onToggle={() => toggle(issue.id)}
        />
      ))}
      {list.length > limit && (
        <button type="button" className="button show-more" onClick={() => setLimit(limit + PAGE)}>
          Show {Math.min(PAGE, list.length - limit)} more
        </button>
      )}
    </div>
  )

  const filterButton = (value: Severity | 'all', name: string, count: number) => (
    <button
      key={value}
      type="button"
      className="filter"
      aria-pressed={severity === value}
      onClick={() => setSeverity(value)}
    >
      {name} <span>{count}</span>
    </button>
  )

  return (
    <Section id="data-notes" title="Data notes" intro={DATA_NOTES_INTRO}>
      {issues.length === 0 ? (
        <p className="empty">{EMPTY.noIssues}</p>
      ) : (
        <>
          <div className="filters" role="group" aria-label="Filter notes">
            {filterButton('all', 'All', issues.length)}
            {present.map((s) =>
              filterButton(s, SEVERITY_LABEL[s], issues.filter((i) => i.severity === s).length),
            )}
          </div>
          {cards(shown, 'trust-cards')}
          {more.length > 0 && (
            <>
              <button
                type="button"
                className="button more-notes"
                aria-expanded={showMore}
                aria-controls="more-notes"
                onClick={() => setShowMore(!showMore)}
              >
                <Icon name="chevron" size={14} />
                {showMore
                  ? 'Show fewer notes'
                  : `Show ${more.length} more ${more.length === 1 ? 'note' : 'notes'}`}
              </button>
              <Collapse open={showMore} id="more-notes">
                {() => cards(more, 'trust-cards trust-cards-more')}
              </Collapse>
            </>
          )}
        </>
      )}
    </Section>
  )
}
