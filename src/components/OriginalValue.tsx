import { formatCompact, formatInr } from '../format/format.ts'
import type { Money } from '../types.ts'
import { Tip } from './Tip.tsx'

export function OriginalValue({ money, full = false }: { money: Money; full?: boolean }) {
  return (
    <Tip
      className="amount"
      text={
        <>
          Filed as {money.originalText} {money.unit}.<br />
          Converted: {formatInr(money.inr)}
        </>
      }
    >
      {full ? formatInr(money.inr) : formatCompact(money.inr)}
    </Tip>
  )
}
