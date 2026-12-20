import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Box, CalendarClock, CalendarSync, Repeat2 } from 'lucide-react'
import { addDays, parseISO, setHours, setMinutes } from 'date-fns'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Modal, Select, StatusStepper, Tabs, Textarea } from '@/components/ui/base'
import { PageHeader, Qr } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { allowedOrderTransitions, ORDER_FLOW, ORDER_STATES, type OrderStatus } from '@/domain/machines'
import { apptLabWarning } from '@/domain/sync'
import type { OrderFile } from '@/domain/types'
import { can } from '@/domain/roles'
import { APPT_KIND_LABEL, ORDER_TYPE_LABEL, STAFF } from '@/mocks/base'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { clientName, staffName } from '@/lib/helpers'
import { AlertChips, INBOX, UrgBadge, patientLabel } from './_lavoro/shared'
import { CadModal, TabFile, TabPrescrizione, TabViewer } from './_lavoro/TabsA'
import { TabDesign, TabFasi, TabMateriali, TabProve } from './_lavoro/TabsB'
import { TabCronologia, TabDocumenti, TabMessaggi } from './_lavoro/TabsC'
import { defaultFasi } from './_lavoro/phases'

const STEPPER_MAP: Partial<Record<OrderStatus, OrderStatus>> = { sospeso: 'in_verifica', design_approvazione: 'cad', in_prova: 'in_consegna', rientrato: 'in_consegna', bozza: 'inviato' }
const STEPS = ORDER_FLOW.map((k) => ({ key: k, label: ORDER_STATES[k].label.replace('Progettazione ', '').replace('Controllo ', 'Ctrl ') }))
const CAUSE = ['scansione/impronta', 'prescrizione', 'progettazione', 'produzione', 'clinica'] as const

export function LavoroDetail() {
  const { id } = useParams(); const nav = useNavigate(); const [sp, setSp] = useSearchParams()
  const o = useStore((s) => s.orders.find((x) => x.id === id))
  const role = useStore((s) => s.role); const patients = useStore((s) => s.patients); const appts = useStore((s) => s.appointments)
  const { setOrderStatus, moveAppt, addOrder, addNC, userId } = useStore()
  const [reason, setReason] = useState<null | OrderStatus>(null); const [text, setText] = useState(''); const [err, setErr] = useState('')
  const [resched, setResched] = useState(false); const [redo, setRedo] = useState(false); const [causa, setCausa] = useState<(typeof CAUSE)[number]>('produzione')
  const [cad, setCad] = useState<{ file?: OrderFile } | null>(null)

  if (!o) return <EmptyState title="Lavoro non trovato" text="Il lavoro richiesto non esiste o è stato rimosso." action={<Button onClick={() => nav('/laboratorio/lavori')}>Torna ai lavori</Button>} />
  if (role === 'odontoiatra' && o.clienteId !== 'dentec') return <EmptyState title="Lavoro non accessibile" text="Come odontoiatra puoi vedere solo i lavori della clinica Dentec." action={<Button onClick={() => nav('/laboratorio/lavori')}>Torna ai lavori</Button>} />

  const canFase = can(role, 'lab.fase'); const canPlan = can(role, 'lab.accetta')
  const appt = appts.find((a) => a.id === o.apptId || a.labOrderId === o.id)
  const w = appt ? apptLabWarning(appt, o) : undefined
  const orig = o.rifacimentoDi ? useStore.getState().orders.find((x) => x.id === o.rifacimentoDi) : undefined
  const trans = allowedOrderTransitions(o.stato, role)
  const showTab = sp.get('tab') ?? 'prescrizione'
  const goTab = (t: string) => { const n = new URLSearchParams(sp); n.set('tab', t); setSp(n, { replace: true }) }
  const msgCount = useStore.getState().messages.filter((m) => m.contesto === 'ordine' && m.refId === o.id).length
  const hasProve = o.prove.length > 0 || o.esiti.length > 0 || ['in_prova', 'rientrato'].includes(o.stato)
  const tabs = [
    { key: 'prescrizione', label: 'Prescrizione' }, { key: 'viewer', label: 'Arcata 3D' }, { key: 'file', label: 'File', count: o.files.length },
    { key: 'fasi', label: 'Fasi' }, { key: 'materiali', label: 'Materiali e lotti', count: o.materiali.length },
    ...(o.designRichiesto ? [{ key: 'design', label: 'Approvazione design' }] : []),
    ...(hasProve ? [{ key: 'prove', label: 'Prove', count: o.esiti.length || undefined }] : []),
    { key: 'messaggi', label: 'Messaggi', count: msgCount }, { key: 'documenti', label: 'Documenti' }, { key: 'cronologia', label: 'Cronologia' },
  ]

  const run = (to: OrderStatus, needsReason?: boolean) => {
    if (needsReason) { setText(''); setErr(''); setReason(to); return }
    if (INBOX.includes(o.stato) && (to === 'accettato' || to === 'sospeso')) { nav(`/laboratorio/posta?sel=${o.id}`); return }
    if (to === 'rientrato' || (o.stato === 'in_prova' && to === 'consegnato')) { goTab('prove'); toast('Registra l’esito della prova per proseguire', 'blue'); return }
    if (o.stato === 'design_approvazione') { goTab('design'); return }
    setOrderStatus(o.id, to); toast(`${o.codice} → ${ORDER_STATES[to].label}`)
  }
  const confirmReason = () => {
    if (!text.trim()) return setErr('Il motivo è obbligatorio.')
    setOrderStatus(o.id, reason!, { motivo: text.trim() }); toast(`${o.codice}: ${ORDER_STATES[reason!].label}`, 'amber'); setReason(null)
  }
  const newStart = () => {
    if (!appt) return undefined
    const base = w?.suggested ? parseISO(w.suggested) : addDays(parseISO(o.stimata), 1)
    const a = parseISO(appt.inizio); return setMinutes(setHours(base, a.getHours()), a.getMinutes()).toISOString()
  }
  const doRedo = () => {
    if (!text.trim()) return setErr('Indica il motivo del rifacimento.')
    const now = new Date().toISOString(); const prom = addDays(new Date(), 5); prom.setHours(12, 0, 0, 0)
    const { id: _i, codice: _c, eventi: _e, ...rest } = o; void _i; void _c; void _e
    const nid = addOrder({ ...rest, stato: 'accettato', creato: now, promessa: prom.toISOString(), stimata: prom.toISOString(), urgenza: 'urgente', apptId: undefined, ddtId: undefined, fatturaId: undefined, macchinaId: undefined, motivo: undefined, statoPrec: undefined, chiarimenti: undefined,
      files: o.files.map((f) => ({ ...f, id: `${f.id}_r` })), fasi: defaultFasi(o.tecnicoId), materiali: [], esiti: [], rifacimentoDi: o.id, rifacimentoCausa: causa, note: `Rifacimento di ${o.codice} (causa: ${causa}). ${text.trim()}`, prezzo: 0,
      eventi: [{ id: `ev_${Date.now()}`, data: now, autore: STAFF.find((s) => s.id === userId)?.nome ?? 'Laboratorio', tipo: 'nota', testo: `Rifacimento di ${o.codice}: ${text.trim()}` }] })
    addNC({ ordineId: o.id, causa, costo: o.costoInterno, responsabile: STAFF.find((s) => s.id === userId)?.nome ?? '—', azione: text.trim(), stato: 'aperta' })
    useStore.getState().orderEvent(o.id, `Rifacimento avviato (${causa}): nuovo lavoro creato; registrata non conformità`, 'nota')
    toast('Rifacimento creato e non conformità registrata', 'amber'); setRedo(false); nav(`/laboratorio/lavori/${nid}`)
  }

  const current = STEPPER_MAP[o.stato] ?? o.stato
  const special = ['sospeso', 'design_approvazione', 'in_prova', 'rientrato', 'annullato', 'bozza'].includes(o.stato)

  return (
    <div>
      <PageHeader title={<span className="inline-flex flex-wrap items-center gap-2">{o.codice}<OrderStatusPill s={o.stato} /><OriginBadge clienteId={o.clienteId} /><LateBadge o={o} /><UrgBadge o={o} /></span>}
        crumbs={[{ label: 'Laboratorio', to: '/laboratorio' }, { label: 'Lavori', to: '/laboratorio/lavori' }, { label: o.codice }]}
        sub={`${ORDER_TYPE_LABEL[o.tipo]} · elementi ${o.elementi.join(', ')}`}
        actions={<><Button variant="accent" icon={<Box className="h-4 w-4" />} onClick={() => goTab('viewer')}>Arcata 3D</Button>{canPlan && o.stato !== 'annullato' && !INBOX.includes(o.stato) && <Button icon={<Repeat2 className="h-4 w-4" />} onClick={() => { setText(''); setErr(''); setRedo(true) }}>Rifacimento</Button>}</>} />

      <Card className="mb-4">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
          <div className="space-y-3">
            <div className="grid gap-x-8 gap-y-1.5 text-sm sm:grid-cols-2 xl:grid-cols-3">
              <div><span className="text-sub">Studio:</span> <b>{clientName(o.clienteId)}</b></div>
              <div><span className="text-sub">Medico:</span> <b>{o.medicoNome}</b></div>
              <div><span className="text-sub">Paziente:</span> <b>{patientLabel(o, role, patients)}</b>{o.clienteId !== 'dentec' && <span className="ml-1 text-xs text-sub">(solo codice)</span>}</div>
              <div><span className="text-sub">Promessa:</span> <b>{fmtDate(o.promessa)}</b></div>
              <div><span className="text-sub">Stimata:</span> <b className={o.stimata > o.promessa ? 'text-red-700 dark:text-red-300' : ''}>{fmtDate(o.stimata)}</b></div>
              <div><span className="text-sub">Tecnico:</span> <b>{staffName(o.tecnicoId)}</b></div>
              {orig && <div className="sm:col-span-2"><span className="text-sub">Rifacimento di:</span> <Link className="font-semibold text-accent hover:underline" to={`/laboratorio/lavori/${orig.id}`}>{orig.codice}</Link> <Badge tone="amber">causa: {o.rifacimentoCausa}</Badge></div>}
              {o.motivo && o.stato === 'annullato' && <div className="sm:col-span-3 text-red-700 dark:text-red-300"><span className="text-sub">Motivo annullamento:</span> {o.motivo}</div>}
            </div>
            <AlertChips items={o.alertClinici} />
            {appt && (
              <div className={`flex flex-wrap items-center gap-2 rounded-md border p-2.5 text-sm ${w?.level === 'red' ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40' : w?.level === 'amber' ? 'border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40' : 'border-line bg-muted/40'}`}>
                <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
                <span><b>Appuntamento in clinica:</b> {APPT_KIND_LABEL[appt.tipo]} il {fmtDateTime(appt.inizio)}{w && w.level !== 'ok' && <> — <span className="font-medium">{w.msg}</span></>}</span>
                {w && w.level !== 'ok' && (can(role, 'agenda.edit') || can(role, 'lab.pianifica')) && <Button size="sm" variant="accent" icon={<CalendarSync className="h-3.5 w-3.5" />} onClick={() => setResched(true)}>Riprogramma appuntamento</Button>}
                {can(role, 'agenda.edit') && <Button size="sm" variant="ghost" onClick={() => nav(`/clinica/agenda?appt=${appt.id}`)}>Apri in agenda</Button>}
              </div>
            )}
          </div>
          <div className="flex items-start gap-3 lg:flex-col lg:items-center"><Qr value={`https://dentec.example/laboratorio/lavori/${o.codice}`} size={88} /><span className="text-xs text-sub">QR {o.codice}</span></div>
        </div>
        <div className="mt-4 border-t border-line pt-4">
          <StatusStepper steps={STEPS} current={o.stato === 'annullato' ? '' : current} tones={o.stato === 'in_prova' ? 'violet' : undefined} />
          {special && <div className="mt-2 flex items-center gap-2 text-sm"><span className="text-sub">Stato speciale:</span><OrderStatusPill s={o.stato} /></div>}
          <div className="mt-3 flex flex-wrap gap-2">
            {trans.length === 0 && <span className="text-sm text-sub">{o.stato === 'completato' || o.stato === 'annullato' ? 'Il lavoro è chiuso.' : 'Nessuna azione disponibile per il tuo ruolo in questa fase.'}</span>}
            {trans.map((t, i) => <Button key={t.to} variant={t.to === 'annullato' ? 'danger' : i === 0 ? 'accent' : 'secondary'} onClick={() => run(t.to, t.needsReason)}>{t.label}</Button>)}
          </div>
        </div>
      </Card>

      <Tabs tabs={tabs} value={tabs.some((t) => t.key === showTab) ? showTab : 'prescrizione'} onChange={goTab} className="mb-4" />
      {showTab === 'prescrizione' && <TabPrescrizione o={o} />}
      {showTab === 'viewer' && <TabViewer o={o} />}
      {showTab === 'file' && <TabFile o={o} canEdit={canFase} onCad={(f) => setCad({ file: f })} />}
      {showTab === 'fasi' && <TabFasi o={o} canEdit={canFase} />}
      {showTab === 'materiali' && <TabMateriali o={o} canEdit={canFase} />}
      {showTab === 'design' && o.designRichiesto && <TabDesign o={o} canEdit={canFase} />}
      {showTab === 'prove' && hasProve && <TabProve o={o} />}
      {showTab === 'messaggi' && <TabMessaggi o={o} />}
      {showTab === 'documenti' && <TabDocumenti o={o} />}
      {showTab === 'cronologia' && <TabCronologia o={o} />}

      {cad && <CadModal o={o} file={cad.file} onClose={() => setCad(null)} />}
      <Modal open={reason !== null} onClose={() => setReason(null)} title={reason ? ORDER_STATES[reason].label : ''} footer={<><Button onClick={() => setReason(null)}>Annulla</Button><Button variant="danger" onClick={confirmReason}>Conferma</Button></>}>
        <Field label="Motivo (obbligatorio)" error={err}><Textarea value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </Modal>
      <Modal open={redo} onClose={() => setRedo(false)} title={`Rifacimento di ${o.codice}`} footer={<><Button onClick={() => setRedo(false)}>Annulla</Button><Button variant="accent" onClick={doRedo}>Crea rifacimento</Button></>}>
        <div className="space-y-3">
          <Field label="Causa"><Select value={causa} onChange={(e) => setCausa(e.target.value as (typeof CAUSE)[number])}>{CAUSE.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</Select></Field>
          <Field label="Motivo (obbligatorio)" error={err}><Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Descrivi cosa non ha funzionato" /></Field>
          <p className="text-xs text-sub">Verrà creato un nuovo ordine urgente collegato a questo e registrata una non conformità nel modulo Qualità.</p>
        </div>
      </Modal>
      <ConfirmDialog open={resched} onClose={() => setResched(false)} title="Riprogramma appuntamento"
        text={appt && <>L’appuntamento «{APPT_KIND_LABEL[appt.tipo]}» passerà da <b>{fmtDateTime(appt.inizio)}</b> a <b>{newStart() ? fmtDateTime(newStart()!) : '—'}</b>. La scadenza del lavoro verrà aggiornata e il laboratorio notificato.</>}
        confirmLabel="Sposta appuntamento" onConfirm={() => { const n = newStart(); if (appt && n) { moveAppt(appt.id, { inizio: n }); toast('Appuntamento spostato e scadenza del lavoro aggiornata', 'blue') } }} />
    </div>
  )
}
