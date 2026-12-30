import { expect, test } from 'vitest'
import type { CompanyView, StorySentence } from '../src/types.ts'
import { BANNED, accounts, build, buildFrom, rawText } from './helpers.ts'

const view = build(rawText)

function allSentences({ story, yearStories, events }: CompanyView): StorySentence[] {
  return [
    ...story,
    ...yearStories.flatMap((y) => y.sentences),
    ...events.flatMap((e) => e.sentences),
  ]
}
const sentences = allSentences(view)
const flagged = view.years.filter((y) => y.flagged)
const yearText = (year: string) =>
  view.yearStories.find((y) => y.financialYear === year)!.sentences.map((s) => s.text).join(' ')
const eventText = (kind: string) =>
  view.events.filter((e) => e.kind === kind).flatMap((e) => e.sentences.map((s) => s.text)).join(' ')

test('every sentence has a source that is in the register', () => {
  const known = new Set(view.register.map((f) => f.id))
  expect(sentences.length).toBeGreaterThan(40)
  for (const { text, filingIds } of sentences) {
    expect(filingIds.length, text).toBeGreaterThan(0)
    expect(filingIds.filter((id) => !known.has(id)), text).toEqual([])
  }
})

test('every year and every event has something to say', () => {
  expect(view.yearStories.map((y) => y.financialYear)).toEqual(view.years.map((y) => y.financialYear))
  for (const part of [...view.yearStories, ...view.events]) {
    expect(part.sentences.length).toBeGreaterThan(0)
  }
})

test('calculations show a formula and nothing else does', () => {
  for (const { text, tag, formula } of sentences) {
    expect(Boolean(formula), text).toBe(tag === 'calculation')
  }
  const percentages = sentences.filter((s) => /%/.test(s.text))
  expect(percentages.every((s) => s.tag === 'calculation')).toBe(true)
})

test('renamed ids give the same story with the new ids', () => {
  const renamed = allSentences(build(rawText.replaceAll('"S1', '"ZZ-9')))
  const expected = sentences.map((s) => ({
    ...s,
    filingIds: s.filingIds.map((id) => id.replace('S1', 'ZZ-9')),
  }))
  expect(renamed).toEqual(expected)
  expect(renamed.flatMap((s) => s.filingIds).some((id) => id.startsWith('S1'))).toBe(false)
})

test('no banned words and no made-up causes', () => {
  const text = JSON.stringify([view.story, view.yearStories, view.events])
  expect(text).not.toMatch(BANNED)
  expect(text).not.toMatch(/because|due to|caused|led to|thanks to|as a result|brought in/i)
})

test('the summary has 3 to 5 points and no growth that uses a flagged year', () => {
  expect(view.story.length).toBeGreaterThanOrEqual(3)
  expect(view.story.length).toBeLessThanOrEqual(5)
  const flaggedIds = flagged.map((y) => y.sourceFilingId!)
  for (const { text, tag, filingIds } of view.story) {
    expect(text).not.toMatch(/%|growth|times/)
    if (!flaggedIds.some((id) => filingIds.includes(id))) continue
    expect(tag).toBe('fact')
    expect(filingIds).toHaveLength(1)
  }
})

test('no growth across the gap or from the flagged year', () => {
  for (const year of ['2020-21', '2021-22', '2023-24', '2024-25']) {
    expect(yearText(year), year).not.toMatch(/Compared with/)
  }
  expect(yearText('2021-22')).toContain('there is no yearly growth figure')
  expect(yearText('2024-25')).toContain('No growth is worked out for this year')
  expect(yearText('2022-23')).toContain('Compared with FY2021-22, revenue rose 54.5%')
})

test('the story answers the main questions', () => {
  const incorporated = eventText('incorporation')
  expect(incorporated).toContain('11 Jul 2016, with Meera Joshi and Arvind Rao as directors')
  expect(incorporated).toContain('capital of ₹1 lakh')
  expect(yearText('2016-17')).toContain('no balance sheet or cash figures')
  expect(yearText('2017-18')).toContain('the first profit in this file')
  expect(yearText('2021-22')).toContain('raised revenue by ₹10 lakh and lowered profit by ₹1.7 lakh')
  expect(yearText('2020-21')).toContain('none for FY2020-21')
  expect(yearText('2023-24')).toContain('so this year is flagged')
  expect(eventText('charge-registered')).toContain('don’t confirm that the two are the same charge')
})

test('director changes filed on the same day are told together', () => {
  const events = view.events.filter((e) => e.kind.startsWith('director'))
  expect(events).toHaveLength(1)
  expect(events[0].sentences[0].filingIds).toEqual(['S1130', 'S1131'])
  expect(events[0].sentences.at(-1)!.text).toContain('don’t say they are linked')
})

test('the wording follows the data for other companies', () => {
  const text = (...filings: object[]) =>
    allSentences(buildFrom(filings)).map((s) => s.text).join(' ')
  expect(text(accounts(2018, 100, 5), accounts(2019, 80, 6))).toContain('revenue fell 20.0% but profit rose')
  expect(text(accounts(2018, 100, -5), accounts(2019, 120, -2))).toContain('the loss narrowed by ₹3 lakh')
  expect(text(accounts(2018, 100, -5), accounts(2019, 120, -9))).toContain('the loss widened by ₹4 lakh')
  expect(text(accounts(2018, 100, -5), accounts(2019, 120, -9))).toContain('None of the accounts in this file show a profit')
  // a flagged year that is very high must not be called lower than the latest one
  const high = [accounts(2017, 10), accounts(2018, 900, 50), accounts(2019, 12, 2)]
  expect(text(...high)).toContain('ten times or more')
  expect(text(...high)).not.toContain('highest of any year')
})
