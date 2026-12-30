import { CRORE, LAKH, LAKH_CRORE, formatFy, formatNumber } from '../format/format.ts'
import type { ChartPoint, YearResult } from '../types.ts'

export function toChartPoints(years: YearResult[]): ChartPoint[] {
  return years.map((year) => ({
    financialYear: year.financialYear,
    label: formatFy(year.financialYear),
    revenueInr: year.revenue?.inr ?? null,
    profitInr: year.profit?.inr ?? null,
    state: year.state,
    flagged: year.flagged,
    sourceFilingId: year.sourceFilingId,
  }))
}

export interface AxisUnit {
  size: number
  name: string
}

export function pickAxisUnit(values: (number | null)[]): AxisUnit {
  const largest = Math.max(0, ...values.map((v) => Math.abs(v ?? 0)))
  if (largest >= LAKH_CRORE) return { size: LAKH_CRORE, name: '₹ lakh crore' }
  if (largest >= CRORE) return { size: CRORE, name: '₹ crore' }
  if (largest >= LAKH) return { size: LAKH, name: '₹ lakh' }
  return { size: 1, name: '₹' }
}

// round steps like 1, 2, 3 or 5, always including zero
export function axisTicks(values: (number | null)[], unit: AxisUnit): number[] {
  const numbers = values.filter((v) => v !== null)
  const top = Math.max(0, ...numbers) / unit.size
  const bottom = Math.min(0, ...numbers) / unit.size
  const range = top - bottom
  if (range === 0) return [0, unit.size]
  const rough = range / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 3, 4, 5, 10].map((n) => n * power).find((s) => s >= rough)!
  const ticks: number[] = []
  for (let i = Math.floor(bottom / step); i <= Math.ceil(top / step); i++) {
    ticks.push(i * step * unit.size)
  }
  return ticks
}

export function formatTick(value: number, unit: AxisUnit): string {
  const text = formatNumber(Math.abs(value) / unit.size)
  return value < 0 ? `\u2212${text}` : text
}
