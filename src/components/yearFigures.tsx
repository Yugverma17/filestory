import type { ReactNode } from 'react'
import { marginTip, reasonText, TIPS } from '../copy.ts'
import { formatInr, formatPct } from '../format/format.ts'
import type { Calc, CompanyView, YearResult } from '../types.ts'
import { Movement } from './Movement.tsx'
import { KeepYears } from './StoryText.tsx'
import { Tip } from './Tip.tsx'

// the changes of each year, or the reason there is none. used by the table and the phone list

export interface YearFigures {
  year: YearResult
  margin: ReactNode
  growth: ReactNode
  profitChange: ReactNode
  // set when neither change can be shown, for the same reason
  noChange: ReactNode | null
  sourceIds: string[]
}

export function yearFigures({ years, register }: CompanyView): YearFigures[] {
  // when a change can't be shown, this says why
  function whyNot(calc: Calc, index: number): string | null {
    if (calc.ok) return calc.usesFlaggedYear ? 'Uses a flagged year' : null
    const previous = years[index - 1]
    return reasonText(calc.reason, previous?.state === 'missing' ? previous.financialYear : null)
  }
  const reason = (text: string) => (
    <span className="quiet">
      <KeepYears text={text} />
    </span>
  )
  const change = (calc: Calc, index: number, show: (value: number) => string) =>
    calc.ok && !calc.usesFlaggedYear ? (
      <Movement change={calc.value}>{show(calc.value)}</Movement>
    ) : (
      reason(whyNot(calc, index)!)
    )

  return years.map((year, i) => {
    const { marginPct, revenueGrowthPct, profitChangeInr } = year
    const noGrowth = whyNot(revenueGrowthPct, i)
    const versions = register.filter((f) => year.versionKeys.includes(f.recordKey))
    return {
      year,
      margin: marginPct.ok ? formatPct(marginPct.value) : reason(reasonText(marginPct.reason, null)),
      growth: (
        <>
          {change(revenueGrowthPct, i, (v) => formatPct(v, true))}
          {year.growthFromShortYear && revenueGrowthPct.ok && (
            <small className="cell-note">from a short year</small>
          )}
        </>
      ),
      profitChange: change(profitChangeInr, i, (v) => formatInr(v, true)),
      noChange: noGrowth && noGrowth === whyNot(profitChangeInr, i) ? reason(noGrowth) : null,
      sourceIds: year.sourceFilingId
        ? [year.sourceFilingId]
        : [...new Set(versions.map((f) => f.id))],
    }
  })
}

export function figureNames(years: YearResult[]) {
  const latest = years.findLast((y) => y.marginPct.ok && !y.flagged)?.marginPct
  return {
    margin: <Tip text={marginTip(latest?.ok ? latest.value : null)}>Margin</Tip>,
    growth: <Tip text={TIPS.growth}>Revenue growth</Tip>,
    profitChange: <Tip text={TIPS.profitChange}>Change in profit</Tip>,
  }
}
