import type { FieldComparison, Filing, RecordField, RecordText } from '../types.ts'

// JSON.parse turns 4.10 into 4.1, so "as filed" has to come from the text itself.
// this only runs on text that JSON.parse has already accepted, so it can stay simple

interface Span {
  start: number
  end: number
}

function skipSpace(text: string, at: number): number {
  while (/\s/.test(text[at] ?? '')) at++
  return at
}

function endOfString(text: string, at: number): number {
  for (at++; text[at] !== '"'; at++) {
    if (text[at] === '\\') at++
  }
  return at + 1
}

function endOfValue(text: string, start: number): number {
  if (text[start] === '"') return endOfString(text, start)
  let at = start
  if (text[start] !== '{' && text[start] !== '[') {
    while (at < text.length && !/[\s,\]}]/.test(text[at])) at++
    return at
  }
  let depth = 0
  do {
    if (text[at] === '"') {
      at = endOfString(text, at)
      continue
    }
    if (text[at] === '{' || text[at] === '[') depth++
    if (text[at] === '}' || text[at] === ']') depth--
    at++
  } while (depth > 0)
  return at
}

// the values inside an array, or the names and values inside an object
function readInside(text: string, start: number): (Span & { name: string })[] {
  const isObject = text[start] === '{'
  const found: (Span & { name: string })[] = []
  let at = skipSpace(text, start + 1)
  while (text[at] !== '}' && text[at] !== ']') {
    let name = ''
    if (isObject) {
      const nameEnd = endOfString(text, at)
      name = JSON.parse(text.slice(at, nameEnd))
      at = skipSpace(text, skipSpace(text, nameEnd) + 1)
    }
    const end = endOfValue(text, at)
    found.push({ name, start: at, end })
    at = skipSpace(text, end)
    if (text[at] === ',') at = skipSpace(text, at + 1)
  }
  return found
}

// every record in the "filings" list, character for character
export function readRecordTexts(text: string): RecordText[] {
  // positions only ever move forward, so the lines are counted once
  let counted = 0
  let line = 1
  const lineOf = (at: number) => {
    for (; counted < at; counted++) if (text[counted] === '\n') line++
    return line
  }
  const list = readInside(text, skipSpace(text, 0)).findLast((part) => part.name === 'filings')
  if (!list || text[list.start] !== '[') return []

  return readInside(text, list.start).map(({ start, end }) => {
    const firstLine = lineOf(start)
    const fields: RecordField[] =
      text[start] === '{'
        ? readInside(text, start).map((field) => ({
            name: field.name,
            text: text.slice(field.start, field.end),
            line: lineOf(field.start),
          }))
        : []
    return {
      text: text.slice(start, end),
      indent: start - (text.lastIndexOf('\n', start) + 1),
      firstLine,
      lastLine: lineOf(end),
      fields,
    }
  })
}

// the characters of one field, without the quotes around text
export function asFiled(filing: Filing, name: string): string | null {
  const field = filing.source.fields.findLast((f) => f.name === name)
  if (!field || field.text === 'null') return null
  return field.text.startsWith('"') ? field.text.slice(1, -1) : field.text
}

// the same field from each copy, side by side
export function compareRecords(records: Filing[]): FieldComparison[] {
  const names = new Set(records.flatMap((r) => r.source.fields.map((f) => f.name)))
  return [...names].map((name) => {
    const values = records.map((record) => asFiled(record, name))
    return { name, values, differs: new Set(values).size > 1 }
  })
}
