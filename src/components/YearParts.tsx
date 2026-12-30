import { EMPTY } from '../copy.ts'
import { compareLink } from '../hooks.ts'
import type { Money, YearResult } from '../types.ts'
import { Icon } from './Icon.tsx'
import { OriginalValue } from './OriginalValue.tsx'

// the parts of a year that the table and the phone list both show

export function Amount({ money }: { money: Money | null }) {
  if (!money) return <span className="quiet">{EMPTY.noFigure}</span>
  return (
    <span className={money.inr < 0 ? 'is-loss' : undefined}>
      {money.inr < 0 && <small>loss</small>} <OriginalValue money={money} full />
    </span>
  )
}

export function YearMarks({ year }: { year: YearResult }) {
  return (
    <>
      {year.flagged && (
        <span className="mark caution">
          <Icon name="alert" size={13} /> Flagged
        </span>
      )}
      {year.state === 'revised' && (
        <a className="mark" href={compareLink(year.financialYear)}>
          <Icon name="replaced" size={13} /> Revised
        </a>
      )}
    </>
  )
}
