import type { CompanyView, Filing, TraceStage, TraceStep } from '../types.ts'

// each processing step writes down what it was given and what it produced.
// the audit trail on the page only filters this list, it never adds to it

export type Trace = TraceStep[]

type NewStep = Pick<TraceStep, 'stage' | 'what' | 'input' | 'output'> &
  Partial<Pick<TraceStep, 'detail' | 'main' | 'tone'>> & {
    filings?: Pick<Filing, 'recordKey'>[]
    years?: string[]
  }

export function record(trace: Trace, { filings = [], years = [], ...step }: NewStep): void {
  trace.push({
    detail: null,
    main: false,
    tone: 'plain',
    ...step,
    recordKeys: filings.map((f) => f.recordKey),
    financialYears: years,
  })
}

export const STAGES: TraceStage[] = [
  'original',
  'validation',
  'normalization',
  'anomaly',
  'presentation',
]

export interface TrailStep extends TraceStep {
  source: string | null // which filing this step belongs to, when the trail covers several
}

// a year's trail opens with which records it uses, before the records themselves
const opening = (step: TraceStep) =>
  Number(step.stage === 'original' && step.recordKeys.length === 0)

function buildTrail(view: CompanyView, records: Filing[], year: string | null): TrailStep[] {
  const keys = records.map((f) => f.recordKey)

  function sourceOf(step: TraceStep): string | null {
    if (records.length < 2 || step.recordKeys.length !== 1) return null
    const filing = records.find((f) => f.recordKey === step.recordKeys[0])
    if (!filing) return null
    const copies = records.filter((f) => f.id === filing.id)
    if (copies.length > 1) return `${filing.id}, copy ${copies.indexOf(filing) + 1}`
    return step.input === filing.id ? null : filing.id
  }

  return view.trace
    .filter(
      (step) =>
        step.recordKeys.some((key) => keys.includes(key)) ||
        (year !== null && step.financialYears.includes(year)),
    )
    .sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || opening(b) - opening(a))
    .map((step) => ({ ...step, source: sourceOf(step) }))
}

export function filingTrail(view: CompanyView, id: string): TrailStep[] {
  return buildTrail(view, view.register.filter((f) => f.id === id), null)
}

export function yearTrail(view: CompanyView, financialYear: string): TrailStep[] {
  const keys = view.years.find((y) => y.financialYear === financialYear)?.versionKeys ?? []
  const records = view.register.filter(
    (f) => keys.includes(f.recordKey) || (f.duplicateOf !== null && keys.includes(f.duplicateOf)),
  )
  return buildTrail(view, records, financialYear)
}
