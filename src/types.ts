export type Unit = 'rupees' | 'lakhs' | 'crores'
export type Severity = 'critical' | 'high' | 'medium' | 'info'
export type FilingStatus = 'counted' | 'duplicate' | 'superseded' | 'needs-review'

// raw file, exactly as it arrives

export interface RawFiling {
  id: string
  form: string
  filed: string
  financial_year: string | null
  [field: string]: unknown
}

export interface RawFile {
  note?: string
  company: string
  filings: RawFiling[]
}

// the same record as text, character for character

export interface RecordField {
  name: string
  text: string
  line: number
}

export interface RecordText {
  text: string
  indent: number
  firstLine: number
  lastLine: number
  fields: RecordField[]
}

export interface FieldComparison {
  name: string
  values: (string | null)[]
  differs: boolean
}

// after normalizing

export type ParsedDate =
  | { ok: true; iso: string }
  | { ok: false; reason: 'ambiguous' | 'invalid' | 'missing' }

export interface Money {
  inr: number
  originalText: string
  unit: Unit
}

export type FilingKind =
  | 'accounts'
  | 'annual-return'
  | 'incorporation'
  | 'share-allotment'
  | 'charge-registered'
  | 'charge-satisfied'
  | 'director-left'
  | 'director-joined'
  | 'unknown'

export interface Filing {
  recordKey: string // position in the file, because ids can repeat
  id: string
  kind: FilingKind
  label: string
  mcaForm: string | null
  filedRaw: string
  filed: ParsedDate
  financialYear: string | null
  revenue: Money | null
  profit: Money | null
  markedRevised: boolean
  textNumbers: string[] // fields where the number was typed as text
  problems: string[]
  status: FilingStatus
  flagged: boolean // its year is out of pattern. it is still counted
  duplicateOf: string | null
  supersededBy: string | null
  raw: Readonly<RawFiling>
  source: RecordText
}

// calculated values. a number always carries its filing ids,
// and a missing number always carries the reason

export type NoValueReason =
  | 'missing-year'
  | 'first-year'
  | 'version-conflict'
  | 'zero-revenue'
  | 'negative-revenue'
  | 'unknown-unit'
  | 'invalid-value'

export type Calc =
  | { ok: true; value: number; filingIds: string[]; usesFlaggedYear: boolean }
  | { ok: false; reason: NoValueReason; filingIds: string[] }

export type YearState = 'reported' | 'revised' | 'missing' | 'conflict'

export interface YearResult {
  financialYear: string
  state: YearState
  flagged: boolean
  sourceFilingId: string | null
  versionKeys: string[]
  revenue: Money | null
  profit: Money | null
  marginPct: Calc
  revenueGrowthPct: Calc
  profitChangeInr: Calc
  growthFromShortYear: boolean
  issueIds: string[]
}

// what the page reads

export interface Issue {
  id: string
  code: string
  severity: Severity
  title: string
  category: string
  contains: FiledValue[]
  finding: string
  whyItMatters: string
  treatment: string
  uncertain: string
  check: string
  filingIds: string[]
  financialYears: string[]
  trailYear: string | null // set when the note is about one year of accounts
}

// one value as it is written in the file
export interface FiledValue {
  label: string
  value: string
  filingId: string | null
  highlight: boolean
}

export type TraceStage = 'original' | 'validation' | 'normalization' | 'anomaly' | 'presentation'

export interface TraceStep {
  stage: TraceStage
  what: string
  input: string
  output: string
  detail: string | null
  main: boolean // shown before the reader opens the details
  tone: 'plain' | 'check' | 'unclear'
  recordKeys: string[]
  financialYears: string[]
}

export interface TimelineEvent {
  recordKey: string
  filingId: string | null // a gap in the accounts has no filing
  kind: FilingKind | 'gap'
  filed: ParsedDate // for a gap, the end of its first year, which only sets its place
  filedRaw: string
  title: string
  sentences: StorySentence[]
  isKeyMoment: boolean
  flagged: boolean
  linkedFilingIds: string[]
}

export interface Charge {
  recordKeys: string[]
  lender: string
  amountInr: number
  registrationId: string | null
  registrationFiled: ParsedDate | null
  satisfactionId: string | null
  satisfactionFiled: ParsedDate | null
  filingIds: string[]
  status: 'registered' | 'satisfied' | 'unclear'
  reason: string
}

export interface Revision {
  financialYear: string
  original: Filing
  revised: Filing
  daysLater: number | null
  revenueDiffInr: number | null
  profitDiffInr: number | null
  originalMarginPct: number | null
  revisedMarginPct: number | null
  marginDiffPoints: number | null
}

export interface ShareholderCount {
  recordKey: string
  financialYear: string
  count: number
  filingId: string
}

export interface Allotment {
  recordKey: string
  shares: number
  raisedInr: number
  perShareInr: number | null
  filingId: string
  filed: ParsedDate
}

export interface PeopleAndOwnership {
  directorChanges: TimelineEvent[]
  shareholderCounts: ShareholderCount[]
  allotments: Allotment[]
}

export type SentenceTag = 'fact' | 'calculation' | 'missing'

export interface StorySentence {
  text: string
  tag: SentenceTag
  formula: string | null // only for calculations
  filingIds: string[]
}

export interface YearStory {
  financialYear: string
  state: YearState
  flagged: boolean
  headline: string
  sentences: StorySentence[]
}

export interface CompanyView {
  company: {
    name: string
    type: string | null
    isFictional: boolean
    note: string | null
    firstFiled: string | null
    lastFiled: string | null
    firstYear: string | null
    lastYear: string | null
    totalRecords: number
    uniqueFilings: number
  }
  story: StorySentence[]
  yearStories: YearStory[]
  priorityIssueId: string | null
  highlights: {
    latestYear: string | null
    yearsWithAccounts: number
    yearsInRange: number
    missingYears: string[]
  }
  years: YearResult[]
  revisions: Revision[]
  events: TimelineEvent[]
  people: PeopleAndOwnership
  charges: Charge[]
  issues: Issue[]
  register: Filing[]
  trace: TraceStep[]
}

export type BuildResult = { ok: true; view: CompanyView } | { ok: false; message: string }

export interface ChartPoint {
  financialYear: string
  label: string
  revenueInr: number | null
  profitInr: number | null
  state: YearState
  flagged: boolean
  sourceFilingId: string | null
}
