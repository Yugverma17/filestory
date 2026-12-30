// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { toChartPoints } from '../src/charts/chartData.ts'
import { YearChart } from '../src/charts/YearChart.tsx'
import { build, rawText } from './helpers.ts'

// jsdom has no layout, so tell the chart how big it is
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { value: 1000 })
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { value: 300 })
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
afterEach(cleanup)

const { years } = build(rawText)
const points = toChartPoints(years)

function centre(rect: Element): number {
  return Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) / 2
}

// recharts skips empty years when it numbers the bars, which once put every
// label after the gap on the wrong bar
test('every bar sits above its own year', async () => {
  const { container } = render(
    <YearChart title="Revenue" measure="revenueInr" points={points} years={years} height={300} />,
  )
  await waitFor(() => expect(container.querySelectorAll('.bar')).toHaveLength(8))
  const findTicks = () =>
    [...container.querySelectorAll('.recharts-cartesian-axis-tick-value')].filter((t) =>
      t.textContent!.startsWith('FY'),
    )
  await waitFor(() => expect(findTicks()).toHaveLength(9))
  const ticks = findTicks()
  const positions = new Map(ticks.map((t) => [t.textContent, Number(t.getAttribute('x'))]))
  expect(positions.size).toBe(9)

  const bars = [...container.querySelectorAll('.bar')]
  expect(bars).toHaveLength(8)
  for (const bar of bars) {
    const year = `FY${bar.getAttribute('data-year')}`
    expect(centre(bar.querySelector('.bar-fill')!), year).toBeCloseTo(positions.get(year)!, 0)
  }

  const slot = container.querySelector('.empty-slot rect')!
  expect(centre(slot)).toBeCloseTo(positions.get('FY2020-21')!, 0)
})

test('bar heights follow the filed values', async () => {
  const { container } = render(
    <YearChart title="Revenue" measure="revenueInr" points={points} years={years} height={300} />,
  )
  await waitFor(() => expect(container.querySelectorAll('.bar')).toHaveLength(8))
  const height = (year: string) =>
    Number(container.querySelector(`[data-year="${year}"] .bar-fill`)!.getAttribute('height'))
  expect(height('2024-25') / height('2022-23')).toBeCloseTo(112460000 / 63800000, 2)
  expect(height('2023-24') / height('2024-25')).toBeCloseTo(891000 / 112460000, 2)
  expect(container.querySelector('.bar-flagged')!.getAttribute('data-year')).toBe('2023-24')
  expect(container.querySelector('.bar-flagged')!.textContent).toContain('as filed')
})

test('losses go below the zero line', async () => {
  const { container } = render(
    <YearChart title="Profit" measure="profitInr" points={points} years={years} height={300} />,
  )
  await waitFor(() => expect(container.querySelectorAll('.bar')).toHaveLength(8))
  const losses = [...container.querySelectorAll('.bar-loss')]
  expect(losses.map((b) => b.getAttribute('data-year'))).toEqual(['2016-17', '2019-20'])
  const zero = Number(container.querySelector('.recharts-reference-line line')!.getAttribute('y1'))
  for (const loss of losses) {
    expect(Number(loss.querySelector('.bar-fill')!.getAttribute('y'))).toBeCloseTo(zero, 0)
  }
})

test('labels of a revised or flagged loss stay below the bar', async () => {
  const loss = points.map((p) => {
    if (p.financialYear === '2018-19') return { ...p, profitInr: -1500000, state: 'revised' as const }
    return p.financialYear === '2022-23' ? { ...p, profitInr: -2000000, flagged: true } : p
  })
  const { container } = render(
    <YearChart title="Profit" measure="profitInr" points={loss} years={years} height={300} />,
  )
  await waitFor(() => expect(container.querySelectorAll('.bar')).toHaveLength(8))
  for (const year of ['2018-19', '2022-23']) {
    const bar = container.querySelector(`[data-year="${year}"]`)!
    const fill = bar.querySelector('.bar-fill')!
    const bottom = Number(fill.getAttribute('y')) + Number(fill.getAttribute('height'))
    const lines = [...bar.querySelectorAll('text[y], tspan[y]')].map((t) => Number(t.getAttribute('y')))
    expect(lines).toHaveLength(2)
    // the letters are drawn above this line, so it has to be a full line lower than the bar
    for (const y of lines) expect(y - bottom, year).toBeGreaterThanOrEqual(12)
    expect(new Set(lines).size).toBe(2)
  }
})
