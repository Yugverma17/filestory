import { EMPTY, SEVERITY_LABEL } from '../copy.ts'
import { formatCompact, formatFy } from '../format/format.ts'
import type { Issue, YearResult } from '../types.ts'
import { Icon } from './Icon.tsx'
import { SourceChip } from './SourceChip.tsx'
import { KeepYears } from './StoryText.tsx'

function NotesLink() {
  return (
    <a className="text-link" href="#data-notes">
      See all data notes
      <Icon name="chevron" size={14} />
    </a>
  )
}

interface PriorityNoticeProps {
  issue: Issue | null
  notes: number
  years: YearResult[]
}

export function PriorityNotice({ issue, notes, years }: PriorityNoticeProps) {
  if (!issue) {
    return (
      <aside className="priority priority-clear" aria-label="Data notes">
        <p>{notes > 0 ? EMPTY.smallNotes(notes) : EMPTY.noIssues}</p>
        {notes > 0 && <NotesLink />}
      </aside>
    )
  }
  const around = years.filter((y) => y.revenue && issue.financialYears.includes(y.financialYear))
  const flagged = around.find((y) => y.flagged)

  return (
    <aside className="priority priority-check" aria-labelledby="priority-title">
      <p className="eyebrow priority-label">
        <Icon name="alert" />
        {SEVERITY_LABEL[issue.severity]}
      </p>
      <h2 id="priority-title">
        <KeepYears text={issue.title} />
      </h2>
      {flagged ? (
        <>
          <dl className="priority-years">
            {around.map((year) => (
              <div key={year.financialYear} className={year.flagged ? 'is-flagged' : undefined}>
                <dt>
                  {year.flagged && <Icon name="alert" size={14} />}
                  {formatFy(year.financialYear)}
                </dt>
                <dd>{formatCompact(year.revenue!.inr)}</dd>
              </div>
            ))}
          </dl>
          <p className="priority-foot">
            Filed revenue, shown as filed. <SourceChip id={flagged.sourceFilingId!} />
          </p>
        </>
      ) : (
        <p>
          <KeepYears text={issue.finding} />
        </p>
      )}
      <NotesLink />
    </aside>
  )
}
