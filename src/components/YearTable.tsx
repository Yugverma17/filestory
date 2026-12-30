import { formatFy } from '../format/format.ts'
import type { CompanyView } from '../types.ts'
import { SourceList } from './SourceChip.tsx'
import { figureNames, yearFigures } from './yearFigures.tsx'
import { Amount, YearMarks } from './YearParts.tsx'

export function YearTable({ view }: { view: CompanyView }) {
  const names = figureNames(view.years)
  return (
    <div className="card table-card">
      <table className="year-table">
        <caption className="sr-only">Revenue, profit and margin by financial year</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col" className="num">Revenue</th>
            <th scope="col" className="num">Profit</th>
            <th scope="col" className="num">{names.margin}</th>
            <th scope="col" className="num">{names.growth}</th>
            <th scope="col" className="num">{names.profitChange}</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {yearFigures(view).map(({ year, margin, growth, profitChange, noChange, sourceIds }) => (
            <tr key={year.financialYear} className={year.flagged ? 'row-flagged' : undefined}>
              <th scope="row">
                {formatFy(year.financialYear)} <YearMarks year={year} />
              </th>
              {year.state === 'missing' ? (
                <td colSpan={6} className="gap-cell">
                  No accounts in this file
                </td>
              ) : (
                <>
                  <td className="num">
                    <Amount money={year.revenue} />
                  </td>
                  <td className="num">
                    <Amount money={year.profit} />
                  </td>
                  <td className="num">{margin}</td>
                  {/* one reason for both changes is said once, across the two columns */}
                  {noChange ? (
                    <td className="num" colSpan={2}>
                      {noChange}
                    </td>
                  ) : (
                    <>
                      <td className="num">{growth}</td>
                      <td className="num">{profitChange}</td>
                    </>
                  )}
                  <td>
                    <SourceList ids={sourceIds} />
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
