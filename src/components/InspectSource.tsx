import { fieldLabel, FILE_NAME } from '../copy.ts'
import { compareRecords } from '../processing/rawText.ts'
import type { Filing } from '../types.ts'
import { StatusBadge } from './Badge.tsx'
import { CopyButton } from './CopyButton.tsx'
import { RawRecord } from './RawRecord.tsx'

// one column per record, so repeated records sit side by side
export function InspectSource({ records }: { records: Filing[] }) {
  const several = records.length > 1
  const rows = compareRecords(records)
  const different = several ? rows.filter((row) => row.differs).map((row) => row.name) : []

  return (
    <>
      <p className="inspect-intro">
        Copied character for character from <span className="mono">{FILE_NAME}</span>. Nothing here
        is converted or corrected.
      </p>
      {several && (
        <p className="inspect-difference">
          {different.length === 0 ? (
            'Every field is the same in all copies.'
          ) : (
            <>
              {different.length === 1 ? 'One field differs' : `${different.length} fields differ`}:{' '}
              <strong>{different.map(fieldLabel).join(', ')}</strong>
            </>
          )}
        </p>
      )}
      <table className="source-table">
        <caption className="sr-only">Fields as written in the file</caption>
        {several && (
          <thead>
            <tr>
              <td />
              {records.map((record, i) => (
                <th key={record.recordKey} scope="col">
                  Copy {i + 1}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row) => {
            const isDifferent = different.includes(row.name)
            return (
              <tr key={row.name} className={isDifferent ? 'is-different' : undefined}>
                <th scope="row">
                  {fieldLabel(row.name)}
                  {isDifferent && <small>Different</small>}
                </th>
                {row.values.map((value, i) => (
                  <td key={records[i].recordKey}>
                    {value === null ? (
                      <span className="quiet">None</span>
                    ) : isDifferent ? (
                      <mark>{value}</mark>
                    ) : (
                      value
                    )}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      {records.map((record, i) => (
        <section key={record.recordKey} className="source-text">
          <h3>{several ? `Copy ${i + 1} in the file` : 'In the file'}</h3>
          <p className="quiet">
            Lines {record.source.firstLine} to {record.source.lastLine}
          </p>
          {several && <StatusBadge status={record.status} />}
          <RawRecord source={record.source} highlight={different} />
          <CopyButton
            label={several ? `Copy record ${i + 1}` : 'Copy record'}
            done="Record copied"
            text={() => record.source.text}
          />
        </section>
      ))}
    </>
  )
}
