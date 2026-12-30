import { EMPTY } from '../copy.ts'
import type { CompanyView } from '../types.ts'

export function NoYears({ view }: { view: CompanyView }) {
  const hasAccounts = view.register.some((f) => f.kind === 'accounts')
  return <p className="empty">{hasAccounts ? EMPTY.noYears : EMPTY.noAccounts}</p>
}
