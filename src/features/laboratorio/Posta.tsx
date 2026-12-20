import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, FileText, HelpCircle, Inbox, MessageSquare, Plus, Send, X, XCircle } from 'lucide-react'
import { addDays, format, parseISO } from 'date-fns'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, Select, Textarea, Tabs } from '@/components/ui/base'
import { FileDropzone, PageHeader } from '@/components/domain/misc'
import { OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { ToothPicker } from '@/components/domain/Odontogram'
import { StlViewer } from '@/components/domain/StlViewer'
import { StlThumb } from '@/components/domain/StlThumb'
import { allowedOrderTransitions } from '@/domain/machines'
import type { LabOrder, LabOrderType } from '@/domain/types'
import { CATALOG, CLIENTS, ORDER_TYPE_LABEL, STAFF, TECHS } from '@/mocks/base'
import { ago, fmtDate, fmtDateTime } from '@/lib/dates'
import { clientName, staffName, useCan } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { AlertChips, byPriority, estimateReady, INBOX, orderSources, orderWorks, UrgBadge, usePatientLabel, useVisibleOrders } from './_lavoro/shared'
import { defaultFasi } from './_lavoro/phases'

const ORIGIN_LABEL: Record<LabOrder['origine'], string> = { clinica: 'Prescrizione clinica Dentec', portale: 'Portale studi', manuale: 'Inserimento manuale (cedolino)' }
const dayInput = (iso: string) => iso.slice(0, 10)

/* ───────── Checklist di verifica ───────── */
interface Check { key: string; label: string; auto: boolean; detail: string }
function autoChecks(o: LabOrder): Check[] {
  const digital = o.impronta === 'digitale'
  const filesOk = digital ? o.files.some((f) => f.tipo === 'STL' || f.tipo === 'PLY') : !!o.ritiroImpronta || o.files.some((f) => f.tipo === 'FOTO')
  const missing: string[] = []
  if (!o.elementi.length) missing.push('elementi')
  if (!o.colore) missing.push('colore')
  if (!o.materiale) missing.push('materiale')
  if (!o.margine) missing.push('margine')
  if (o.implantare && !o.implantare.scanbody) missing.push('scanbody')
  if (o.tipo === 'ponte' && !(o.pilastri?.length)) missing.push('pilastri')
  const est = estimateReady(o); const prom = parseISO(o.promessa)
  const feasible = est <= prom
  return [
    { key: 'file', label: 'File leggibili e completi', auto: filesOk, detail: filesOk ? (digital ? `${o.files.filter((f) => f.tipo === 'STL' || f.tipo === 'PLY').length} scansioni presenti` : 'Impronta/foto presente') : digital ? 'Nessuna scansione STL/PLY allegata' : 'Impronta fisica non ancora ritirata né fotografata' },
    { key: 'dati', label: 'Dati di prescrizione completi', auto: missing.length === 0, detail: missing.length ? `Mancano: ${missing.join(', ')}` : 'Elementi, materiale, colore e margine presenti' },
    { key: 'data', label: 'Data richiesta fattibile', auto: feasible, detail: feasible ? `Stima ${fmtDate(est)} entro la data richiesta ${fmtDate(prom)}` : `Stima ${fmtDate(est)} oltre la data richiesta ${fmtDate(prom)}: proponi una nuova data` },
  ]
}

/* ───────── Wizard inserimento manuale ───────── */
function ManualWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addOrder = useStore((s) => s.addOrder); const nav = useNavigate()
  const externals = CLIENTS.filter((c) => !c.interno)
  const [step, setStep] = useState(0)
  const [photo, setPhoto] = useState<string[]>([])
  const [f, setF] = useState({ cliente: externals[0].id, medico: externals[0].medici[0], cod: '', tipo: 'corona' as LabOrderType, mat: CATALOG[0].materiali[0], colore: 'A2', urg: 'normale' as 'normale' | 'urgente', data: format(addDays(new Date(), 8), 'yyyy-MM-dd'), note: '' })
  const [elem, setElem] = useState<number[]>([]); const [err, setErr] = useState('')
  const cli = CLIENTS.find((c) => c.id === f.cliente)!; const cat = CATALOG.find((c) => c.tipo === f.tipo)!
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  useEffect(() => { if (open) { setStep(0); setPhoto([]); setElem([]); setErr('') } }, [open])
  const submit = () => {
    if (!f.cod.trim()) return setErr('Indica il codice paziente riportato sul cedolino.')
    if (!elem.length) return setErr('Seleziona almeno un elemento dentale.')
    const lst = cli.listino === 'A' ? 'A' : 'B'; const qty = ['corona', 'faccetta', 'intarsio', 'ponte'].includes(f.tipo) ? elem.length : 1
    const prom = parseISO(f.data); prom.setHours(12, 0, 0, 0)
    const stima = estimateReady({ tipo: f.tipo, prove: cat.prove, urgenza: f.urg }); const stimata = stima > prom ? stima : prom
    const now = new Date().toISOString()
    const id = addOrder({
      clienteId: cli.id, origine: 'manuale', pazienteCodice: f.cod.trim().toUpperCase(), medicoNome: f.medico, tipo: f.tipo, elementi: [...elem].sort((a, b) => a - b),
      pilastri: f.tipo === 'ponte' ? [Math.min(...elem), Math.max(...elem)] : undefined, materiale: f.mat, colore: f.colore, margine: 'Da definire', ritenzione: 'cementata',
      impronta: 'tradizionale', ritiroImpronta: now, prove: cat.prove, urgenza: f.urg, stato: 'inviato', creato: now, promessa: prom.toISOString(), stimata: stimata.toISOString(),
      note: f.note || 'Trascritto da cedolino cartaceo.', alertClinici: [], designRichiesto: cli.approvazioneDesign && ['corona', 'ponte', 'faccetta', 'barra_impianti'].includes(f.tipo),
      files: [{ id: `f_${Date.now()}`, nome: photo[0] ? 'cedolino.jpg' : 'cedolino.jpg', tipo: 'FOTO', versione: 1, nota: 'Foto del cedolino cartaceo', data: now }],
      fasi: defaultFasi(), materiali: [], esiti: [], prezzo: Math.round(cat.prezzi[lst] * qty * (1 - cli.sconto / 100)), costoInterno: Math.round(cat.prezzi.Interno * 0.7 * qty),
      eventi: [{ id: `ev_${Date.now()}`, data: now, autore: 'Posta in arrivo', tipo: 'file', testo: 'Ordine inserito manualmente (cedolino cartaceo allegato)' }],
    })
    toast('Ordine manuale inserito in posta in arrivo'); onClose(); nav(`/laboratorio/posta?sel=${id}`)
  }
  return (
    <Modal open={open} onClose={onClose} wide title="Inserisci ordine manuale (cedolino cartaceo)"
      footer={<>{step > 0 && <Button onClick={() => setStep(step - 1)}>Indietro</Button>}<Button onClick={onClose}>Annulla</Button>{step === 0 ? <Button variant="accent" onClick={() => setStep(1)}>{photo.length ? 'Avanti: trascrivi i dati' : 'Salta la foto e trascrivi'}</Button> : <Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={submit}>Registra ordine</Button>}</>}>
      <ol className="mb-4 flex gap-2 text-xs font-medium">{['1 · Foto del cedolino', '2 · Trascrizione dei dati'].map((l, i) => <li key={l} className={cn('rounded-full px-3 py-1', step === i ? 'bg-accent text-white' : 'bg-muted text-sub')}>{l}</li>)}</ol>
      {step === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-sub">Per gli studi che usano ancora la carta: fotografa o scansiona il cedolino. Resta allegato all’ordine come file «cedolino.jpg».</p>
          <FileDropzone accept="image/*,.pdf" label="Trascina la foto del cedolino o clicca per scegliere" hint="JPG, PNG o PDF" multiple={false} onFiles={(fl) => setPhoto(fl.map((x) => x.name))} />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Studio"><Select value={f.cliente} onChange={(e) => { const c = CLIENTS.find((x) => x.id === e.target.value)!; set({ cliente: c.id, medico: c.medici[0] }) }}>{externals.map((c) => <option key={c.id} value={c.id}>{c.nome} — {c.citta}</option>)}</Select></Field>
          <Field label="Medico prescrittore"><Select value={f.medico} onChange={(e) => set({ medico: e.target.value })}>{cli.medici.map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Codice paziente (come da cedolino)" error={err.includes('codice') ? err : undefined}><Input value={f.cod} onChange={(e) => set({ cod: e.target.value })} placeholder="es. LOR-482" /></Field>
          <Field label="Tipo di lavoro"><Select value={f.tipo} onChange={(e) => { const t = e.target.value as LabOrderType; set({ tipo: t, mat: CATALOG.find((c) => c.tipo === t)!.materiali[0] }) }}>{CATALOG.map((c) => <option key={c.tipo} value={c.tipo}>{c.nome}</option>)}</Select></Field>
          <Field label="Materiale"><Select value={f.mat} onChange={(e) => set({ mat: e.target.value })}>{cat.materiali.map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Colore"><Select value={f.colore} onChange={(e) => set({ colore: e.target.value })}>{['A1', 'A2', 'A3', 'A3.5', 'B1', 'B2', 'C2', '1M1', '2M2', '3M2'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Urgenza"><Select value={f.urg} onChange={(e) => set({ urg: e.target.value as 'normale' | 'urgente' })}><option value="normale">Normale</option><option value="urgente">Urgente</option></Select></Field>
          <Field label="Data richiesta di consegna"><Input type="date" value={f.data} onChange={(e) => set({ data: e.target.value })} /></Field>
          <div className="md:col-span-2"><div className="mb-1 text-xs font-medium text-sub">Elementi {err.includes('elemento') && <span className="text-red-600">— {err}</span>}</div><ToothPicker value={elem} onChange={setElem} bridge={f.tipo === 'ponte'} onPilastri={() => undefined} /></div>
          <Field label="Note dal cedolino" className="md:col-span-2"><Textarea value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Trascrivi eventuali note scritte a mano" /></Field>
          {photo.length > 0 && <p className="text-xs text-sub md:col-span-2">Allegato: {photo[0]} (salvato come cedolino.jpg)</p>}
        </div>
      )}
    </Modal>
  )
}

/* ───────── Pagina ───────── */
export function Posta() {
  const orders = useVisibleOrders(); const role = useStore((s) => s.role); const messages = useStore((s) => s.messages)
  const { patchOrder, setOrderStatus, sendMessage, userId } = useStore()
  const canManual = useCan('lab.manuale'); const label = usePatientLabel(); const [sp, setSp] = useSearchParams(); const nav = useNavigate()
  const [wizard, setWizard] = useState(sp.get('nuovo') === '1')
  const [ticks, setTicks] = useState<Record<string, Record<string, boolean>>>({})
  const [modal, setModal] = useState<null | 'accetta' | 'chiarimenti' | 'rifiuta'>(null)
  const [tab, setTab] = useState('verifica')
  const [src, setSrc] = useState('tutte')
  const [tech, setTech] = useState(''); const [promessa, setPromessa] = useState(''); const [text, setText] = useState(''); const [err, setErr] = useState('')

  const inbox = useMemo(() => orders.filter((o) => INBOX.includes(o.stato) && (src === 'tutte' || o.origine === src)).sort(byPriority), [orders, src])
  const all = useMemo(() => orders.filter((o) => INBOX.includes(o.stato)), [orders])
  const selId = sp.get('sel') ?? inbox[0]?.id
  const o = orders.find((x) => x.id === selId && INBOX.includes(x.stato)) ?? inbox[0]
  useEffect(() => { if (sp.get('nuovo') === '1') setWizard(true) }, [sp])
  const closeWizard = () => { setWizard(false); if (sp.get('nuovo')) { const n = new URLSearchParams(sp); n.delete('nuovo'); setSp(n, { replace: true }) } }

  const canVerify = (x: LabOrder) => x.stato === 'in_verifica' ? true : allowedOrderTransitions(x.stato, role).some((t) => t.to === 'in_verifica')
  const canAccept = (x: LabOrder) => canVerify(x) && allowedOrderTransitions('in_verifica', role).some((t) => t.to === 'accettato')
  const canClar = (x: LabOrder) => canVerify(x) && allowedOrderTransitions('in_verifica', role).some((t) => t.to === 'sospeso')
  const canReject = (x: LabOrder) => allowedOrderTransitions(x.stato, role).some((t) => t.to === 'annullato')
  const toVerifica = (x: LabOrder) => { if (x.stato === 'inviato' || x.stato === 'sospeso') setOrderStatus(x.id, 'in_verifica') }
  const actor = STAFF.find((s) => s.id === userId)?.nome ?? 'Laboratorio'

  const openModal = (m: 'accetta' | 'chiarimenti' | 'rifiuta') => {
    if (!o) return
    setErr(''); setText(m === 'chiarimenti' ? (o.chiarimenti ?? '') : '')
    setTech(o.tecnicoId ?? TECHS[0].id); setPromessa(dayInput(o.promessa) > dayInput(new Date().toISOString()) ? dayInput(o.promessa) : format(addDays(new Date(), 5), 'yyyy-MM-dd')); setModal(m)
  }
  const accept = () => {
    if (!o) return
    const prom = parseISO(promessa); prom.setHours(12, 0, 0, 0)
    const est = estimateReady(o); const stimata = est > prom ? est : prom
    patchOrder(o.id, { tecnicoId: tech, promessa: prom.toISOString(), stimata: stimata.toISOString() })
    toVerifica(o); setOrderStatus(o.id, 'accettato', { nota: `Assegnato a ${staffName(tech)}, promessa ${fmtDate(prom)}` })
    toast(`${o.codice} accettato e assegnato a ${staffName(tech)}`); setModal(null)
  }
  const clarify = () => {
    if (!o) return
    if (!text.trim()) return setErr('Scrivi cosa serve al prescrittore.')
    patchOrder(o.id, { chiarimenti: text.trim() })
    toVerifica(o); if (useStore.getState().orders.find((x) => x.id === o.id)?.stato === 'in_verifica') setOrderStatus(o.id, 'sospeso')
    sendMessage({ contesto: 'ordine', refId: o.id, autore: actor, ruolo: 'lab', testo: `Richiesta di chiarimenti: ${text.trim()}` })
    toast(`Richiesta inviata a ${o.medicoNome}`, 'blue'); setModal(null)
  }
  const reject = () => {
    if (!o) return
    if (!text.trim()) return setErr('Il motivo del rifiuto è obbligatorio.')
    if (o.stato === 'sospeso') toVerifica(o)
    setOrderStatus(o.id, 'annullato', { motivo: text.trim() })
    sendMessage({ contesto: 'ordine', refId: o.id, autore: actor, ruolo: 'lab', testo: `Ordine rifiutato: ${text.trim()}` })
    toast(`${o.codice} rifiutato`, 'amber'); setModal(null)
  }

  const checks = o ? autoChecks(o) : []
  const manual = o ? ticks[o.id] ?? {} : {}
  const manualKeys = [{ key: 'allegati', label: 'Ho aperto e controllato gli allegati' }, { key: 'listino', label: 'Prezzo/listino verificato con lo studio' }]
  const msgs = o ? messages.filter((m) => m.contesto === 'ordine' && m.refId === o.id) : []
  const allGreen = checks.every((c) => c.auto)

  return (
    <div>
      <PageHeader title="Posta in arrivo" sub="Ordini da verificare: prescrizioni della clinica, portale studi e cedolini inseriti a mano"
        actions={canManual && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setWizard(true)}>Inserisci ordine manuale</Button>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {([['tutte', 'Tutte le fonti'], ['clinica', 'Clinica Dentec'], ['portale', 'Portale studi'], ['manuale', 'Manuale (carta)']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setSrc(k)} className={cn('rounded-full px-3 py-1 text-xs font-medium', src === k ? 'bg-accent text-white' : 'bg-muted text-sub hover:text-ink')}>{l}{k !== 'tutte' && <span className="ml-1 opacity-70">{all.filter((x) => x.origine === k).length}</span>}</button>
        ))}
      </div>
      {inbox.length === 0 ? (
        <Card><EmptyState icon={<Inbox className="h-10 w-10" />} title="Posta in arrivo vuota" text="Tutti gli ordini sono stati verificati. I nuovi ordini da clinica, portale o cedolino cartaceo compariranno qui." action={<Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setWizard(true)}>Inserisci ordine manuale</Button>} /></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(300px,380px)_1fr]">
          <ul className="space-y-2" aria-label="Ordini in arrivo">
            {inbox.map((x) => (
              <li key={x.id}>
                <button onClick={() => { const n = new URLSearchParams(sp); n.set('sel', x.id); setSp(n, { replace: true }) }} aria-current={o?.id === x.id} className={cn('w-full rounded-lg border bg-surface p-3 text-left shadow-card transition hover:border-accent', o?.id === x.id ? 'border-accent ring-1 ring-accent' : x.urgenza === 'urgente' ? 'border-red-300 dark:border-red-800' : 'border-line')}>
                  <div className="flex items-center justify-between gap-2"><span className="font-semibold">{x.codice}</span><OrderStatusPill s={x.stato} /></div>
                  <div className="mt-1 flex items-center gap-2"><StlThumb sample={x.files.find((f) => f.sample)?.sample} size={44} /><div className="min-w-0 text-xs"><div className="truncate font-medium">{ORDER_TYPE_LABEL[x.tipo]} · {x.elementi.slice(0, 4).join(', ')}</div><div className="truncate text-sub">{x.medicoNome}</div></div></div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5"><OriginBadge clienteId={x.clienteId} /><Badge tone="neutral">{ORIGIN_LABEL[x.origine]}</Badge><UrgBadge o={x} /></div>
                  <div className="mt-1.5 flex justify-between text-xs text-sub"><span>Richiesto per il {fmtDate(x.promessa)}</span><span>{ago(x.creato)}</span></div>
                </button>
              </li>
            ))}
          </ul>

          {o && (
            <Card title={<span className="inline-flex flex-wrap items-center gap-2">{o.codice}<OrderStatusPill s={o.stato} /><OriginBadge clienteId={o.clienteId} /><UrgBadge o={o} /></span>}
              actions={<Button size="sm" variant="ghost" onClick={() => nav(`/laboratorio/lavori/${o.id}`)}>Apri scheda completa</Button>}>
              <div className="space-y-4">
                <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  <div><span className="text-sub">Fonte:</span> <b>{ORIGIN_LABEL[o.origine]}</b></div>
                  <div><span className="text-sub">Studio:</span> <b>{clientName(o.clienteId)}</b></div>
                  <div><span className="text-sub">Prescrittore:</span> <b>{o.medicoNome}</b></div>
                  <div><span className="text-sub">Paziente:</span> <b>{label(o)}</b></div>
                  <div><span className="text-sub">Lavoro:</span> <b>{ORDER_TYPE_LABEL[o.tipo]}</b> · {o.elementi.join(', ')}</div>
                  <div><span className="text-sub">Materiale / colore:</span> {o.materiale} · {o.colore}</div>
                  <div><span className="text-sub">Impronta:</span> {o.impronta} · margine {o.margine}</div>
                  <div><span className="text-sub">Ricevuto:</span> {fmtDateTime(o.creato)}</div>
                </div>
                <AlertChips items={o.alertClinici} />
                {o.note && <p className="rounded-md bg-muted p-2.5 text-sm">{o.note}</p>}
                {o.chiarimenti && <p className="rounded-md bg-amber-50 p-2.5 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"><b>Chiarimenti richiesti:</b> {o.chiarimenti}</p>}

                <Tabs value={tab} onChange={setTab} tabs={[{ key: 'verifica', label: 'Checklist di verifica' }, { key: 'viewer', label: 'Anteprima 3D' }, { key: 'file', label: 'File', count: o.files.length }, { key: 'msg', label: 'Messaggi', count: msgs.length }]} />
                {tab === 'verifica' && (
                  <div className="space-y-2">
                    {checks.map((c) => (
                      <div key={c.key} className={cn('flex items-start gap-2 rounded-md border p-2.5 text-sm', c.auto ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40' : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40')}>
                        {c.auto ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />}
                        <div><div className="font-medium">{c.label} <span className="sr-only">{c.auto ? 'verificato' : 'non verificato'}</span></div><div className="text-xs text-sub">{c.detail}</div></div>
                      </div>
                    ))}
                    <div className="rounded-md border border-line p-2.5">
                      <div className="mb-1 text-xs font-semibold text-sub">Controlli manuali</div>
                      {manualKeys.map((m) => <div key={m.key} className="py-0.5"><Checkbox label={m.label} checked={!!manual[m.key]} onChange={(e) => setTicks({ ...ticks, [o.id]: { ...manual, [m.key]: e.target.checked } })} /></div>)}
                    </div>
                    <p className={cn('text-xs font-medium', allGreen ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300')}>{allGreen ? 'Tutti i controlli automatici sono superati: puoi accettare.' : 'Alcuni controlli non sono superati: richiedi chiarimenti o proponi una nuova data.'}</p>
                  </div>
                )}
                {tab === 'viewer' && <StlViewer sources={orderSources(o)} highlight={o.elementi} works={orderWorks(o)} height={240} mini />}
                {tab === 'file' && (
                  <ul className="space-y-1.5">{o.files.map((f) => <li key={f.id} className="flex items-center gap-2 rounded-md border border-line p-2 text-sm"><StlThumb sample={f.sample} size={40} /><span className="flex-1">{f.nome} <span className="text-xs text-sub">v{f.versione}{f.nota ? ` · ${f.nota}` : ''}</span></span><Badge>{f.tipo}</Badge></li>)}{!o.files.length && <li className="text-sm text-sub">Nessun file allegato.</li>}</ul>
                )}
                {tab === 'msg' && (
                  <ul className="space-y-1.5">{msgs.map((m) => <li key={m.id} className={cn('rounded-md p-2 text-sm', m.ruolo === 'lab' ? 'bg-accent-soft' : 'bg-muted')}><div className="text-xs text-sub">{m.autore} · {ago(m.data)}</div>{m.testo}</li>)}{!msgs.length && <li className="text-sm text-sub">Nessun messaggio in questo ordine.</li>}</ul>
                )}

                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                  {canAccept(o) && <Button variant="accent" icon={<Check className="h-4 w-4" />} onClick={() => openModal('accetta')}>Accetta</Button>}
                  {canClar(o) && <Button icon={<HelpCircle className="h-4 w-4" />} onClick={() => openModal('chiarimenti')}>Richiedi chiarimenti</Button>}
                  {o.stato === 'sospeso' && allowedOrderTransitions('sospeso', role).some((t) => t.to === 'in_verifica') && <Button icon={<ClipboardCheck className="h-4 w-4" />} onClick={() => { setOrderStatus(o.id, 'in_verifica'); toast('Chiarimenti ricevuti: ordine di nuovo in verifica', 'blue') }}>Chiarimenti ricevuti</Button>}
                  {o.stato === 'inviato' && canVerify(o) && <Button icon={<FileText className="h-4 w-4" />} onClick={() => { setOrderStatus(o.id, 'in_verifica'); toast('Ordine preso in verifica', 'blue') }}>Prendi in verifica</Button>}
                  {canReject(o) && <Button variant="danger" icon={<X className="h-4 w-4" />} onClick={() => openModal('rifiuta')}>Rifiuta</Button>}
                  {!canAccept(o) && !canReject(o) && <span className="inline-flex items-center gap-1 text-sm text-sub"><AlertTriangle className="h-4 w-4" />Il tuo ruolo può solo consultare questo ordine.</span>}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      <ManualWizard open={wizard} onClose={closeWizard} />

      <Modal open={modal === 'accetta'} onClose={() => setModal(null)} title={`Accetta ${o?.codice ?? ''}`} footer={<><Button onClick={() => setModal(null)}>Annulla</Button><Button variant="accent" onClick={accept}>Accetta e assegna</Button></>}>
        {o && <div className="space-y-3">
          <Field label="Tecnico assegnato"><Select value={tech} onChange={(e) => setTech(e.target.value)}>{TECHS.map((t) => <option key={t.id} value={t.id}>{t.nome} — {t.sub}</option>)}</Select></Field>
          <Field label="Data promessa" hint={`Stima di pronto del laboratorio: ${fmtDate(estimateReady(o))}`}><Input type="date" value={promessa} onChange={(e) => setPromessa(e.target.value)} /></Field>
          {parseISO(promessa) < estimateReady(o) && <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">La data promessa è prima della stima: il lavoro risulterà in ritardo. Considera di spostarla.</p>}
        </div>}
      </Modal>
      <Modal open={modal === 'chiarimenti'} onClose={() => setModal(null)} title="Richiedi chiarimenti" footer={<><Button onClick={() => setModal(null)}>Annulla</Button><Button variant="accent" icon={<MessageSquare className="h-4 w-4" />} onClick={clarify}>Invia richiesta</Button></>}>
        <Field label={`Messaggio per ${o?.medicoNome ?? 'il prescrittore'}`} error={err}><Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Es. Manca lo scanbody nella scansione inferiore." /></Field>
        <p className="mt-2 text-xs text-sub">L’ordine passa a «Sospeso per chiarimenti» e il messaggio arriva al prescrittore (agenda/portale).</p>
      </Modal>
      <Modal open={modal === 'rifiuta'} onClose={() => setModal(null)} title="Rifiuta ordine" footer={<><Button onClick={() => setModal(null)}>Annulla</Button><Button variant="danger" onClick={reject}>Rifiuta ordine</Button></>}>
        <Field label="Motivo del rifiuto (obbligatorio)" error={err}><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </Modal>
    </div>
  )
}
