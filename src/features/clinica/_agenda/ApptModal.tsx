import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, parseISO } from 'date-fns'
import { AlertTriangle, ShieldAlert, UserPlus } from 'lucide-react'
import { Button, ConfirmDialog, DatePicker, Field, Input, Modal, Combobox, Select, Textarea, TimePicker } from '@/components/ui/base'
import { ClinicalAlerts, OrderStatusPill } from '@/components/domain/badges'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { apptLabWarning } from '@/domain/sync'
import type { ApptKind, Appointment, Patient } from '@/domain/types'
import { APPT_KIND_DURATION, APPT_KIND_LABEL, POLTRONE } from '@/mocks/base'
import { pName } from '@/lib/helpers'
import { fmtDate, fmtTime } from '@/lib/dates'
import { uid } from '@/lib/utils'
import { AGENDA_STAFF, CHAIR_OWNER, LAB_KINDS, OWNER_CHAIR, checkAppt, combine, timeStr } from './util'

export interface Prefill { pazienteId?: string; medicoId?: string; poltrona?: string; inizio?: string; tipo?: ApptKind; durata?: number; waitlistId?: string; note?: string }
const KINDS = Object.keys(APPT_KIND_LABEL) as ApptKind[]
const DURS = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180]

function minimalPatient(f: { nome: string; cognome: string; nascita: string; telefono: string; sesso: 'M' | 'F'; medicoId: string }): Patient {
  return {
    id: uid('p'), nome: f.nome.trim(), cognome: f.cognome.trim(), nascita: f.nascita, sesso: f.sesso, cf: '', telefono: f.telefono, email: '',
    citta: 'Ginosa', indirizzo: '', medicoId: f.medicoId, curante: '', consensoPrivacy: { data: '', firma: false }, consensoMarketing: false, contatto: 'SMS',
    alerts: [], anamnesi: [], denti: [], perio: [], creato: new Date().toISOString(), profilo: 'sano',
  }
}

/** Modale "Nuovo appuntamento" e "Sposta appuntamento" (mode='move') */
export function ApptModal({ open, onClose, prefill, moveId, onCreated, onMoved }: { open: boolean; onClose: () => void; prefill?: Prefill; moveId?: string; onCreated?: (id: string) => void; onMoved?: () => void }) {
  const patients = useStore((s) => s.patients)
  const orders = useStore((s) => s.orders)
  const appts = useStore((s) => s.appointments)
  const absences = useStore((s) => s.absences)
  const moving = moveId ? appts.find((a) => a.id === moveId) : undefined
  const isMove = !!moving

  const [pid, setPid] = useState(''); const [quick, setQuick] = useState(false)
  const [np, setNp] = useState({ nome: '', cognome: '', nascita: '', telefono: '', sesso: 'M' as 'M' | 'F' })
  const [medico, setMedico] = useState('d2'); const [poltrona, setPoltrona] = useState(POLTRONE[1])
  const [tipo, setTipo] = useState<ApptKind>('controllo'); const [durata, setDurata] = useState(30)
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd')); const [ora, setOra] = useState('09:00')
  const [note, setNote] = useState(''); const [orderId, setOrderId] = useState('')
  const [confirm, setConfirm] = useState(false)

  // inizializzazione ad ogni apertura
  useEffect(() => {
    if (!open) return
    const src: Prefill & Partial<Appointment> = moving ? { ...moving, ...(prefill?.inizio ? { inizio: prefill.inizio } : {}) } : prefill ?? {}
    const d = src.inizio ? parseISO(src.inizio) : new Date()
    const med = src.medicoId ?? 'd2'
    setPid(src.pazienteId ?? ''); setQuick(false); setNp({ nome: '', cognome: '', nascita: '', telefono: '', sesso: 'M' })
    setMedico(med); setPoltrona(src.poltrona ?? OWNER_CHAIR[med] ?? POLTRONE[0])
    const t = (src.tipo ?? 'controllo') as ApptKind
    setTipo(t); setDurata(src.durata ?? APPT_KIND_DURATION[t] ?? 30)
    setData(format(d, 'yyyy-MM-dd')); setOra(src.inizio ? timeStr(d) : '09:00')
    setNote(src.note ?? ''); setOrderId(moving?.labOrderId ?? ''); setConfirm(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, moveId, prefill?.inizio, prefill?.pazienteId, prefill?.waitlistId])

  const patient = patients.find((p) => p.id === pid)
  const isLab = LAB_KINDS.includes(tipo)
  const myOrders = useMemo(() => orders.filter((o) => o.pazienteId === pid && o.clienteId === 'dentec' && !['completato', 'annullato', 'bozza'].includes(o.stato) && (!o.apptId || o.apptId === moveId)), [orders, pid, moveId])
  const inizioDate = combine(data, ora)
  const inizio = inizioDate.toISOString()
  const validDate = !isNaN(+inizioDate)
  const linkedOrder = orders.find((o) => o.id === orderId)
  const cand = { id: moveId, pazienteId: isMove ? moving!.pazienteId : pid || '__nuovo__', medicoId: medico, poltrona, inizio, durata }
  const { errors, warnings } = validDate ? checkAppt(appts, absences, cand) : { errors: ['Data o ora non valide'], warnings: [] }
  const labWarn = isLab && validDate ? apptLabWarning({ ...(moving ?? ({} as Appointment)), pazienteId: cand.pazienteId, medicoId: medico, poltrona, inizio, durata, tipo, id: moveId ?? 'tmp', stato: 'prenotato', reminder: { canale: 'SMS', stato: 'nessuno' } }, linkedOrder) : null
  const patientOptions = useMemo(() => patients.map((p) => ({ value: p.id, label: pName(p), sub: p.telefono })), [patients])
  const quickOk = np.nome.trim() && np.cognome.trim() && np.nascita
  const canSave = validDate && errors.length === 0 && (isMove || (quick ? !!quickOk : !!pid))

  const changeTipo = (t: ApptKind) => { setTipo(t); setDurata(APPT_KIND_DURATION[t] ?? 30); setOrderId('') }
  const changeMedico = (m: string) => { setMedico(m); setPoltrona(OWNER_CHAIR[m] ?? poltrona) }

  const save = () => {
    const st = useStore.getState()
    if (isMove && moving) {
      const patch: Parameters<typeof st.moveAppt>[1] = {}
      if (inizio !== moving.inizio) patch.inizio = inizio
      if (durata !== moving.durata) patch.durata = durata
      if (poltrona !== moving.poltrona) patch.poltrona = poltrona
      if (medico !== moving.medicoId) patch.medicoId = medico
      st.moveAppt(moving.id, patch)
      if (moving.stato === 'da_riprogrammare') st.setApptStatus(moving.id, 'prenotato')
      toast(`Appuntamento spostato al ${fmtDate(inizio)} alle ${fmtTime(inizio)}`, 'green')
      onMoved?.(); onClose(); return
    }
    let paz = pid
    if (quick) {
      const p = minimalPatient({ ...np, medicoId: medico }); st.addPatient(p); paz = p.id
    }
    const id = st.addAppt({ pazienteId: paz, medicoId: medico, poltrona, inizio, durata, tipo, note: note || undefined, labOrderId: orderId || undefined })
    if (prefill?.waitlistId) st.patchWaitlist(prefill.waitlistId, true)
    toast(`Appuntamento creato: ${fmtDate(inizio)} ${fmtTime(inizio)}${prefill?.waitlistId ? ' (rimosso dalla lista d’attesa)' : ''}`, 'green')
    onCreated?.(id); onClose()
  }
  const onSave = () => {
    if (isMove && moving?.labOrderId && inizio !== moving.inizio) setConfirm(true)
    else save()
  }
  const lo = moving?.labOrderId ? orders.find((o) => o.id === moving.labOrderId) : undefined

  return (
    <>
      <Modal open={open} onClose={onClose} title={isMove ? 'Sposta appuntamento' : 'Nuovo appuntamento'}
        footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!canSave} onClick={onSave}>{isMove ? 'Sposta' : 'Crea appuntamento'}</Button></>}>
        <div className="space-y-3.5">
          {/* Paziente */}
          {isMove ? (
            <div className="rounded-md bg-muted px-3 py-2 text-sm"><span className="text-sub">Paziente: </span><b>{pName(patients.find((p) => p.id === moving!.pazienteId))}</b> · {APPT_KIND_LABEL[moving!.tipo]}</div>
          ) : !quick ? (
            <div>
              <div className="mb-1 flex items-center justify-between"><span className="text-xs font-medium text-sub">Paziente</span>
                <button className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline" onClick={() => setQuick(true)}><UserPlus className="h-3.5 w-3.5" />Crea al volo</button></div>
              <Combobox options={patientOptions} value={pid} onChange={setPid} placeholder="Cerca paziente per cognome o telefono…" />
              {patient && <div className="mt-1.5"><ClinicalAlerts alerts={patient.alerts} compact /></div>}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line p-3">
              <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold">Nuovo paziente (scheda minima)</span><button className="text-xs font-medium text-accent hover:underline" onClick={() => setQuick(false)}>Cerca esistente</button></div>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Cognome"><Input value={np.cognome} onChange={(e) => setNp({ ...np, cognome: e.target.value })} /></Field>
                <Field label="Nome"><Input value={np.nome} onChange={(e) => setNp({ ...np, nome: e.target.value })} /></Field>
                <Field label="Data di nascita"><DatePicker value={np.nascita} onChange={(e) => setNp({ ...np, nascita: e.target.value })} /></Field>
                <Field label="Sesso"><Select value={np.sesso} onChange={(e) => setNp({ ...np, sesso: e.target.value as 'M' | 'F' })}><option value="M">Maschio</option><option value="F">Femmina</option></Select></Field>
                <Field label="Telefono (facoltativo)" className="col-span-2"><Input value={np.telefono} onChange={(e) => setNp({ ...np, telefono: e.target.value })} /></Field>
              </div>
              <p className="mt-2 text-xs text-sub">L’anagrafica completa potrà essere compilata al check-in.</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {!isMove && <Field label="Tipo di prestazione"><Select value={tipo} onChange={(e) => changeTipo(e.target.value as ApptKind)}>{KINDS.map((k) => <option key={k} value={k}>{APPT_KIND_LABEL[k]}</option>)}</Select></Field>}
            <Field label="Durata"><Select value={durata} onChange={(e) => setDurata(+e.target.value)}>{[...new Set([...DURS, durata])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d} min</option>)}</Select></Field>
            <Field label="Medico / operatore"><Select value={medico} onChange={(e) => changeMedico(e.target.value)}>{AGENDA_STAFF.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select></Field>
            <Field label="Poltrona"><Select value={poltrona} onChange={(e) => setPoltrona(e.target.value)}>{POLTRONE.map((c) => <option key={c} value={c}>{c}{CHAIR_OWNER[c] === medico ? ' (abituale)' : ''}</option>)}</Select></Field>
            <Field label="Data"><DatePicker value={data} onChange={(e) => setData(e.target.value)} /></Field>
            <Field label="Ora"><TimePicker value={ora} onChange={(e) => setOra(e.target.value)} /></Field>
          </div>

          {/* Collegamento al lavoro di laboratorio */}
          {!isMove && isLab && (
            <div className="rounded-lg border border-line p-3">
              <div className="mb-1.5 text-xs font-semibold">Lavoro di laboratorio collegato</div>
              {!pid && !quick ? <p className="text-xs text-sub">Seleziona prima il paziente.</p>
                : myOrders.length === 0 ? (
                  <div className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 p-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200" role="alert">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>Nessun lavoro di laboratorio per questo paziente: l’appuntamento sarebbe fissato senza sapere se il lavoro sarà pronto.{' '}
                      {pid && <Link className="font-semibold underline" to={`/clinica/prescrizione-lab?paziente=${pid}`}>Crea prescrizione</Link>}</div>
                  </div>
                ) : (
                  <Select value={orderId} onChange={(e) => setOrderId(e.target.value)} aria-label="Lavoro collegato">
                    <option value="">— Nessun collegamento —</option>
                    {myOrders.map((o) => <option key={o.id} value={o.id}>{o.codice} · {o.tipo} · pronto stimato {fmtDate(o.stimata)}</option>)}
                  </Select>
                )}
              {linkedOrder && <div className="mt-2 flex items-center gap-2 text-xs"><OrderStatusPill s={linkedOrder.stato} /><span className="text-sub">pronto stimato {fmtDate(linkedOrder.stimata)} · promesso {fmtDate(linkedOrder.promessa)}</span></div>}
            </div>
          )}
          {labWarn && labWarn.level !== 'ok' && !!linkedOrder && (
            <div className={`flex items-start gap-2 rounded-md border p-2.5 text-sm ${labWarn.level === 'red' ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200' : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'}`} role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>{labWarn.msg}{labWarn.suggested && <> <button className="font-semibold underline" onClick={() => { const s = parseISO(labWarn.suggested!); setData(format(addDays(s, 0), 'yyyy-MM-dd')) }}>Usa {fmtDate(labWarn.suggested)}</button></>}</div>
            </div>
          )}

          {!isMove && <Field label="Note"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Indicazioni per la seduta, richieste del paziente…" /></Field>}

          {(errors.length > 0 || warnings.length > 0) && (
            <ul className="space-y-1" aria-live="polite">
              {errors.map((m) => <li key={m} className="flex items-center gap-1.5 text-sm font-medium text-red-600" role="alert"><AlertTriangle className="h-4 w-4" />{m}</li>)}
              {warnings.map((m) => <li key={m} className="flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-300"><AlertTriangle className="h-4 w-4" />{m}</li>)}
            </ul>
          )}
        </div>
      </Modal>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={save} title="Spostare un appuntamento collegato a un lavoro?" confirmLabel="Sposta e notifica il laboratorio"
        text={<>Il lavoro <b>{lo?.codice}</b> scadrà il <b>{fmtDate(inizio)}</b> (nuova data dell’appuntamento) e il laboratorio sarà notificato.</>} />
    </>
  )
}
