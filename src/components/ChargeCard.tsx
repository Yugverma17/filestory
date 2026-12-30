import { EMPTY } from '../copy.ts'
import { formatIso, formatWords } from '../format/format.ts'
import type { Charge, ParsedDate } from '../types.ts'
import { ChargeBadge } from './Badge.tsx'
import { Paged } from './Paged.tsx'
import { Section } from './Section.tsx'
import { SourceChip } from './SourceChip.tsx'

interface Step {
  name: string
  id: string
  filed: ParsedDate | null
}

function ChargeCard({ charge }: { charge: Charge }) {
  const steps: Step[] = []
  if (charge.registrationId) {
    steps.push({ name: 'Registration', id: charge.registrationId, filed: charge.registrationFiled })
  }
  if (charge.satisfactionId) {
    steps.push({ name: 'Satisfaction', id: charge.satisfactionId, filed: charge.satisfactionFiled })
  }
  const dateOf = (step: Step) => (step.filed?.ok ? step.filed.iso : '9999')
  steps.sort((a, b) => dateOf(a).localeCompare(dateOf(b)))

  return (
    <article className="card charge">
      <div className="charge-main">
        <ChargeBadge status={charge.status} />
        <h3>
          {formatWords(charge.amountInr)} · {charge.lender}
        </h3>
        <p>{charge.reason}</p>
      </div>
      <ol className="charge-steps">
        {steps.map((step) => (
          <li key={step.name}>
            <span>
              {step.name} filed {step.filed?.ok ? `on ${formatIso(step.filed.iso)}` : '(date unclear)'}
            </span>
            <SourceChip id={step.id} />
          </li>
        ))}
      </ol>
    </article>
  )
}

export function Charges({ charges }: { charges: Charge[] }) {
  return (
    <Section
      id="charges"
      title="Registered charges"
      intro="A charge is a lender’s claim over a company’s assets as security for a loan."
    >
      {charges.length === 0 && <p className="empty">{EMPTY.noCharges}</p>}
      <Paged items={charges} size={10}>
        {(shown) =>
          shown.map((charge) => <ChargeCard key={charge.recordKeys.join()} charge={charge} />)
        }
      </Paged>
    </Section>
  )
}
