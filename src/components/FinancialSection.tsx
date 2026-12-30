import { lazy, Suspense } from 'react'
import { toChartPoints } from '../charts/chartData.ts'
import { YearRows } from '../charts/YearRows.tsx'
import { EMPTY } from '../copy.ts'
import type { ChartPoint, CompanyView, YearResult } from '../types.ts'
import { ChartBoundary, ChartSkeleton } from './ChartSkeleton.tsx'
import { NoYears } from './NoYears.tsx'
import { Section } from './Section.tsx'
import { YearList } from './YearList.tsx'
import { YearStories } from './YearStories.tsx'
import { YearTable } from './YearTable.tsx'

// phones use the simple rows, so they never have to download the chart library
const YearChart = lazy(() =>
  import('../charts/YearChart.tsx').then((module) => ({ default: module.YearChart })),
)

interface ChartProps {
  points: ChartPoint[]
  years: YearResult[]
}

function RevenueChart(props: ChartProps) {
  return <YearChart title="Revenue" measure="revenueInr" height={330} {...props} />
}

function ProfitChart(props: ChartProps) {
  return <YearChart title="Profit" measure="profitInr" height={300} {...props} />
}

export function FinancialSection({ view, narrow }: { view: CompanyView; narrow: boolean }) {
  const { years } = view
  const points = toChartPoints(years)
  return (
    <Section
      id="financials"
      title="Revenue and profit"
      intro="Each year is one set of accounts, as filed and converted to rupees."
    >
      {years.length === 0 && <NoYears view={view} />}
      {years.length === 1 && <p className="empty">{EMPTY.oneYear}</p>}
      {years.length > 1 &&
        (narrow ? (
          <YearRows points={points} />
        ) : (
          <div className="card charts">
            <ChartBoundary>
              <Suspense fallback={<ChartSkeleton years={years.length} />}>
                <RevenueChart points={points} years={years} />
                <ProfitChart points={points} years={years} />
              </Suspense>
            </ChartBoundary>
          </div>
        ))}
      {years.length > 0 && narrow && <YearList view={view} />}
      {years.length > 0 && !narrow && (
        <>
          <YearStories stories={view.yearStories} />
          <YearTable view={view} />
        </>
      )}
    </Section>
  )
}
