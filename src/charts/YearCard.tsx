import { EMPTY, EVENTS, reasonText } from '../copy.ts'
import { countWord, formatFy, formatInr, formatPct } from '../format/format.ts'
import type { YearResult } from '../types.ts'

// shown when you point at a year in a chart
export function YearCard({ year }: { year: YearResult }) {
  return (
    <div className="year-card">
      <strong>{formatFy(year.financialYear)}</strong>
      {year.state === 'missing' ? (
        <p>No accounts in this file</p>
      ) : (
        <dl>
          <dt>Revenue</dt>
          <dd>{year.revenue ? formatInr(year.revenue.inr) : EMPTY.noFigure}</dd>
          <dt>{year.profit && year.profit.inr < 0 ? 'Loss' : 'Profit'}</dt>
          <dd>{year.profit ? formatInr(year.profit.inr) : EMPTY.noFigure}</dd>
          <dt>Margin</dt>
          <dd>
            {year.marginPct.ok
              ? formatPct(year.marginPct.value)
              : reasonText(year.marginPct.reason, year.financialYear)}
          </dd>
          <dt>Source</dt>
          <dd className="mono">{year.sourceFilingId ?? `${countWord(year.versionKeys.length)} versions`}</dd>
        </dl>
      )}
      {year.flagged && <p>{EVENTS.flagged}</p>}
      {year.state === 'revised' && <p>Revised version used.</p>}
    </div>
  )
}
