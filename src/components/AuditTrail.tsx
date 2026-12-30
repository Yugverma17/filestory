import { useId, useState } from 'react'
import { STAGE_TEXT } from '../copy.ts'
import { STAGES, type TrailStep } from '../processing/trace.ts'
import type { TraceStage } from '../types.ts'
import { Collapse } from './Collapse.tsx'
import { Icon } from './Icon.tsx'

function StepRow({ step }: { step: TrailStep }) {
  return (
    <li className={`step step-${step.tone}`}>
      <p className="step-what">
        {step.what}
        {step.source && <span className="mono">{step.source}</span>}
      </p>
      <p className="step-change">
        <span className="step-in">{step.input}</span>
        <Icon name="arrow" size={14} />
        <span className="sr-only">becomes</span>
        <span className="step-out">{step.output}</span>
      </p>
    </li>
  )
}

function Stage({ stage, number, steps }: { stage: TraceStage; number: number; steps: TrailStep[] }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const marked = steps.filter((s) => s.main)
  const main = marked.length > 0 ? marked : steps.slice(0, 1)
  const rest = steps.filter((s) => !main.includes(s))
  const explained = [...new Set(main.flatMap((s) => s.detail ?? []))]
  const tone = (['check', 'unclear'] as const).find((t) => main.some((s) => s.tone === t)) ?? 'plain'

  return (
    <li className={`stage stage-${tone}`}>
      <span className="stage-node" aria-hidden="true">
        {tone === 'check' ? <Icon name="alert" size={14} /> : number}
      </span>
      <h3>{STAGE_TEXT[stage].name}</h3>
      <p className="quiet">{STAGE_TEXT[stage].hint}</p>
      <ul className="steps">
        {main.map((step, i) => (
          <StepRow key={i} step={step} />
        ))}
      </ul>
      {(rest.length > 0 || explained.length > 0) && (
        <>
          <button
            type="button"
            className="more"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            <Icon name="chevron" size={14} />
            {open ? 'Hide details' : 'Show details'}
          </button>
          <Collapse open={open} id={id}>
            {() => (
              <div className="stage-details">
                {explained.map((text) => (
                  <p key={text}>{text}</p>
                ))}
                {rest.length > 0 && (
                  <ul className="steps">
                    {rest.map((step, i) => (
                      <StepRow key={i} step={step} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Collapse>
        </>
      )}
    </li>
  )
}

export function AuditTrail({ steps }: { steps: TrailStep[] }) {
  return (
    <ol className="trail">
      {STAGES.map((stage, i) => (
        <Stage key={stage} stage={stage} number={i + 1} steps={steps.filter((s) => s.stage === stage)} />
      ))}
    </ol>
  )
}
