import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCompact } from '../format/format.ts'
import { compareLink } from '../hooks.ts'
import type { ChartPoint, YearResult } from '../types.ts'
import { axisTicks, formatTick, pickAxisUnit } from './chartData.ts'
import { YearCard } from './YearCard.tsx'

export type Measure = 'revenueInr' | 'profitInr'

interface Box {
  x?: number | string | null
  y?: number | string | null
  width?: number | string | null
  height?: number | string | null
}

const BAR_WIDTH = 44
const YEAR_WIDTH = 72
const AXIS_WIDTH = 44
const LETTER_WIDTH = 6.5

function EmptyYearSlot({ lines, ...box }: Box & { lines: string[] }) {
  const [x, y, width, height] = [box.x, box.y, box.width, box.height].map(Number)
  const slotWidth = Math.min(width - 6, 88)
  const middle = x + width / 2
  return (
    <g className="empty-slot">
      <rect x={middle - slotWidth / 2} y={y} width={slotWidth} height={height} rx={4} />
      <text x={middle} y={y + height / 2 - 14} textAnchor="middle">
        {lines.map((line, i) => (
          <tspan key={line} x={middle} dy={i && 16}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  )
}

// a pale column behind the flagged year, so it is found even when its bar is tiny
function FlaggedYear(box: Box) {
  const [x, y, width, height] = [box.x, box.y, box.width, box.height].map(Number)
  const columnWidth = Math.min(width - 6, 88)
  return (
    <rect
      className="flagged-year"
      x={x + (width - columnWidth) / 2}
      y={y}
      width={columnWidth}
      height={height}
      rx={4}
    />
  )
}

function YearBar({ box, point, value }: { box: Box; point: ChartPoint; value: number | null }) {
  if (value === null) return null
  const x = Number(box.x)
  const width = Number(box.width)
  // a loss can arrive with a negative height, so work from the real top edge
  const top = Math.min(Number(box.y), Number(box.y) + Number(box.height))
  const height = Math.abs(Number(box.height))
  const isLoss = value < 0
  const middle = x + width / 2
  // labels stack away from the bar: upwards for a profit, downwards for a loss
  const lineY = (line: number) => (isLoss ? top + height + 16 + line * 16 : top - 8 - line * 16)

  return (
    <g
      data-year={point.financialYear}
      className={`bar ${isLoss ? 'bar-loss' : ''} ${point.flagged ? 'bar-flagged' : ''}`}
    >
      <rect className="bar-fill" x={x} y={top} width={width} height={height} />
      {point.flagged && (
        <rect className="bar-outline" x={x - 4} y={top - 4} width={width + 8} height={height + 4} rx={2} />
      )}
      {point.flagged ? (
        <text className="bar-label bar-label-flagged" textAnchor="middle">
          <tspan x={middle} y={isLoss ? lineY(0) : lineY(1) - 4}>{formatCompact(value)}</tspan>
          <tspan x={middle} y={isLoss ? lineY(1) : lineY(0) - 4}>as filed</tspan>
        </text>
      ) : (
        <text className="bar-label" x={middle} y={lineY(0)} textAnchor="middle">
          {formatCompact(value)}
        </text>
      )}
      {point.state === 'revised' && (
        <a
          className="revised-mark"
          href={compareLink(point.financialYear)}
          aria-label={`${point.label} was revised. Compare both versions`}
        >
          <rect x={middle - 28} y={lineY(1) - 13} width={56} height={18} rx={4} />
          <text x={middle} y={lineY(1)} textAnchor="middle">
            Revised
          </text>
        </a>
      )}
    </g>
  )
}

interface YearChartProps {
  title: string
  measure: Measure
  points: ChartPoint[]
  years: YearResult[]
  height: number
}

export function YearChart({ title, measure, points, years, height }: YearChartProps) {
  const values = points.map((p) => p[measure])
  const unit = pickAxisUnit(values)
  const ticks = axisTicks(values, unit)
  // a bar that isn't there could be read as zero, so every empty year says why
  const empty = points.filter((p) => p[measure] === null)

  // very large amounts need more room than usual
  const longest = (texts: string[]) => Math.max(0, ...texts.map((t) => t.length)) * LETTER_WIDTH
  const axisWidth = Math.max(AXIS_WIDTH, longest(ticks.map((t) => formatTick(t, unit))) + 14)
  const labelWidth = longest(values.map((v) => (v === null ? '' : formatCompact(v)))) + 4
  const yearWidth = points.length > 12 ? Math.max(YEAR_WIDTH, labelWidth) : labelWidth

  return (
    <figure className="chart">
      <figcaption>
        <span>
          <strong>{title}</strong> by financial year, {unit.name}
        </span>
        {values.some((v) => v !== null && v < 0) && (
          <span className="chart-key">
            <span className="key-profit">Profit, above the line</span>
            <span className="key-loss">Loss, below the line</span>
          </span>
        )}
      </figcaption>
      {/* a wide chart can be scrolled with the arrow keys too */}
      <div
        className="chart-scroll"
        {...(points.length > 12 && {
          tabIndex: 0,
          role: 'group',
          'aria-label': `${title} chart, scrolls sideways`,
        })}
      >
        <div style={{ minWidth: Math.ceil(points.length * yearWidth + axisWidth) }}>
          <ResponsiveContainer width="100%" height={height}>
            <BarChart
              data={points}
              margin={{ top: 48, right: 8, bottom: 4, left: 0 }}
              accessibilityLayer
              title={`${title} by financial year. The same figures are in the table below.`}
            >
              <CartesianGrid vertical={false} className="chart-grid" />
              <XAxis dataKey="label" interval={0} tickLine={false} height={28} />
              <YAxis
                width={axisWidth}
                ticks={ticks}
                domain={[ticks[0], ticks[ticks.length - 1]]}
                tickFormatter={(value: number) => formatTick(value, unit)}
                tickLine={false}
                axisLine={false}
              />
              {points
                .filter((p) => p.flagged)
                .map((p) => (
                  <ReferenceArea
                    key={p.financialYear}
                    x1={p.label}
                    x2={p.label}
                    ifOverflow="visible"
                    shape={FlaggedYear}
                  />
                ))}
              {empty.map((p) => (
                <ReferenceArea
                  key={p.financialYear}
                  x1={p.label}
                  x2={p.label}
                  ifOverflow="visible"
                  shape={(box: Box) => (
                    <EmptyYearSlot
                      {...box}
                      lines={
                        p.state === 'missing'
                          ? ['No', 'accounts', 'in this file']
                          : ['No', 'usable', 'figure']
                      }
                    />
                  )}
                />
              ))}
              <Tooltip
                cursor={{ className: 'chart-cursor' }}
                isAnimationActive={false}
                filterNull={false}
                content={({ active, label }) => {
                  const year = years[points.findIndex((p) => p.label === label)]
                  return active && year ? <YearCard year={year} /> : null
                }}
              />
              <Bar
                dataKey={measure}
                maxBarSize={BAR_WIDTH}
                isAnimationActive={false}
                shape={(bar) => {
                  // not points[bar.index]: recharts skips empty years when it counts bars
                  const point = bar.payload as ChartPoint
                  return <YearBar box={bar} point={point} value={point[measure]} />
                }}
              />
              <ReferenceLine y={0} className="chart-zero" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </figure>
  )
}
