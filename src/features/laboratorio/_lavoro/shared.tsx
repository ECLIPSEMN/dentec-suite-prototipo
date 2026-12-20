import { useMemo } from 'react'
import { addBusinessDays, parseISO, startOfDay } from 'date-fns'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { Avatar } from '@/components/ui/base'
import { LateBadge, OriginBadge } from '@/components/domain/badges'
import { StlThumb } from '@/components/domain/StlThumb'
import { sampleUrl, type StlSource } from '@/components/domain/StlViewer'
import type { ToothWork } from '@/components/domain/ArcataInterattiva'
import { allowedOrderTransitions, ORDER_STATES, type OrderStatus } from '@/domain/machines'
import type { Role } from '@/domain/roles'
import type { LabOrder, Patient } from '@/domain/types'
import { CATALOG, ORDER_TYPE_LABEL, STAFF } from '@/mocks/base'
import { fmtDate, sameDay } from '@/lib/dates'
import { pName, staffColor, staffName } from '@/lib/helpers'
import { cn } from '@/lib/utils'

/** Stati "vivi" (non chiusi). */
export const CLOSED: OrderStatus[] = ['bozza', 'consegnato', 'completato', 'annullato']
export const isActive = (o: LabOrder) => !CLOSED.includes(o.stato)
/** Stati in lavorazione interna (esclusa la posta in arrivo e le fasi in clinica). */
export const IN_LAB: OrderStatus[] = ['accettato', 'cad', 'design_approvazione', 'produzione', 'rifinitura', 'qualita', 'rientrato']
export const INBOX: OrderStatus[] = ['inviato', 'in_verifica', 'sospeso']

/** Gli odontoiatri vedono solo gli ordini interni (Dentec). */
export function useVisibleOrders(): LabOrder[] {
  const orders = useStore((s) => s.orders)
  const role = useStore((s) => s.role)
  return useMemo(() => orders.filter((o) => o.stato !== 'bozza' && (role === 'odontoiatra' ? o.clienteId === 'dentec' : true)), [orders, role])
}

export const urgRank = (o: LabOrder) => (o.urgenza === 'urgente' ? 0 : 1)
export const byPriority = (a: LabOrder, b: LabOrder) => urgRank(a) - urgRank(b) || a.promessa.localeCompare(b.promessa)

/** Privacy: esterni solo codice, interni nome ai ruoli interni. */
export function patientLabel(o: LabOrder, role: Role, patients: Patient[]) {
  if (o.clienteId === 'dentec' && o.pazienteId && role !== 'esterno') {
    const p = patients.find((x) => x.id === o.pazienteId)
    if (p) return pName(p)
  }
  return o.pazienteCodice
}
export function usePatientLabel() {
  const patients = useStore((s) => s.patients)
  const role = useStore((s) => s.role)
  return (o: LabOrder) => patientLabel(o, role, patients)
}

/** Stima di pronto: giorni lavorativi da catalogo + 2 per prova + 1 consegna. */
export function estimateReady(o: Pick<LabOrder, 'tipo' | 'prove' | 'urgenza'>, from = new Date()) {
  const cat = CATALOG.find((c) => c.tipo === o.tipo)
  const days = cat ? Object.values(cat.giorni).reduce((a, b) => a + b, 0) : 5
  const tot = Math.max(1, days + (o.prove?.length ?? 0) * 2 + 1 - (o.urgenza === 'urgente' ? 2 : 0))
  const d = addBusinessDays(startOfDay(from), tot); d.setHours(12, 0, 0, 0)
  return d
}
export const isoLocalDay = (iso: string) => iso.slice(0, 10)

export const orderSources = (o: LabOrder): StlSource[] =>
  o.files.filter((f) => f.sample).map((f) => ({ id: f.id, name: `${f.nome} v${f.versione}`, url: sampleUrl(f.sample!) }))

/** Dettagli per dente mostrati nel modello 3D interattivo. */
export const orderWorks = (o: LabOrder): Record<number, ToothWork> => {
  const nome = ORDER_TYPE_LABEL[o.tipo] ?? o.tipo
  const w: Record<number, ToothWork> = {}
  for (const f of o.pilastri ?? []) w[f] = { titolo: 'Pilastro / moncone', ruolo: 'pilastro', righe: [nome, `Margine: ${o.margine}`] }
  for (const f of o.elementi) w[f] = { titolo: nome, righe: [`Materiale: ${o.materiale}`, `Colore: ${o.colore}`, o.urgenza === 'urgente' ? 'URGENTE' : `Consegna: ${o.promessa.slice(0, 10).split('-').reverse().join('/')}`] }
  return w
}
export const TECH_LIST = STAFF.filter((s) => s.ruolo === 'tecnico')

export function UrgBadge({ o }: { o: LabOrder }) {
  return o.urgenza === 'urgente' ? <span className="inline-flex items-center rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">URGENTE</span> : null
}
export function AlertChips({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <div className="flex flex-wrap gap-1.5" role="alert">
      {items.map((a, i) => <span key={i} className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white"><ShieldAlert className="h-3 w-3" aria-hidden />{a}</span>)}
    </div>
  )
}
export const dueTone = (o: LabOrder) => (sameDay(o.promessa, new Date()) ? 'text-amber-700 dark:text-amber-300 font-semibold' : parseISO(o.promessa) < startOfDay(new Date()) && isActive(o) ? 'text-red-700 dark:text-red-300 font-semibold' : '')

export function TechAvatar({ id, size = 22 }: { id?: string; size?: number }) {
  if (!id) return <span className="text-xs text-sub">Non assegnato</span>
  return <span className="inline-flex items-center gap-1.5"><Avatar name={staffName(id)} color={staffColor(id)} size={size} /><span className="text-xs">{staffName(id).split(' ')[0]}</span></span>
}

/** Può eseguire la transizione `to` dallo stato corrente? */
export const canGo = (o: LabOrder, to: OrderStatus, role: Role) => allowedOrderTransitions(o.stato, role).some((t) => t.to === to)

/** Card compatta del lavoro (kanban, code, liste). */
export function JobCard({ o, label, onOpen, extra }: { o: LabOrder; label?: string; onOpen?: () => void; extra?: React.ReactNode }) {
  const openDrawer = useUI((s) => s.openDrawer)
  const sample = o.files.find((f) => f.sample)?.sample
  return (
    <div className={cn('rounded-md border bg-surface p-2.5 text-left shadow-card', o.urgenza === 'urgente' ? 'border-red-300 dark:border-red-800' : 'border-line')}>
      <div className="flex items-start justify-between gap-1.5">
        <button type="button" className="text-sm font-semibold text-accent hover:underline" onPointerDown={(e) => e.stopPropagation()} onClick={() => (onOpen ? onOpen() : openDrawer({ kind: 'ordine', id: o.id }))}>{o.codice}</button>
        <div className="flex flex-wrap justify-end gap-1"><UrgBadge o={o} /></div>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <StlThumb sample={sample} size={44} />
        <div className="min-w-0 text-xs"><div className="truncate font-medium">{ORDER_TYPE_LABEL[o.tipo]}</div><div className="truncate text-sub">{o.elementi.slice(0, 5).join(', ')}{o.elementi.length > 5 && '…'}</div>{label && <div className="truncate text-sub">{label}</div>}</div>
      </div>
      <div className="mt-1.5"><OriginBadge clienteId={o.clienteId} /></div>
      <div className="mt-1.5 flex items-center justify-between gap-1 text-xs">
        <TechAvatar id={o.tecnicoId} size={18} />
        <span className={cn('inline-flex items-center gap-1 tabular-nums', dueTone(o))}>{fmtDate(o.promessa)}</span>
      </div>
      {(extra || (isActive(o) && <LateBadge o={o} />)) && <div className="mt-1.5 flex flex-wrap items-center gap-1">{<LateBadge o={o} />}{extra}</div>}
    </div>
  )
}

export function LateIcon() { return <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden /> }
export const stateLabel = (s: OrderStatus) => ORDER_STATES[s].label
