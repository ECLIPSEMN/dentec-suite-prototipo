import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DndContext, PointerSensor, useDraggable, useSensor, useSensors, type DragEndEvent, type Modifier } from '@dnd-kit/core'
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, isToday, parse, parseISO, startOfDay, startOfMonth, startOfWeek } from 'date-fns'
import { it } from 'date-fns/locale'
import { AlertTriangle, CalendarOff, CalendarSearch, ChevronLeft, ChevronRight, ListChecks, Plus, Printer } from 'lucide-react'
import { Badge, Button, Card, Checkbox, ConfirmDialog, DatePicker, EmptyState, IconButton, Select } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { ClinicalAlerts, OrderStatusPill } from '@/components/domain/badges'
import { APPT_STATES } from '@/domain/machines'
import { can } from '@/domain/roles'
import { apptLabWarning, isLabAppt, type LabWarning } from '@/domain/sync'
import type { Absence, Appointment, LabOrder, Patient, WaitlistEntry } from '@/domain/types'
import { TONE } from '@/domain/status'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { APPT_KIND_LABEL, POLTRONE } from '@/mocks/base'
import { fmtDate, fmtTime, WEEK } from '@/lib/dates'
import { pName, staffName } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { ApptModal, type Prefill } from './_agenda/ApptModal'
import { ApptPanel } from './_agenda/ApptPanel'
import { CheckInModal } from './_agenda/CheckIn'
import { AbsenceModal, FindSlotModal, PrintDayModal, ReasonModal, WaitlistAddModal, WaitlistPanel, WarnListModal } from './_agenda/Extras'
import {
  AGENDA_STAFF, ALL_CHAIRS, CHAIR_OWNER, DAY_END, DAY_START, GRID_H, INACTIVE, OWNER_CHAIR, ReminderBadge, SLOT_H, SLOT_MIN, SLOTS, STATE_ICON,
  atMinutes, checkAppt, isActiveAppt, layoutLanes, minToY, minutesOf, yToMin,
} from './_agenda/util'

type View = 'giorno' | 'settimana' | 'mese'
interface ColDef { key: string; label: string; sub?: string; kind: 'poltrona' | 'operatore' | 'giorno'; day: Date }
const dayKey = (d: Date | string) => format(typeof d === 'string' ? parseISO(d) : d, 'yyyy-MM-dd')
const LOCKED = ['completato', 'in_poltrona', 'sala_attesa', 'arrivato', ...INACTIVE]
const snapY: Modifier = ({ transform }) => ({ ...transform, y: Math.round(transform.y / SLOT_H) * SLOT_H })

/* ───────── Blocco appuntamento (trascinabile + ridimensionabile) ───────── */
function ApptBlock({ a, p, o, warn, durata, lane, lanes, edit, hl, onOpen, onResizeStart }: {
  a: Appointment; p?: Patient; o?: LabOrder; warn: LabWarning | null; durata: number; lane: number; lanes: number; edit: boolean; hl: boolean
  onOpen: (id: string) => void; onResizeStart: (e: React.PointerEvent, a: Appointment) => void
}) {
  const locked = LOCKED.includes(a.stato)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: a.id, disabled: !edit || locked })
  const st = APPT_STATES[a.stato]; const Icon = STATE_ICON[a.stato]
  const top = minToY(minutesOf(a.inizio)); const h = Math.max((durata / SLOT_MIN) * SLOT_H, SLOT_H * 0.75)
  const lab = isLabAppt(a); const wl = warn && warn.level !== 'ok' ? warn.level : null
  const tight = h < 72
  return (
    <div ref={setNodeRef} {...attributes} {...(edit && !locked ? listeners : {})}
      onClick={(e) => { e.stopPropagation(); onOpen(a.id) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(a.id) } }}
      aria-label={`${fmtTime(a.inizio)} ${pName(p)} ${APPT_KIND_LABEL[a.tipo]} ${st.label}${wl ? ' — lavoro non pronto' : ''}`}
      style={{ top: top + 1, height: h - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined, zIndex: isDragging ? 40 : hl ? 25 : 10 }}
      className={cn('absolute overflow-hidden rounded-md px-1.5 py-0.5 text-left text-[11px] leading-tight shadow-sm ring-1 ring-inset transition-shadow', TONE[st.tone].pill,
        edit && !locked ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-pointer', isDragging && 'shadow-pop opacity-90',
        wl === 'red' && '!ring-2 !ring-red-500', wl === 'amber' && '!ring-2 !ring-amber-500', hl && 'outline outline-2 outline-offset-1 outline-accent animate-pulse', !isActiveAppt(a) && 'opacity-50')}>
      <div className="flex items-center gap-1">
        <span className="font-semibold tabular-nums">{fmtTime(a.inizio)}</span>
        <span className={cn('min-w-0 flex-1 truncate font-semibold', !isActiveAppt(a) && 'line-through')}>{pName(p)}</span>
        {wl && <AlertTriangle className={cn('h-3.5 w-3.5 shrink-0', wl === 'red' ? 'text-red-600' : 'text-amber-600')} aria-label="Avviso lavoro non pronto" />}
        <ReminderBadge r={a.reminder} className="shrink-0" />
        <Icon className="h-3.5 w-3.5 shrink-0" aria-label={st.label} />
      </div>
      {lab && o && tight ? (
        <div className="mt-0.5 flex items-center gap-1 overflow-hidden"><OrderStatusPill s={o.stato} /><span className="shrink-0 text-[10px]">{fmtDate(o.stimata).slice(0, 5)}</span></div>
      ) : (
        <>
          {h >= 44 && <div className="flex items-center gap-1 truncate"><span className="truncate opacity-80">{APPT_KIND_LABEL[a.tipo]}</span>{p && p.alerts.length > 0 && <ClinicalAlerts alerts={p.alerts} compact className="shrink-0" />}</div>}
          {lab && h >= 72 && (o ? <div className="mt-0.5 flex items-center gap-1 overflow-hidden"><OrderStatusPill s={o.stato} /><span className="shrink-0 text-[10px]">pronto {fmtDate(o.stimata).slice(0, 5)}</span></div> : <div className="mt-0.5 font-semibold text-red-700 dark:text-red-300">Nessun lavoro collegato</div>)}
        </>
      )}
      {edit && !locked && <div role="presentation" onPointerDown={(e) => { e.stopPropagation(); onResizeStart(e, a) }} className="group absolute inset-x-0 bottom-0 z-10 flex h-2.5 cursor-ns-resize items-end justify-center" title="Trascina per cambiare la durata"><span className="mb-0.5 h-0.5 w-6 rounded bg-current opacity-30 group-hover:opacity-70" /></div>}
    </div>
  )
}

/* ───────── Colonna della griglia ───────── */
function GridColumn({ col, appts, absBlocks, nowMin, hover, setHover, edit, onCreate, onDelAbs, children }: {
  col: ColDef; appts: Appointment[]; absBlocks: { id: string; s: number; e: number; label: string }[]; nowMin: number | null
  hover: { col: string; min: number } | null; setHover: (h: { col: string; min: number } | null) => void; edit: boolean
  onCreate: (col: ColDef, min: number) => void; onDelAbs: (id: string) => void; children: React.ReactNode
}) {
  void appts
  const minAt = (e: React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); return Math.min(DAY_END - SLOT_MIN, DAY_START + Math.floor((e.clientY - r.top) / SLOT_H) * SLOT_MIN) }
  return (
    <div data-agenda-col={col.key} data-col-kind={col.kind} data-col-day={dayKey(col.day)} style={{ height: GRID_H }}
      className={cn('relative min-w-[150px] flex-1 border-l border-line', edit && 'cursor-cell')}
      onClick={(e) => { if (edit) onCreate(col, minAt(e)) }}
      onMouseMove={(e) => { if (!edit) return; const m = minAt(e); if (!hover || hover.col !== col.key || hover.min !== m) setHover({ col: col.key, min: m }) }}
      onMouseLeave={() => setHover(null)}>
      {Array.from({ length: SLOTS }).map((_, i) => <div key={i} className={cn('absolute inset-x-0 border-t', i % 4 === 0 ? 'border-line' : 'border-line/40 border-dashed')} style={{ top: i * SLOT_H }} />)}
      {absBlocks.map((b) => (
        <button key={b.id} onClick={(e) => { e.stopPropagation(); if (edit) onDelAbs(b.id) }} title={edit ? 'Clic per rimuovere' : b.label}
          className="absolute inset-x-0 z-[5] flex items-start overflow-hidden bg-slate-300/60 px-1.5 py-1 text-left text-[11px] font-medium text-slate-700 dark:bg-slate-700/60 dark:text-slate-200"
          style={{ top: minToY(Math.max(b.s, DAY_START)), height: minToY(Math.min(b.e, DAY_END)) - minToY(Math.max(b.s, DAY_START)), backgroundImage: 'repeating-linear-gradient(135deg, rgba(100,116,139,.25) 0 6px, transparent 6px 12px)' }}>
          <CalendarOff className="mr-1 mt-0.5 h-3 w-3 shrink-0" aria-hidden /><span className="truncate">{b.label}</span>
        </button>
      ))}
      {nowMin !== null && nowMin >= DAY_START && nowMin <= DAY_END && <div className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-red-500" style={{ top: minToY(nowMin) }}><span className="absolute -left-1 -top-1.5 h-2.5 w-2.5 rounded-full bg-red-500" /></div>}
      {edit && hover && hover.col === col.key && <div className="pointer-events-none absolute inset-x-1 z-[6] rounded border border-dashed border-accent bg-accent-soft/60 px-1 text-[10px] font-medium text-accent-ink" style={{ top: minToY(hover.min), height: SLOT_H * 2 - 2 }}>+ {String(Math.floor(hover.min / 60)).padStart(2, '0')}:{String(hover.min % 60).padStart(2, '0')}</div>}
      {children}
    </div>
  )
}

export function Agenda() {
  const [sp, setSp] = useSearchParams()
  const appts = useStore((s) => s.appointments); const absences = useStore((s) => s.absences); const patients = useStore((s) => s.patients)
  const orders = useStore((s) => s.orders); const waitlist = useStore((s) => s.waitlist); const role = useStore((s) => s.role)
  const edit = can(role, 'agenda.edit')

  /* data da URL */
  const dataParam = sp.get('data')
  const date = useMemo(() => (dataParam && /^\d{4}-\d{2}-\d{2}$/.test(dataParam) ? parse(dataParam, 'yyyy-MM-dd', new Date()) : startOfDay(new Date())), [dataParam])
  const setDate = (d: Date) => setSp((prev) => { const n = new URLSearchParams(prev); n.set('data', format(d, 'yyyy-MM-dd')); return n }, { replace: true })

  const [view, setView] = useState<View>('giorno'); const [colMode, setColMode] = useState<'poltrona' | 'operatore'>('poltrona')
  const [fMed, setFMed] = useState(''); const [fChair, setFChair] = useState(''); const [fTipo, setFTipo] = useState('')
  const [onlyWarn, setOnlyWarn] = useState(false); const [showInactive, setShowInactive] = useState(false)
  const [selected, setSelected] = useState<string | null>(null); const [hl, setHl] = useState<string | null>(null)
  const [newOpen, setNewOpen] = useState(false); const [prefill, setPrefill] = useState<Prefill | undefined>()
  const [moveId, setMoveId] = useState<string | null>(null); const [moveSug, setMoveSug] = useState<Prefill | undefined>()
  const [findOpen, setFindOpen] = useState(false); const [findInit, setFindInit] = useState<{ medicoId?: string; durata?: number; pazienteId?: string; tipo?: Appointment['tipo']; waitlistId?: string }>()
  const [absOpen, setAbsOpen] = useState(false); const [printOpen, setPrintOpen] = useState(false); const [warnOpen, setWarnOpen] = useState(false)
  const [wlOpen, setWlOpen] = useState(false); const [wlAdd, setWlAdd] = useState(false)
  const [checkIn, setCheckIn] = useState<string | null>(null); const [reason, setReason] = useState<{ id: string; to: Appointment['stato'] } | null>(null)
  const [pending, setPending] = useState<{ id: string; patch: Parameters<ReturnType<typeof useStore.getState>['moveAppt']>[1] } | null>(null)
  const [delAbs, setDelAbs] = useState<string | null>(null)
  const [hover, setHover] = useState<{ col: string; min: number } | null>(null)
  const [resize, setResize] = useState<{ id: string; dur: number } | null>(null)
  const [freed, setFreed] = useState<{ inizio: string; durata: number; medicoId: string; poltrona: string } | null>(null)
  const [now, setNow] = useState(new Date())
  const scroller = useRef<HTMLDivElement>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t) }, [])

  /* Query string: ?nuovo=1&paziente=&slot= · ?appt= */
  useEffect(() => {
    const n = sp.get('nuovo'); const ap = sp.get('appt')
    if (!n && !ap) return
    const next = new URLSearchParams(sp)
    if (n) {
      const slot = sp.get('slot') ?? undefined
      setPrefill({ pazienteId: sp.get('paziente') ?? undefined, inizio: slot && !isNaN(+parseISO(slot)) ? slot : undefined })
      if (slot && !isNaN(+parseISO(slot))) next.set('data', dayKey(slot))
      setNewOpen(true); next.delete('nuovo'); next.delete('paziente'); next.delete('slot')
    }
    if (ap) {
      const a = appts.find((x) => x.id === ap)
      if (a) { next.set('data', dayKey(a.inizio)); setSelected(a.id); setHl(a.id); setView((v) => (v === 'mese' ? 'giorno' : v)); setFMed(''); setFChair(''); setFTipo(''); setOnlyWarn(false) }
      next.delete('appt')
    }
    setSp(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp])
  useEffect(() => { if (!hl) return; const t = setTimeout(() => setHl(null), 5000); return () => clearTimeout(t) }, [hl])

  /* Slot liberato da annullamento → suggerimento dalla lista d'attesa */
  const prev = useRef(new Map(appts.map((a) => [a.id, a.stato])))
  useEffect(() => {
    appts.forEach((a) => { const p = prev.current.get(a.id); if (p && !INACTIVE.includes(p) && p !== 'completato' && INACTIVE.includes(a.stato) && parseISO(a.inizio) > new Date()) setFreed({ inizio: a.inizio, durata: a.durata, medicoId: a.medicoId, poltrona: a.poltrona }) })
    prev.current = new Map(appts.map((a) => [a.id, a.stato]))
  }, [appts])
  const sugg: WaitlistEntry | undefined = freed ? [...waitlist].filter((w) => w.medicoId === freed.medicoId && w.durata <= freed.durata).sort((a, b) => a.dal.localeCompare(b.dal))[0] : undefined

  /* Dati derivati */
  const pMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients])
  const oMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders])
  const warnMap = useMemo(() => { const m = new Map<string, LabWarning>(); appts.forEach((a) => { if (isLabAppt(a) && isActiveAppt(a)) m.set(a.id, apptLabWarning(a, a.labOrderId ? oMap.get(a.labOrderId) : undefined)) }); return m }, [appts, oMap])
  const warnCount = useMemo(() => appts.filter((a) => parseISO(a.inizio) >= startOfDay(new Date()) && a.labOrderId && (warnMap.get(a.id)?.level ?? 'ok') !== 'ok').length, [appts, warnMap])
  const visible = useMemo(() => appts.filter((a) => (showInactive || isActiveAppt(a)) && (!fMed || a.medicoId === fMed) && (!fChair || a.poltrona === fChair) && (!fTipo || a.tipo === fTipo) && (!onlyWarn || (warnMap.get(a.id)?.level ?? 'ok') !== 'ok')), [appts, showInactive, fMed, fChair, fTipo, onlyWarn, warnMap])
  const byDay = useMemo(() => { const m = new Map<string, Appointment[]>(); visible.forEach((a) => { const k = dayKey(a.inizio); m.set(k, [...(m.get(k) ?? []), a]) }); return m }, [visible])

  const weekDays = useMemo(() => { const s = startOfWeek(date, WEEK); return Array.from({ length: 6 }, (_, i) => addDays(s, i)) }, [date])
  const cols: ColDef[] = useMemo(() => {
    if (view === 'settimana') return weekDays.map((d) => ({ key: dayKey(d), label: format(d, 'EEE d MMM', { locale: it }), kind: 'giorno' as const, day: d }))
    if (colMode === 'poltrona') return ALL_CHAIRS.filter((c) => !fChair || c === fChair).map((c) => ({ key: c, label: c, sub: staffName(CHAIR_OWNER[c]), kind: 'poltrona' as const, day: date }))
    return AGENDA_STAFF.filter((s) => !fMed || s.id === fMed).map((s) => ({ key: s.id, label: s.nome, sub: s.sub, kind: 'operatore' as const, day: date }))
  }, [view, colMode, weekDays, date, fChair, fMed])

  const colAppts = (c: ColDef) => (byDay.get(dayKey(c.day)) ?? []).filter((a) => (c.kind === 'poltrona' ? a.poltrona === c.key : c.kind === 'operatore' ? a.medicoId === c.key : true))
  const absFor = (c: ColDef) => {
    const opId = c.kind === 'operatore' ? c.key : c.kind === 'poltrona' ? CHAIR_OWNER[c.key] : fMed || null
    const d0 = atMinutes(c.day, 0); const d1 = atMinutes(c.day, 24 * 60)
    return absences.filter((ab: Absence) => (ab.operatoreId === 'all' || ab.operatoreId === opId) && parseISO(ab.inizio) < d1 && parseISO(ab.fine) > d0).map((ab) => {
      const s = Math.max(0, (+parseISO(ab.inizio) - +d0) / 60000); const e = Math.min(24 * 60, (+parseISO(ab.fine) - +d0) / 60000)
      return { id: ab.id, s, e, label: `${ab.tipo === 'ferie' ? 'Ferie' : ab.tipo === 'chiusura' ? 'Chiusura' : 'Pausa'}${ab.operatoreId !== 'all' && c.kind === 'giorno' ? ` · ${staffName(ab.operatoreId).split(' ').slice(-1)[0]}` : ''}: ${ab.nota}` }
    })
  }

  /* scroll iniziale */
  useEffect(() => { if (scroller.current && view !== 'mese') { const nm = now.getHours() * 60; scroller.current.scrollTop = minToY(Math.max(DAY_START, (isToday(date) ? nm : 9 * 60) - 60)) } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, dataParam])

  /* azioni */
  const nav = (dir: -1 | 1) => setDate(view === 'mese' ? addMonths(date, dir) : addDays(date, dir * (view === 'settimana' ? 7 : 1)))
  const openNew = (p?: Prefill) => { setPrefill(p); setNewOpen(true) }
  const create = (c: ColDef, min: number) => {
    const day = c.kind === 'giorno' ? c.day : date
    openNew({ inizio: atMinutes(day, min).toISOString(), poltrona: c.kind === 'poltrona' ? c.key : c.kind === 'operatore' ? OWNER_CHAIR[c.key] : fChair || undefined, medicoId: c.kind === 'operatore' ? c.key : c.kind === 'poltrona' ? CHAIR_OWNER[c.key] : fMed || undefined })
  }
  const jump = (a: Appointment) => { setDate(parseISO(a.inizio)); setView((v) => (v === 'mese' ? 'giorno' : v)); setSelected(a.id); setHl(a.id) }
  const applyMove = (id: string, patch: NonNullable<typeof pending>['patch']) => {
    useStore.getState().moveAppt(id, patch)
    const a = appts.find((x) => x.id === id)
    toast(`Appuntamento di ${pName(pMap.get(a?.pazienteId ?? ''))} spostato${patch.inizio ? ` al ${fmtDate(patch.inizio)} ${fmtTime(patch.inizio)}` : ''}`, 'green')
  }
  const tryMove = (a: Appointment, patch: NonNullable<typeof pending>['patch']) => {
    const cand = { id: a.id, pazienteId: a.pazienteId, medicoId: patch.medicoId ?? a.medicoId, poltrona: patch.poltrona ?? a.poltrona, inizio: patch.inizio ?? a.inizio, durata: patch.durata ?? a.durata }
    const { errors, warnings } = checkAppt(appts, absences, cand)
    if (errors.length) { toast(`Spostamento annullato: ${errors[0]}`, 'red'); return }
    if (a.labOrderId && isLabAppt(a) && patch.inizio) { setPending({ id: a.id, patch }); return }
    applyMove(a.id, patch)
    if (warnings.length) toast(warnings[0], 'amber')
  }
  const onDragEnd = (e: DragEndEvent) => {
    const a = appts.find((x) => x.id === e.active.id); const tr = e.active.rect.current.translated
    if (!a || !tr || (e.delta.x === 0 && e.delta.y === 0)) return
    const ev = e.activatorEvent as PointerEvent; const px = ev.clientX + e.delta.x
    const col = Array.from(document.querySelectorAll<HTMLElement>('[data-agenda-col]')).find((c) => { const r = c.getBoundingClientRect(); return px >= r.left && px <= r.right })
    if (!col) return
    const r = col.getBoundingClientRect()
    const min = Math.max(DAY_START, Math.min(DAY_END - a.durata, yToMin(tr.top - r.top)))
    const kind = col.dataset.colKind; const key = col.dataset.agendaCol!
    const day = kind === 'giorno' ? parse(col.dataset.colDay!, 'yyyy-MM-dd', new Date()) : parseISO(a.inizio)
    const inizio = atMinutes(day, min).toISOString()
    const patch: NonNullable<typeof pending>['patch'] = {}
    if (inizio !== a.inizio) patch.inizio = inizio
    if (kind === 'poltrona' && key !== a.poltrona) patch.poltrona = key
    if (kind === 'operatore' && key !== a.medicoId) { patch.medicoId = key; if (OWNER_CHAIR[key]) patch.poltrona = OWNER_CHAIR[key] }
    if (Object.keys(patch).length) tryMove(a, patch)
  }
  const onResizeStart = (e: React.PointerEvent, a: Appointment) => {
    const y0 = e.clientY; let last = a.durata
    const mv = (ev: PointerEvent) => { last = Math.max(SLOT_MIN, Math.min(240, a.durata + Math.round((ev.clientY - y0) / SLOT_H) * SLOT_MIN)); setResize({ id: a.id, dur: last }) }
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); setResize(null)
      if (last === a.durata) return
      const { errors } = checkAppt(appts, absences, { id: a.id, pazienteId: a.pazienteId, medicoId: a.medicoId, poltrona: a.poltrona, inizio: a.inizio, durata: last })
      if (errors.length) { toast(`Durata non modificata: ${errors[0]}`, 'red'); return }
      useStore.getState().moveAppt(a.id, { durata: last }); toast(`Durata portata a ${last} minuti`, 'green')
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  const panelMove = (id: string, suggested?: string) => {
    const a = appts.find((x) => x.id === id); setSelected(null)
    setMoveSug(suggested && a ? { inizio: atMinutes(parseISO(suggested), minutesOf(a.inizio)).toISOString() } : undefined); setMoveId(id)
  }

  const pendingAppt = pending ? appts.find((a) => a.id === pending.id) : undefined
  const pendingOrder = pendingAppt?.labOrderId ? oMap.get(pendingAppt.labOrderId) : undefined
  const title = view === 'mese' ? format(date, 'MMMM yyyy', { locale: it }) : view === 'settimana' ? `${format(weekDays[0], 'd MMM', { locale: it })} – ${format(weekDays[5], 'd MMM yyyy', { locale: it })}` : format(date, 'EEEE d MMMM yyyy', { locale: it })
  const monthDays = useMemo(() => { const s = startOfWeek(startOfMonth(date), WEEK), e = endOfWeek(endOfMonth(date), WEEK); const out: Date[] = []; for (let d = s; d <= e; d = addDays(d, 1)) out.push(d); return out }, [date])

  return (
    <div>
      <PageHeader title="Agenda" sub={<span className="capitalize">{title}</span>}
        actions={<>
          {edit && <Button icon={<CalendarSearch className="h-4 w-4" />} onClick={() => { setFindInit(undefined); setFindOpen(true) }}>Primo slot libero</Button>}
          {edit && <Button icon={<CalendarOff className="h-4 w-4" />} onClick={() => setAbsOpen(true)}>Pausa / ferie</Button>}
          <Button icon={<ListChecks className="h-4 w-4" />} onClick={() => setWlOpen((v) => !v)} aria-pressed={wlOpen}>Lista d’attesa ({waitlist.length})</Button>
          <Button icon={<Printer className="h-4 w-4" />} onClick={() => setPrintOpen(true)}>Stampa giorno</Button>
          {edit && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => openNew({ inizio: undefined })}>Nuovo appuntamento</Button>}
        </>} />

      {/* Banner slot liberato */}
      {freed && sugg && edit && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm dark:border-emerald-900 dark:bg-emerald-950/40" role="status">
          <span>Si è liberato uno slot <b>{fmtDate(freed.inizio)} {fmtTime(freed.inizio)}</b> ({freed.durata} min, {freed.poltrona}). In lista d’attesa: <b>{pName(pMap.get(sugg.pazienteId))}</b> ({APPT_KIND_LABEL[sugg.tipo]}, {sugg.durata} min).</span>
          <span className="flex gap-2"><Button size="sm" variant="accent" onClick={() => { openNew({ pazienteId: sugg.pazienteId, medicoId: freed.medicoId, poltrona: freed.poltrona, inizio: freed.inizio, tipo: sugg.tipo, durata: sugg.durata, waitlistId: sugg.id }); setFreed(null) }}>Proponi a {pMap.get(sugg.pazienteId)?.nome ?? 'paziente'}</Button><Button size="sm" onClick={() => setFreed(null)}>Ignora</Button></span>
        </div>
      )}

      {/* Barra strumenti */}
      <Card pad={false} className="mb-3">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
          <div className="flex items-center gap-1">
            <Button size="sm" onClick={() => setDate(startOfDay(new Date()))}>Oggi</Button>
            <IconButton label="Precedente" onClick={() => nav(-1)}><ChevronLeft className="h-4 w-4" /></IconButton>
            <IconButton label="Successivo" onClick={() => nav(1)}><ChevronRight className="h-4 w-4" /></IconButton>
            <DatePicker aria-label="Vai alla data" value={format(date, 'yyyy-MM-dd')} onChange={(e) => e.target.value && setDate(parse(e.target.value, 'yyyy-MM-dd', new Date()))} className="!h-8 !w-36" />
          </div>
          <div role="group" aria-label="Vista" className="flex rounded-md border border-line p-0.5">
            {(['giorno', 'settimana', 'mese'] as View[]).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={cn('rounded px-3 py-1 text-xs font-medium capitalize', view === v ? 'bg-accent text-white' : 'text-sub hover:text-ink')}>{v}</button>)}
          </div>
          {view === 'giorno' && (
            <div role="group" aria-label="Colonne" className="flex rounded-md border border-line p-0.5">
              {([['poltrona', 'Per poltrona'], ['operatore', 'Per operatore']] as const).map(([k, l]) => <button key={k} aria-pressed={colMode === k} onClick={() => setColMode(k)} className={cn('rounded px-3 py-1 text-xs font-medium', colMode === k ? 'bg-accent text-white' : 'text-sub hover:text-ink')}>{l}</button>)}
            </div>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select aria-label="Filtra per medico" value={fMed} onChange={(e) => setFMed(e.target.value)} className="!h-8 !w-44 !text-xs"><option value="">Tutti i medici</option>{AGENDA_STAFF.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select>
            <Select aria-label="Filtra per poltrona" value={fChair} onChange={(e) => setFChair(e.target.value)} className="!h-8 !w-36 !text-xs"><option value="">Tutte le poltrone</option>{POLTRONE.map((c) => <option key={c}>{c}</option>)}</Select>
            <Select aria-label="Filtra per prestazione" value={fTipo} onChange={(e) => setFTipo(e.target.value)} className="!h-8 !w-44 !text-xs"><option value="">Tutte le prestazioni</option>{Object.entries(APPT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
            <Checkbox checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} label={<span className="text-xs">Mostra annullati</span>} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label="Legenda stati">
            {Object.entries(APPT_STATES).map(([k, s]) => { const I = STATE_ICON[k as keyof typeof STATE_ICON]; return <span key={k} className={cn('inline-flex items-center gap-1 text-[11px]', TONE[s.tone].text)}><I className="h-3 w-3" aria-hidden />{s.label}</span> })}
          </div>
          {warnCount > 0 ? (
            <div className="flex items-center gap-2">
              <button onClick={() => setWarnOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-800"><AlertTriangle className="h-3.5 w-3.5" />{warnCount} appuntament{warnCount === 1 ? 'o' : 'i'} con lavoro non pronto</button>
              <Checkbox checked={onlyWarn} onChange={(e) => setOnlyWarn(e.target.checked)} label={<span className="text-xs">Solo questi</span>} />
            </div>
          ) : <Badge tone="green">Tutti i lavori collegati sono in linea</Badge>}
        </div>
      </Card>

      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {view !== 'mese' ? (
            <Card pad={false}>
              <DndContext sensors={sensors} modifiers={[snapY]} onDragEnd={onDragEnd}>
                <div ref={scroller} className="max-h-[calc(100vh-330px)] min-h-[420px] overflow-auto">
                  <div className="flex min-w-full w-max">
                    <div className="sticky left-0 z-30 w-14 shrink-0 bg-surface">
                      <div className="sticky top-0 z-30 h-12 border-b border-line bg-surface" />
                      <div className="relative" style={{ height: GRID_H }}>{Array.from({ length: SLOTS / 4 + 1 }).map((_, i) => <div key={i} className="absolute right-1.5 -translate-y-1/2 text-[11px] tabular-nums text-sub" style={{ top: i * SLOT_H * 4 }}>{String(8 + i).padStart(2, '0')}:00</div>)}</div>
                    </div>
                    <div className="flex flex-1">
                      {cols.length === 0 && <EmptyState title="Nessuna colonna da mostrare" text="Modifica i filtri per vedere l’agenda." />}
                      {cols.map((c) => {
                        const list = colAppts(c)
                        const lanes = layoutLanes(list.map((a) => ({ id: a.id, s: minutesOf(a.inizio), e: minutesOf(a.inizio) + (resize?.id === a.id ? resize.dur : a.durata) })))
                        return (
                          <div key={c.key} className="flex min-w-[150px] flex-1 flex-col">
                            <button onClick={() => { if (c.kind === 'giorno') { setDate(c.day); setView('giorno') } }} className={cn('sticky top-0 z-20 flex h-12 flex-col justify-center border-b border-l border-line bg-surface px-2 text-left', c.kind === 'giorno' && 'hover:bg-muted', c.kind === 'giorno' && isToday(c.day) && 'bg-accent-soft')}>
                              <span className="truncate text-sm font-semibold capitalize">{c.label}</span>
                              <span className="truncate text-[11px] text-sub">{c.sub ? `${c.sub} · ` : ''}{list.filter(isActiveAppt).length} appuntamenti</span>
                            </button>
                            <GridColumn col={c} appts={list} absBlocks={absFor(c)} nowMin={isToday(c.day) ? now.getHours() * 60 + now.getMinutes() : null} hover={hover} setHover={setHover} edit={edit} onCreate={create} onDelAbs={setDelAbs}>
                              {list.map((a) => <ApptBlock key={a.id} a={a} p={pMap.get(a.pazienteId)} o={a.labOrderId ? oMap.get(a.labOrderId) : undefined} warn={warnMap.get(a.id) ?? null} durata={resize?.id === a.id ? resize.dur : a.durata} lane={lanes.get(a.id)?.lane ?? 0} lanes={lanes.get(a.id)?.lanes ?? 1} edit={edit} hl={hl === a.id} onOpen={setSelected} onResizeStart={onResizeStart} />)}
                            </GridColumn>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </DndContext>
            </Card>
          ) : (
            <Card pad={false}>
              <div className="grid grid-cols-7 border-b border-line text-center text-xs font-semibold text-sub">{['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map((d) => <div key={d} className="py-2">{d}</div>)}</div>
              <div className="grid grid-cols-7">
                {monthDays.map((d) => {
                  const list = (byDay.get(dayKey(d)) ?? []).filter((a) => showInactive || isActiveAppt(a)).sort((a, b) => a.inizio.localeCompare(b.inizio))
                  const warns = list.filter((a) => (warnMap.get(a.id)?.level ?? 'ok') !== 'ok').length
                  return (
                    <div key={d.toISOString()} className={cn('min-h-[112px] border-b border-r border-line p-1.5', !isSameMonth(d, date) && 'bg-muted/50 text-sub', isToday(d) && 'bg-accent-soft')}>
                      <div className="mb-1 flex items-center justify-between">
                        <button onClick={() => { setDate(d); setView('giorno') }} className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold hover:bg-muted', isToday(d) && 'bg-accent text-white hover:bg-accent')} aria-label={`Apri ${format(d, 'd MMMM', { locale: it })}`}>{format(d, 'd')}</button>
                        <span className="flex items-center gap-1 text-[10px] text-sub">{warns > 0 && <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3 w-3" />{warns}</span>}{list.length > 0 && list.length}</span>
                      </div>
                      <ul className="space-y-0.5">
                        {list.slice(0, 3).map((a) => <li key={a.id}><button onClick={() => setSelected(a.id)} className="flex w-full items-center gap-1 truncate rounded px-1 text-left text-[11px] hover:bg-muted"><span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', TONE[APPT_STATES[a.stato].tone].dot)} /><span className="tabular-nums text-sub">{fmtTime(a.inizio)}</span><span className="truncate">{pMap.get(a.pazienteId)?.cognome}</span></button></li>)}
                        {list.length > 3 && <li><button onClick={() => { setDate(d); setView('giorno') }} className="px-1 text-[11px] font-medium text-accent hover:underline">+{list.length - 3} altri</button></li>}
                      </ul>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>
        {wlOpen && <div className="w-72 shrink-0"><WaitlistPanel onAdd={() => setWlAdd(true)} onFind={(w) => { setFindInit({ medicoId: w.medicoId, durata: w.durata, pazienteId: w.pazienteId, tipo: w.tipo, waitlistId: w.id }); setFindOpen(true) }} /></div>}
      </div>

      {/* Modali e pannelli */}
      <ApptPanel apptId={selected} onClose={() => setSelected(null)} actions={{ onMove: panelMove, onCheckIn: (id) => { setSelected(null); setCheckIn(id) }, onReason: (id, to) => { setSelected(null); setReason({ id, to }) } }} />
      <ApptModal open={newOpen} onClose={() => setNewOpen(false)} prefill={prefill} onCreated={(id) => { const a = useStore.getState().appointments.find((x) => x.id === id); if (a) { setDate(parseISO(a.inizio)); setHl(id) } }} />
      <ApptModal open={!!moveId} onClose={() => setMoveId(null)} moveId={moveId ?? undefined} prefill={moveSug} onMoved={() => setMoveSug(undefined)} />
      <FindSlotModal open={findOpen} onClose={() => setFindOpen(false)} init={findInit} onPick={(p) => openNew(p)} />
      <AbsenceModal open={absOpen} onClose={() => setAbsOpen(false)} defaultDay={date} />
      <WaitlistAddModal open={wlAdd} onClose={() => setWlAdd(false)} />
      <WarnListModal open={warnOpen} onClose={() => setWarnOpen(false)} onJump={jump} />
      <PrintDayModal open={printOpen} onClose={() => setPrintOpen(false)} day={date} />
      <CheckInModal apptId={checkIn} onClose={() => setCheckIn(null)} />
      <ReasonModal target={reason} onClose={() => setReason(null)} />
      <ConfirmDialog open={!!pending} onClose={() => setPending(null)} onConfirm={() => pending && applyMove(pending.id, pending.patch)} title="Spostare un appuntamento collegato a un lavoro?" confirmLabel="Sposta e notifica il laboratorio"
        text={<>Il lavoro <b>{pendingOrder?.codice}</b> scadrà il <b>{pending?.patch.inizio ? fmtDate(pending.patch.inizio) : ''}</b> e il laboratorio sarà notificato.</>} />
      <ConfirmDialog open={!!delAbs} onClose={() => setDelAbs(null)} danger confirmLabel="Rimuovi" title="Rimuovere il blocco?" text="Lo slot tornerà prenotabile."
        onConfirm={() => { useStore.setState((s) => ({ absences: s.absences.filter((x) => x.id !== delAbs) })); toast('Blocco rimosso dall’agenda', 'blue') }} />
    </div>
  )
}
