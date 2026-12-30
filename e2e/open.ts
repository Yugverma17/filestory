import { expect, type Page } from '@playwright/test'

export const PHONE = { width: 390, height: 844 }

// opens a page and fails the test later if the browser reported any error
export async function open(page: Page, path: string, waitUntil: 'load' | 'domcontentloaded' = 'load'): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  // the site isn't at the root of its host, so the path is added to where the site is
  await page.goto(path.replace(/^\//, ''), { waitUntil })
  await page.locator('h1').waitFor()
  return errors
}

// anything that sticks out of the screen, unless it is inside something that scrolls on its own
export async function expectNoOverflow(page: Page) {
  // after a resize the page needs a moment to be laid out again
  await page.evaluate(() => new Promise((done) => setTimeout(() => requestAnimationFrame(done), 100)))
  const wide = await page.evaluate(() => {
    const limit = document.documentElement.clientWidth
    const isHeld = (element: Element | null): boolean => {
      if (!element || element === document.body) return false
      const { overflowX, clipPath } = getComputedStyle(element)
      return overflowX !== 'visible' || clipPath !== 'none' || isHeld(element.parentElement)
    }
    const found = [...document.querySelectorAll('body *')]
      .filter((e) => {
        const box = e.getBoundingClientRect()
        return box.width > 0 && (box.right > limit + 1 || box.left < -1) && !isHeld(e.parentElement)
      })
      .map((e) => `${e.tagName}.${e.getAttribute('class')}: ${e.textContent?.slice(0, 40)}`)
    // text cut off inside a card is a broken layout too
    const cut = [...document.querySelectorAll('.card, .tile, .trust-head, .trust-body, .drawer-body, .priority, .year-list li, .year-rows li, .row-value, .facts li')]
      .flatMap((box) => {
        const edge = box.getBoundingClientRect().right
        const out = [...box.querySelectorAll('*')].find(
          (e) => e.getBoundingClientRect().right > edge + 1 && !isHeld(e.parentElement),
        )
        return out ? [`cut off in ${box.getAttribute('class') ?? box.tagName}: ${out.textContent?.slice(0, 60)}`] : []
      })
    const page = document.documentElement
    if (page.scrollWidth > page.clientWidth) found.push(`page is ${page.scrollWidth} wide`)
    return [...found, ...cut].slice(0, 5)
  })
  expect(wide).toEqual([])
}
