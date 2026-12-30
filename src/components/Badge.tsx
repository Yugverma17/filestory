import { CHARGE_LABEL, SEVERITY_LABEL, STATUS_LABEL } from '../copy.ts'
import type { Charge, FilingStatus, Severity } from '../types.ts'
import { Icon, type IconName } from './Icon.tsx'

function Badge({ icon, tone, text }: { icon: IconName; tone: string; text: string }) {
  return (
    <span className={`badge badge-${tone}`}>
      <Icon name={icon} size={14} />
      {text}
    </span>
  )
}

const SEVERITY: Record<Severity, [IconName, string]> = {
  critical: ['alert', 'caution'],
  high: ['alert', 'caution-soft'],
  medium: ['info', 'neutral'],
  info: ['info', 'plain'],
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const [icon, tone] = SEVERITY[severity]
  return <Badge icon={icon} tone={tone} text={SEVERITY_LABEL[severity]} />
}

const STATUS: Record<FilingStatus, [IconName, string]> = {
  counted: ['check', 'plain'],
  duplicate: ['copy', 'neutral'],
  superseded: ['replaced', 'neutral'],
  'needs-review': ['alert', 'caution'],
}

export function StatusBadge({ status }: { status: FilingStatus }) {
  const [icon, tone] = STATUS[status]
  return <Badge icon={icon} tone={tone} text={STATUS_LABEL[status]} />
}

export function FlagBadge() {
  return <Badge icon="alert" tone="caution" text="Flagged" />
}

const CHARGE: Record<Charge['status'], IconName> = {
  unclear: 'question',
  registered: 'info',
  satisfied: 'check',
}

export function ChargeBadge({ status }: { status: Charge['status'] }) {
  return <Badge icon={CHARGE[status]} tone="neutral" text={CHARGE_LABEL[status]} />
}
