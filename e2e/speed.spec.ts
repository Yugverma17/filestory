import { expect, test, type Page } from '@playwright/test'
import { open, PHONE } from './open.ts'

const LIMIT_MS = 200

// from the change itself until the browser has drawn the new list
async function measure(page: Page, label: string, value: string): Promise<number> {
  return page.getByLabel(label, { exact: true }).evaluate(async (field, next) => {
    const input = field as HTMLInputElement | HTMLSelectElement
    const { set } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!
    const start = performance.now()
    set!.call(input, next)
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
    return performance.now() - start
  }, value)
}

for (const [device, size] of [['phone', PHONE], ['desktop', { width: 1440, height: 900 }]] as const) {
  test(`5,000 filings on a ${device}`, async ({ page }) => {
    await page.setViewportSize(size)
    const start = Date.now()
    await open(page, '/?fixture=long-5000')
    const load = Date.now() - start
    const count = page.locator('.register-count')
    await expect(count).toHaveText('Showing 25 of 5,000 records')

    const steps: [string, string, string, string][] = [
      ['Search filings', '', 'p', 'search, first letter'],
      ['Search filings', '', 'person 12', 'search, name'],
      ['Search filings', '', 'F04321', 'search, filing ID'],
      ['Search filings', '', 'nothing like this', 'search, no match'],
      ['Search filings', 'person', '', 'clear search'],
      ['Filing type', '', 'Annual return', 'filter by type'],
      ['Filing type', 'Annual return', '', 'clear type'],
      ['Status', '', 'duplicate', 'filter by status'],
      ['Status', 'duplicate', '', 'clear status'],
    ]
    const results: Record<string, number> = {}
    for (const [label, from, value, name] of steps) {
      const times: number[] = []
      for (let i = 0; i < 7; i++) {
        await measure(page, label, from)
        times.push(await measure(page, label, value))
      }
      times.sort((a, b) => a - b)
      results[name] = Math.round(times[times.length - 1])
    }
    console.log(`${device}: page ready in ${load}ms. slowest of 7, in ms:`, JSON.stringify(results))
    for (const [name, slowest] of Object.entries(results)) expect(slowest, name).toBeLessThan(LIMIT_MS)

    await page.getByLabel('Search filings').fill('annual return')
    await expect(count).toHaveText('Showing 25 of 32 matching records, 5,000 in total')
    await page.locator('#register').getByRole('button', { name: 'Show more' }).click()
    await expect(page.locator('.register .cell-id')).toHaveCount(32)
    // everything together stays small enough to scroll smoothly
    expect(await page.locator('body *').count()).toBeLessThan(6000)
  })
}
