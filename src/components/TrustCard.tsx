import { CARD_LABEL } from '../copy.ts'
import { filingLink, yearLink } from '../hooks.ts'
import type { Issue } from '../types.ts'
import { SeverityBadge } from './Badge.tsx'
import { Collapse } from './Collapse.tsx'
import { Icon } from './Icon.tsx'
import { SourceChip } from './SourceChip.tsx'
import { KeepYears } from './StoryText.tsx'

interface TrustCardProps {
  issue: Issue
  open: boolean
  onToggle: () => void
}

export function TrustCard({ issue, open, onToggle }: TrustCardProps) {
  const bodyId = `${issue.id}-details`
  const sourceId = issue.filingIds[0]
  const trail = issue.trailYear
    ? yearLink(issue.trailYear)
    : sourceId && filingLink(sourceId, 'trail')

  return (
    <article id={issue.id} className={`card trust trust-${issue.severity}`}>
      <div className="trust-head">
        <p className="trust-kind">
          <SeverityBadge severity={issue.severity} />
          <span>{issue.category}</span>
        </p>
        <h3>
          <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
            <span>
              <KeepYears text={issue.title} />
            </span>
            <Icon name="chevron" size={18} />
          </button>
        </h3>
        {open && <p className="trust-label">{CARD_LABEL.detected}</p>}
        <p className="trust-finding">
          <KeepYears text={issue.finding} />
        </p>
      </div>
      <Collapse open={open} id={bodyId}>
        {() => (
          <div className="trust-body">
            <div>
              <p className="trust-label">{CARD_LABEL.contains}</p>
              <ul className="filed-values">
                {issue.contains.map((item, i) => (
                  <li key={i} className={item.highlight ? 'is-highlighted' : undefined}>
                    <span>{item.label}</span>
                    <span className="filed-value">{item.value}</span>
                    {item.filingId && <SourceChip id={item.filingId} />}
                  </li>
                ))}
              </ul>
            </div>
            <dl className="trust-reasons">
              <div>
                <dt>{CARD_LABEL.why}</dt>
                <dd>
                  <KeepYears text={issue.whyItMatters} />
                </dd>
              </div>
              <div>
                <dt>{CARD_LABEL.did}</dt>
                <dd>
                  <KeepYears text={issue.treatment} />
                </dd>
              </div>
            </dl>
            <dl className="trust-next">
              <div className="trust-uncertain">
                <dt>
                  <Icon name="question" size={15} />
                  {CARD_LABEL.uncertain}
                </dt>
                <dd>
                  <KeepYears text={issue.uncertain} />
                </dd>
              </div>
              <div className="trust-check">
                <dt>
                  <Icon name="search" size={15} />
                  {CARD_LABEL.check}
                </dt>
                <dd>
                  <KeepYears text={issue.check} />
                </dd>
              </div>
            </dl>
            {(sourceId || trail) && (
              <p className="trust-links">
                {sourceId && (
                  <a className="button" href={filingLink(sourceId, 'source')}>
                    <Icon name="source" />
                    Inspect source
                  </a>
                )}
                {trail && (
                  <a className="button" href={trail}>
                    <Icon name="trail" />
                    Audit trail
                  </a>
                )}
              </p>
            )}
          </div>
        )}
      </Collapse>
    </article>
  )
}
