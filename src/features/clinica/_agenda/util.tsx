import { addDays, differenceInMinutes, parseISO, startOfDay, getDay } from 'date-fns'
import { CalendarCheck, CalendarClock, CheckCircle2, LogIn, Armchair, Stethoscope, UserX, XCircle, RefreshCw, MessageSquare, MessageCircle, Mail, type LucideIcon } from 'lucide-react'
import { type ApptStatus } from '@/domain/machines'
import type { Absence, Appointment, ReminderStatus } from '@/domain/types'
import { apptConflicts, overlaps } from '@/domain/sync'
import { STAFF, POLTRONE, PRESTAZIONI } from '@/mocks/base'
import { cn } from '@/lib/utils'
import { Tooltip } from '@/components/ui/base'

/* Geometria della griglia: 08:00–19:30, slot da 15 minuti */
export const DAY_START = 8 * 60
export const DAY_END = 19.5 * 60
export const SLOT_MIN = 15
export const SLOT_H = 24
export const SLOTS = (DAY_END - DAY_START) / SLOT_MIN
export const GRID_H = SLOTS * SLOT_H
export const minToY = (min: number) => ((min - DAY_START) / SLOT_MIN) * SLOT_H
export const yToMin = (y: number) => DAY_START + Math.round(y / SLOT_H) * SLOT_MIN

/** Poltrona abituale di ogni operatore (come nei dati demo) */
export const CHAIR_OWNER: Record<string, string> = { 'Poltrona 1': 'd1', 'Poltrona 2': 'd2', 'Poltrona 3': 'd3', 'Sala igiene': 'h1' }
export const OWNER_CHAIR: Record<string, string> = Object.fromEntries(Object.entries(CHAIR_OWNER).map(([c, o]) => [o, c]))
export const AGENDA_STAFF = STAFF.filter((s) => ['d1', 'd2', 'd3', 'h1'].includes(s.id))
export const ALL_CHAIRS = POLTRONE

export const LAB_KINDS = ['prova', 'consegna', 'cementazione']
export const INACTIVE: ApptStatus[] = ['annullato', 'non_presentato', 'da_riprogrammare']
export const isActiveAppt = (a: Appointment) => !INACTIVE.includes(a.stato)

export const STATE_ICON: Record<ApptStatus, LucideIcon> = {
  prenotato: CalendarClock, confermato: CalendarCheck, arrivato: LogIn, sala_attesa: Armchair, in_poltrona: Stethoscope,
  completato: CheckCircle2, non_presentato: UserX, annullato: XCircle, da_riprogrammare: RefreshCw,
}
const CH_ICON: Record<ReminderStatus['canale'], LucideIcon> = { SMS: MessageSquare, WhatsApp: MessageCircle, Email: Mail }
const REM_TXT: Record<ReminderStatus['stato'], string> = { inviato: 'inviato', letto: 'letto', confermato: 'confermato', nessuno: 'non ancora inviato' }
export function ReminderBadge({ r, className }: { r: ReminderStatus; className?: string }) {
  if (r.stato === 'nessuno') return null
  const I = CH_ICON[r.canale]
  const color = r.stato === 'confermato' ? 'text-emerald-600 dark:text-emerald-400' : r.stato === 'letto' ? 'text-blue-600 dark:text-blue-400' : 'text-sub'
  return <span title={`Promemoria ${r.canale} ${REM_TXT[r.stato]}`} className={cn('inline-flex items-center', color, className)}><I className="h-3 w-3" aria-hidden /><span className="sr-only">Promemoria {r.canale} {REM_TXT[r.stato]}</span></span>
}
export const ReminderLabel = (r: ReminderStatus) => `${r.canale} · ${REM_TXT[r.stato]}`

export const minutesOf = (iso: string) => { const d = parseISO(iso); return d.getHours() * 60 + d.getMinutes() }
export const atMinutes = (day: Date, min: number) => { const d = startOfDay(day); d.setMinutes(min); return d }
export const combine = (dateStr: string, timeStr: string) => { const [y, m, d] = dateStr.split('-').map(Number); const [h, mi] = timeStr.split(':').map(Number); return new Date(y, (m ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0, 0, 0) }
export const pad2 = (n: number) => String(n).padStart(2, '0')
export const timeStr = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`

/** Assenze che si sovrappongono a un intervallo per un operatore */
export function absencesFor(absences: Absence[], operatoreId: string | null, inizio: string, durata: number) {
  return absences.filter((ab) => (ab.operatoreId === 'all' || ab.operatoreId === operatoreId) && overlaps(inizio, durata, ab.inizio, Math.max(1, differenceInMinutes(parseISO(ab.fine), parseISO(ab.inizio)))))
}
export interface Cand { id?: string; pazienteId: string; medicoId: string; poltrona: string; inizio: string; durata: number }
/** Controllo conflitti completo: appuntamenti (sync.apptConflicts) + assenze. errors = blocca; warnings = avviso */
export function checkAppt(all: Appointment[], absences: Absence[], cand: Cand) {
  const raw = apptConflicts(all, cand)
  const errors = raw.filter((m) => !m.startsWith('Il paziente'))
  const warnings = raw.filter((m) => m.startsWith('Il paziente'))
  absencesFor(absences, cand.medicoId, cand.inizio, cand.durata).forEach((ab) => errors.push(ab.operatoreId === 'all' ? `Clinica chiusa: ${ab.nota || ab.tipo}` : `Operatore assente (${ab.tipo}): ${ab.nota || 'blocco in agenda'}`))
  const d = parseISO(cand.inizio)
  if (getDay(d) === 0) warnings.push('La domenica la clinica è chiusa')
  const m0 = d.getHours() * 60 + d.getMinutes()
  if (m0 < DAY_START || m0 + cand.durata > DAY_END) errors.push('Fuori dall’orario dell’agenda (08:00–19:30)')
  return { errors, warnings }
}

/** Disposizione in corsie per eventi sovrapposti nella stessa colonna */
export function layoutLanes<T extends { id: string; s: number; e: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.s - b.s || a.e - b.e)
  const out = new Map<string, { lane: number; lanes: number }>()
  let cluster: { id: string; lane: number }[] = []; let clusterEnd = -1; let laneEnds: number[] = []
  const flush = () => { cluster.forEach((c) => out.set(c.id, { lane: c.lane, lanes: laneEnds.length })); cluster = []; laneEnds = []; clusterEnd = -1 }
  sorted.forEach((it) => {
    if (it.s >= clusterEnd && cluster.length) flush()
    let lane = laneEnds.findIndex((end) => end <= it.s)
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(it.e) } else laneEnds[lane] = it.e
    cluster.push({ id: it.id, lane }); clusterEnd = Math.max(clusterEnd, it.e)
  })
  flush()
  return out
}

/** Orari di apertura (come nei dati demo): lun-ven 9–13 e 15–19, sabato 9–13 */
export function openRanges(day: Date): [number, number][] {
  const g = getDay(day)
  if (g === 0) return []
  return g === 6 ? [[9 * 60, 13 * 60]] : [[9 * 60, 13 * 60], [15 * 60, 19 * 60]]
}

export type Fascia = 'qualsiasi' | 'mattina' | 'pomeriggio'
export interface FreeSlot { inizio: string; poltrona: string; medicoId: string; durata: number }
/** Primi slot liberi nei prossimi N giorni per un medico (considera appuntamenti, assenze, poltrone) */
export function findFreeSlots(all: Appointment[], absences: Absence[], o: { medicoId: string; durata: number; fascia: Fascia; days?: number; max?: number; from?: Date }): FreeSlot[] {
  const now = o.from ?? new Date(); const out: FreeSlot[] = []
  const chairs = [OWNER_CHAIR[o.medicoId], ...ALL_CHAIRS].filter((c, i, a): c is string => !!c && a.indexOf(c) === i)
  for (let d = 0; d < (o.days ?? 14) && out.length < (o.max ?? 5); d++) {
    const day = addDays(startOfDay(now), d)
    for (const [r0, r1] of openRanges(day)) {
      const lo = o.fascia === 'pomeriggio' ? Math.max(r0, 13 * 60) : r0
      const hi = o.fascia === 'mattina' ? Math.min(r1, 13 * 60) : r1
      for (let m = lo; m + o.durata <= hi && out.length < (o.max ?? 5); m += SLOT_MIN) {
        const s = atMinutes(day, m)
        if (+s < +now) continue
        const inizio = s.toISOString()
        const poltrona = chairs.find((c) => checkAppt(all, absences, { pazienteId: '__libero__', medicoId: o.medicoId, poltrona: c, inizio, durata: o.durata }).errors.length === 0)
        if (poltrona) { out.push({ inizio, poltrona, medicoId: o.medicoId, durata: o.durata }); m += Math.max(0, o.durata - SLOT_MIN) }
      }
    }
  }
  return out
}

/** Prezzo stimato di un appuntamento completato (media delle prestazioni di quel tipo) */
export function estimateValue(kind: string): number {
  const list = PRESTAZIONI.filter((p) => p.tipo === kind)
  if (list.length) return Math.round(list.reduce((a, b) => a + b.prezzo, 0) / list.length)
  return kind === 'controllo' ? 40 : kind === 'protesi_impronta' ? 120 : kind === 'urgenza' ? 80 : kind === 'prima_visita' ? 60 : 60
}

export function WarnIcon({ level }: { level: 'amber' | 'red' }) {
  return <Tooltip text={level === 'red' ? 'Lavoro non pronto per la data' : 'Margine stretto sul lavoro'}><span className={cn('inline-block h-2.5 w-2.5 rounded-full', level === 'red' ? 'bg-red-500' : 'bg-amber-500')} /></Tooltip>
}
