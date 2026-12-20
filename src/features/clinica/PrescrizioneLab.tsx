import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, FileText, Send, Save, ShieldAlert, X } from 'lucide-react'
import { addDays } from 'date-fns'
import { Badge, Button, Card, Checkbox, Combobox, EmptyState, Field, Input, Radio, Select, Switch, Textarea, TimePicker } from '@/components/ui/base'
import { PageHeader, FileDropzone } from '@/components/domain/misc'
import { ClinicalAlerts, OrderStatusPill } from '@/components/domain/badges'
import { ToothPicker } from '@/components/domain/Odontogram'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { useCan, pName } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { eur, fmtDate, fmtDateTime, fmtLong } from '@/lib/dates'
import { ALERT_LABEL, type LabOrder, type LabOrderType, type OrderFile } from '@/domain/types'
import { apptLabWarning } from '@/domain/sync'
import { APPT_KIND_LABEL, CATALOG, DOCTORS, ORDER_TYPE_LABEL, POLTRONE } from '@/mocks/base'
import { AnnotationCanvas, ColorPicker, Section } from './_prescrizione/parts'
import { FILE_SLOTS, IMPLANT_SYSTEMS, MARGINI, STUMP_COLORS, atDay, buildFasi, catalogOf, estimate, isoDate, needsDesign, perElement, skipSunday, stepsPreview } from './_prescrizione/logic'

type Slot = { nome: string; sample: string } | undefined
interface Form {
  pazienteId: string; medicoId: string; includeAlert: boolean[]; alertConfirm: boolean
  tipo: LabOrderType; elementi: number[]; pilastri: number[]; materiale: string; colore: string; coloreMoncone: string
  margine: string; ritenzione: 'cementata' | 'avvitata'; suImpianti: boolean
  impl: { sistema: string; diametro: string; piattaforma: string; connessione: string; abutment: string; scanbody: boolean }
  impronta: 'digitale' | 'tradizionale'; slots: Record<string, Slot>; foto: string[]; ritiro: string
  prove: string[]; apptMode: 'esistente' | 'nuovo' | 'nessuno'; apptId: string; moveTo?: string
  nuovo: { data: string; ora: string; poltrona: string; tipo: 'prova' | 'consegna' | 'cementazione' }
  richiesta: string; urgenza: 'normale' | 'urgente'; note: string; annotazioni?: string
}
const MIN_EL: Partial<Record<LabOrderType, number>> = { corona: 1, faccetta: 1, intarsio: 1, provvisorio: 1, ponte: 3, barra_impianti: 2, scheletrata: 1 }
const VOCE_TIPO: Record<string, LabOrderType> = { PRO01: 'corona', PRO02: 'corona', PRO03: 'ponte', PRO04: 'faccetta', PRO05: 'protesi_totale' }
const PROVA_TIPOS = ['prova', 'consegna', 'cementazione']

export function PrescrizioneLab() {
  const [sp] = useSearchParams(); const nav = useNavigate()
  const canSend = useCan('lab.prescrivi')
  const s = useStore()
  const { patients, orders, appointments, quotes } = s
  const draft = sp.get('ordine') ? orders.find((o) => o.id === sp.get('ordine') && o.stato === 'bozza') : undefined
  const quote = quotes.find((q) => q.id === sp.get('quote'))
  const voce = quote?.alternative.flatMap((a) => a.voci).find((v) => v.id === sp.get('voce'))

  const [f, setF] = useState<Form>(() => {
    const paz = patients.find((p) => p.id === (draft?.pazienteId ?? sp.get('paziente') ?? quote?.pazienteId))
    const tipo: LabOrderType = draft?.tipo ?? (voce ? VOCE_TIPO[voce.codice] ?? 'corona' : 'corona')
    const cat = CATALOG.find((c) => c.tipo === tipo)!
    const els = draft?.elementi ?? voce?.denti ?? []
    const me = DOCTORS.find((d) => d.id === s.userId)?.id
    const slots: Record<string, Slot> = {}
    draft?.files.filter((x) => x.tipo === 'STL' && x.sample).forEach((x) => { const sl = FILE_SLOTS.find((k) => k.sample === x.sample); if (sl) slots[sl.key] = { nome: x.nome, sample: x.sample! } })
    const apptQ = sp.get('appt') ?? draft?.apptId
    return {
      pazienteId: paz?.id ?? '', medicoId: draft?.medicoId ?? voce?.operatoreId ?? me ?? paz?.medicoId ?? '',
      includeAlert: (paz?.alerts ?? []).map(() => true), alertConfirm: false,
      tipo, elementi: els, pilastri: draft?.pilastri ?? (tipo === 'ponte' && els.length >= 2 ? [els[0], els[els.length - 1]] : []),
      materiale: draft?.materiale ?? cat.materiali[0], colore: draft?.colore ?? '', coloreMoncone: draft?.coloreMoncone ?? '',
      margine: draft?.margine ?? MARGINI[0], ritenzione: draft?.ritenzione ?? (voce?.codice === 'PRO02' ? 'avvitata' : 'cementata'), suImpianti: !!draft?.implantare || voce?.codice === 'PRO02',
      impl: draft?.implantare ?? { sistema: IMPLANT_SYSTEMS[0], diametro: '4.1', piattaforma: 'RC', connessione: 'Conica interna', abutment: 'Ti-base', scanbody: true },
      impronta: draft?.impronta ?? 'digitale', slots, foto: [], ritiro: draft?.ritiroImpronta?.slice(0, 10) ?? isoDate(addDays(new Date(), 1)),
      prove: draft?.prove ?? cat.prove, apptMode: apptQ ? 'esistente' : 'nessuno', apptId: apptQ ?? '',
      nuovo: { data: isoDate(addDays(new Date(), 14)), ora: '09:00', poltrona: POLTRONE[0], tipo: cat.prove.length ? 'prova' : 'consegna' },
      richiesta: draft?.promessa?.slice(0, 10) ?? '', urgenza: draft?.urgenza ?? 'normale', note: draft?.note ?? '', annotazioni: draft?.annotazioni,
    }
  })
  const [submitted, setSubmitted] = useState(false)
  const [done, setDone] = useState<LabOrder | null>(null)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }))

  const paz = patients.find((p) => p.id === f.pazienteId)
  const cat = catalogOf(f.tipo)
  const implantOn = f.tipo === 'barra_impianti' || f.ritenzione === 'avvitata' || f.suImpianti
  const futureAppts = useMemo(() => appointments.filter((a) => a.pazienteId === f.pazienteId && PROVA_TIPOS.includes(a.tipo) && new Date(a.inizio) > new Date() && !['annullato', 'non_presentato', 'completato'].includes(a.stato)).sort((a, b) => a.inizio.localeCompare(b.inizio)), [appointments, f.pazienteId])
  const appt = f.apptMode === 'esistente' ? appointments.find((a) => a.id === f.apptId) : undefined
  const apptDate = f.apptMode === 'esistente' ? (appt ? (f.moveTo ? new Date(f.moveTo) : new Date(appt.inizio)) : undefined) : f.apptMode === 'nuovo' ? atDay(f.nuovo.data, f.nuovo.ora) : undefined
  const est = useMemo(() => estimate(f.tipo, f.prove.length, orders, f.urgenza === 'urgente'), [f.tipo, f.prove.length, orders, f.urgenza])
  const estDay = isoDate(est.date)
  const sameDayStr = (d: Date) => isoDate(d)

  /* ───── Verifica di fattibilità ───── */
  type Feas = { level: 'ok' | 'amber' | 'red'; msg: string; fix?: { label: string; run: () => void } }
  const feas: Feas[] = []
  if (apptDate) {
    const sugg = skipSunday(addDays(est.date, 1)); const sd = new Date(apptDate); sd.setFullYear(sugg.getFullYear(), sugg.getMonth(), sugg.getDate())
    const fix = { label: `Sposta l’appuntamento al ${fmtDate(sd)}`, run: () => { if (f.apptMode === 'esistente') set('moveTo', sd.toISOString()); else setF((p) => ({ ...p, nuovo: { ...p.nuovo, data: isoDate(sd) } })); toast(`Appuntamento riprogrammato al ${fmtDate(sd)}`, 'blue') } }
    if (estDay > sameDayStr(apptDate)) feas.push({ level: 'red', msg: `Il lavoro sarà pronto il ${fmtDate(est.date)}, dopo l’appuntamento del ${fmtDate(apptDate)}.`, fix })
    else if (estDay === sameDayStr(apptDate)) feas.push({ level: 'amber', msg: `Pronto lo stesso giorno dell’appuntamento (${fmtDate(apptDate)}): margine nullo.`, fix })
    else feas.push({ level: 'ok', msg: `Appuntamento del ${fmtDate(apptDate)} compatibile con la stima.` })
  }
  if (f.richiesta) {
    if (estDay > f.richiesta) feas.push({ level: 'red', msg: `La data richiesta (${fmtDate(f.richiesta)}) è anteriore alla stima di pronto (${fmtDate(est.date)}).`, fix: { label: `Imposta consegna al ${fmtDate(est.date)}`, run: () => { set('richiesta', estDay); toast('Data di consegna aggiornata', 'blue') } } })
    else feas.push({ level: 'ok', msg: `Data richiesta ${fmtDate(f.richiesta)} rispettabile.` })
  }
  const worst = feas.some((x) => x.level === 'red') ? 'red' : feas.some((x) => x.level === 'amber') ? 'amber' : 'ok'

  /* ───── Checklist / errori ───── */
  const relevantAlerts = (paz?.alerts ?? []).filter((_, i) => f.includeAlert[i])
  const errors: Record<string, string> = {}
  if (!f.pazienteId) errors.paziente = 'Scegli il paziente.'
  if (!f.medicoId) errors.medico = 'Indica il medico prescrittore.'
  if (!f.colore) errors.colore = 'Il colore è obbligatorio: scegli dalla scala VITA o 3D-Master.'
  const min = MIN_EL[f.tipo] ?? 0
  if (f.elementi.length < min) errors.elementi = f.tipo === 'ponte' ? 'Un ponte richiede almeno 3 elementi (2 pilastri e almeno un intermedio).' : `Seleziona almeno ${min} element${min === 1 ? 'o' : 'i'} per questo tipo di lavoro.`
  else if (f.tipo === 'ponte' && f.pilastri.filter((x) => f.elementi.includes(x)).length < 2) errors.elementi = 'Indica almeno 2 pilastri: clicca due volte sugli elementi estremi.'
  if (f.impronta === 'digitale' && !(f.slots.sup || f.slots.inf)) errors.file = 'Impronta digitale: carica almeno una scansione (arcata superiore o inferiore).'
  if (f.impronta === 'digitale' && f.slots.sup && f.slots.inf && !f.slots.morso) errors.morso = 'Con entrambe le arcate serve anche la registrazione del morso.'
  if (implantOn && f.impronta === 'digitale' && !f.slots.scan && f.impl.scanbody) errors.scanbody = 'Su impianti: carica la scansione dello scanbody o togli la spunta “scanbody presente”.'
  if (f.impronta === 'tradizionale' && !f.ritiro) errors.ritiro = 'Indica la data di ritiro dell’impronta.'
  if (paz && paz.alerts.length > 0 && !f.alertConfirm) errors.alert = 'Conferma di aver verificato gli alert clinici del paziente.'
  if (f.apptMode === 'esistente' && !f.apptId) errors.appt = 'Scegli l’appuntamento da collegare o seleziona un’altra opzione.'
  if (f.apptMode === 'nuovo' && (!f.nuovo.data || !f.nuovo.ora)) errors.appt = 'Indica data e ora dell’appuntamento.'
  const checks = [
    { ok: !errors.paziente && !errors.medico, t: 'Paziente e medico scelti' },
    { ok: !errors.elementi, t: `Elementi coerenti col tipo (${f.elementi.length} selezionati)` },
    { ok: !errors.colore, t: 'Colore indicato' },
    { ok: f.impronta === 'tradizionale' ? !errors.ritiro : !errors.file && !errors.morso && !errors.scanbody, t: f.impronta === 'digitale' ? 'File dell’impronta presenti' : 'Ritiro impronta pianificato' },
    { ok: !errors.alert, t: paz?.alerts.length ? 'Alert clinici riportati e confermati' : 'Nessun alert clinico da riportare' },
    { ok: !errors.appt, t: 'Appuntamento collegato / data definita' },
  ]
  const errCount = Object.keys(errors).length

  /* ───── Costruzione e invio ───── */
  const buildOrder = (stato: 'bozza' | 'inviato') => {
    const qty = perElement(f.tipo) ? Math.max(1, f.elementi.length) : 1
    const files: OrderFile[] = []
    const now = new Date().toISOString()
    if (f.impronta === 'digitale') FILE_SLOTS.forEach((sl) => { const x = f.slots[sl.key]; if (x) files.push({ id: `f_${sl.key}_${Math.random().toString(36).slice(2, 6)}`, nome: x.nome, tipo: x.nome.toLowerCase().endsWith('.ply') ? 'PLY' : 'STL', versione: 1, data: now, sample: x.sample }) })
    f.foto.forEach((n, i) => files.push({ id: `f_ft${i}_${Math.random().toString(36).slice(2, 6)}`, nome: n, tipo: 'FOTO', versione: 1, data: now, nota: 'Foto del colore' }))
    const prom = f.richiesta ? atDay(f.richiesta, '12:00') : apptDate ?? est.date
    const stimata = new Date(est.date); stimata.setHours(12, 0, 0, 0)
    const medico = DOCTORS.find((d) => d.id === f.medicoId)
    const base: Omit<LabOrder, 'id' | 'codice' | 'eventi'> & { eventi?: LabOrder['eventi'] } = {
      clienteId: 'dentec', origine: 'clinica', pazienteId: f.pazienteId, pazienteCodice: paz ? paz.cognome.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() + paz.nome[0].toUpperCase() : '—',
      medicoId: f.medicoId, medicoNome: medico?.nome ?? '', tipo: f.tipo, elementi: f.elementi, pilastri: f.tipo === 'ponte' ? f.pilastri : undefined,
      materiale: f.materiale, colore: f.colore, coloreMoncone: f.coloreMoncone || undefined, margine: f.margine, ritenzione: f.ritenzione,
      implantare: implantOn ? f.impl : undefined, impronta: f.impronta, ritiroImpronta: f.impronta === 'tradizionale' ? atDay(f.ritiro, '10:00').toISOString() : undefined,
      prove: f.prove, urgenza: f.urgenza, stato, creato: now, promessa: prom.toISOString(), stimata: stimata.toISOString(), apptId: undefined,
      note: f.note, annotazioni: f.annotazioni, alertClinici: relevantAlerts.map((a) => `${ALERT_LABEL[a.kind]}: ${a.nota}`),
      tecnicoId: undefined, files, fasi: buildFasi(), materiali: [], esiti: [], designRichiesto: needsDesign(f.tipo),
      prezzo: Math.round(cat.prezzi.Interno * qty), costoInterno: Math.round(cat.prezzi.Interno * 0.7 * qty),
    }
    return base
  }
  const saveDraft = () => {
    const o = buildOrder('bozza')
    if (!f.pazienteId) { setSubmitted(true); toast('Per salvare la bozza scegli almeno il paziente.', 'amber'); return }
    if (draft) { s.patchOrder(draft.id, { ...o, stato: 'bozza' }); toast('Bozza aggiornata') }
    else { const id = s.addOrder(o); s.patchOrder(id, { apptId: f.apptMode === 'esistente' ? f.apptId : undefined }); toast('Bozza salvata: la trovi tra i lavori di laboratorio'); nav(`/clinica/prescrizione-lab?ordine=${id}`, { replace: true }) }
  }
  const send = () => {
    setSubmitted(true)
    if (errCount) { toast('Completa i campi evidenziati prima di inviare.', 'red'); document.getElementById('riepilogo-errori')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    let apptId = f.apptMode === 'esistente' ? f.apptId : undefined
    if (f.apptMode === 'nuovo') {
      apptId = s.addAppt({ pazienteId: f.pazienteId, medicoId: f.medicoId, poltrona: f.nuovo.poltrona, inizio: atDay(f.nuovo.data, f.nuovo.ora).toISOString(), durata: 30, tipo: f.nuovo.tipo, note: 'Creato dalla prescrizione al laboratorio' })
    }
    const o = buildOrder('inviato'); o.apptId = apptId
    let id: string
    if (draft) { s.patchOrder(draft.id, { ...o, stato: 'bozza' }); s.setOrderStatus(draft.id, 'inviato'); id = draft.id; if (apptId) s.patchAppt(apptId, { labOrderId: id }); s.notify({ titolo: 'Nuovo ordine in arrivo', testo: `${draft.codice} da ${o.medicoNome}`, link: '/laboratorio/posta', destinatari: ['resp_lab', 'titolare'], tono: 'blue' }) }
    else id = s.addOrder(o)
    if (f.apptMode === 'esistente' && f.moveTo && apptId) s.moveAppt(apptId, { inizio: f.moveTo })
    if (quote && voce) {
      useStore.getState().upsertQuote({ ...quote, alternative: quote.alternative.map((a) => ({ ...a, voci: a.voci.map((v) => (v.id === voce.id ? { ...v, labOrderId: id } : v)) })) })
    }
    const created = useStore.getState().orders.find((x) => x.id === id)!
    s.orderEvent(id, `Prescrizione digitale compilata da ${o.medicoNome}${apptId ? ' con appuntamento collegato' : ''}`, 'nota')
    toast(`Prescrizione ${created.codice} inviata al laboratorio`)
    setDone(created)
  }

  if (!canSend) return <><PageHeader title="Prescrizione al laboratorio" /><Card><EmptyState icon={<ShieldAlert className="h-8 w-8" />} title="Non hai i permessi per prescrivere" text="La prescrizione digitale è riservata a odontoiatri e direzione sanitaria." /></Card></>

  if (done) {
    const live = orders.find((o) => o.id === done.id) ?? done
    return (
      <div className="mx-auto max-w-2xl pt-6">
        <Card>
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" aria-hidden />
            <h1 className="text-xl font-semibold">Prescrizione inviata al laboratorio</h1>
            <div className="text-3xl font-bold tracking-tight">{live.codice}</div>
            <OrderStatusPill s={live.stato} />
            <p className="max-w-md text-sm text-sub">{ORDER_TYPE_LABEL[live.tipo]} per {pName(paz)} · pronto stimato <b>{fmtDate(live.stimata)}</b>. L’ordine è già nella posta in arrivo del laboratorio, con file, colore, alert clinici e appuntamento collegato.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Link to={`/laboratorio/lavori/${live.id}`}><Button variant="accent" icon={<FileText className="h-4 w-4" />}>Apri il lavoro</Button></Link>
              <Link to={`/clinica/pazienti/${live.pazienteId}/lavori`}><Button>Fascicolo del paziente (lavori)</Button></Link>
              <Button onClick={() => { setDone(null); setSubmitted(false); nav('/clinica/prescrizione-lab', { replace: true }); setF((p) => ({ ...p, elementi: [], pilastri: [], colore: '', note: '', annotazioni: undefined, slots: {}, foto: [], alertConfirm: false })) }}>Nuova prescrizione</Button>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  const Err = ({ k }: { k: string }) => (submitted && errors[k] ? <p role="alert" className="mt-1 text-xs font-medium text-red-600">{errors[k]}</p> : null)
  const bad = (k: string) => submitted && !!errors[k]
  const assignFiles = (files: File[]) => {
    const next = { ...f.slots }
    files.forEach((file) => {
      const n = file.name.toLowerCase()
      const key = n.includes('scan') ? 'scan' : n.includes('mors') || n.includes('bite') ? 'morso' : n.includes('inf') || n.includes('low') ? 'inf' : n.includes('sup') || n.includes('upp') ? 'sup' : FILE_SLOTS.find((sl) => !next[sl.key] && sl.key !== 'scan')?.key
      const sl = FILE_SLOTS.find((x) => x.key === key)
      if (sl) next[sl.key] = { nome: file.name, sample: sl.sample }
    })
    set('slots', next)
  }
  const changeTipo = (t: LabOrderType) => {
    const c = catalogOf(t)
    setF((p) => ({ ...p, tipo: t, materiale: c.materiali[0], prove: c.prove, pilastri: [], ritenzione: t === 'barra_impianti' ? 'avvitata' : p.ritenzione, nuovo: { ...p.nuovo, tipo: c.prove.length ? 'prova' : 'consegna' } }))
  }
  const pickPatient = (id: string) => {
    const p = patients.find((x) => x.id === id)
    setF((x) => ({ ...x, pazienteId: id, includeAlert: (p?.alerts ?? []).map(() => true), alertConfirm: false, medicoId: x.medicoId || p?.medicoId || '', apptId: '', apptMode: 'nessuno', moveTo: undefined }))
  }

  return (
    <div>
      <PageHeader title="Prescrizione al laboratorio" crumbs={[{ label: 'Clinica', to: '/clinica' }, { label: 'Lavori di laboratorio', to: '/clinica/lavori-lab' }, { label: draft ? `Bozza ${draft.codice}` : 'Nuova prescrizione' }]}
        sub="Sostituisce il cedolino cartaceo: tutto ciò che serve al tecnico, verificato prima dell’invio."
        actions={<>{quote && <Badge tone="blue">Da piano di cura: {voce?.voce ?? quote.titolo}</Badge>}{draft && <Badge>Bozza {draft.codice}</Badge>}</>} />

      {submitted && errCount > 0 && (
        <div id="riepilogo-errori" role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100">
          <div className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" aria-hidden />L’invio è bloccato: {errCount} element{errCount === 1 ? 'o' : 'i'} da completare</div>
          <ul className="list-disc pl-6">{Object.entries(errors).map(([k, m]) => <li key={k}>{m}</li>)}</ul>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {/* 1 PERSONE */}
          <Section n={1} title="Persone">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <span className="mb-1 block text-xs font-medium text-sub">Paziente (collegato al fascicolo)</span>
                <Combobox placeholder="Cerca paziente…" value={f.pazienteId} onChange={pickPatient} options={patients.map((p) => ({ value: p.id, label: pName(p), sub: p.citta }))} />
                <Err k="paziente" />
              </div>
              <Field label="Medico prescrittore" error={submitted ? errors.medico : undefined}>
                <Select value={f.medicoId} aria-invalid={bad('medico') || undefined} onChange={(e) => set('medicoId', e.target.value)}><option value="">Scegli…</option>{DOCTORS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select>
              </Field>
            </div>
            {paz && (
              <div className={cn('rounded-md border p-3', paz.alerts.length ? 'border-red-300 bg-red-50/60 dark:border-red-900 dark:bg-red-950/30' : 'border-line bg-muted/40')}>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-sub">Alert clinici del paziente</div>
                {paz.alerts.length === 0 ? <p className="text-sm text-sub">Nessun alert clinico registrato.</p> : (
                  <div className="space-y-2">
                    {paz.alerts.map((a, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-3">
                        <Checkbox checked={f.includeAlert[i] ?? true} onChange={(e) => setF((p) => ({ ...p, includeAlert: p.includeAlert.map((v, k) => (k === i ? e.target.checked : v)) }))} label={<span>Includi nell’ordine</span>} />
                        <ClinicalAlerts alerts={[a]} />
                      </div>
                    ))}
                    <Checkbox checked={f.alertConfirm} onChange={(e) => set('alertConfirm', e.target.checked)} aria-invalid={bad('alert') || undefined} label={<b>Confermo di aver verificato gli alert clinici e che quelli rilevanti sono riportati</b>} />
                    <Err k="alert" />
                  </div>
                )}
              </div>
            )}
          </Section>

          {/* 2 LAVORO */}
          <Section n={2} title="Lavoro">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Tipo di lavoro"><Select value={f.tipo} onChange={(e) => changeTipo(e.target.value as LabOrderType)}>{CATALOG.map((c) => <option key={c.tipo} value={c.tipo}>{c.nome}</option>)}</Select></Field>
              <Field label="Materiale"><Select value={f.materiale} onChange={(e) => set('materiale', e.target.value)}>{cat.materiali.map((m) => <option key={m}>{m}</option>)}</Select></Field>
            </div>
            <div aria-invalid={bad('elementi') || undefined} className={cn('rounded-md border p-3', bad('elementi') ? 'border-red-500' : 'border-line')}>
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-sub"><span>Elementi {f.tipo === 'ponte' && '(pilastri in blu scuro, intermedi in colore accento)'}</span>
                <span className="flex items-center gap-2">{f.elementi.length > 0 && <Badge tone="blue">{f.elementi.length} selezionat{f.elementi.length === 1 ? 'o' : 'i'}</Badge>}{f.elementi.length > 0 && <button type="button" className="font-medium text-accent hover:underline" onClick={() => setF((p) => ({ ...p, elementi: [], pilastri: [] }))}>Azzera</button>}</span></div>
              <div className="overflow-x-auto"><div className="mx-auto w-max"><ToothPicker bridge={f.tipo === 'ponte'} value={f.elementi} pilastri={f.pilastri} onChange={(v) => setF((p) => ({ ...p, elementi: v, pilastri: p.pilastri.filter((x) => v.includes(x)) }))} onPilastri={(v) => set('pilastri', v)} /></div></div>
              {f.tipo === 'ponte' && <p className="mt-1 text-xs text-sub">Maiusc + clic su un elemento per rimuoverlo dal ponte.</p>}
              <Err k="elementi" />
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-sub">Colore dentale</span>
              <ColorPicker value={f.colore} onChange={(v) => set('colore', v)} invalid={bad('colore')} />
              <Err k="colore" />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <span className="mb-1 block text-xs font-medium text-sub">Colore del moncone</span>
                <div className="flex flex-wrap gap-1.5">{['—', ...STUMP_COLORS].map((c) => { const v = c === '—' ? '' : c; return <button key={c} type="button" aria-pressed={f.coloreMoncone === v} onClick={() => set('coloreMoncone', v)} className={cn('h-8 min-w-8 rounded-md border px-2 text-xs font-semibold', f.coloreMoncone === v ? 'border-accent bg-accent text-white' : 'border-line hover:border-accent')}>{c}</button> })}</div>
              </div>
              <div>
                <span className="mb-1 block text-xs font-medium text-sub">Foto del colore</span>
                <FileDropzone accept="image/*" label="Aggiungi foto del colore" hint="Foto con scala colore accanto al dente" onFiles={(fl) => set('foto', [...f.foto, ...fl.map((x) => x.name)])} />
                <p className="mt-1 text-xs text-sub">Guida di scatto: luce naturale o flash con polarizzatore, dente umido, scala colore vicino al dente alla stessa distanza, inquadratura frontale + una laterale.</p>
              </div>
            </div>
          </Section>

          {/* 3 DETTAGLI TECNICI */}
          <Section n={3} title="Dettagli tecnici">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Tipo di margine / preparazione"><Select value={f.margine} onChange={(e) => set('margine', e.target.value)}>{MARGINI.map((m) => <option key={m}>{m}</option>)}</Select></Field>
              <div><span className="mb-1 block text-xs font-medium text-sub">Ritenzione</span>
                <div className="flex gap-4 pt-1.5"><Radio name="rit" checked={f.ritenzione === 'cementata'} onChange={() => set('ritenzione', 'cementata')} label="Cementata" /><Radio name="rit" checked={f.ritenzione === 'avvitata'} onChange={() => set('ritenzione', 'avvitata')} label="Avvitata" /></div></div>
            </div>
            <Switch checked={implantOn} onChange={(v) => { set('suImpianti', v); if (!v && f.ritenzione === 'avvitata') set('ritenzione', 'cementata') }} label="Lavoro su impianti" />
            {implantOn && (
              <div className="rounded-md border border-line bg-muted/30 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-sub">Dati implantari</div>
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="Sistema implantare"><Select value={f.impl.sistema} onChange={(e) => set('impl', { ...f.impl, sistema: e.target.value })}>{IMPLANT_SYSTEMS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
                  <Field label="Diametro (mm)"><Select value={f.impl.diametro} onChange={(e) => set('impl', { ...f.impl, diametro: e.target.value })}>{['3.3', '3.5', '4.1', '4.3', '4.8', '5.0'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
                  <Field label="Piattaforma"><Select value={f.impl.piattaforma} onChange={(e) => set('impl', { ...f.impl, piattaforma: e.target.value })}>{['NP', 'RC', 'WP', 'Standard', 'Wide'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
                  <Field label="Connessione"><Select value={f.impl.connessione} onChange={(e) => set('impl', { ...f.impl, connessione: e.target.value })}>{['Conica interna', 'Esagono interno', 'Esagono esterno', 'Trilobata'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
                  <Field label="Abutment"><Select value={f.impl.abutment} onChange={(e) => set('impl', { ...f.impl, abutment: e.target.value })}>{['Ti-base', 'Multi-unit', 'Abutment personalizzato', 'Pilastro prefabbricato'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
                  <div className="flex items-end pb-2"><Checkbox checked={f.impl.scanbody} onChange={(e) => set('impl', { ...f.impl, scanbody: e.target.checked })} label="Scanbody presente nella scansione" /></div>
                </div>
              </div>
            )}
          </Section>

          {/* 4 IMPRONTA */}
          <Section n={4} title="Impronta">
            <div className="flex gap-6"><Radio name="imp" checked={f.impronta === 'digitale'} onChange={() => set('impronta', 'digitale')} label="Digitale (scansione intraorale STL/PLY)" /><Radio name="imp" checked={f.impronta === 'tradizionale'} onChange={() => set('impronta', 'tradizionale')} label="Tradizionale (ritiro fisico)" /></div>
            {f.impronta === 'digitale' ? (
              <div className="space-y-3">
                <FileDropzone accept=".stl,.ply" label="Trascina qui le scansioni STL / PLY" hint="Il nome file aiuta ad assegnarle: sup, inf, morso, scanbody" onFiles={assignFiles} />
                <div className="grid gap-2 sm:grid-cols-2">
                  {FILE_SLOTS.map((sl) => {
                    const v = f.slots[sl.key]
                    return (
                      <div key={sl.key} className={cn('flex items-center gap-2 rounded-md border p-2 text-sm', v ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/30' : 'border-line')}>
                        <span className={cn('flex h-6 w-6 items-center justify-center rounded-full', v ? 'bg-emerald-600 text-white' : 'bg-muted text-sub')}>{v ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}</span>
                        <span className="min-w-0 flex-1"><span className="block font-medium">{sl.label}</span><span className="block truncate text-xs text-sub">{v ? v.nome : 'Non caricato'}</span></span>
                        {v ? <Button size="sm" variant="ghost" onClick={() => set('slots', { ...f.slots, [sl.key]: undefined })}>Rimuovi</Button> : <Button size="sm" onClick={() => set('slots', { ...f.slots, [sl.key]: { nome: sl.nome, sample: sl.sample } })}>Usa file di esempio</Button>}
                      </div>
                    )
                  })}
                </div>
                {['file', 'morso', 'scanbody'].map((k) => <Err key={k} k={k} />)}
              </div>
            ) : (
              <div className="max-w-xs"><Field label="Data di ritiro dell’impronta fisica" error={submitted ? errors.ritiro : undefined}><Input type="date" value={f.ritiro} invalid={bad('ritiro')} onChange={(e) => set('ritiro', e.target.value)} /></Field>
                <p className="mt-1 text-xs text-sub">Il laboratorio passerà a ritirare impronta e modelli in clinica.</p></div>
            )}
          </Section>

          {/* 5 PROVE */}
          <Section n={5} title="Prove richieste" hint="ogni prova aggiunge una tappa al flusso e circa 2 giorni">
            {cat.prove.length === 0 ? <p className="text-sm text-sub">Per “{cat.nome}” il catalogo non prevede prove.</p> : (
              <div className="flex flex-wrap gap-4">{cat.prove.map((p) => <Checkbox key={p} checked={f.prove.includes(p)} onChange={(e) => set('prove', e.target.checked ? [...f.prove, p] : f.prove.filter((x) => x !== p))} label={p} />)}</div>
            )}
            <div>
              <div className="mb-1.5 text-xs font-medium text-sub">Sequenza delle tappe</div>
              <ol className="flex flex-wrap items-center gap-1.5 text-xs">
                {stepsPreview(f.prove, f.impronta === 'digitale').map((t, i, a) => (
                  <li key={i} className="flex items-center gap-1.5"><span className={cn('rounded-full px-2.5 py-1 font-medium ring-1 ring-inset', f.prove.includes(t) ? 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950 dark:text-violet-200 dark:ring-violet-800' : 'bg-muted text-ink ring-line')}>{i + 1}. {t}</span>{i < a.length - 1 && <span className="text-sub">→</span>}</li>
                ))}
              </ol>
            </div>
          </Section>

          {/* 6 TEMPI */}
          <Section n={6} title="Tempi e appuntamento">
            <div role="radiogroup" aria-label="Appuntamento collegato" className="flex flex-wrap gap-5">
              <Radio name="am" checked={f.apptMode === 'esistente'} onChange={() => set('apptMode', 'esistente')} label={`Collega un appuntamento in agenda (${futureAppts.length})`} />
              <Radio name="am" checked={f.apptMode === 'nuovo'} onChange={() => set('apptMode', 'nuovo')} label="Crea al volo" />
              <Radio name="am" checked={f.apptMode === 'nessuno'} onChange={() => setF((p) => ({ ...p, apptMode: 'nessuno', moveTo: undefined }))} label="Nessun appuntamento per ora" />
            </div>
            {f.apptMode === 'esistente' && (
              !f.pazienteId ? <p className="text-sm text-sub">Scegli prima il paziente.</p> :
              futureAppts.length === 0 ? <p className="text-sm text-sub">Il paziente non ha appuntamenti futuri di prova, consegna o cementazione: usa “Crea al volo”.</p> : (
                <div className="space-y-1.5">
                  {futureAppts.map((a) => {
                    const w = apptLabWarning(a, a.labOrderId ? orders.find((o) => o.id === a.labOrderId) : undefined)
                    return (
                      <label key={a.id} className={cn('flex cursor-pointer items-center gap-3 rounded-md border p-2.5 text-sm', f.apptId === a.id ? 'border-accent bg-accent-soft' : 'border-line hover:bg-muted/50')}>
                        <input type="radio" name="appt" className="accent-[rgb(var(--accent))]" checked={f.apptId === a.id} onChange={() => setF((p) => ({ ...p, apptId: a.id, moveTo: undefined }))} />
                        <span className="flex-1"><b>{APPT_KIND_LABEL[a.tipo]}</b> · {fmtLong(a.inizio)} alle {fmtDateTime(a.inizio).slice(-5)} · {a.poltrona}</span>
                        {a.labOrderId && w.level === 'ok' && <Badge tone="green">già collegato a un lavoro</Badge>}
                      </label>
                    )
                  })}
                  <Err k="appt" />
                  {f.moveTo && <p className="text-xs font-medium text-accent">Alla conferma l’appuntamento verrà spostato al {fmtDateTime(f.moveTo)} (il laboratorio sarà avvisato).</p>}
                </div>
              )
            )}
            {f.apptMode === 'nuovo' && (
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Tipo"><Select value={f.nuovo.tipo} onChange={(e) => set('nuovo', { ...f.nuovo, tipo: e.target.value as Form['nuovo']['tipo'] })}>{PROVA_TIPOS.map((t) => <option key={t} value={t}>{APPT_KIND_LABEL[t]}</option>)}</Select></Field>
                <Field label="Data"><Input type="date" value={f.nuovo.data} onChange={(e) => set('nuovo', { ...f.nuovo, data: e.target.value })} /></Field>
                <Field label="Ora"><TimePicker value={f.nuovo.ora} onChange={(e) => set('nuovo', { ...f.nuovo, ora: e.target.value })} /></Field>
                <Field label="Poltrona"><Select value={f.nuovo.poltrona} onChange={(e) => set('nuovo', { ...f.nuovo, poltrona: e.target.value })}>{POLTRONE.map((p) => <option key={p}>{p}</option>)}</Select></Field>
                <div className="md:col-span-4"><Err k="appt" /></div>
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Data di consegna richiesta" hint="Lascia vuoto per usare la data dell’appuntamento o la stima"><Input type="date" value={f.richiesta} onChange={(e) => set('richiesta', e.target.value)} /></Field>
              <div><span className="mb-1 block text-xs font-medium text-sub">Urgenza</span>
                <div className="flex gap-4 pt-1.5"><Radio name="urg" checked={f.urgenza === 'normale'} onChange={() => set('urgenza', 'normale')} label="Normale" /><Radio name="urg" checked={f.urgenza === 'urgente'} onChange={() => set('urgenza', 'urgente')} label="Urgente (priorità in coda)" /></div></div>
            </div>
          </Section>

          {/* 7 COMUNICAZIONE */}
          <Section n={7} title="Comunicazione col tecnico">
            <Field label="Note per il tecnico"><Textarea value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="Es. riprodurre translucenza incisale, attenzione al contatto con l’antagonista…" /></Field>
            <div><div className="mb-1.5 text-xs font-medium text-sub">Annotazioni disegnate su foto o screenshot</div>
              <AnnotationCanvas saved={!!f.annotazioni?.startsWith('data:')} onSave={(d) => { set('annotazioni', d); toast('Annotazione allegata alla prescrizione') }} /></div>
          </Section>
        </div>

        {/* COLONNA DESTRA */}
        <aside className="space-y-3 xl:sticky xl:top-4 xl:self-start" aria-label="Verifica e invio">
          <Card title="Verifica di fattibilità" actions={<Badge tone={worst === 'ok' ? 'green' : worst === 'amber' ? 'amber' : 'red'}>{worst === 'ok' ? 'Fattibile' : worst === 'amber' ? 'Attenzione' : 'Non fattibile'}</Badge>}>
            <div className="text-xs text-sub">Pronto stimato</div>
            <div className="text-2xl font-semibold tabular-nums">{fmtDate(est.date)}</div>
            <div className="text-xs text-sub">{fmtLong(est.date)}</div>
            <dl className="mt-2 space-y-0.5 text-xs">
              <div className="flex justify-between"><dt className="text-sub">Lavorazione standard (fasi)</dt><dd>{est.base} gg</dd></div>
              <div className="flex justify-between"><dt className="text-sub">Prove ({f.prove.length} × 2 gg)</dt><dd>{est.prove} gg</dd></div>
              <div className="flex justify-between"><dt className="text-sub">Carico lab ({est.attivi} ordini / cap. {est.capacita})</dt><dd className={est.carico > 0 ? 'font-semibold text-amber-700' : ''}>{est.carico > 0 ? `+${est.carico}` : '0'} gg</dd></div>
              {est.urgenzaBonus > 0 && <div className="flex justify-between"><dt className="text-sub">Priorità urgente</dt><dd>−{est.urgenzaBonus} gg</dd></div>}
            </dl>
            <p className="mt-1 text-[11px] text-sub">Le domeniche non sono lavorative.</p>
            <div className="mt-3 space-y-2">
              {feas.length === 0 && <p className="text-xs text-sub">Collega un appuntamento o indica una data richiesta per confrontarla con la stima.</p>}
              {feas.map((x, i) => (
                <div key={i} role={x.level === 'ok' ? undefined : 'alert'} className={cn('rounded-md border p-2 text-xs', x.level === 'red' ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100' : x.level === 'amber' ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100' : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100')}>
                  {x.msg}
                  {x.fix && <div className="mt-1.5"><Button size="sm" variant="accent" onClick={x.fix.run}>{x.fix.label}</Button></div>}
                </div>
              ))}
            </div>
          </Card>

          <Card title={<span className="flex items-center gap-1.5"><ClipboardCheck className="h-4 w-4" aria-hidden />Checklist prima dell’invio</span>}>
            <ul className="space-y-1.5 text-sm">{checks.map((c, i) => <li key={i} className="flex items-start gap-2"><span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white', c.ok ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600')}>{c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}</span><span className={c.ok ? '' : 'text-sub'}>{c.t}</span></li>)}</ul>
          </Card>

          <Card title="Riepilogo">
            <dl className="text-sm">
              <div className="flex justify-between py-0.5"><dt className="text-sub">Paziente</dt><dd className="font-medium">{paz ? pName(paz) : '—'}</dd></div>
              <div className="flex justify-between py-0.5"><dt className="text-sub">Lavoro</dt><dd className="font-medium">{cat.nome} {f.elementi.length > 0 && `(${f.elementi.slice().sort((a, b) => a - b).join(', ')})`}</dd></div>
              <div className="flex justify-between py-0.5"><dt className="text-sub">Materiale / colore</dt><dd className="font-medium">{f.materiale} · {f.colore || '—'}</dd></div>
              <div className="flex justify-between py-0.5"><dt className="text-sub">Valore (listino Interno)</dt><dd className="font-medium">{eur(Math.round(cat.prezzi.Interno * (perElement(f.tipo) ? Math.max(1, f.elementi.length) : 1)))}</dd></div>
            </dl>
          </Card>

          <div className="flex gap-2">
            <Button className="flex-1" icon={<Save className="h-4 w-4" />} onClick={saveDraft}>Salva bozza</Button>
            <Button className="flex-1" variant="accent" icon={<Send className="h-4 w-4" />} onClick={send}>Invia al laboratorio</Button>
          </div>
          <p className="text-center text-[11px] text-sub">Se qualcosa manca l’invio resta bloccato; la bozza si può salvare sempre.</p>
        </aside>
      </div>
    </div>
  )
}
