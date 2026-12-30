import { expect, test } from 'vitest'
import {
  formatCompact,
  formatFiled,
  formatInr,
  formatPct,
  formatWords,
  initials,
  joinNames,
  splitCompanyName,
} from '../src/format/format.ts'

test('full rupees use indian grouping', () => {
  expect(formatInr(112460000)).toBe('₹11,24,60,000')
  expect(formatInr(-2260000)).toBe('\u2212₹22,60,000')
  expect(formatInr(1000000, true)).toBe('+₹10,00,000')
  expect(formatInr(0, true)).toBe('₹0')
})

test('short amounts', () => {
  expect(formatCompact(112460000)).toBe('₹11.25 Cr')
  expect(formatCompact(891000)).toBe('₹8.91 L')
  expect(formatCompact(77000)).toBe('₹77,000')
  expect(formatCompact(-2260000)).toBe('\u2212₹22.6 L')
  expect(formatCompact(9999999)).toBe('₹1 Cr')
  expect(formatWords(12000000)).toBe('₹1.2 crore')
})

test('percentages have one decimal', () => {
  expect(formatPct(9.1)).toBe('9.1%')
  expect(formatPct(-98.6, true)).toBe('\u221298.6%')
  expect(formatPct(12521.8, true)).toBe('+12,521.8%')
})

test('dates and names', () => {
  expect(formatFiled({ ok: true, iso: '2025-10-30' }, '')).toBe('30 Oct 2025')
  expect(formatFiled({ ok: false, reason: 'ambiguous' }, '05/06/2019')).toContain('05/06/2019')
  expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C')
})

test('initials leave out the legal ending', () => {
  expect(initials('Blue River Traders Private Limited')).toBe('BR')
  expect(initials('Test Private Limited')).toBe('T')
  expect(initials('acme (india) pvt. ltd.')).toBe('AI')
  expect(initials('Private Limited')).toBe('P')
  expect(initials('***')).toBe('')
})

test('the legal ending is split off without losing any of the name', () => {
  expect(splitCompanyName('Blue River Private Limited')).toEqual(['Blue River', 'Private Limited'])
  expect(splitCompanyName('One Person (OPC) Private Limited')).toEqual(['One Person', '(OPC) Private Limited'])
  expect(splitCompanyName('Green LLP')).toEqual(['Green', 'LLP'])
  expect(splitCompanyName('Unlimited Ideas')).toEqual(['Unlimited Ideas', ''])
})
