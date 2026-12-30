import { readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { expectNoOverflow, open, PHONE } from './open.ts'

const names = readdirSync('tests/fixtures')
  .filter((name) => name.endsWith('.json'))
  .map((name) => name.replace('.json', ''))

for (const name of [...names, 'long-500', 'long-5000']) {
  test(`${name} at 390px`, async ({ page }) => {
    await page.setViewportSize(PHONE)
    const errors = await open(page, `/?fixture=${name}`)
    await expectNoOverflow(page)

    // open the notes, years and records too, since most of the text is inside them
    await page.evaluate(async () => {
      document.querySelectorAll('details').forEach((d) => (d.open = true))
      for (let round = 0; round < 2; round++) {
        const closed = document.querySelectorAll<HTMLElement>('main button[aria-expanded=false]')
        ;[...closed].slice(0, 40).forEach((button) => button.click())
        await new Promise((done) => setTimeout(done, 350))
      }
    })
    await expectNoOverflow(page)
    const text = await page.evaluate(() => {
      document.querySelectorAll('.raw').forEach((raw) => raw.remove())
      return document.body.innerText
    })
    expect(text).not.toMatch(/\b(NaN|Infinity|undefined|null)\b|∞|\[object/)
    expect(text.length).toBeGreaterThan(40)
    expect(await page.evaluate(() => 'hacked' in window)).toBe(false)
    expect(errors).toEqual([])
  })
}

for (const name of ['long-text', 'huge-values', 'same-id', 'three-versions', 'html']) {
  test(`${name}: the drawer fits at 390px`, async ({ page }) => {
    await page.setViewportSize(PHONE)
    const errors = await open(page, `/?fixture=${name}`)
    const link = page.locator('main a[href^="#filing/"]').first()
    const target = await link.getAttribute('href')
    for (const tab of ['', '/source', '/trail']) {
      await page.evaluate((hash) => void (window.location.hash = hash), target + tab)
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.waitForTimeout(300) // the drawer slides in
      await expectNoOverflow(page)
    }
    expect(errors).toEqual([])
  })
}

for (const width of [768, 1440]) {
  test(`charts and tables fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const name of ['huge-values', 'missing-years', 'long-500', 'long-text', 'negative-values']) {
      const errors = await open(page, `/?fixture=${name}`)
      if (name !== 'long-text') await page.locator('.chart svg').first().waitFor()
      await expectNoOverflow(page)
      expect(errors).toEqual([])
    }
  })
}

test('missing years are gaps in the chart, not bars or a line', async ({ page }) => {
  await open(page, '/?fixture=missing-years')
  const revenue = page.locator('.chart').first()
  await expect(revenue.locator('.bar')).toHaveCount(4)
  const years = await revenue.locator('.bar').evaluateAll((bars) => bars.map((b) => b.getAttribute('data-year')))
  expect(years).toEqual(['2016-17', '2017-18', '2020-21', '2021-22'])
  await expect(revenue.locator('.empty-slot')).toHaveCount(3)
  await expect(revenue.locator('.recharts-line, .recharts-area')).toHaveCount(0)
})

test('a year without a figure says so instead of looking like zero', async ({ page }) => {
  await open(page, '/?fixture=missing-revenue')
  const slots = page.locator('.chart').first().locator('.empty-slot')
  await expect(slots).toHaveCount(2)
  await expect(slots.first()).toHaveText(/usable/)
})

test('the chart scrolls sideways past 12 years', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 })
  await open(page, '/?fixture=long-500')
  const box = page.locator('.chart-scroll').first()
  await box.locator('.bar').first().waitFor()
  await box.scrollIntoViewIfNeeded()
  const size = await box.evaluate((e) => [e.scrollWidth, e.clientWidth])
  expect(size[0]).toBeGreaterThan(size[1] * 2)
  await box.evaluate((e) => e.scrollTo({ left: e.scrollWidth, behavior: 'instant' }))
  const [year, frame] = await Promise.all([box.getByText('FY2023-24').boundingBox(), box.boundingBox()])
  expect(year!.x).toBeGreaterThan(frame!.x)
  expect(year!.x + year!.width).toBeLessThanOrEqual(frame!.x + frame!.width + 1)
  await expectNoOverflow(page)
})
