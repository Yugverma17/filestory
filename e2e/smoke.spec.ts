import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { expectNoOverflow } from './open.ts'

// a short check of a whole site. it also runs against the live one:
// SITE_URL=https://... npx playwright test

const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } }

// notes down anything the browser complains about, warnings included, and anything that didn't load
function watch(page: Page): string[] {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(`error: ${error.message}`))
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(`${message.type()}: ${message.text()}`)
  })
  page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`))
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`)
  })
  return problems
}

const topOf = (page: Page, id: string) =>
  page.locator(`[id="${id}"]`).evaluate((e) => Math.round(e.getBoundingClientRect().top))

for (const [name, size] of Object.entries(SIZES)) {
  test(`the site loads cleanly, ${name}`, async ({ page, baseURL }) => {
    const problems = watch(page)
    const loaded: string[] = []
    page.on('response', (response) => loaded.push(response.url()))
    await page.setViewportSize(size)
    await page.goto('')
    await expect(page.locator('h1')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(9)
    if (name === 'desktop') await expect(page.locator('.chart .bar')).toHaveCount(16)
    await page.evaluate(() => document.fonts.ready)
    await expectNoOverflow(page)
    // the fonts really are the page's own, and nothing comes from another site or from outside its folder
    const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family))
    expect(fonts.map((f) => f.replaceAll('"', ''))).toEqual(
      expect.arrayContaining(['Source Serif 4', 'Inter', 'IBM Plex Mono']),
    )
    expect(loaded.filter((url) => !url.startsWith(baseURL!) && !url.startsWith('data:'))).toEqual([])
    expect(problems).toEqual([])
  })

  test(`every section link lands on its section, ${name}`, async ({ page }) => {
    const problems = watch(page)
    await page.setViewportSize(size)
    await page.goto('')
    if (name === 'desktop') await page.locator('.chart .bar').first().waitFor()
    const links = page.getByRole('navigation', { name: 'Sections' }).getByRole('link')
    await expect(links).toHaveCount(5)
    for (const link of await links.all()) {
      const id = (await link.getAttribute('href'))!.slice(1)
      await link.click()
      await expect.poll(() => topOf(page, id), id).toBeLessThan(140)
      await expect(link).toHaveAttribute('aria-current', 'true')
    }
    // no link on the page points at a section that isn't there
    const dead = await page.evaluate(() =>
      [...document.querySelectorAll('a[href^="#"]')]
        .map((a) => decodeURIComponent(a.getAttribute('href')!.slice(1)))
        .filter((id) => !id.includes('/') && !document.getElementById(id)),
    )
    expect(dead).toEqual([])
    expect(problems).toEqual([])
  })

  test(`a shared link to the data notes opens there, ${name}`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('#data-notes')
    await expect.poll(() => topOf(page, 'data-notes')).toBeLessThan(140)
    await expect.poll(() => topOf(page, 'data-notes')).toBeGreaterThanOrEqual(0)
  })

  test(`every filing, year and comparison opens in the drawer, ${name}`, async ({ page }) => {
    const problems = watch(page)
    await page.setViewportSize(size)
    await page.goto('')
    await page.locator('h1').waitFor()
    const hashes = await page.evaluate(() => [
      ...new Set([...document.querySelectorAll('a[href*="#"]')].map((a) => a.getAttribute('href')!).filter((h) => h.includes('/'))),
    ])
    const filings = hashes.filter((h) => h.startsWith('#filing/') && h.split('/').length === 2)
    expect(filings).toHaveLength(18)
    expect(hashes.some((h) => h.startsWith('#compare/'))).toBe(true)
    const drawer = page.getByRole('dialog')
    for (const hash of [...hashes, '#year/2020-21', '#year/2023-24']) {
      await page.evaluate((h) => (window.location.hash = h), hash)
      const wanted = hash.startsWith('#filing/') ? hash.split('/')[1] : `FY${hash.split('/')[1]}`
      await expect(drawer, hash).toContainText(decodeURIComponent(wanted))
    }
    for (const tab of ['source', 'trail']) {
      await page.evaluate((t) => (window.location.hash = `#filing/S1239/${t}`), tab)
      await expect(drawer.locator('[role=tabpanel]:visible')).toContainText(tab === 'source' ? '8.91' : 'Original')
    }
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    expect(problems).toEqual([])
  })
}

test('the original file downloads unchanged', async ({ page }) => {
  const link = page.getByRole('link', { name: 'Download the original file' })
  await page.goto('')
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
  expect(download.suggestedFilename()).toBe('filings.json')
  const sha = (data: Buffer) => createHash('sha256').update(data).digest('hex')
  expect(sha(readFileSync(await download.path()))).toBe(sha(readFileSync('src/data/filings.json')))
  expect(sha(readFileSync('src/data/filings.json'))).toBe(
    'ba2e47f2f4185975d3f34483f1397baf8e0a6db06c57d84d1baddd862dadff1c',
  )
})

// the local test build opens the test files on purpose, so this is only for the real one
if (process.env.SITE_URL) test('the real build ignores ?fixture=', async ({ page }) => {
  await page.goto('')
  const name = await page.locator('h1').textContent()
  await page.goto('?fixture=empty')
  await expect(page.locator('h1')).toHaveText(name!)
  await expect(page.locator('.register .cell-id')).toHaveCount(19)
})

for (const [name, size] of Object.entries(SIZES)) {
  test(`nothing jumps while the page loads, ${name}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only chromium can measure this')
    // a slowish connection, so the fonts arrive after the text as they do for real visitors
    const network = await page.context().newCDPSession(page)
    await network.send('Network.enable')
    await network.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 100,
      downloadThroughput: 200_000,
      uploadThroughput: 100_000,
    })
    await page.setViewportSize(size)
    await page.addInitScript(() => {
      const shifts: number[] = []
      Object.assign(window, { shifts })
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) shifts.push((entry as unknown as { value: number }).value)
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('')
    await page.locator('h1').waitFor()
    await page.waitForTimeout(3000)
    const total = await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts.reduce((a, b) => a + b, 0))
    // google counts anything up to 0.1 as good
    expect(total).toBeLessThan(0.1)
  })
}
