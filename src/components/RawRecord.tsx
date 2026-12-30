import type { CSSProperties } from 'react'
import type { RecordText } from '../types.ts'

interface RawRecordProps {
  source: RecordText
  highlight?: string[] // names of the fields that differ between copies
}

// the characters from the file, unchanged. line numbers are drawn by css so they aren't copied
export function RawRecord({ source, highlight = [] }: RawRecordProps) {
  const lines = source.text.split('\n')
  const marked = source.fields.filter((f) => highlight.includes(f.name)).map((f) => f.line)
  return (
    <pre
      className="raw"
      tabIndex={0}
      aria-label="Record as written in the file"
      style={{ '--indent': `${source.indent}ch` } as CSSProperties}
    >
      {lines.map((line, i) => (
        <span
          key={i}
          data-line={source.firstLine + i}
          className={marked.includes(source.firstLine + i) ? 'raw-line is-different' : 'raw-line'}
        >
          {i < lines.length - 1 ? `${line}\n` : line}
        </span>
      ))}
    </pre>
  )
}
