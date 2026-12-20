import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, ChevronRight, User } from 'lucide-react'
import { addDays, parseISO } from 'date-fns'
import { useStore } from '@/store'
import { useRole, useStudioId } from '@/lib/helpers'
import { CATALOG, CLIENTS, ORDER_TYPE_LABEL } from '@/mocks/base'
import type { LabClient, LabOrder, LabOrderType, OrderPhase } from '@/domain/types'
import { ORDER_STATES, type OrderStatus } from '@/domain/machines'
import { LateBadge, OrderStatusPill } from '@/components/domain/badges'
import { fmtDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

/* ───────── Studio corrente ───────── */
export function useStudio() {
  const id = useStudioId()
  const role = useRole()
  const client = (CLIENTS.find((c) => c.id === id) ?? CLIENTS[1]) as LabClient
  const utente = client.accessi[0]?.nome ?? client.medici[0] ?? 'Referente'
  return { id, client, utente, demoAsOther: role !== 'esterno' }
}

/** Ordini del solo studio corrente (privacy: mai quelli di altri studi). */
export function useStudioOrders() {
  const id = useStudioId()
  const orders = useStore((s) => s.orders)
  return useMemo(() => orders.filter((o) => o.clienteId === id).sort((a, b) => (a.creato < b.creato ? 1 : -1)), [orders, id])
}

export const CLOSED: OrderStatus[] = ['consegnato', 'completato', 'annullato']
export const READY: OrderStatus[] = ['pronto', 'in_consegna']
export const isActive = (o: LabOrder) => !CLOSED.includes(o.stato) && o.stato !== 'bozza'
/** Stati che richiedono un'azione dello studio. */
export const needsAction = (o: LabOrder) => ['in_prova', 'design_approvazione', 'sospeso'].includes(o.stato)

/** Eventi mostrati allo studio: solo stati e file, mai note tecniche interne o sincronizzazioni di clinica. */
export const publicEvents = (o: LabOrder) => o.eventi.filter((e) => e.tipo === 'stato' || e.tipo === 'file')

/* ───────── Classi per link-bottone (mobile ≥ 44px) ───────── */
export function linkBtn(variant: 'accent' | 'secondary' = 'secondary') {
  return cn(
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-4 text-sm font-medium transition',
    variant === 'accent' ? 'bg-accent text-white hover:opacity-90' : 'border border-line bg-surface text-ink hover:bg-muted',
  )
}
export const touchBtn = 'min-h-11 min-w-11 !h-auto py-2'

/* ───────── Prezzi e date ───────── */
const PER_ELEMENT: LabOrderType[] = ['corona', 'faccetta', 'ponte']
export function unitPrice(tipo: LabOrderType, client: LabClient) {
  const item = CATALOG.find((c) => c.tipo === tipo)
  if (!item) return 0
  const base = client.listino === 'A' ? item.prezzi.A : item.prezzi.B
  const lst = client.listino === 'Personalizzato' ? base * 0.94 : base
  return lst * (1 - client.sconto / 100)
}
export function indicativePrice(tipo: LabOrderType, client: LabClient, n: number, urgente: boolean) {
  const qty = PER_ELEMENT.includes(tipo) ? Math.max(1, n) : 1
  return Math.round(unitPrice(tipo, client) * qty * (urgente ? 1.2 : 1) * 100) / 100
}
export function addWorkDays(from: Date, days: number) {
  let d = new Date(from)
  let left = days
  while (left > 0) { d = addDays(d, 1); if (d.getDay() !== 0) left-- }
  if (d.getDay() === 0) d = addDays(d, 1)
  return d
}
export function estimateReady(tipo: LabOrderType, prove: string[], urgente: boolean, caricoOrdini: number) {
  const item = CATALOG.find((c) => c.tipo === tipo)
  const base = item ? Object.values(item.giorni).reduce((a, b) => a + b, 0) : 5
  const provaDays = prove.length * 2
  const carico = Math.floor(caricoOrdini / 6)
  const tot = Math.max(1, urgente ? Math.ceil((base + provaDays) * 0.6) : base + provaDays + carico)
  return { giorni: tot, data: addWorkDays(new Date(), tot) }
}
export const VITA_CLASSICA = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4']
export const VITA_3D = ['0M1', '1M1', '1M2', '2L1.5', '2M1', '2M2', '2M3', '2R1.5', '3L1.5', '3M1', '3M2', '3M3', '4M1', '4M2', '5M1']
export const NO_COLOR: LabOrderType[] = ['modello', 'dima', 'bite']

export const STANDARD_PHASES = (): OrderPhase[] => [
  { fase: 'Progettazione CAD', minuti: 0, checklist: [{ t: 'Scansioni verificate', ok: false }, { t: 'Margini definiti', ok: false }, { t: 'Design completato', ok: false }] },
  { fase: 'Fresatura / Stampa 3D', minuti: 0, checklist: [{ t: 'Materiale caricato', ok: false }, { t: 'Lavorazione ultimata', ok: false }] },
  { fase: 'Sinterizzazione / Cottura', minuti: 0, checklist: [{ t: 'Ciclo di cottura avviato', ok: false }, { t: 'Controllo dopo cottura', ok: false }] },
  { fase: 'Ceramizzazione / Rifinitura', minuti: 0, checklist: [{ t: 'Rifinitura anatomica', ok: false }, { t: 'Colore e lucidatura', ok: false }] },
  { fase: 'Controllo qualità', minuti: 0, checklist: [{ t: 'Controllo dimensionale', ok: false }, { t: 'Controllo estetico', ok: false }, { t: 'Etichetta e documenti', ok: false }] },
]

/* Stato mostrato nello stepper per gli stati fuori dal percorso principale. */
export const STEP_OF: Partial<Record<OrderStatus, OrderStatus>> = {
  sospeso: 'in_verifica', design_approvazione: 'cad', in_prova: 'in_consegna', rientrato: 'produzione',
}

/* ───────── Componenti ───────── */
export function PortalSection({ title, count, icon, children, tone }: { title: string; count?: number; icon?: ReactNode; children: ReactNode; tone?: 'amber' }) {
  return (
    <section aria-label={title} className="space-y-2.5">
      <h2 className={cn('flex items-center gap-2 text-sm font-semibold', tone === 'amber' && 'text-amber-700 dark:text-amber-300')}>
        {icon}{title}{count !== undefined && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-sub">{count}</span>}
      </h2>
      {children}
    </section>
  )
}

/** Card di un ordine: niente tabelle larghe, adatta a smartphone. */
export function OrderCard({ o, actions }: { o: LabOrder; actions?: ReactNode }) {
  const elem = o.elementi.length ? o.elementi.join(', ') : '—'
  return (
    <article className="rounded-lg border border-line bg-surface shadow-card">
      <Link to={`/portale/ordini/${o.id}`} aria-label={`Apri ordine ${o.codice}`} className="block rounded-t-lg p-3.5 hover:bg-muted/60 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-sm font-semibold">{o.codice}</span>
          <span className="flex flex-wrap items-center gap-1.5"><LateBadge o={o} /><OrderStatusPill s={o.stato} /></span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{ORDER_TYPE_LABEL[o.tipo]} · {o.materiale}</div>
            <div className="truncate text-xs text-sub">Elementi: {elem}{o.pilastri?.length ? ` (pilastri ${o.pilastri.join(', ')})` : ''}</div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-sub" aria-hidden />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sub">
          <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" aria-hidden />Paz. {o.pazienteCodice} · {o.medicoNome}</span>
          <span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" aria-hidden />{CLOSED.includes(o.stato) || o.stato === 'bozza' ? `Creato il ${fmtDate(o.creato)}` : `Pronto stimato ${fmtDate(o.stimata)} · promesso ${fmtDate(o.promessa)}`}</span>
        </div>
      </Link>
      {actions && <div className="flex flex-wrap gap-2 border-t border-line p-3 sm:px-4">{actions}</div>}
    </article>
  )
}

export function Notice({ tone = 'blue', children }: { tone?: 'blue' | 'amber' | 'red'; children: ReactNode }) {
  const c = tone === 'amber' ? 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100' : tone === 'red' ? 'border-red-300 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100' : 'border-indigo-200 bg-accent-soft text-accent-ink dark:text-ink'
  return <div role="note" className={cn('rounded-lg border px-3.5 py-2.5 text-sm', c)}>{children}</div>
}

export const stateLabel = (s: OrderStatus) => ORDER_STATES[s].label
export const toDate = parseISO
