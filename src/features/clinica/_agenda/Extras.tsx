import { useEffect, useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { AlertTriangle, CalendarSearch, Clock, FlaskConical, Trash2, UserPlus } from 'lucide-react'
import { Button, Card, Checkbox, Combobox, DatePicker, EmptyState, Field, Modal, Select, Textarea, TimePicker, Badge } from '@/components/ui/base'
import { OrderStatusPill } from '@/components/domain/badges'
import { PrintHeader, PrintSheet } from '@/components/domain/misc'
import { APPT_STATES, type ApptStatus } from '@/domain/machines'
import { apptLabWarning } from '@/domain/sync'
import type { Absence, Appointment, ApptKind, WaitlistEntry } from '@/domain/types'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { APPT_KIND_DURATION, APPT_KIND_LABEL, POLTRONE } from '@/mocks/base'
import { pName, staffName } from '@/lib/helpers'
import { fmtDate, fmtLong, fmtShort, fmtTime } from '@/lib/dates'
import { uid } from '@/lib/utils'
import { AGENDA_STAFF, findFreeSlots, combine, isActiveAppt, type Fascia, type FreeSlot } from './util'
import type { Prefill } from './ApptModal'

/* ───────── Trova primo slot libero ───────── */
export function FindSlotModal({ open, onClose, init, onPick }: { open: boolean; onClose: () => void; init?: { medicoId?: string; durata?: number; pazienteId?: string; tipo?: ApptKind; waitlistId?: string }; onPick: (p: Prefill) => void }) {
  const appts = useStore((s) => s.appointments); const absences = useStore((s) => s.absences)
  const [medico, setMedico] = useState('d2'); const [durata, setDurata] = useState(30); const [fascia, setFascia] = useState<Fascia>('qualsiasi')
  const [res, setRes] = useState<FreeSlot[] | null>(null)
  useEffect(() => { if (open) { setMedico(init?.medicoId ?? 'd2'); setDurata(init?.durata ?? 30); setFascia('qualsiasi'); setRes(null) } }, [open, init?.medicoId, init?.durata])
  const search = () => setRes(findFreeSlots(appts, absences, { medicoId: medico, durata, fascia, days: 14, max: 6 }))
  return (
    <Modal open={open} onClose={onClose} title={<span className="inline-flex items-center gap-2"><CalendarSearch className="h-5 w-5 text-accent" />Trova primo slot libero</span>}
      footer={<><Button onClick={onClose}>Chiudi</Button><Button variant="accent" onClick={search}>Cerca slot</Button></>}>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Medico / operatore"><Select value={medico} onChange={(e) => setMedico(e.target.value)}>{AGENDA_STAFF.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select></Field>
        <Field label="Durata"><Select value={durata} onChange={(e) => setDurata(+e.target.value)}>{[15, 20, 30, 45, 60, 90, 120].map((d) => <option key={d} value={d}>{d} min</option>)}</Select></Field>
        <Field label="Fascia preferita"><Select value={fascia} onChange={(e) => setFascia(e.target.value as Fascia)}><option value="qualsiasi">Qualsiasi</option><option value="mattina">Mattina</option><option value="pomeriggio">Pomeriggio</option></Select></Field>
      </div>
      <p className="mt-2 text-xs text-sub">Cerca nei prossimi 14 giorni, escludendo appuntamenti, ferie, pause e chiusure.</p>
      {res && (
        <div className="mt-4">
          {res.length === 0 ? <EmptyState title="Nessuno slot libero" text="Prova con un’altra fascia, una durata minore o un altro medico." /> : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {res.map((s, i) => (
                <li key={s.inizio} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <div className="text-sm"><b className="capitalize">{fmtLong(s.inizio)}</b> · {fmtTime(s.inizio)}–{fmtTime(new Date(+parseISO(s.inizio) + s.durata * 60000))} <span className="text-sub">· {s.poltrona}</span>{i === 0 && <Badge tone="green" className="ml-2">Primo disponibile</Badge>}</div>
                  <Button size="sm" variant={i === 0 ? 'accent' : 'secondary'} onClick={() => { onPick({ inizio: s.inizio, poltrona: s.poltrona, medicoId: s.medicoId, durata: s.durata, pazienteId: init?.pazienteId, tipo: init?.tipo, waitlistId: init?.waitlistId }); onClose() }}>Prenota</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  )
}

/* ───────── Aggiungi assenza ───────── */
export function AbsenceModal({ open, onClose, defaultDay }: { open: boolean; onClose: () => void; defaultDay: Date }) {
  const appts = useStore((s) => s.appointments)
  const [op, setOp] = useState('d2'); const [tipo, setTipo] = useState<Absence['tipo']>('pausa'); const [nota, setNota] = useState('')
  const [d0, setD0] = useState(''); const [d1, setD1] = useState(''); const [t0, setT0] = useState('13:00'); const [t1, setT1] = useState('15:00'); const [full, setFull] = useState(false)
  useEffect(() => { if (open) { const d = format(defaultDay, 'yyyy-MM-dd'); setD0(d); setD1(d); setT0('13:00'); setT1('15:00'); setFull(false); setNota(''); setTipo('pausa'); setOp('d2') } }, [open, defaultDay])
  const s = combine(d0, full ? '08:00' : t0), e = combine(d1, full ? '19:30' : t1)
  const valid = !isNaN(+s) && !isNaN(+e) && +e > +s
  const hit = valid ? appts.filter((a) => isActiveAppt(a) && (op === 'all' || a.medicoId === op) && +parseISO(a.inizio) < +e && +parseISO(a.inizio) + a.durata * 60000 > +s).length : 0
  const save = () => {
    const ab: Absence = { id: uid('ab'), operatoreId: op, inizio: s.toISOString(), fine: e.toISOString(), tipo, nota: nota || (tipo === 'chiusura' ? 'Chiusura' : tipo === 'ferie' ? 'Ferie' : 'Pausa') }
    useStore.setState((st) => ({ absences: [...st.absences, ab] }))
    useStore.getState().log('Assenza aggiunta in agenda', op === 'all' ? 'Tutta la clinica' : staffName(op), '/clinica/agenda')
    toast(`${tipo === 'chiusura' ? 'Chiusura' : tipo === 'ferie' ? 'Ferie' : 'Pausa'} registrata in agenda${hit ? ` — ${hit} appuntament${hit === 1 ? 'o' : 'i'} da riprogrammare` : ''}`, hit ? 'amber' : 'green'); onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Aggiungi pausa / ferie / chiusura" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!valid} onClick={save}>Aggiungi</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Operatore"><Select value={op} onChange={(e) => setOp(e.target.value)}>{AGENDA_STAFF.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}<option value="all">Tutta la clinica</option></Select></Field>
        <Field label="Tipo"><Select value={tipo} onChange={(e) => setTipo(e.target.value as Absence['tipo'])}><option value="pausa">Pausa</option><option value="ferie">Ferie</option><option value="chiusura">Chiusura</option></Select></Field>
        <Field label="Dal"><DatePicker value={d0} onChange={(e) => setD0(e.target.value)} /></Field>
        <Field label="Alle ore (inizio)"><TimePicker value={full ? '08:00' : t0} disabled={full} onChange={(e) => setT0(e.target.value)} /></Field>
        <Field label="Al"><DatePicker value={d1} onChange={(e) => setD1(e.target.value)} /></Field>
        <Field label="Alle ore (fine)"><TimePicker value={full ? '19:30' : t1} disabled={full} onChange={(e) => setT1(e.target.value)} /></Field>
        <div className="col-span-2"><Checkbox checked={full} onChange={(e) => setFull(e.target.checked)} label="Giornata intera" /></div>
        <Field label="Nota" className="col-span-2"><Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Es. congresso, pausa pranzo, manutenzione riunito…" /></Field>
      </div>
      {!valid && <p className="mt-2 text-sm font-medium text-red-600" role="alert">La fine deve essere successiva all’inizio.</p>}
      {hit > 0 && <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-300"><AlertTriangle className="h-4 w-4" />Attenzione: {hit} appuntament{hit === 1 ? 'o' : 'i'} già prenotat{hit === 1 ? 'o' : 'i'} nell’intervallo. Dovrai riprogrammarli.</p>}
      <p className="mt-2 text-xs text-sub">In questi intervalli la prenotazione è bloccata (conflitto).</p>
    </Modal>
  )
}

/* ───────── Aggiungi in lista d'attesa ───────── */
export function WaitlistAddModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const patients = useStore((s) => s.patients)
  const [pid, setPid] = useState(''); const [medico, setMedico] = useState('d2'); const [tipo, setTipo] = useState<ApptKind>('controllo'); const [durata, setDurata] = useState(30); const [nota, setNota] = useState('')
  useEffect(() => { if (open) { setPid(''); setMedico('d2'); setTipo('controllo'); setDurata(30); setNota('') } }, [open])
  const opts = useMemo(() => patients.map((p) => ({ value: p.id, label: pName(p), sub: p.telefono })), [patients])
  const save = () => {
    const w: WaitlistEntry = { id: uid('wl'), pazienteId: pid, medicoId: medico, tipo, durata, dal: new Date().toISOString(), nota }
    useStore.setState((s) => ({ waitlist: [...s.waitlist, w] }))
    useStore.getState().log('Aggiunto in lista d’attesa', pName(patients.find((p) => p.id === pid)), '/clinica/agenda')
    toast('Paziente aggiunto alla lista d’attesa', 'green'); onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Aggiungi in lista d’attesa" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!pid} onClick={save}>Aggiungi</Button></>}>
      <div className="space-y-3">
        <Field label="Paziente"><Combobox options={opts} value={pid} onChange={setPid} placeholder="Cerca paziente…" /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Medico"><Select value={medico} onChange={(e) => setMedico(e.target.value)}>{AGENDA_STAFF.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select></Field>
          <Field label="Prestazione"><Select value={tipo} onChange={(e) => { setTipo(e.target.value as ApptKind); setDurata(APPT_KIND_DURATION[e.target.value] ?? 30) }}>{Object.keys(APPT_KIND_LABEL).map((k) => <option key={k} value={k}>{APPT_KIND_LABEL[k]}</option>)}</Select></Field>
          <Field label="Durata"><Select value={durata} onChange={(e) => setDurata(+e.target.value)}>{[15, 20, 30, 45, 60, 90].map((d) => <option key={d} value={d}>{d} min</option>)}</Select></Field>
        </div>
        <Field label="Nota"><Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Es. vuole anticipare, disponibile solo di mattina…" /></Field>
      </div>
    </Modal>
  )
}

/* ───────── Motivo (annulla / non presentato / ...) ───────── */
const REASONS = ['Richiesta del paziente', 'Il paziente non risponde', 'Imprevisto del medico', 'Emergenza / urgenza', 'Lavoro di laboratorio non pronto', 'Altro']
export function ReasonModal({ target, onClose }: { target: { id: string; to: ApptStatus } | null; onClose: () => void }) {
  const [r, setR] = useState(REASONS[0]); const [t, setT] = useState('')
  useEffect(() => { setR(REASONS[0]); setT('') }, [target?.id])
  const appt = useStore((s) => s.appointments.find((a) => a.id === target?.id)); const pat = useStore((s) => s.patients.find((p) => p.id === appt?.pazienteId))
  if (!target) return null
  return (
    <Modal open onClose={onClose} title={`${APPT_STATES[target.to].label} · ${pName(pat)}`}
      footer={<><Button onClick={onClose}>Indietro</Button><Button variant="danger" onClick={() => { useStore.getState().setApptStatus(target.id, target.to, t ? `${r}: ${t}` : r); toast(`Appuntamento ${APPT_STATES[target.to].label.toLowerCase()}`, 'amber'); onClose() }}>Conferma</Button></>}>
      <div className="space-y-3">
        <Field label="Motivo"><Select value={r} onChange={(e) => setR(e.target.value)}>{REASONS.map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Dettaglio (facoltativo)"><Textarea value={t} onChange={(e) => setT(e.target.value)} /></Field>
        {appt?.labOrderId && <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><FlaskConical className="h-3.5 w-3.5" />L’appuntamento è collegato a un lavoro: il laboratorio sarà avvisato.</p>}
      </div>
    </Modal>
  )
}

/* ───────── Elenco appuntamenti con lavoro non pronto ───────── */
export function WarnListModal({ open, onClose, onJump }: { open: boolean; onClose: () => void; onJump: (a: Appointment) => void }) {
  const appts = useStore((s) => s.appointments); const orders = useStore((s) => s.orders); const patients = useStore((s) => s.patients)
  const rows = useMemo(() => appts.filter((a) => isActiveAppt(a) && parseISO(a.inizio) > new Date(Date.now() - 86400000) && a.labOrderId).map((a) => ({ a, o: orders.find((o) => o.id === a.labOrderId), w: apptLabWarning(a, orders.find((o) => o.id === a.labOrderId)) })).filter((r) => r.w.level !== 'ok').sort((x, y) => x.a.inizio.localeCompare(y.a.inizio)), [appts, orders])
  return (
    <Modal open={open} onClose={onClose} wide title="Appuntamenti con lavoro non pronto" footer={<Button onClick={onClose}>Chiudi</Button>}>
      {rows.length === 0 ? <EmptyState title="Tutti i lavori sono in linea" text="Nessun appuntamento ha un lavoro in ritardo rispetto alla data prevista." /> : (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {rows.map(({ a, o, w }) => (
            <li key={a.id}><button className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted" onClick={() => { onJump(a); onClose() }}>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${w.level === 'red' ? 'bg-red-500' : 'bg-amber-500'}`} />
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{pName(patients.find((p) => p.id === a.pazienteId))} · {APPT_KIND_LABEL[a.tipo]}</span><span className="block truncate text-xs text-sub">{w.msg}</span></span>
              <span className="text-right text-xs"><span className="block font-medium">{fmtShort(a.inizio)} {fmtTime(a.inizio)}</span>{o && <OrderStatusPill s={o.stato} />}</span>
            </button></li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

/* ───────── Stampa agenda del giorno ───────── */
export function PrintDayModal({ open, onClose, day }: { open: boolean; onClose: () => void; day: Date }) {
  const appts = useStore((s) => s.appointments); const patients = useStore((s) => s.patients)
  const list = appts.filter((a) => a.inizio.slice(0, 10) === format(day, 'yyyy-MM-dd') || format(parseISO(a.inizio), 'yyyy-MM-dd') === format(day, 'yyyy-MM-dd')).filter(isActiveAppt).sort((a, b) => a.inizio.localeCompare(b.inizio))
  return (
    <Modal open={open} onClose={onClose} wide title="Stampa agenda del giorno">
      <PrintSheet onClose={onClose} title="Anteprima agenda del giorno · A4">
        <PrintHeader title="Agenda del giorno" number={fmtDate(day)} />
        <div className="mb-3 text-[10pt] capitalize">{fmtLong(day)} · {list.length} appuntamenti</div>
        {POLTRONE.map((c) => {
          const rows = list.filter((a) => a.poltrona === c)
          if (!rows.length) return null
          return (
            <div key={c} className="mb-4 break-inside-avoid">
              <div className="mb-1 text-[11pt] font-bold">{c}</div>
              <table className="w-full border-collapse text-[9pt]">
                <thead><tr className="border-b border-slate-700 text-left"><th className="py-1 pr-2">Ora</th><th className="pr-2">Min</th><th className="pr-2">Paziente</th><th className="pr-2">Prestazione</th><th className="pr-2">Operatore</th><th>Note / avvisi</th></tr></thead>
                <tbody>{rows.map((a) => {
                  const p = patients.find((x) => x.id === a.pazienteId)
                  return <tr key={a.id} className="border-b border-slate-300 align-top"><td className="py-1 pr-2 font-semibold">{fmtTime(a.inizio)}</td><td className="pr-2">{a.durata}</td><td className="pr-2">{pName(p)}</td><td className="pr-2">{APPT_KIND_LABEL[a.tipo]}</td><td className="pr-2">{staffName(a.medicoId)}</td><td>{p?.alerts.map((x) => x.kind).join(', ')}{a.note ? ` ${a.note}` : ''}</td></tr>
                })}</tbody>
              </table>
            </div>
          )
        })}
        {list.length === 0 && <div className="py-10 text-center text-sm text-slate-500">Nessun appuntamento in questa giornata.</div>}
      </PrintSheet>
    </Modal>
  )
}

/* ───────── Pannello lista d'attesa ───────── */
export function WaitlistPanel({ onAdd, onFind }: { onAdd: () => void; onFind: (w: WaitlistEntry) => void }) {
  const wl = useStore((s) => s.waitlist); const patients = useStore((s) => s.patients)
  const sorted = [...wl].sort((a, b) => a.dal.localeCompare(b.dal))
  return (
    <Card title={`Lista d’attesa (${wl.length})`} actions={<Button size="sm" icon={<UserPlus className="h-3.5 w-3.5" />} onClick={onAdd}>Aggiungi</Button>} pad={false} className="w-full">
      {sorted.length === 0 ? <EmptyState title="Lista vuota" text="I pazienti che vogliono anticipare compariranno qui." /> : (
        <ul className="divide-y divide-line">
          {sorted.map((w) => (
            <li key={w.id} className="space-y-1.5 px-4 py-3">
              <div className="flex items-start justify-between gap-2"><div className="text-sm font-medium">{pName(patients.find((p) => p.id === w.pazienteId))}</div><span className="text-xs text-sub">dal {fmtDate(w.dal)}</span></div>
              <div className="text-xs text-sub">{APPT_KIND_LABEL[w.tipo]} · {w.durata} min · {staffName(w.medicoId)}</div>
              {w.nota && <div className="text-xs italic text-sub">“{w.nota}”</div>}
              <div className="flex gap-1.5">
                <Button size="sm" variant="accent" icon={<Clock className="h-3.5 w-3.5" />} onClick={() => onFind(w)}>Trova slot</Button>
                <Button size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => { useStore.getState().patchWaitlist(w.id, true); toast('Rimosso dalla lista d’attesa', 'blue') }}>Rimuovi</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
