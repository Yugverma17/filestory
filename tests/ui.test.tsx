// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { CompanyPage } from '../src/components/CompanyPage.tsx'
import { build, buildFrom, rawText } from './helpers.ts'
import { page, setUpPage } from './page.ts'

setUpPage()

const region = (name: string | RegExp) => within(screen.getByRole('region', { name }))

test('shows every section and the main warning', () => {
  const view = build(rawText)
  render(<CompanyPage view={view} />)
  const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  expect(headings).toEqual([
    'The story',
    'FY2023-24 figures are unusually low',
    'Revenue and profit',
    'Timeline',
    'Directors and ownership',
    'Registered charges',
    'Data notes',
    'Filing register',
    'Methodology and limits',
  ])
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(view.company.name)
  expect(screen.getByText(/all its figures are fictional/)).toBeInTheDocument()
})

test('highlights never show growth that uses the flagged year', () => {
  render(<CompanyPage view={build(rawText)} />)
  const highlights = screen.getByRole('region', { name: 'Highlights' })
  expect(highlights).toHaveTextContent('₹11.25 Cr')
  expect(highlights).toHaveTextContent('8 of 9 years')
  expect(highlights.textContent).not.toContain('12,521')
  expect(document.body.textContent).not.toContain('12,521')
})

test('a filing id opens its original record and closes again', async () => {
  render(<CompanyPage view={build(rawText)} />)
  await userEvent.click(screen.getAllByRole('link', { name: 'Open filing S1204' })[0])
  const drawer = await screen.findByRole('dialog')
  expect(drawer).toHaveTextContent('Accounts, FY2022-23')
  expect(drawer).toHaveTextContent('6.38 crores')
  expect(drawer).toHaveTextContent('₹6,38,00,000')
  await userEvent.click(within(drawer).getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.location.hash).toBe('')
})

test('every filing id in the file opens', async () => {
  const view = build(rawText)
  const { container } = render(<CompanyPage view={view} />)
  const drawer = container.querySelector('dialog')!
  const ids = [...new Set(view.register.map((f) => f.id))]
  expect(ids).toHaveLength(18)
  for (const id of ids) {
    fireEvent.click(container.querySelector(`main a[href="#filing/${id}"]`)!)
    await waitFor(() => expect(drawer.querySelector('.drawer-id')?.textContent).toBe(id))
    expect(drawer.open).toBe(true)
    const copies = view.register.filter((f) => f.id === id)
    expect(drawer.querySelectorAll('.raw')).toHaveLength(copies.length)
    fireEvent.click(drawer.querySelector('.drawer-close')!)
    await waitFor(() => expect(drawer.open).toBe(false))
  }
})

test('a shared link opens the comparison', async () => {
  window.location.hash = '#compare/2021-22'
  render(<CompanyPage view={build(rawText)} />)
  const drawer = await screen.findByRole('dialog')
  for (const text of ['49 days later', '₹4,02,90,000', '+₹10,00,000', '\u2212₹1,70,000', '\u22120.6 points']) {
    expect(drawer).toHaveTextContent(text)
  }
})

test('register search, filters and sorting', async () => {
  render(<CompanyPage view={build(rawText)} />)
  const register = region('Filing register')
  // the table's own links. the download link is below it
  const ids = () => within(register.getByRole('table')).getAllByRole('link').map((link) => link.textContent)
  expect(ids()).toHaveLength(19)
  expect(ids()[0]).toBe('S1266')

  await userEvent.click(register.getByRole('button', { name: /Filed on/ }))
  expect(ids()[0]).toBe('S1001')

  await userEvent.selectOptions(register.getByLabelText('Status'), 'duplicate')
  expect(ids()).toEqual(['S1081'])
  await userEvent.selectOptions(register.getByLabelText('Status'), '')
  await userEvent.selectOptions(register.getByLabelText('Filing type'), 'Annual return')
  expect(ids()).toEqual(['S1015', 'S1043', 'S1205'])

  await userEvent.type(register.getByLabelText('Search filings'), 'nothing like this')
  expect(register.getByText('No filings match these filters.')).toBeInTheDocument()
  await userEvent.click(register.getByRole('button', { name: 'Clear filters' }))
  expect(ids()).toHaveLength(19)

  const [first] = register.getAllByRole('button', { name: /Show the original record/ })
  await userEvent.click(first)
  expect(register.getByText('Original record', { selector: 'p' })).toBeInTheDocument()
})

test('the timeline opens up to every filing', async () => {
  render(<CompanyPage view={build(rawText)} />)
  const timeline = region('Timeline')
  expect(timeline.getAllByRole('heading', { level: 3 })).toHaveLength(10)
  await userEvent.click(timeline.getByRole('button', { name: 'Show all 18 filings' }))
  expect(timeline.getAllByRole('heading', { level: 3 })).toHaveLength(18) // 17 for the filings, 1 for the gap
})

test('story sentences show their tag, sources and formula', () => {
  const view = build(rawText)
  render(<CompanyPage view={view} />)
  const story = screen.getByRole('region', { name: 'The story' })
  expect(story).toHaveTextContent('Summary generated by rules from the filings, not AI.')
  const items = within(story).getAllByRole('listitem')
  view.story.forEach((sentence, i) => {
    expect(items[i]).toHaveTextContent(sentence.text)
    const links = within(items[i]).getAllByRole('link').map((a) => a.textContent)
    expect(links).toEqual(sentence.filingIds)
  })
  expect(within(items[2]).getByRole('button', { name: 'Calculation' })).toBeInTheDocument()
  expect(items[2]).toHaveTextContent('₹1,02,30,000 ÷ ₹11,24,60,000 = 9.1%')

  const years = screen.getByRole('region', { name: 'Year by year' })
  expect(within(years).getAllByRole('heading', { level: 4 })).toHaveLength(9)
})

test('the page is held still while the drawer is open', async () => {
  render(<CompanyPage view={build(rawText)} />)
  const page = document.documentElement
  await userEvent.click(screen.getAllByRole('link', { name: 'Open filing S1204' })[0])
  const drawer = await screen.findByRole('dialog')
  expect(page.style.overflow).toBe('hidden')
  await userEvent.click(within(drawer).getByRole('button', { name: 'Close' }))
  expect(page.style.overflow).toBe('')
})

test('phone layout shows the figures before the warning, and the gap', () => {
  page.narrow = true
  render(<CompanyPage view={build(rawText)} />)
  const text = document.body.textContent!
  expect(text.indexOf('₹11.25 Cr')).toBeLessThan(text.indexOf('Check first'))
  expect(screen.getAllByText(/No accounts in this file/).length).toBeGreaterThan(0)
})

test.each([
  ['empty file', []],
  ['one broken record', [{}]],
  ['one year', [{ id: 'A', form: 'Accounts', filed: '2020-10-10', financial_year: '2019-20', unit: 'lakhs', revenue: 5, profit: 1 }]],
])('the page still renders for: %s', (_name, filings) => {
  for (const size of [false, true]) {
    page.narrow = size
    render(<CompanyPage view={buildFrom(filings)} />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    cleanup()
  }
})

test('filings can be found by several words, by the figures on the page and by the flag', () => {
  const { container } = render(<CompanyPage view={build(rawText)} />)
  const search = (text: string) => {
    fireEvent.change(screen.getByLabelText('Search filings'), { target: { value: text } })
    return [...container.querySelectorAll('.register .cell-id')].map((cell) => cell.textContent)
  }
  expect(search('FY2023-24 accounts')).toEqual(['S1239'])
  expect(search('accounts  FY2023-24')).toEqual(['S1239'])
  expect(search('11,24,60,000')).toEqual(['S1266'])
  expect(search('flagged')).toEqual(['S1239'])
  expect(search('accounts nothing')).toEqual([])
})

test('filings can be found by the short amounts, the status and a loss', () => {
  const { container } = render(<CompanyPage view={build(rawText)} />)
  const search = (text: string) => {
    fireEvent.change(screen.getByLabelText('Search filings'), { target: { value: text } })
    return [...container.querySelectorAll('.register .cell-id')].map((cell) => cell.textContent)
  }
  expect(search('11.25 Cr')).toEqual(['S1266'])
  expect(search('11.25 crore')).toEqual(['S1266'])
  expect(search('₹1.2 crore').sort()).toEqual(['S1102', 'S1190'])
  expect(search('45,00,000')).toEqual(['S1077'])
  expect(search('duplicate')).toEqual(['S1081'])
  expect(search('superseded')).toEqual(['S1166'])
  expect(search('loss')).toEqual(['S1129', 'S1014'])
})
