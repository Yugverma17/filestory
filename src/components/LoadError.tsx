import { Component, type ReactNode } from 'react'
import { EMPTY, PRODUCT } from '../copy.ts'

export function LoadError({ message }: { message: string }) {
  return (
    <main className="load-error">
      <p className="brand-name">{PRODUCT.name}</p>
      <h1>{EMPTY.badFile}</h1>
      <p>{message}</p>
      <button type="button" className="button" onClick={() => window.location.reload()}>
        Try again
      </button>
    </main>
  )
}

// anything unexpected ends up here, so the page is never just blank
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <LoadError message={EMPTY.crashed} /> : this.props.children
  }
}
