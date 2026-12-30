import type { ReactNode } from 'react'
import { EMPTY, marginTip } from '../copy.ts'
import { formatCompact, formatFy, formatPct, listYears } from '../format/format.ts'
import type { Calc, CompanyView, YearResult } from '../types.ts'
import { OriginalValue } from './OriginalValue.tsx'
import { Movement } from './Movement.tsx'
import { SourceChip } from './SourceChip.tsx'
import { Tip } from './Tip.tsx'

interface MetricTileProps {
  label: ReactNode
  value: ReactNode
  period: string
  source: ReactNode
  comparison?: ReactNode
}

// words take more room than a number, so they are smaller
function NoFigure({ text }: { text: string }) {
  return <span className="no-figure">{text}</span>
}

function MetricTile({ label, value, period, source, comparison }: MetricTileProps) {
  return (
    <div className="tile">
      <dt>{label}</dt>
      <dd>
        <span className="tile-value">{value}</span>
        <span className="tile-meta">
          {period} {source}
        </span>
        {comparison}
      </dd>
    </div>
  )
}

// a change that involves a flagged year is never shown as a number
function compare(
  calc: Calc,
  previous: YearResult | undefined,
  show: (value: number) => string,
) {
  if (!previous || !calc.ok) return null
  const year = <span className="nowrap">{formatFy(previous.financialYear)}</span>
  if (calc.usesFlaggedYear) return <span className="tile-note">Not compared: {year} is flagged</span>
  return (
    <span className="tile-change">
      <Movement change={calc.value}>{show(calc.value)}</Movement>{' '}
      on {year}
    </span>
  )
}

export function HighlightRow({ view }: { view: CompanyView }) {
  const { highlights, years } = view
  // the story and the next section already say why there are no figures
  if (years.length === 0) return null

  const index = years.findIndex((y) => y.financialYear === highlights.latestYear)
  const latest = index >= 0 ? years[index] : null
  const previous = years[index - 1]
  const period = latest ? formatFy(latest.financialYear) : ''
  const source = latest?.sourceFilingId ? <SourceChip id={latest.sourceFilingId} /> : null

  return (
    <section aria-label="Highlights">
      {!latest && <p className="empty">{EMPTY.noUsableYear}</p>}
      <dl className="tiles">
        {latest && (
          <>
            <MetricTile
              label="Revenue"
              value={<OriginalValue money={latest.revenue!} />}
              period={period}
              source={source}
              comparison={compare(latest.revenueGrowthPct, previous, (v) => formatPct(v, true))}
            />
            <MetricTile
              label={latest.profit && latest.profit.inr < 0 ? 'Loss' : 'Profit'}
              value={latest.profit ? <OriginalValue money={latest.profit} /> : <NoFigure text={EMPTY.noFigure} />}
              period={period}
              source={source}
              comparison={compare(latest.profitChangeInr, previous, (v) => formatCompact(v, true))}
            />
            <MetricTile
              label={
                <Tip text={marginTip(latest.marginPct.ok ? latest.marginPct.value : null)}>
                  Margin
                </Tip>
              }
              value={latest.marginPct.ok ? formatPct(latest.marginPct.value) : <NoFigure text="Not applicable" />}
              period={period}
              source={source}
            />
          </>
        )}
        <MetricTile
          label="Accounts in file"
          value={
            <>
              {`${highlights.yearsWithAccounts} of ${highlights.yearsInRange}`}{' '}
              <span className="tile-unit">years</span>
            </>
          }
          period={
            highlights.missingYears.length > 0
              ? `${listYears(highlights.missingYears)} absent`
              : 'No gaps'
          }
          source={
            <a className="text-link" href="#financials">
              See coverage
            </a>
          }
        />
      </dl>
    </section>
  )
}
