// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../src/App.tsx'
import { CopyButton } from '../src/components/CopyButton.tsx'
import { ErrorBoundary } from '../src/components/LoadError.tsx'
import { fixtures } from './fixtures/index.ts'
import { page, setUpPage } from './page.ts'

setUpPage()

const errors: string[] = []
beforeEach(() => {
  errors.length = 0
  vi.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args.map(String).join(' ')))
})
afterEach(() => vi.restoreAllMocks())

// everything a reader sees. the raw record is the user's own text, so it may say "null"
function visibleText(container: Element): string {
  const copy = container.cloneNode(true) as Element
  copy.querySelectorAll('.raw').forEach((raw) => raw.remove())
  return copy.textContent!
}

function openEverything(container: Element) {
  const buttons = () =>
    [...container.querySelectorAll<HTMLElement>('main button[aria-expanded=false]')].slice(0, 60)
  for (let round = 0; round < 3; round++) buttons().forEach((button) => fireEvent.click(button))
}

test.each(Object.keys(fixtures))('%s: the page shows content and no broken values', (name) => {
  for (const narrow of [true, false]) {
    page.narrow = narrow
    const { container } = render(<App text={fixtures[name]} />)
    expect(container.querySelector('h1')!.textContent).toBeTruthy()
    openEverything(container)
    const text = visibleText(container)
    expect(text).not.toMatch(/\b(NaN|Infinity|undefined|null)\b|∞|\[object/)
    expect(container.querySelector('script, img, b, svg[onload]')).toBeNull()

    const events = [...container.querySelectorAll('.event')].map((e) => e.textContent)
    if (name !== 'long-500') expect(new Set(events).size).toBe(events.length)
    // react warns here when two items share a key, which can repeat or lose rows
    expect(errors).toEqual([])
    cleanup()
  }
})

test.each(['same-id', 'huge-values', 'html', 'missing-ids', 'three-versions', 'text-numbers', 'future-dates'])(
  '%s: every filing and year opens in the drawer',
  (name) => {
    page.narrow = true
    const { container } = render(<App text={fixtures[name]} />)
    const links = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href')!)
    const targets = [...new Set(links.filter((l) => /^#(filing|year|compare)\//.test(l)))]
    expect(targets.length).toBeGreaterThan(1)
    for (const target of targets) {
      for (const tab of target.startsWith('#filing') ? ['', '/source', '/trail'] : ['']) {
        window.location.hash = target + tab
        fireEvent(window, new Event('hashchange'))
        const drawer = container.querySelector('dialog')!
        expect(drawer.open).toBe(true)
        expect(drawer.querySelector('h2')!.textContent).not.toMatch(/No filing|isn’t covered/)
        expect(visibleText(drawer), target + tab).not.toMatch(/\b(NaN|Infinity|undefined|null)\b|∞/)
      }
    }
    expect(errors).toEqual([])
  },
)

test('two filings that share an id are both shown when it is opened', () => {
  page.narrow = true
  const { container } = render(<App text={fixtures['same-id']} />)
  window.location.hash = '#filing/A1'
  fireEvent(window, new Event('hashchange'))
  const overview = container.querySelector('#panel-overview')!.textContent!
  expect(overview).toContain('₹1,00,00,000')
  expect(overview).toContain('₹1,50,00,000')
})

test('an empty file does not talk about filters', () => {
  const { container } = render(<App text={fixtures['empty-filings']} />)
  expect(container.textContent).not.toContain('No filings match these filters.')
  expect(container.textContent).toContain('0 filings')
})

test('searching for "null" does not find every filing', () => {
  const { container } = render(<App text={fixtures['unknown-types']} />)
  const search = container.querySelector('.register-filters input')!
  fireEvent.change(search, { target: { value: 'null' } })
  expect(container.querySelectorAll('.register .cell-id')).toHaveLength(0)
  fireEvent.change(search, { target: { value: 'auditor' } })
  expect(container.querySelectorAll('.register .cell-id')).toHaveLength(1)
})

test('the count says how many filings match', () => {
  const { container } = render(<App text={fixtures['long-500']} />)
  const count = () => container.querySelector('.register-count')!.textContent
  fireEvent.change(container.querySelector('.register-filters input')!, { target: { value: 'annual return' } })
  expect(count()).toContain('of 32 matching')
})

test('an unexpected crash shows a message and not a blank page', () => {
  const Broken = () => {
    throw new Error('broken')
  }
  const { container } = render(<ErrorBoundary><Broken /></ErrorBoundary>)
  expect(container.querySelector('h1')!.textContent).toBe('We couldn’t read this file')
  expect(container.querySelector('button')!.textContent).toBe('Try again')
})

test('copying says so when the browser does not allow it', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error()) } })
  const { container } = render(<CopyButton label="Copy record" done="Copied" text={() => 'x'} />)
  fireEvent.click(container.querySelector('button')!)
  await waitFor(() => expect(container.textContent).toContain('Couldn’t copy'))
  vi.unstubAllGlobals()
})

test('the first screen never says nothing needs checking when there are notes', () => {
  const notice = (name: string) => {
    const { container } = render(<App text={fixtures[name]} />)
    const text = container.querySelector('.priority')?.textContent ?? null
    cleanup()
    return text
  }
  expect(notice('long-500')).toMatch(/^Nothing major to check first\. There are \d+ smaller notes\./)
  expect(notice('empty-filings')).toBeNull()
})
