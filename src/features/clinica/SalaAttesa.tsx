import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { differenceInMinutes, parseISO } from 'date-fns'
import { Armchair, Banknote, Clock, DoorOpen, FlaskConical, LogIn, Play, Stethoscope, UserCheck, Wallet } from 'lucide-react'
import { Badge, Button, EmptyState, Modal, StatCard } from '@/components/ui/base'
import { ClinicalAlerts, OrderStatusPill } from '@/components/domain/badges'
import { PageHeader } from '@/components/domain/misc'
import { APPT_TRANSITIONS, type ApptStatus } from '@/domain/machines'
import { can } from '@/domain/roles'
import { apptLabWarning, isLabAppt } from '@/domain/sync'
import type { Appointment } from '@/domain/types'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { APPT_KIND_LABEL, POLTRONE } from '@/mocks/base'
import { fmtTime, sameDay } from '@/lib/dates'
import { pName, staffName } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { CheckInModal } from './_agenda/CheckIn'

/* ───────── Stato locale "cassa oggi" (localStorage), id appuntamento → 'pagamento' | 'uscito' ───────── */
const KEY = 'dentec-cassa-oggi'
type Cassa = Record<string, 'pagamento' | 'uscito'>
const subs = new Set<() => void>()
let cache: Cassa | null = null
const readCassa = (): Cassa => { if (cache) return cache; try { cache = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cassa } catch { cache = {} } return cache }
const setCassa = (id: string, v: 'pagamento' | 'uscito') => { cache = { ...readCassa(), [id]: v }; try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* quota */ } subs.forEach((f) => f()) }
function useCassa() { return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, readCassa) }
function useNow(ms: number) { const [n, setN] = useState(new Date()); useEffect(() => { const t = setInterval(() => setN(new Date()), ms); return () => clearInterval(t) }, [ms]); return n }

type ColKey = 'arrivo' | 'sala' | 'poltrona' | 'pagamento' | 'uscito'
const COLS: { key: ColKey; label: string; icon: typeof Clock; hint: string }[] = [
  { key: 'arrivo', label: 'In arrivo', icon: LogIn, hint: 'Confermati / prenotati di oggi' },
  { key: 'sala', label: 'In sala d’attesa', icon: Armchair, hint: 'Arrivati, in attesa' },
  { key: 'poltrona', label: 'In poltrona', icon: Stethoscope, hint: 'Seduta in corso' },
  { key: 'pagamento', label: 'Al pagamento', icon: Wallet, hint: 'Seduta terminata' },
  { key: 'uscito', label: 'Uscito', icon: DoorOpen, hint: 'Completati' },
]
const BTN = '!h-11 !text-sm'

export function SalaAttesa() {
  const appts = useStore((s) => s.appointments); const patients = useStore((s) => s.patients); const orders = useStore((s) => s.orders)
  const payments = useStore((s) => s.payments); const role = useStore((s) => s.role)
  const cassa = useCassa(); const now = useNow(15000)
  const nav = useNavigate(); const openDrawer = useUI((s) => s.openDrawer)
  const [checkIn, setCheckIn] = useState<string | null>(null); const [seat, setSeat] = useState<string | null>(null)
  const pMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients])

  const allowed = (st: ApptStatus, to: ApptStatus) => APPT_TRANSITIONS[st].some((t) => t.to === to && t.roles.includes(role))
  const today = useMemo(() => appts.filter((a) => sameDay(a.inizio, now)).sort((a, b) => a.inizio.localeCompare(b.inizio)), [appts, now])
  const paidToday = useMemo(() => new Set(payments.filter((p) => sameDay(p.data, now)).map((p) => p.pazienteId)), [payments, now])

  const colOf = (a: Appointment): ColKey | null => {
    if (['prenotato', 'confermato'].includes(a.stato)) return 'arrivo'
    if (['arrivato', 'sala_attesa'].includes(a.stato)) return 'sala'
    if (a.stato === 'in_poltrona') return 'poltrona'
    if (a.stato === 'completato') return cassa[a.id] ?? (paidToday.has(a.pazienteId) ? 'uscito' : 'pagamento')
    return null
  }
  const board = useMemo(() => {
    const m: Record<ColKey, Appointment[]> = { arrivo: [], sala: [], poltrona: [], pagamento: [], uscito: [] }
    today.forEach((a) => { const c = colOf(a); if (c) m[c].push(a) })
    m.sala.sort((a, b) => (a.attesaDal ?? a.inizio).localeCompare(b.attesaDal ?? b.inizio))
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, cassa, paidToday])
  const waits = board.sala.map((a) => waitMin(a, now)); const maxWait = waits.length ? Math.max(...waits) : 0
  const occupied = new Set(board.poltrona.map((a) => a.poltrona))

  const status = (a: Appointment, to: ApptStatus, msg: string) => { useStore.getState().setApptStatus(a.id, to); toast(`${pName(pMap.get(a.pazienteId))}: ${msg}`, 'green') }
  const seatIn = (a: Appointment, chair: string) => {
    const st = useStore.getState()
    if (chair !== a.poltrona) st.moveAppt(a.id, { poltrona: chair })
    st.setApptStatus(a.id, 'in_poltrona'); toast(`${pName(pMap.get(a.pazienteId))} accomodato in ${chair}`, 'green'); setSeat(null)
  }
  const seatAppt = appts.find((a) => a.id === seat)

  const Card = (a: Appointment, col: ColKey) => {
    const p = pMap.get(a.pazienteId); const o = a.labOrderId ? orders.find((x) => x.id === a.labOrderId) : undefined
    const w = col === 'sala' ? waitMin(a, now) : 0
    const warn = isLabAppt(a) ? apptLabWarning(a, o) : null
    const late = col === 'arrivo' && +parseISO(a.inizio) < +now - 10 * 60000 ? differenceInMinutes(now, parseISO(a.inizio)) : 0
    return (
      <li key={a.id} className={cn('rounded-lg border bg-surface p-3 shadow-card', col === 'sala' && w > 30 ? 'border-red-400' : col === 'sala' && w > 15 ? 'border-amber-400' : 'border-line')}>
        <div className="flex items-start justify-between gap-2">
          <button className="min-w-0 text-left" onClick={() => openDrawer({ kind: 'appuntamento', id: a.id })}><div className="truncate text-sm font-semibold hover:text-accent hover:underline">{pName(p)}</div><div className="text-xs text-sub">{fmtTime(a.inizio)} · {APPT_KIND_LABEL[a.tipo]}</div></button>
          {col === 'sala' && <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums', w > 30 ? 'bg-red-600 text-white' : w > 15 ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400 dark:bg-amber-950 dark:text-amber-200' : 'bg-muted text-ink')} aria-label={`In attesa da ${w} minuti`}><Clock className="h-3 w-3" aria-hidden />{w}′</span>}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-sub">
          <span>{staffName(a.medicoId)}</span><span aria-hidden>·</span><span>{a.poltrona}</span>
          {late > 0 && <Badge tone="red">In ritardo {late}′</Badge>}
        </div>
        {p && p.alerts.length > 0 && <div className="mt-1.5"><ClinicalAlerts alerts={p.alerts} /></div>}
        {o && <div className="mt-1.5 flex items-center gap-1.5 text-xs"><FlaskConical className={cn('h-3.5 w-3.5', warn?.level === 'red' ? 'text-red-600' : warn?.level === 'amber' ? 'text-amber-600' : 'text-sub')} aria-hidden /><OrderStatusPill s={o.stato} /></div>}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {col === 'arrivo' && allowed(a.stato === 'prenotato' ? 'confermato' : a.stato, 'arrivato') && <Button variant="accent" className={BTN} icon={<UserCheck className="h-4 w-4" />} onClick={() => setCheckIn(a.id)}>Check-in</Button>}
          {col === 'sala' && a.stato === 'arrivato' && allowed('arrivato', 'sala_attesa') && <Button className={BTN} onClick={() => status(a, 'sala_attesa', 'in sala d’attesa')}>In sala d’attesa</Button>}
          {col === 'sala' && allowed('sala_attesa', 'in_poltrona') && <Button variant="accent" className={BTN} icon={<Armchair className="h-4 w-4" />} onClick={() => setSeat(a.id)}>Accomoda in poltrona</Button>}
          {col === 'poltrona' && can(role, 'seduta') && <Button variant="accent" className={BTN} icon={<Play className="h-4 w-4" />} onClick={() => nav(`/clinica/seduta/${a.id}`)}>Avvia seduta</Button>}
          {col === 'poltrona' && allowed('in_poltrona', 'completato') && <Button className={BTN} onClick={() => { useStore.getState().setApptStatus(a.id, 'completato'); setCassa(a.id, 'pagamento'); toast(`${pName(p)}: seduta terminata, al pagamento`, 'green') }}>Termina → Al pagamento</Button>}
          {col === 'pagamento' && can(role, 'cassa') && <Button variant="accent" className={BTN} icon={<Banknote className="h-4 w-4" />} onClick={() => nav(`/clinica/cassa?incasso=1&paziente=${a.pazienteId}`)}>Incassa</Button>}
          {col === 'pagamento' && <Button className={BTN} icon={<DoorOpen className="h-4 w-4" />} onClick={() => { setCassa(a.id, 'uscito'); toast(`${pName(p)} uscito`, 'green') }}>Uscito</Button>}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader title="Sala d’attesa e accettazione" sub="Flusso del paziente di oggi, dall’arrivo all’uscita"
        actions={<div className="rounded-lg border border-line bg-surface px-4 py-2 text-right shadow-card"><div className="text-2xl font-semibold tabular-nums leading-none" aria-label="Ora attuale">{fmtTime(now)}</div><div className="mt-0.5 text-xs capitalize text-sub">{now.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</div></div>} />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="In arrivo" value={board.arrivo.length} sub="ancora da accogliere" icon={<LogIn className="h-4 w-4" />} />
        <StatCard label="In sala d’attesa" value={board.sala.length} sub={board.sala.length ? `attesa max ${maxWait} min` : 'nessuno in attesa'} tone={maxWait > 30 ? 'red' : maxWait > 15 ? 'amber' : undefined} icon={<Armchair className="h-4 w-4" />} />
        <StatCard label="In poltrona" value={board.poltrona.length} sub={`${POLTRONE.length - occupied.size} poltrone libere`} icon={<Stethoscope className="h-4 w-4" />} />
        <StatCard label="Al pagamento" value={board.pagamento.length} sub="da incassare" tone={board.pagamento.length ? 'amber' : undefined} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Usciti" value={board.uscito.length} sub="sedute concluse" tone="green" icon={<DoorOpen className="h-4 w-4" />} />
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[1060px] grid-cols-5 gap-3">
          {COLS.map((c) => (
            <section key={c.key} aria-label={c.label} className="flex flex-col rounded-lg border border-line bg-muted/40">
              <header className="flex items-center justify-between px-3 py-2.5"><div className="flex items-center gap-2 text-sm font-semibold"><c.icon className="h-4 w-4 text-sub" aria-hidden />{c.label}</div><span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold tabular-nums">{board[c.key].length}</span></header>
              <ul className="flex min-h-[200px] flex-1 flex-col gap-2 px-2 pb-2">
                {board[c.key].length === 0 ? <li className="flex flex-1 items-center justify-center"><EmptyState title="Nessuno" text={c.hint} /></li> : board[c.key].map((a) => Card(a, c.key))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-sub">Il tempo di attesa si aggiorna automaticamente: ambra oltre 15 minuti, rosso oltre 30. Le colonne “Al pagamento” e “Uscito” derivano dalle sedute completate di oggi.</p>

      <CheckInModal apptId={checkIn} onClose={() => setCheckIn(null)} />
      <Modal open={!!seatAppt} onClose={() => setSeat(null)} title={`Accomoda ${pName(pMap.get(seatAppt?.pazienteId ?? ''))}`}>
        <p className="mb-3 text-sm text-sub">Scegli la poltrona. Quella prevista è <b>{seatAppt?.poltrona}</b>.</p>
        <div className="grid grid-cols-2 gap-3">
          {POLTRONE.map((c) => { const busy = occupied.has(c); return (
            <button key={c} onClick={() => seatAppt && seatIn(seatAppt, c)} className={cn('flex min-h-[64px] flex-col items-start justify-center rounded-lg border-2 px-4 py-2 text-left transition hover:border-accent', c === seatAppt?.poltrona ? 'border-accent bg-accent-soft' : 'border-line', busy && 'opacity-80')}>
              <span className="text-sm font-semibold">{c}</span><span className={cn('text-xs', busy ? 'font-medium text-amber-700 dark:text-amber-300' : 'text-sub')}>{busy ? 'Occupata: verifica prima' : 'Libera'}</span>
            </button>) })}
        </div>
      </Modal>
    </div>
  )
}
function waitMin(a: Appointment, now: Date) {
  const from = parseISO(a.attesaDal ?? a.inizio)
  return +from > +now ? 0 : differenceInMinutes(now, from)
}
