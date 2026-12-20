import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { Badge, StatusPill, Tooltip } from '@/components/ui/base'
import { APPT_STATES, ORDER_STATES, PLAN_STATES, type ApptStatus, type OrderStatus, type PlanStatus } from '@/domain/machines'
import { ALERT_LABEL, type ClinicalAlert, type LabOrder } from '@/domain/types'
import { isLate } from '@/domain/sync'
import { cn } from '@/lib/utils'

export const OrderStatusPill = ({ s }: { s: OrderStatus }) => <StatusPill label={ORDER_STATES[s].label} tone={ORDER_STATES[s].tone} />
export const ApptStatusPill = ({ s }: { s: ApptStatus }) => <StatusPill label={APPT_STATES[s].label} tone={APPT_STATES[s].tone} />
export const PlanStatusPill = ({ s }: { s: PlanStatus }) => <StatusPill label={PLAN_STATES[s].label} tone={PLAN_STATES[s].tone} />
export const LateBadge = ({ o }: { o: LabOrder }) => (isLate(o) ? <Badge tone="red"><AlertTriangle className="h-3 w-3" />In ritardo</Badge> : null)

/** Badge di provenienza identico ovunque: Dentec (interno) / Esterno · Nome studio. */
import { CLIENTS } from '@/mocks/base'
export function OriginBadge({ clienteId }: { clienteId: string }) {
  const c = CLIENTS.find((x) => x.id === clienteId)
  if (!c || c.interno) return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800 ring-1 ring-inset ring-teal-200 dark:bg-teal-950 dark:text-teal-200 dark:ring-teal-800">Dentec</span>
  return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800 ring-1 ring-inset ring-indigo-200 dark:bg-indigo-950 dark:text-indigo-200 dark:ring-indigo-800">Esterno · {c.nome.replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria|Centro) /, '').replace(/^Dott\.ssa /, '')}</span>
}

/** Alert clinici sempre in rosso. */
export function ClinicalAlerts({ alerts, compact, className }: { alerts: ClinicalAlert[]; compact?: boolean; className?: string }) {
  if (!alerts.length) return compact ? null : <span className="text-xs text-sub">Nessun alert clinico</span>
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1', className)}>
      {alerts.map((a, i) => (
        <Tooltip key={i} text={`${ALERT_LABEL[a.kind]}: ${a.nota}`}>
          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white"><ShieldAlert className="h-3 w-3" aria-hidden />{compact ? ALERT_LABEL[a.kind].slice(0, 4) + '.' : ALERT_LABEL[a.kind]}{!compact && <span className="font-normal opacity-90">· {a.nota}</span>}</span>
        </Tooltip>
      ))}
    </span>
  )
}
