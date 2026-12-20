import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addDays, differenceInDays, parseISO } from 'date-fns'
import { UserX } from 'lucide-react'
import { useStore } from '@/store'
import { EmptyState, Button } from '@/components/ui/base'
import { ALERT_LABEL, type AlertKind, type Installment, type Patient, type PlanAlt, type Payment, type Quote } from '@/domain/types'
import { STAFF } from '@/mocks/base'
import { fmtDate, fmtTime } from '@/lib/dates'
import { uid } from '@/lib/utils'

export const NOW = () => new Date().toISOString()

/** Paziente della rotta corrente. */
export function usePaz() {
  const { id } = useParams()
  return useStore((s) => s.patients.find((p) => p.id === id))
}
export function PazMissing() {
  return <EmptyState icon={<UserX className="h-10 w-10" />} title="Paziente non trovato" text="Il paziente richiesto non esiste o è stato rimosso." action={<Link to="/clinica/pazienti"><Button variant="accent">Torna all’elenco</Button></Link>} />
}
export const useActorName = () => useStore((s) => STAFF.find((x) => x.id === s.userId)?.nome ?? 'Operatore')

/* ───────── Piani di cura: calcoli ───────── */
export const altOf = (q: Quote): PlanAlt => q.alternative.find((a) => a.id === q.scelta) ?? q.alternative[0]
export const altSubtotal = (a: PlanAlt) => a.voci.reduce((t, v) => t + v.prezzo, 0)
export const altTotal = (a: PlanAlt) => altSubtotal(a) * (1 - a.sconto / 100)
export const altSedute = (a: PlanAlt) => a.voci.reduce((t, v) => t + v.sedute, 0)
export const altEseguito = (a: PlanAlt) => a.voci.filter((v) => v.eseguita).reduce((t, v) => t + v.prezzo, 0) * (1 - a.sconto / 100)
export const ACTIVE_QUOTE: Quote['stato'][] = ['accettato', 'parziale', 'in_corso', 'completato']
export const OPEN_QUOTE: Quote['stato'][] = ['bozza', 'presentato', 'accettato', 'parziale', 'in_corso']

export function pazBalance(quotes: Quote[], payments: Payment[], inst: Installment[], pid: string) {
  const qs = quotes.filter((q) => q.pazienteId === pid && ACTIVE_QUOTE.includes(q.stato))
  const preventivato = qs.reduce((t, q) => t + altTotal(altOf(q)), 0)
  const eseguito = qs.reduce((t, q) => t + altEseguito(altOf(q)), 0)
  const mine = inst.filter((i) => i.pazienteId === pid)
  const ratePagate = mine.filter((i) => i.pagata).reduce((t, i) => t + i.importo, 0)
  const rateAperte = mine.filter((i) => !i.pagata).reduce((t, i) => t + i.importo, 0)
  const incassato = payments.filter((p) => p.pazienteId === pid).reduce((t, p) => t + p.importo, 0) + ratePagate
  const daIncassare = Math.max(0, eseguito - incassato)
  return { preventivato, eseguito, incassato, rateAperte, ratePagate, daIncassare, saldo: Math.max(rateAperte, daIncassare) }
}
export function usePazBalance(pid: string) {
  const quotes = useStore((s) => s.quotes), payments = useStore((s) => s.payments), inst = useStore((s) => s.installments)
  return useMemo(() => pazBalance(quotes, payments, inst, pid), [quotes, payments, inst, pid])
}

/* ───────── Anamnesi ───────── */
export const ANAM_GROUPS: { titolo: string; voci: { key: string; label: string }[] }[] = [
  { titolo: 'Patologie', voci: [{ key: 'ipertensione', label: 'Ipertensione' }, { key: 'diabete', label: 'Diabete' }, { key: 'cardiopatia', label: 'Cardiopatia' }, { key: 'asma', label: 'Asma / patologie respiratorie' }, { key: 'epatite', label: 'Epatite / patologie infettive' }, { key: 'pacemaker', label: 'Portatore di pacemaker' }, { key: 'gravidanza', label: 'Gravidanza in corso' }] },
  { titolo: 'Farmaci', voci: [{ key: 'anticoagulanti', label: 'Anticoagulanti / antiaggreganti' }, { key: 'bifosfonati', label: 'Bifosfonati' }] },
  { titolo: 'Allergie', voci: [{ key: 'allergia_farmaci', label: 'Allergia a farmaci' }, { key: 'allergia_lattice', label: 'Allergia al lattice' }] },
  { titolo: 'Abitudini', voci: [{ key: 'fumo', label: 'Fumo' }, { key: 'bruxismo', label: 'Bruxismo / serramento' }] },
]
export const ANAM_LABEL: Record<string, string> = Object.fromEntries(ANAM_GROUPS.flatMap((g) => g.voci.map((v) => [v.key, v.label])))
export const ANAM_ALERT: Record<string, AlertKind> = { allergia_farmaci: 'allergia', allergia_lattice: 'allergia', anticoagulanti: 'anticoagulanti', bifosfonati: 'bifosfonati', pacemaker: 'pacemaker', gravidanza: 'gravidanza', diabete: 'diabete', epatite: 'infettive' }
export const alertKinds = (r: Record<string, boolean | string>): AlertKind[] => [...new Set(Object.keys(ANAM_ALERT).filter((k) => r[k] === true).map((k) => ANAM_ALERT[k]))]
export { ALERT_LABEL }

/* ───────── Comunicazioni (storico simulato) ───────── */
export interface Comm { id: string; pazienteId: string; data: string; canale: 'SMS' | 'WhatsApp' | 'Email'; oggetto: string; testo: string; stato: string; locale?: boolean }
interface CommsStore { sent: Comm[]; add: (c: Omit<Comm, 'id' | 'data' | 'locale' | 'stato'>) => void }
export const useComms = create<CommsStore>()(persist((set) => ({
  sent: [], add: (c) => set((s) => ({ sent: [{ ...c, id: uid('cm'), data: NOW(), stato: 'inviato', locale: true }, ...s.sent] })),
}), { name: 'dentec-comms-v1' }))

export function buildComms(p: Patient, s: { appointments: { id: string; pazienteId: string; inizio: string; reminder: { canale: Comm['canale']; stato: string } }[]; recalls: { id: string; pazienteId: string; tipo: string; scadenza: string }[]; quotes: Quote[] }): Comm[] {
  const out: Comm[] = []
  const now = new Date()
  s.appointments.filter((a) => a.pazienteId === p.id).forEach((a) => {
    const d = addDays(parseISO(a.inizio), -2)
    if (d < now) out.push({ id: `c_${a.id}`, pazienteId: p.id, data: d.toISOString(), canale: a.reminder.canale, oggetto: 'Promemoria appuntamento', testo: `Gentile ${p.nome}, le ricordiamo l’appuntamento del ${fmtDate(a.inizio)} alle ${fmtTime(a.inizio)} presso Dentec Ginosa. Risponda 1 per confermare.`, stato: a.reminder.stato })
  })
  s.recalls.filter((r) => r.pazienteId === p.id).forEach((r) => {
    const d = addDays(parseISO(r.scadenza), -15)
    if (d < now) out.push({ id: `c_${r.id}`, pazienteId: p.id, data: d.toISOString(), canale: p.contatto === 'Email' ? 'Email' : p.contatto === 'WhatsApp' ? 'WhatsApp' : 'SMS', oggetto: `Richiamo: ${r.tipo}`, testo: `Gentile ${p.nome}, è il momento del suo richiamo (${r.tipo.toLowerCase()}). Contatti la segreteria per fissare l’appuntamento.`, stato: 'inviato' })
  })
  s.quotes.filter((q) => q.pazienteId === p.id && q.stato !== 'bozza').forEach((q) => out.push({ id: `c_${q.id}`, pazienteId: p.id, data: q.creato, canale: 'Email', oggetto: 'Invio preventivo', testo: `In allegato il preventivo “${q.titolo}” (versione ${q.versione}), valido fino al ${fmtDate(q.scadenza)}.`, stato: 'letto' }))
  return out
}
export function useComm(p: Patient | undefined): Comm[] {
  const appointments = useStore((s) => s.appointments), recalls = useStore((s) => s.recalls), quotes = useStore((s) => s.quotes)
  const sent = useComms((s) => s.sent)
  return useMemo(() => (p ? [...sent.filter((c) => c.pazienteId === p.id), ...buildComms(p, { appointments, recalls, quotes })].sort((a, b) => b.data.localeCompare(a.data)) : []), [p, appointments, recalls, quotes, sent])
}

export const daysSince = (iso?: string) => (iso ? differenceInDays(new Date(), parseISO(iso)) : 99999)
export const OPERATORI = STAFF.filter((s) => ['d1', 'd2', 'd3', 'h1'].includes(s.id))
