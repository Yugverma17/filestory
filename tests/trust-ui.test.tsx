// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { CompanyPage } from '../src/components/CompanyPage.tsx'
import { CARD_LABEL, DATA_NOTES_INTRO, STAGE_TEXT } from '../src/copy.ts'
import { BANNED, build, rawText } from './helpers.ts'
import { setUpPage } from './page.ts'

setUpPage()

const view = build(rawText)
const show = (hash = '') => {
  window.location.hash = hash
  return render(<CompanyPage view={view} />)
}
const card = (id: string) => document.getElementById(id)!

test('four notes first, the rest after a click', () => {
  show()
  const notes = document.getElementById('data-notes')!
  expect(notes.querySelectorAll('.trust')).toHaveLength(4)
  expect(document.body.textContent!.split(DATA_NOTES_INTRO)).toHaveLength(2)
  fireEvent.click(within(notes).getByText('Show 10 more notes'))
  expect(notes.querySelectorAll('.trust')).toHaveLength(view.issues.length)
})

test('the first card is open and shows all six parts, the others open on click', () => {
  show()
  const [first, second] = view.issues
  for (const label of Object.values(CARD_LABEL)) expect(card(first.id)).toHaveTextContent(label)
  for (const text of [first.finding, first.uncertain, first.check, '8.91 lakhs']) {
    expect(card(first.id)).toHaveTextContent(text)
  }
  const button = within(card(second.id)).getByRole('button')
  expect(button).toHaveAttribute('aria-expanded', 'false')
  expect(card(second.id)).not.toHaveTextContent(second.check)
  fireEvent.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(card(second.id)).toHaveTextContent(second.check)
})

test('a link to a folded note opens it', async () => {
  const last = view.issues.at(-1)!
  show(`#${last.id}`)
  await waitFor(() => expect(card(last.id)).toHaveTextContent(last.check))
})

test('inspect source shows both copies exactly and copies the record', async () => {
  const writeText = vi.fn(async () => {})
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  show('#filing/S1081/source')
  const panel = await screen.findByRole('tabpanel', { name: 'Inspect source' })
  const copies = view.register.filter((f) => f.id === 'S1081')
  expect([...panel.querySelectorAll('.raw')].map((e) => e.textContent)).toEqual(
    copies.map((f) => f.source.text),
  )
  expect([...panel.querySelectorAll('mark')].map((e) => e.textContent)).toEqual(['29/10/2019', '2019-10-29'])
  expect(panel).toHaveTextContent('One field differs: Filed date')
  fireEvent.click(within(panel).getByRole('button', { name: 'Copy record 1' }))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(copies[0].source.text))
})

test('the tabs work with the arrow keys and change the address', async () => {
  show('#filing/S1239')
  const overview = await screen.findByRole('tab', { name: 'Overview' })
  fireEvent.keyDown(overview, { key: 'ArrowRight' })
  expect(screen.getByRole('tab', { name: 'Inspect source' })).toHaveFocus()
  expect(window.location.hash).toBe('#filing/S1239/source')
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Inspect source' }), { key: 'ArrowRight' })
  expect(screen.getByRole('tabpanel')).toHaveTextContent('8.91 lakhs')
  expect(window.location.hash).toBe('#filing/S1239/trail')
})

test('the audit trail shows five steps with details on click', async () => {
  show('#year/2021-22')
  const drawer = await screen.findByRole('dialog')
  const headings = within(drawer).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
  expect(headings).toEqual(Object.values(STAGE_TEXT).map((s) => s.name))
  expect(drawer).toHaveTextContent('S1166becomessuperseded by S1171')
  expect(drawer).not.toHaveTextContent('412.9 × 1,00,000')
  const conversion = within(drawer).getAllByRole('button', { name: 'Show details' })[2]
  fireEvent.click(conversion)
  expect(drawer).toHaveTextContent('412.9 × 1,00,000 = ₹4,12,90,000')
})

test('banned words are nowhere on the page, with everything open', async () => {
  const { container } = show('#filing/S1239/trail')
  await screen.findByRole('dialog')
  fireEvent.click(screen.getByText('Show 10 more notes'))
  // opens every note and every step
  for (const b of container.querySelectorAll('.trust button[aria-expanded=false], .more')) fireEvent.click(b)
  expect(container.querySelectorAll('.trust-check')).toHaveLength(view.issues.length)
  expect(container.textContent).not.toMatch(BANNED)
})

test('what the audit trail says will be on the page really is there', async () => {
  // the charts need a size before they draw anything
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300)
  const { container } = render(<CompanyPage view={view} />)
  await waitFor(() => expect(container.querySelectorAll('.chart .bar')).toHaveLength(16))
  fireEvent.click(screen.getByText('Show all 18 filings'))
  const inside = (selector: string) => container.querySelector(selector)!.textContent!
  const yearRow = (year: string) =>
    [...container.querySelectorAll('.year-table tbody tr')].find((r) => r.textContent!.includes(`FY${year}`))!
  const steps = view.trace.filter((s) => s.stage === 'presentation')
  const checked: Record<string, number> = {}

  for (const { what, input, output, financialYears } of steps) {
    if (what === 'Revenue' || what === 'Profit') {
      // the table has the full figure and the chart has the short one
      expect(yearRow(financialYears[0]).textContent, input).toContain(input)
      const chart = container.querySelectorAll('.chart')[what === 'Revenue' ? 0 : 1]
      expect(chart.querySelector(`[data-year="${financialYears[0]}"]`), output).toHaveTextContent(output)
    } else if (what === 'Timeline') {
      expect(inside('#timeline'), output).toContain(output)
    } else if (what === 'Filing register') {
      const rows = [...container.querySelectorAll('.register tbody tr')].filter((r) => r.textContent!.includes(input))
      expect(rows.some((r) => r.textContent!.includes(output)), `${input} ${output}`).toBe(true)
    } else if (what === 'Charge status') {
      expect(inside('.charge')).toContain(output)
    } else if (what === 'Price per share') {
      expect(document.body.textContent!.toLowerCase()).toContain(output)
    } else if (what === 'On the page') {
      expect(yearRow(financialYears[0]).querySelector('.gap-cell')).toHaveTextContent(input)
    } else continue
    checked[what] = (checked[what] ?? 0) + 1
  }
  expect(checked).toEqual({
    Revenue: 8, Profit: 8, Timeline: 18, 'Filing register': 19, 'Charge status': 1, 'Price per share': 1, 'On the page': 1,
  })
  vi.restoreAllMocks()
})

test('a filing opened again starts on its overview, as its link says', async () => {
  show('#filing/S1239')
  const open = (hash: string) => {
    window.location.hash = hash
    fireEvent(window, new HashChangeEvent('hashchange'))
  }
  fireEvent.click(await screen.findByRole('tab', { name: 'Audit trail' }))
  expect(window.location.hash).toBe('#filing/S1239/trail')
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  open('#filing/S1239')
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true'))
})
