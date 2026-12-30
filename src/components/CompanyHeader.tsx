import { DISCLAIMER } from '../copy.ts'
import { formatFy, formatIso, formatNumber, initials, splitCompanyName } from '../format/format.ts'
import type { CompanyView } from '../types.ts'
import { Icon } from './Icon.tsx'

export function DisclaimerBar() {
  return (
    <p className="disclaimer">
      <Icon name="info" />
      {DISCLAIMER}
    </p>
  )
}

export function CompanyHeader({ company }: { company: CompanyView['company'] }) {
  const { type, firstFiled, lastFiled, firstYear, lastYear, uniqueFilings } = company
  const [name, ending] = splitCompanyName(company.name)
  const monogram = initials(company.name)
  return (
    <div className="company">
      {/* only the initials, so it can't be taken for the company's own logo */}
      {monogram && (
        <span className="monogram" aria-hidden="true">
          {monogram}
        </span>
      )}
      <h1>
        {name}
        {ending && <span className="company-ending"> {ending}</span>}
      </h1>
      <ul className="company-facts">
        {type && <li>{type}</li>}
        <li>
          {formatNumber(uniqueFilings)} {uniqueFilings === 1 ? 'filing' : 'filings'}
        </li>
        {firstYear && lastYear && (
          <li>
            Accounts {formatFy(firstYear)} to {formatFy(lastYear)}
          </li>
        )}
        {firstFiled && lastFiled && (
          <li>
            Filed {formatIso(firstFiled)} to {formatIso(lastFiled)}
          </li>
        )}
      </ul>
    </div>
  )
}
