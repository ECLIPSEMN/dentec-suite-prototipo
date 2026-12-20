import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, UserPlus, Users } from 'lucide-react'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { Avatar, Badge, Button, Checkbox, EmptyState, Field, Input, Modal, Select } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/domain/misc'
import { ClinicalAlerts } from '@/components/domain/badges'
import type { Patient } from '@/domain/types'
import { DOCTORS } from '@/mocks/base'
import { age, eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { pName, staffColor, staffName, useCan } from '@/lib/helpers'
import { uid } from '@/lib/utils'
import { NOW, OPEN_QUOTE, daysSince, pazBalance } from './_paziente/shared'

interface Row { id: string; p: Patient; next?: string; saldo: number; richiamo: boolean; piano: boolean; giorni: number }

export function PazientiList() {
  const patients = useStore((s) => s.patients); const appointments = useStore((s) => s.appointments); const quotes = useStore((s) => s.quotes)
  const payments = useStore((s) => s.payments); const inst = useStore((s) => s.installments); const recalls = useStore((s) => s.recalls)
  const openDrawer = useUI((s) => s.openDrawer); const canEdit = useCan('paziente.edit')
  const [sp, setSp] = useSearchParams()
  const nuovo = sp.get('nuovo') === '1' && canEdit

  const rows = useMemo<Row[]>(() => {
    const now = new Date().toISOString()
    return patients.map((p) => {
      const next = appointments.filter((a) => a.pazienteId === p.id && a.inizio > now && !['annullato', 'non_presentato', 'da_riprogrammare'].includes(a.stato)).map((a) => a.inizio).sort()[0]
      return {
        id: p.id, p, next, saldo: pazBalance(quotes, payments, inst, p.id).saldo,
        richiamo: recalls.some((r) => r.pazienteId === p.id && r.scadenza < now && r.esito !== 'prenotato' && r.esito !== 'rifiuta'),
        piano: quotes.some((q) => q.pazienteId === p.id && OPEN_QUOTE.includes(q.stato) && q.stato !== 'bozza'),
        giorni: daysSince(p.ultimoAccesso),
      }
    })
  }, [patients, appointments, quotes, payments, inst, recalls])

  const yn = [{ value: 'si', label: 'Sì' }, { value: 'no', label: 'No' }]
  const filters: FilterDef<Row>[] = [
    { key: 'medico', label: 'Medico', options: DOCTORS.map((d) => ({ value: d.id, label: d.nome })), test: (r, v) => r.p.medicoId === v },
    { key: 'accesso', label: 'Ultimo accesso', options: [{ value: '30', label: 'Ultimi 30 giorni' }, { value: '180', label: 'Ultimi 6 mesi' }, { value: '365+', label: 'Oltre 12 mesi fa' }], test: (r, v) => (v === '30' ? r.giorni < 30 : v === '180' ? r.giorni < 180 : r.giorni > 365) },
    { key: 'piano', label: 'Piano di cura aperto', options: yn, test: (r, v) => r.piano === (v === 'si') },
    { key: 'saldo', label: 'Saldo aperto', options: yn, test: (r, v) => r.saldo > 0 === (v === 'si') },
    { key: 'richiamo', label: 'Richiamo scaduto', options: yn, test: (r, v) => r.richiamo === (v === 'si') },
    { key: 'alert', label: 'Alert clinici', options: yn, test: (r, v) => r.p.alerts.length > 0 === (v === 'si') },
  ]
  const cols: Col<Row>[] = [
    { key: 'nome', header: 'Paziente', sort: (r) => pName(r.p), render: (r) => <div className="flex items-center gap-2.5"><Avatar name={`${r.p.nome} ${r.p.cognome}`} color={staffColor(r.p.medicoId)} size={28} /><div className="min-w-0"><div className="truncate font-medium">{pName(r.p)}</div><div className="text-xs text-sub">{r.p.citta}</div></div></div> },
    { key: 'eta', header: 'Età', sort: (r) => age(r.p.nascita), render: (r) => `${age(r.p.nascita)} anni` },
    { key: 'alert', header: 'Alert clinici', render: (r) => <ClinicalAlerts alerts={r.p.alerts} compact /> },
    { key: 'medico', header: 'Medico', sort: (r) => staffName(r.p.medicoId), render: (r) => staffName(r.p.medicoId) },
    { key: 'ultimo', header: 'Ultimo accesso', sort: (r) => r.p.ultimoAccesso ?? '', render: (r) => (r.p.ultimoAccesso ? fmtDate(r.p.ultimoAccesso) : '—') },
    { key: 'next', header: 'Prossimo appuntamento', sort: (r) => r.next ?? '9', render: (r) => (r.next ? fmtDateTime(r.next) : <span className="text-sub">—</span>) },
    { key: 'piano', header: 'Piano', render: (r) => (r.piano ? <Badge tone="blue">Piano aperto</Badge> : <span className="text-sub">—</span>) },
    { key: 'saldo', header: 'Saldo aperto', align: 'right', sort: (r) => r.saldo, render: (r) => (r.saldo > 0 ? <span className="font-medium text-amber-700 dark:text-amber-300">{eur(r.saldo)}</span> : <span className="text-sub">—</span>) },
    { key: 'richiamo', header: 'Richiamo', render: (r) => (r.richiamo ? <Badge tone="red">Scaduto</Badge> : <span className="text-sub">—</span>) },
    { key: 'tel', header: 'Telefono', defaultHidden: true, render: (r) => r.p.telefono },
    { key: 'cf', header: 'Codice fiscale', defaultHidden: true, render: (r) => <span className="font-mono text-xs">{r.p.cf}</span> },
    { key: 'citta', header: 'Città', defaultHidden: true, sort: (r) => r.p.citta, render: (r) => r.p.citta },
  ]
  const close = () => { const n = new URLSearchParams(sp); n.delete('nuovo'); setSp(n, { replace: true }) }

  return (
    <div>
      <PageHeader title="Pazienti" sub={`${patients.length} pazienti in anagrafica`} actions={canEdit ? <Button variant="accent" icon={<UserPlus className="h-4 w-4" />} onClick={() => setSp({ nuovo: '1' })}>Nuovo paziente</Button> : undefined} />
      <DataTable id="pazienti" rows={rows} cols={cols} filters={filters} pageSize={12}
        searchText={(r) => `${r.p.nome} ${r.p.cognome} ${r.p.cf} ${r.p.telefono} ${r.p.email}`}
        views={[{ name: 'Con alert clinici', filters: { alert: 'si' } }, { name: 'Saldo aperto', filters: { saldo: 'si' } }, { name: 'Richiamo scaduto', filters: { richiamo: 'si' } }, { name: 'Piano aperto', filters: { piano: 'si' } }]}
        onRowClick={(r) => openDrawer({ kind: 'paziente', id: r.id })}
        empty={<EmptyState icon={<Users className="h-8 w-8" />} title="Nessun paziente trovato" text="Modifica ricerca e filtri, oppure aggiungi un nuovo paziente." action={canEdit ? <Button variant="accent" onClick={() => setSp({ nuovo: '1' })}>Nuovo paziente</Button> : undefined} />} />
      {nuovo && <NewPatientModal onClose={close} />}
    </div>
  )
}

function NewPatientModal({ onClose }: { onClose: () => void }) {
  const patients = useStore((s) => s.patients); const add = useStore((s) => s.addPatient); const nav = useNavigate()
  const [f, setF] = useState({ nome: '', cognome: '', nascita: '', sesso: 'F' as 'M' | 'F', cf: '', telefono: '', email: '', citta: 'Ginosa', indirizzo: '', medicoId: 'd1', contatto: 'SMS' as Patient['contatto'], privacy: false })
  const [confirmDup, setConfirmDup] = useState(false)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const norm = (s: string) => s.trim().toLowerCase()
  const dup = useMemo(() => patients.filter((p) => (f.cf.trim().length >= 6 && norm(p.cf) === norm(f.cf)) || (f.nome.trim() && f.cognome.trim() && f.nascita && norm(p.nome) === norm(f.nome) && norm(p.cognome) === norm(f.cognome) && p.nascita.slice(0, 10) === f.nascita)), [patients, f.cf, f.nome, f.cognome, f.nascita])
  const valid = f.nome.trim() && f.cognome.trim() && f.nascita && f.privacy && (dup.length === 0 || confirmDup)
  const save = () => {
    const id = uid('p'); const now = NOW()
    const p: Patient = { id, nome: f.nome.trim(), cognome: f.cognome.trim(), nascita: new Date(f.nascita).toISOString(), sesso: f.sesso, cf: f.cf.trim().toUpperCase() || 'DA COMPILARE', telefono: f.telefono, email: f.email, citta: f.citta, indirizzo: f.indirizzo, medicoId: f.medicoId, curante: '',
      consensoPrivacy: { data: now, firma: false }, consensoMarketing: false, contatto: f.contatto, alerts: [], anamnesi: [{ id: uid('an'), data: now, firmataDa: `${f.nome} ${f.cognome}`, risposte: {} }], denti: [], perio: [], creato: now, ultimoAccesso: now, profilo: 'sano' }
    add(p); toast(`Paziente ${pName(p)} creato`); onClose(); nav(`/clinica/pazienti/${id}`)
  }
  return (
    <Modal open onClose={onClose} title="Nuovo paziente" wide footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!valid} onClick={save}>Crea paziente</Button></>}>
      <div className="space-y-4">
        {dup.length > 0 && (
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <div className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" />Possibile paziente già presente</div>
            <ul className="mb-2 space-y-0.5">{dup.map((p) => <li key={p.id}><Link className="font-medium underline" to={`/clinica/pazienti/${p.id}`} onClick={onClose}>{pName(p)}</Link> · {fmtDate(p.nascita)} · {p.cf}</li>)}</ul>
            <Checkbox checked={confirmDup} onChange={(e) => setConfirmDup(e.target.checked)} label="Confermo che si tratta di una persona diversa: crea comunque" />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Cognome *"><Input autoFocus value={f.cognome} onChange={(e) => set('cognome', e.target.value)} /></Field>
          <Field label="Nome *"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} /></Field>
          <Field label="Data di nascita *"><Input type="date" value={f.nascita} onChange={(e) => set('nascita', e.target.value)} /></Field>
          <Field label="Sesso"><Select value={f.sesso} onChange={(e) => set('sesso', e.target.value as 'M' | 'F')}><option value="F">Femmina</option><option value="M">Maschio</option></Select></Field>
          <Field label="Codice fiscale" className="sm:col-span-2"><Input value={f.cf} onChange={(e) => set('cf', e.target.value)} className="uppercase" /></Field>
          <Field label="Telefono"><Input value={f.telefono} onChange={(e) => set('telefono', e.target.value)} /></Field>
          <Field label="Email" className="sm:col-span-2"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
          <Field label="Città"><Input value={f.citta} onChange={(e) => set('citta', e.target.value)} /></Field>
          <Field label="Indirizzo" className="sm:col-span-2"><Input value={f.indirizzo} onChange={(e) => set('indirizzo', e.target.value)} /></Field>
          <Field label="Medico referente"><Select value={f.medicoId} onChange={(e) => set('medicoId', e.target.value)}>{DOCTORS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select></Field>
          <Field label="Contatto preferito"><Select value={f.contatto} onChange={(e) => set('contatto', e.target.value as Patient['contatto'])}>{['SMS', 'WhatsApp', 'Email', 'Telefono'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
        </div>
        <Checkbox checked={f.privacy} onChange={(e) => set('privacy', e.target.checked)} label="Informativa privacy consegnata (la firma si acquisisce poi in Anagrafica e privacy)" />
        <p className="text-xs text-sub">L’anamnesi iniziale viene creata vuota: va compilata e firmata al primo accesso (scheda → Anamnesi).</p>
      </div>
    </Modal>
  )
}
