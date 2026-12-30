import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { expectNoOverflow, open, PHONE } from './open.ts'

for (const width of [390, 768, 1440]) {
  test(`the whole page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const errors = await open(page, '/')
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(9)
    if (width > 639) await expect(page.locator('.chart .bar')).toHaveCount(16)
    await expectNoOverflow(page)
    expect(errors).toEqual([])
  })
}

test('a filing opens, its tabs work with the keyboard, and escape closes it', async ({ page }) => {
  await open(page, '/')
  await page.getByRole('link', { name: 'Open filing S1204' }).first().click()
  const drawer = page.getByRole('dialog')
  await expect(drawer).toContainText('₹6,38,00,000')
  await drawer.getByRole('tab', { name: 'Overview' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(drawer.getByRole('tab', { name: 'Inspect source' })).toBeFocused()
  await expect(drawer.locator('.raw')).toContainText('"revenue": 6.38')
  await page.keyboard.press('ArrowRight')
  await expect(drawer.getByRole('heading', { name: 'Original', exact: false }).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(page).not.toHaveURL(/#filing/)
})

test('register search, filters and sorting', async ({ page }) => {
  await open(page, '/')
  const ids = page.locator('.register .cell-id a')
  await expect(ids).toHaveCount(19)
  await page.getByLabel('Status').selectOption('duplicate')
  await expect(ids).toHaveText(['S1081'])
  await page.getByLabel('Status').selectOption('')
  await page.getByLabel('Search filings').fill('annual return')
  await expect(ids).toHaveCount(3)
  await page.getByLabel('Search filings').fill('')
  await page.getByRole('button', { name: /Filed on/ }).click()
  await expect(ids.first()).toHaveText('S1001')
})

test('data notes open and close', async ({ page }) => {
  await open(page, '/')
  const notes = page.locator('#data-notes')
  await expect(notes.locator('.trust')).toHaveCount(4)
  await notes.getByRole('button', { name: /more notes/ }).click()
  await expect(notes.locator('.trust').last()).toBeVisible()
  expect(await notes.locator('.trust').count()).toBeGreaterThan(4)
})

test('a tip opens and closes', async ({ page }) => {
  await open(page, '/')
  const tip = page.locator('.tiles .tip').first()
  // tips close when the page scrolls, so do the scrolling first
  await tip.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await tip.click()
  await expect(page.locator('.tip-bubble:popover-open')).toContainText('Filed as')
  await page.keyboard.press('Escape')
  await expect(page.locator('.tip-bubble:popover-open')).toHaveCount(0)
})

for (const id of ['data-notes', 'register']) {
  for (const width of [390, 1280]) {
    test(`a link to #${id} opens at that section, ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await open(page, `/#${id}`)
      if (width > 639) await page.locator('.chart .bar').first().waitFor()
      const top = () => page.locator(`#${id}`).evaluate((e) => Math.round(e.getBoundingClientRect().top))
      await expect.poll(top).toBeGreaterThanOrEqual(0)
      await expect.poll(top).toBeLessThan(120)
      await page.waitForTimeout(500)
      expect(await top()).toBeLessThan(120)
      // and it lets go once you scroll
      await page.mouse.wheel(0, -600)
      await page.waitForTimeout(600)
      expect(await top()).toBeGreaterThan(300)
    })
  }
}

test('copy record puts the exact characters on the clipboard', async ({ page, context, browserName }) => {
  // webkit on windows shares the clipboard of the whole computer, and a test shouldn't wipe that
  test.skip(browserName === 'webkit', 'would overwrite the real clipboard')
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, '/#filing/S1204/source')
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('button', { name: 'Copy record' }).click()
  await expect(drawer.getByRole('button', { name: 'Record copied' })).toBeVisible()
  await page.keyboard.press('Escape')

  // pasting works in every browser, reading the clipboard from a script doesn't
  await page.evaluate(() => {
    const box = document.createElement('textarea')
    box.id = 'paste-here'
    document.body.prepend(box)
    box.focus()
  })
  await page.keyboard.press('ControlOrMeta+V')
  const pasted = (await page.locator('#paste-here').inputValue()).replaceAll('\r\n', '\n')
  expect(JSON.parse(pasted).id).toBe('S1204')
  expect(readFileSync('src/data/filings.json', 'utf8').replaceAll('\r\n', '\n')).toContain(pasted)
})

test('nothing moves when reduced motion is on', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/')
  const moving = await page.evaluate(
    () => [...document.querySelectorAll('*')].filter((e) => {
      const { transitionProperty, transitionDuration } = getComputedStyle(e)
      return transitionProperty !== 'none' && !/^0s(, 0s)*$/.test(transitionDuration)
    }).length,
  )
  expect(moving).toBe(0)
  await expect(phone()).resolves.toBeUndefined()

  async function phone() {
    await page.setViewportSize(PHONE)
    await expectNoOverflow(page)
  }
})

test('filing ids line up with the text and are easy to tap', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, '/')
  const chip = page.locator('.tile-meta .chip-source').first()
  await chip.scrollIntoViewIfNeeded()
  const result = await chip.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(element.previousSibling!)
    const text = range.getBoundingClientRect()
    const x = box.left + box.width / 2
    const taps = [box.top - 10, box.bottom + 10].map((y) => element.contains(document.elementFromPoint(x, y)))
    return { offset: Math.abs((box.top + box.bottom) / 2 - (text.top + text.bottom) / 2), taps }
  })
  expect(result.offset).toBeLessThan(3)
  expect(result.taps).toEqual([true, true])
})

test('a financial year never splits over two lines', async ({ page }) => {
  await page.setViewportSize(PHONE)
  for (const name of ['missing-years', 'negative-values']) {
    await open(page, `/?fixture=${name}`)
    const split = await page.evaluate(() => {
      const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
      const found: string[] = []
      while (walker.nextNode()) {
        const node = walker.currentNode
        for (const match of node.textContent!.matchAll(/FY\d{4}-\d{2}/g)) {
          const range = document.createRange()
          range.setStart(node, match.index)
          range.setEnd(node, match.index + match[0].length)
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) found.push(node.textContent!)
        }
      }
      return found
    })
    expect(split).toEqual([])
  }
})
