import { cleanup } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, vi } from 'vitest'

export const page = { narrow: false }

// the few browser features that jsdom doesn't have
export function setUpPage() {
  // the page loads the charts when it needs them. in a test that meant the first one sat
  // waiting for the chart library, which took seconds on a busy computer
  beforeAll(() => import('../src/charts/YearChart.tsx'), 60_000)

  beforeEach(() => {
    page.narrow = false
    window.location.hash = ''
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.stubGlobal('matchMedia', () => ({
      matches: page.narrow,
      addEventListener() {},
      removeEventListener() {},
    }))
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '')
    }
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  })
  afterEach(cleanup)
}
