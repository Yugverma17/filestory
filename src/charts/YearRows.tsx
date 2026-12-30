import { useState } from 'react'
import { Icon } from '../components/Icon.tsx'
import { formatCompact } from '../format/format.ts'
import { compareLink } from '../hooks.ts'
import type { ChartPoint } from '../types.ts'
import type { Measure } from './YearChart.tsx'

const TABS: [Measure, string][] = [
  ['revenueInr', 'Revenue'],
  ['profitInr', 'Profit'],
]

// the phone version of the charts: one row per year
export function YearRows({ points }: { points: ChartPoint[] }) {
  const [measure, setMeasure] = useState<Measure>('revenueInr')
  const values = points.map((p) => p[measure] ?? 0)
  const top = Math.max(0, ...values)
  const range = top - Math.min(0, ...values) || 1
  const zero = ((range - top) / range) * 100

  return (
    <div className="year-rows">
      <div className="switch" role="group" aria-label="Show">
        {TABS.map(([key, name]) => (
          <button
            key={key}
            type="button"
            aria-pressed={measure === key}
            onClick={() => setMeasure(key)}
          >
            {name}
          </button>
        ))}
      </div>
      <ul>
        {points.map((point) => {
          const value = point[measure]
          const size = (Math.abs(value ?? 0) / range) * 100
          const isLoss = value !== null && value < 0
          return (
            <li key={point.financialYear}>
              <span className="row-year">{point.label}</span>
              {point.state === 'missing' ? (
                <span className="row-gap">No accounts in this file</span>
              ) : (
                <>
                  <span className="row-track">
                    <span
                      className={`row-bar ${isLoss ? 'is-loss' : ''} ${point.flagged ? 'is-flagged' : ''} ${measure}`}
                      style={{ left: `${isLoss ? zero - size : zero}%`, width: `${size}%` }}
                    />
                    {zero > 0 && <span className="row-zero" style={{ left: `${zero}%` }} />}
                  </span>
                  <span className="row-value">
                    {value === null ? 'No figure' : formatCompact(value)}
                    {isLoss && <small>loss</small>}
                    {point.flagged && (
                      <small className="caution">
                        <Icon name="alert" size={12} /> as filed
                      </small>
                    )}
                    {point.state === 'revised' && (
                      <a className="row-revised" href={compareLink(point.financialYear)}>
                        Revised
                      </a>
                    )}
                  </span>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
