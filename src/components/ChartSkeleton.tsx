import { Component, type ReactNode } from 'react'
import { EMPTY } from '../copy.ts'

// every bar is the same height, so nobody reads a trend into it
export function ChartSkeleton({ years }: { years: number }) {
  const bars = Array.from({ length: Math.min(years, 12) }, (_, i) => <span key={i} />)
  return (
    <div className="chart-loading" role="status">
      <p>Loading the charts</p>
      <div className="skeleton skeleton-revenue">{bars}</div>
      <div className="skeleton skeleton-profit">{bars}</div>
    </div>
  )
}

// if the chart code can't be downloaded, the rest of the page carries on without it
export class ChartBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <p className="empty">{EMPTY.noCharts}</p> : this.props.children
  }
}
