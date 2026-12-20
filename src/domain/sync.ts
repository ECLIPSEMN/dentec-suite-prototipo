// Regole di sincronizzazione clinica ↔ laboratorio (§9). Funzioni pure, usate da agenda, fascicolo, scheda lavoro.
import { addDays, areIntervalsOverlapping, parseISO } from 'date-fns'
import type { Appointment, LabOrder, Quote } from './types'
import { ORDER_STATES } from './machines'

export const isLabAppt = (a: Appointment) => ['prova', 'consegna', 'cementazione'].includes(a.tipo)
export const isLate = (o: LabOrder) =>
  !['pronto', 'in_consegna', 'in_prova', 'consegnato', 'completato', 'annullato', 'bozza'].includes(o.stato) && parseISO(o.stimata) > parseISO(o.promessa)
export const isOverdue = (o: LabOrder) =>
  !['consegnato', 'completato', 'annullato', 'bozza'].includes(o.stato) && parseISO(o.promessa) < new Date() && !['pronto', 'in_consegna', 'in_prova'].includes(o.stato)

export interface LabWarning { level: 'ok' | 'amber' | 'red'; msg: string; suggested?: string }
/** Regola 1: l'appuntamento collegato supera la data stimata di pronto? */
export function apptLabWarning(a: Appointment, order?: LabOrder): LabWarning {
  if (!isLabAppt(a)) return { level: 'ok', msg: '' }
  if (!order) return { level: 'red', msg: 'Appuntamento senza lavoro collegato: collega o crea una prescrizione.' }
  if (['pronto', 'in_consegna', 'in_prova', 'consegnato', 'completato'].includes(order.stato)) return { level: 'ok', msg: `Lavoro: ${ORDER_STATES[order.stato].label}` }
  const when = parseISO(a.inizio)
  const est = parseISO(order.stimata)
  const estEnd = new Date(est); estEnd.setHours(23, 59, 0, 0)
  if (when < est && +est - +when > 86400000 - 1) return { level: 'red', msg: `Il lavoro sarà pronto il ${est.toLocaleDateString('it-IT')}, dopo l’appuntamento.`, suggested: addDays(est, 1).toISOString() }
  if (when <= estEnd) return { level: 'amber', msg: `Stima di pronto lo stesso giorno (${est.toLocaleDateString('it-IT')}): margine stretto.`, suggested: addDays(est, 1).toISOString() }
  return { level: 'ok', msg: `Pronto stimato ${est.toLocaleDateString('it-IT')}` }
}
/** Regola 4: voci protesiche accettate non ancora prescritte */
export function protesiDaPrescrivere(q: Quote) {
  if (!['accettato', 'parziale', 'in_corso'].includes(q.stato)) return []
  const alt = q.alternative.find((x) => x.id === q.scelta) ?? q.alternative[0]
  return alt.voci.filter((v) => v.codice.startsWith('PRO') && v.accettata && !v.labOrderId)
}
export const overlaps = (aS: string, aD: number, bS: string, bD: number) =>
  areIntervalsOverlapping({ start: parseISO(aS), end: new Date(+parseISO(aS) + aD * 60000) }, { start: parseISO(bS), end: new Date(+parseISO(bS) + bD * 60000) })
export function apptConflicts(all: Appointment[], cand: { id?: string; pazienteId: string; medicoId: string; poltrona: string; inizio: string; durata: number }) {
  const act = all.filter((x) => x.id !== cand.id && !['annullato', 'non_presentato', 'da_riprogrammare'].includes(x.stato) && overlaps(x.inizio, x.durata, cand.inizio, cand.durata))
  const out: string[] = []
  if (act.some((x) => x.medicoId === cand.medicoId)) out.push('Il medico/operatore è già impegnato')
  if (act.some((x) => x.poltrona === cand.poltrona)) out.push('La poltrona è già occupata')
  if (act.some((x) => x.pazienteId === cand.pazienteId)) out.push('Il paziente ha già un appuntamento in questa fascia')
  return out
}
