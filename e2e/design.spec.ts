import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectNoOverflow, open, PHONE } from './open.ts'

const DESKTOP = { width: 1440, height: 900 }
const SIZES = [['phone', PHONE], ['desktop', DESKTOP]] as const

const PAGES = {
  'real data': '/',
  empty: '/?fixture=empty',
  'missing-years': '/?fixture=missing-years',
  '5000-filings': '/?fixture=5000-filings',
  'negative-values': '/?fixture=negative-values',
  error: '/?fixture=error',
  'filing drawer': '/#filing/S1239',
  'inspect source': '/#filing/S1081/source',
  'audit trail': '/#year/2023-24',
  comparison: '/#compare/2021-22',
}

for (const [device, size] of SIZES) {
  for (const [name, path] of Object.entries(PAGES)) {
    test(`axe finds nothing on ${name}, ${device}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize(size)
      await open(page, path)
      if (size === DESKTOP && !['empty', 'error'].includes(name)) await page.locator('.chart .bar').first().waitFor()
      const { violations } = await new AxeBuilder({ page }).analyze()
      const found = violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' | ')}`)
      expect(found).toEqual([])
    })
  }

  test(`every stop with the tab key is clearly marked and not covered, ${device}`, async ({ page, browserName }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(size)
    await open(page, '/')
    if (size === DESKTOP) await page.locator('.chart .bar').first().waitFor()
    // everything that can take the focus and can be seen. of a set of tabs only one is a stop
    // safari leaves links out of the tab key unless its owner turns that on, so they aren't counted there
    const links = browserName === 'webkit' ? '' : 'a[href], '
    const expected = await page.locator(`${links}button, input, select, summary, [tabindex="0"]`).evaluateAll(
      (all) => all.filter((e) => (e as HTMLElement).tabIndex >= 0 && e.checkVisibility({ visibilityProperty: true })).length,
    )
    const problems: string[] = []
    let stops = 0
    for (; stops < 400; stops++) {
      await page.keyboard.press('Tab')
      const problem = await page.evaluate(async () => {
        // webkit scrolls to the new stop a moment after moving the focus
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        const element = document.activeElement
        if (!element || element === document.body) return 'end'
        const name = `${element.tagName}.${element.getAttribute('class')} ${element.textContent?.slice(0, 30)}`
        const { outlineStyle, outlineWidth } = getComputedStyle(element)
        if (outlineStyle === 'none' || parseFloat(outlineWidth) < 2) return `no ring: ${name}`
        const box = element.getBoundingClientRect()
        // the sticky bars must not sit on top of what has the focus
        for (const bar of document.querySelectorAll('.topbar, .sections')) {
          if (bar.contains(element) || !/fixed|sticky/.test(getComputedStyle(bar).position)) continue
          const middle = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          if (middle && bar.contains(middle)) return `covered: ${name}`
        }
        return box.bottom < 0 || box.top > innerHeight ? `off screen: ${name}` : null
      })
      if (problem === 'end') break
      if (problem) problems.push(problem)
    }
    expect(problems).toEqual([])
    expect(expected).toBeGreaterThan(browserName === 'webkit' ? 30 : 100)
    expect(stops).toBe(expected)
  })
}

test('red is only used for losses', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  for (const path of ['/', '/?fixture=negative-values', '/?fixture=invalid-dates', '/?fixture=unmarked-versions']) {
    await open(page, path)
    if (path !== '/?fixture=invalid-dates') await page.locator('.chart .bar').first().waitFor()
    await page.getByRole('button', { name: /more notes?$/ }).click({ timeout: 1000 }).catch(() => {})
    const wrong = await page.evaluate(() => {
      const probe = document.createElement('i')
      probe.style.color = 'var(--negative)'
      document.body.append(probe)
      const red = getComputedStyle(probe).color
      probe.remove()
      return [...document.querySelectorAll('body *')]
        .filter((e) => {
          const { color, fill, backgroundColor, borderTopColor } = getComputedStyle(e)
          return [color, fill, backgroundColor, borderTopColor].includes(red)
        })
        .filter((e) => !e.closest('.is-loss, .bar-loss'))
        .map((e) => e.outerHTML.slice(0, 100))
    })
    expect(wrong).toEqual([])
  }
})

test('amounts in the table line up on the right and use a real minus sign', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await open(page, '/')
  const table = page.locator('.year-table')
  await expect(table).toContainText('₹11,24,60,000')
  await expect(table).toContainText('\u2212₹22,60,000')
  await expect(table).not.toContainText(/ Cr\b| L\b/)
  const edges = await table.locator('tbody td:nth-child(2) .amount').evaluateAll((cells) =>
    cells.map((cell) => Math.round(cell.getBoundingClientRect().right)),
  )
  expect(edges).toHaveLength(8)
  expect(new Set(edges).size).toBe(1)
  for (const path of ['/', '/?fixture=negative-values']) {
    await open(page, path)
    expect(await page.locator('main').innerText()).not.toMatch(/(^|\s)-(₹|\d)/m)
  }
})

test('a rise and a fall are told apart by an arrow and a word too', async ({ page }) => {
  await page.setViewportSize(DESKTOP)
  await open(page, '/')
  const moves = page.locator('.year-table .move')
  await expect(moves).toHaveCount(8)
  await expect(moves.filter({ hasText: '+54.5%' })).toHaveText(/up/)
  await expect(moves.filter({ hasText: '\u2212₹40,80,000' })).toHaveText(/down/)
  await expect(moves.locator('svg')).toHaveCount(8)
  // and never by colour: every change is in the same ink as the year beside it
  const ink = await page.locator('.year-table tbody th').first().evaluate((e) => getComputedStyle(e).color)
  await open(page, '/#compare/2021-22')
  const colours = await page.locator('.move, .move *').evaluateAll((all) => all.map((e) => getComputedStyle(e).color))
  expect(new Set(colours)).toEqual(new Set([ink]))
})

test('32 of 32 years stays on one line on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, '/?fixture=5000-filings')
  const value = page.locator('.tile-value').last()
  await expect(value).toHaveText('32 of 32 years')
  expect((await value.boundingBox())!.height).toBeLessThan(40)
})

test('the section links stay at the bottom of a phone and lead to each section', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, '/')
  const nav = page.getByRole('navigation', { name: 'Sections' })
  for (const [name, id] of [['Timeline', 'timeline'], ['Filings', 'register'], ['Data notes', 'data-notes'], ['Figures', 'financials']]) {
    const link = nav.getByRole('link', { name })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'true')
    await expect(nav.locator('[aria-current]')).toHaveCount(1)
    await expect.poll(() => page.locator(`#${id}`).evaluate((e) => Math.abs(e.getBoundingClientRect().top))).toBeLessThan(60)
    const box = (await nav.boundingBox())!
    expect(Math.round(box.y + box.height)).toBe(PHONE.height)
  }
})

test('the drawer is a bottom sheet that a thumb can close', async ({ page }) => {
  await page.setViewportSize(PHONE)
  for (const hash of ['#compare/2021-22', '#filing/S1239/trail']) {
    await open(page, '/')
    await page.evaluate((next) => void (window.location.hash = next), hash)
    const sheet = page.getByRole('dialog')
    const close = sheet.getByRole('button', { name: 'Close' })
    // the button settles in the bottom part of the screen once the sheet has slid up
    await expect.poll(async () => (await close.boundingBox())!.y).toBeLessThan(PHONE.height - 44)
    expect((await close.boundingBox())!.y).toBeGreaterThan(PHONE.height - 80)
    await close.click()
    await expect(sheet).toBeHidden()
  }
})

test('the sheet can be pulled down to close, and springs back after a short pull', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, '/#filing/S1239')
  const sheet = page.getByRole('dialog')
  await page.waitForTimeout(400)
  const pull = async (distance: number) => {
    const grip = (await page.locator('.sheet-grip').boundingBox())!
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 10)
    await page.mouse.down()
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 10 + distance, { steps: 5 })
    await page.mouse.up()
  }
  await pull(40)
  await page.waitForTimeout(400)
  await expect(sheet).toBeVisible()
  await pull(200)
  await expect(sheet).toBeHidden()
  await expect(page).not.toHaveURL(/#filing/)
})

test('everything you can press on a phone has 44px of height', async ({ page }) => {
  await page.setViewportSize(PHONE)
  const small = () =>
    page.evaluate(() => {
      const pressable = 'a[href], button, summary, input, select'
      const scope = document.querySelector('dialog[open]') ?? document.body
      return [...scope.querySelectorAll<HTMLElement>(pressable)]
        .filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.matches('.skip-link'))
        .filter((e) => {
          e.scrollIntoView({ block: 'center', behavior: 'instant' })
          const box = e.getBoundingClientRect()
          const x = box.left + Math.min(box.width / 2, 20)
          const middle = (box.top + box.bottom) / 2
          // a link right above or below may take over part of the space
          return ![middle - 21, middle + 21].every((y) => document.elementFromPoint(x, y)?.closest(pressable))
        })
        .map((e) => `${e.className || e.tagName}: ${e.textContent?.slice(0, 30)}`)
    })
  await open(page, '/')
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
  await page.locator('#data-notes .trust button').first().click()
  await page.waitForTimeout(400)
  expect(await small()).toEqual([])
  for (const hash of ['#filing/S1239', '#filing/S1081/source', '#year/2021-22', '#compare/2021-22']) {
    await page.goto('about:blank')
    await open(page, `/${hash}`)
    await page.waitForTimeout(400)
    // on a busy computer the drawer can still be sliding in, and then nothing is where it will be
    await page.waitForFunction(() => {
      const sheet = document.querySelector('dialog[open]')!
      const still = sheet.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')
      return still && sheet.getBoundingClientRect().bottom <= innerHeight + 1
    })
    expect(await small(), hash).toEqual([])
  }
})

// firefox only counts the page as loaded once the held back chart code arrives, so these don't wait for that
test.describe('loading the charts', () => {
  const chartCode = /YearChart-.*\.js/
  const below = (page: Page) => page.locator('#year-stories-title').evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY))

  test('a quiet placeholder holds the space on a slow connection', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    await page.route(chartCode, async (route) => {
      await held
      await route.continue()
    })
    await open(page, '/', 'domcontentloaded')
    await expect(page.locator('.skeleton')).toHaveCount(2)
    await expect(page.locator('.chart-loading')).toHaveText('Loading the charts')
    const before = await below(page)
    release()
    await expect(page.locator('.chart .bar')).toHaveCount(16)
    await expect(page.locator('.skeleton')).toHaveCount(0)
    expect(Math.abs((await below(page)) - before)).toBeLessThanOrEqual(2)
  })

  test('the page still works when the charts can’t be downloaded', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await page.route(chartCode, (route) => route.abort())
    await page.goto('/')
    await expect(page.getByText('The charts didn’t load. The same figures are in the table below.')).toBeVisible()
    await expect(page.locator('.year-table')).toContainText('₹11,24,60,000')
  })
})

test('nothing is animated with reduced motion, even while loading or opening', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route(/YearChart-.*\.js/, () => {}) // never answers, so the placeholder stays
  await page.setViewportSize(DESKTOP)
  await open(page, '/', 'domcontentloaded')
  await expect(page.locator('.skeleton').first()).toBeVisible()
  await page.locator('.register .expand').first().click()
  await page.evaluate(() => void (window.location.hash = '#filing/S1239'))
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  const smooth = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)
  expect(smooth).toBe('auto')
})

test('with motion allowed, the drawer slides and the placeholder breathes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route(/YearChart-.*\.js/, () => {})
  await page.setViewportSize(DESKTOP)
  await open(page, '/', 'domcontentloaded')
  await expect(page.locator('.skeleton').first()).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0)
  const slide = await page.locator('.drawer').evaluate((e) => getComputedStyle(e).transitionDuration)
  expect(slide).toContain('0.22s')
})

for (const width of [390, 768, 1440]) {
  test(`the named fixtures fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const name of ['empty', 'missing-years', '5000-filings', 'error', 'negative-values', 'huge-values']) {
      const errors = await open(page, `/?fixture=${name}`)
      await expectNoOverflow(page)
      expect(errors).toEqual([])
    }
  })
}

test('no cell of the tables wraps at 768px', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await open(page, '/')
  await page.locator('.chart .bar').first().waitFor()
  // how many lines of text each cell takes, leaving out the small print under a figure
  const wrapped = await page.locator('.year-table :is(th, td), .register thead th').evaluateAll((cells) =>
    cells.flatMap((cell) => {
      const range = document.createRange()
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
      const found: string[] = []
      while (walker.nextNode()) {
        const text = walker.currentNode
        if (text.parentElement!.closest('.tip-bubble')) continue
        range.selectNodeContents(text)
        const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)))
        if (tops.size > 1) found.push(text.textContent!)
      }
      return found
    }),
  )
  expect(wrapped).toEqual([])
})

for (const width of [640, 700, 768, 900, 1024]) {
  test(`the tables are not cut off at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    // the real file has to fit. one with longer figures may scroll, but nothing may be out of reach
    for (const [path, mayScroll] of [['/', false], ['/?fixture=negative-values', true]] as const) {
      await open(page, path)
      const cut = await page.locator('.table-card').evaluateAll((cards, scrolls) =>
        cards.flatMap((card) => {
          const extra = Math.round(card.querySelector('table')!.getBoundingClientRect().width) - card.clientWidth
          const reachable = scrolls && getComputedStyle(card).overflowX === 'auto'
          return extra > 0 && !reachable ? [extra] : []
        }),
        mayScroll,
      )
      expect(cut, path).toEqual([])
    }
  })
}

test('on a phone each year is listed once, with its story and its figures together', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page, '/')
  const list = page.getByRole('region', { name: 'Year by year' })
  await expect(list).toHaveCount(1)
  await expect(list.locator('details')).toHaveCount(9)
  await expect(page.locator('.year-stories, .year-table')).toHaveCount(0)
  const year = list.locator('li', { hasText: 'FY2022-23' }).filter({ hasText: '₹6,38,00,000' }).first()
  await year.locator('summary').click()
  for (const text of ['revenue rose 54.5%', '8.5%', '+54.5%', '+₹24,20,000', 'S1204']) await expect(year).toContainText(text)
  await year.getByRole('link', { name: 'Audit trail for FY2022-23' }).click()
  await expect(page.getByRole('dialog')).toContainText('6.38 crores')
})
