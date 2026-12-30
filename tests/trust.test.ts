import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { asFiled, compareRecords } from '../src/processing/rawText.ts'
import { filingTrail, STAGES, yearTrail } from '../src/processing/trace.ts'
import type { CompanyView } from '../src/types.ts'
import { accounts, BANNED, build, buildFrom, RAW_PATH, rawText } from './helpers.ts'

const view = build(rawText)
const ids = [...new Set(view.register.map((f) => f.id))]
const years = view.years.map((y) => y.financialYear)
const issue = (code: string, from = view) => from.issues.find((i) => i.code === code)!
const inFile = (text: string) => text.replaceAll('\r\n', '\n').split('\n')

test('the data file has not been edited', () => {
  expect(createHash('sha256').update(readFileSync(RAW_PATH)).digest('hex')).toBe(
    'ba2e47f2f4185975d3f34483f1397baf8e0a6db06c57d84d1baddd862dadff1c',
  )
})

// a file with the kinds of problems the real one doesn't have
const messy = buildFrom([
  { id: 'I', form: 'Incorporation', filed: '2017-06-01', financial_year: null, capital_inr: 5 },
  accounts(2017, 10),
  accounts(2018, 900),
  accounts(2019, 950),
  accounts(2019, 960, 1, { id: 'B', filed: '2020-12-01' }),
  accounts(2021, 1000, 1, { unit: 'bags' }),
  accounts(2022, 1000),
  accounts(2022, 1000, 1, { id: 'C' }),
  { id: 'N', form: 'Name changed', filed: '05/06/2019', financial_year: null },
])

test.each([['the real file', view], ['a messy file', messy]])('every issue in %s has all six parts', (_, from) => {
  expect(from.issues.length).toBeGreaterThan(5)
  for (const i of from.issues) {
    expect(i.contains.length, i.id).toBeGreaterThan(0)
    for (const item of i.contains) expect(item.label && item.value, i.id).toBeTruthy()
    for (const text of [i.category, i.finding, i.whyItMatters, i.treatment, i.uncertain, i.check]) {
      expect(text, i.id).toBeTruthy()
      expect(text, i.id).not.toMatch(/undefined|null|NaN/)
    }
  }
})

test('issues show the values from the file, not converted ones', () => {
  for (const { id, contains } of view.issues) {
    for (const { value, filingId } of contains) {
      if (!filingId) continue
      const texts = view.register
        .filter((f) => f.id === filingId)
        .flatMap((f) => f.source.fields.map((field) => asFiled(f, field.name)))
      expect(texts.some((text) => text && value.startsWith(text)), `${id}: ${value}`).toBe(true)
    }
  }
})

test('the flagged year card', () => {
  const card = issue('flagged-year')
  expect(card.category).toBe('Unusual financial movement')
  expect(card.contains.map((c) => c.value)).toEqual(['6.38 crores', '8.91 lakhs', '1124.6 lakhs'])
  expect(card.contains.filter((c) => c.highlight).map((c) => c.filingId)).toEqual(['S1239'])
  expect(card.check).toContain(
    'Check the original FY2023-24 accounts PDF, and the prior-year column in the FY2024-25 accounts.',
  )
})

test('only the agreed category names are used, most important issue first', () => {
  const names = [
    'Data inconsistency detected',
    'Unusual financial movement',
    'Missing financial information',
    'Chronology requires verification',
  ]
  expect(new Set(view.issues.map((i) => i.category))).toEqual(new Set(names))
  expect(view.issues[0].severity).toBe('critical')
})

test('the source text is exactly what the file says', () => {
  const lines = inFile(rawText)
  const parsed = JSON.parse(rawText).filings
  expect(view.register).toHaveLength(parsed.length)
  view.register.forEach((filing, i) => {
    const { text, indent, firstLine, lastLine, fields } = filing.source
    const span = lines.slice(firstLine - 1, lastLine).join('\n')
    expect(span.slice(indent).startsWith(text.replaceAll('\r\n', '\n')), filing.recordKey).toBe(true)
    expect(rawText).toContain(text)
    expect(JSON.parse(text)).toEqual(parsed[i])
    expect(fields.map((f) => f.name)).toEqual(Object.keys(parsed[i]))
    for (const field of fields) expect(lines[field.line - 1]).toContain(field.text.split('\n')[0])
  })
})

test('4.10 and odd spacing are kept as typed', () => {
  const text = `{"company":"T","filings":[{"id":"A", "form":"Accounts","filed":"29/10/2019",
    "financial_year":"2018-19","unit":"lakhs","revenue":  4.10,"profit":1.0,"note":"a \\"}\\" b"}]}`
  const [filing] = build(text).register
  expect(asFiled(filing, 'revenue')).toBe('4.10')
  expect(asFiled(filing, 'profit')).toBe('1.0')
  expect(asFiled(filing, 'filed')).toBe('29/10/2019')
  expect(filing.source.text).toContain('"revenue":  4.10,"profit":1.0')
  expect(filing.source.lastLine).toBe(2)
  expect(filingTrail(build(text), 'A').some((s) => s.input === '4.10 lakhs')).toBe(true)
})

test('the two copies differ in one field', () => {
  const copies = view.register.filter((f) => f.id === 'S1081')
  const different = compareRecords(copies).filter((row) => row.differs)
  expect(different).toEqual([{ name: 'filed', values: ['29/10/2019', '2019-10-29'], differs: true }])
})

test('every filing and every year has all five stages', () => {
  const trails = [
    ...ids.map((id) => [id, filingTrail(view, id)] as const),
    ...years.map((year) => [year, yearTrail(view, year)] as const),
  ]
  for (const [name, trail] of trails) {
    expect([...new Set(trail.map((s) => s.stage))], name).toEqual(STAGES)
    for (const step of trail) {
      expect(step.input && step.output, `${name}: ${step.what}`).toBeTruthy()
      expect(`${step.input} ${step.output}`, name).not.toMatch(/undefined|null|NaN/)
    }
  }
})

test('every step on a trail was recorded by the processing', () => {
  const recorded = new Set(view.trace.map((step) => JSON.stringify(step)))
  for (const trail of [...ids.map((id) => filingTrail(view, id)), ...years.map((y) => yearTrail(view, y))]) {
    for (const { source: _source, ...step } of trail) {
      expect(recorded.has(JSON.stringify(step)), step.what).toBe(true)
    }
  }
})

test('the trail agrees with the figures on the page', () => {
  const find = (id: string, input: string) => filingTrail(view, id).find((s) => s.input === input)?.output
  expect(find('S1204', '6.38 crores')).toBe('₹6,38,00,000')
  const revised = yearTrail(view, '2021-22').map((s) => `${s.input} → ${s.output}`)
  expect(revised).toContain('S1166 → superseded by S1171')
  for (const year of view.years) {
    if (!year.revenue) continue
    const outputs = yearTrail(view, year.financialYear).map((s) => s.output)
    expect(outputs, year.financialYear).toContain(`₹${year.revenue.inr.toLocaleString('en-IN')}`)
  }
})

test('renamed ids give the same trails with the new ids', () => {
  const renamed = build(rawText.replaceAll('"S1', '"ZZ-9'))
  const plain = (value: unknown) => JSON.stringify(value).replaceAll('ZZ-9', 'S1')
  const all = (from: CompanyView, list: string[]) => [
    ...list.map((id) => filingTrail(from, id)),
    ...years.map((year) => yearTrail(from, year)),
  ]
  const newIds = ids.map((id) => id.replace('S1', 'ZZ-9'))
  expect(JSON.stringify(all(renamed, newIds))).toContain('ZZ-9166')
  expect(JSON.stringify(all(renamed, newIds))).not.toContain('S1166')
  expect(plain(all(renamed, newIds))).toBe(plain(all(view, ids)))
})

test('banned words are not in any issue or trail', () => {
  for (const from of [view, messy]) {
    expect(JSON.stringify([from.issues, from.trace, from.story])).not.toMatch(BANNED)
  }
})
