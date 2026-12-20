import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, Check, FlaskConical, Paperclip, Pencil, Repeat, Send } from 'lucide-react'
import { useStore } from '@/store'
import { Badge, Button, Card, EmptyState, FutureButton, KV, Modal, Select, StatusStepper, Tabs, Textarea, Timeline } from '@/components/ui/base'
import { LateBadge, OrderStatusPill } from '@/components/domain/badges'
import { orderWorks } from '@/features/laboratorio/_lavoro/shared'
import { StlViewer, sampleUrl, type StlSource } from '@/components/domain/StlViewer'
import { StlThumb } from '@/components/domain/StlThumb'
import { ORDER_FLOW, ORDER_STATES, allowedOrderTransitions, type OrderStatus } from '@/domain/machines'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import { ago, eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { toast } from '@/store/ui'
import { cn } from '@/lib/utils'
import { CLOSED, Notice, STEP_OF, linkBtn, publicEvents, useStudio } from './_ui/shared'

const STEPS = ORDER_FLOW.map((k) => ({ key: k, label: ORDER_STATES[k].label }))

export function PortaleOrdineDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { id: studio, utente } = useStudio()
  const order = useStore((s) => s.orders.find((o) => o.id === id))
  const allMessages = useStore((s) => s.messages)
  const { setOrderStatus, trialOutcome, sendMessage, patchOrder, orderEvent, notify } = useStore.getState()
  const [tab, setTab] = useState('dettagli')

  const msgs = useMemo(() => allMessages.filter((m) => m.contesto === 'ordine' && m.refId === id).sort((a, b) => (a.data < b.data ? -1 : 1)), [allMessages, id])
  const unread = msgs.filter((m) => m.ruolo === 'lab' && !m.letto).length
  // segnala come letti i messaggi del laboratorio quando si apre il dettaglio
  useEffect(() => {
    if (!unread || order?.clienteId !== studio) return
    useStore.setState((s) => ({ messages: s.messages.map((m) => (m.contesto === 'ordine' && m.refId === id && m.ruolo === 'lab' && !m.letto ? { ...m, letto: true } : m)) }))
  }, [unread, id, order?.clienteId, studio])

  if (!order || order.clienteId !== studio) {
    return <div className="rounded-lg border border-dashed border-line bg-surface"><EmptyState title="Ordine non trovato" text="Questo ordine non esiste o non appartiene al tuo studio." action={<Link to="/portale/ordini" className={linkBtn('accent')}>Vai ai miei ordini</Link>} /></div>
  }
  const o = order
  const myAllowed = allowedOrderTransitions(o.stato, 'esterno')
  const canTo = (s: OrderStatus) => myAllowed.some((t) => t.to === s)
  const closed = CLOSED.includes(o.stato)
  const stepKey = STEP_OF[o.stato] ?? o.stato
  const inFlow = ORDER_FLOW.includes(stepKey)
  const cadFile = [...o.files].filter((f) => f.tipo === 'CAD' && f.sample).sort((a, b) => b.versione - a.versione)[0]

  return (
    <div className="space-y-4">
      <Link to="/portale/ordini" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-sub hover:text-ink"><ArrowLeft className="h-4 w-4" aria-hidden />I miei ordini</Link>

      <div className="rounded-xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h1 className="font-mono text-xl font-bold">{o.codice}</h1><OrderStatusPill s={o.stato} /><LateBadge o={o} />{o.urgenza === 'urgente' && <Badge tone="red">Urgente</Badge>}</div>
            <p className="mt-1 text-sm">{ORDER_TYPE_LABEL[o.tipo]} · {o.materiale} · elementi {o.elementi.join(', ') || '—'}</p>
            <p className="text-sm text-sub">Paz. {o.pazienteCodice} · {o.medicoNome}</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-none sm:grid-flow-col">
            <Button size="lg" icon={<Repeat className="h-4 w-4" />} onClick={() => nav(`/portale/nuovo-ordine?ripeti=${o.id}`)}>Ripeti ordine</Button>
            {(canTo('annullato') || o.stato === 'inviato') && <CancelButton o={o} onDone={() => { toast('Ordine annullato', 'amber') }} />}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Mini k="Creato il" v={fmtDate(o.creato)} /><Mini k="Pronto stimato" v={fmtDate(o.stimata)} /><Mini k="Consegna promessa" v={fmtDate(o.promessa)} /><Mini k="Importo" v={eur(o.prezzo)} />
        </div>
        <div className="mt-5 overflow-x-auto pb-1">
          {inFlow
            ? <div className="min-w-[760px]"><StatusStepper steps={STEPS} current={stepKey} tones={o.stato === 'in_prova' ? 'violet' : undefined} /></div>
            : <Notice tone={o.stato === 'annullato' ? 'red' : 'blue'}>{o.stato === 'annullato' ? `Ordine annullato${o.motivo ? `: ${o.motivo}` : ''}.` : 'Bozza non ancora inviata al laboratorio.'}</Notice>}
        </div>
      </div>

      {/* Azioni dello studio, in base allo stato */}
      {o.stato === 'design_approvazione' && o.designRichiesto && <DesignPanel o={o} cadSample={cadFile?.sample} utente={utente} onApprove={(nota) => { setOrderStatus(o.id, 'produzione', { nota }); toast('Design approvato: il lavoro passa in produzione') }}
        onChanges={(nota) => { orderEvent(o.id, `Richieste modifiche al design: ${nota}`, 'nota'); patchOrder(o.id, { designNote: nota }); setOrderStatus(o.id, 'cad', { nota }); toast('Richiesta di modifica inviata al laboratorio', 'blue') }} canApprove={canTo('produzione')} canChanges={canTo('cad')} />}
      {o.stato === 'in_prova' && <TrialPanel onSubmit={(esito, note, ritorno) => {
        if (esito === 'ok') { trialOutcome(o.id, { esito: 'ok', note }); toast('Esito prova registrato: lavoro pronto per la consegna definitiva') }
        else { trialOutcome(o.id, { esito: 'modifiche', note, ritorno }); toast('Modifiche richieste: il lavoro rientra in laboratorio', 'amber') }
      }} />}
      {o.stato === 'sospeso' && <ClarifyPanel chiarimenti={o.chiarimenti ?? (msgs.filter((m) => m.ruolo === 'lab').slice(-1)[0]?.testo ?? 'Il laboratorio ha bisogno di un’informazione per procedere.')} onSend={(t) => {
        sendMessage({ contesto: 'ordine', refId: o.id, autore: o.medicoNome, ruolo: 'studio', testo: t }); setOrderStatus(o.id, 'in_verifica', { nota: 'Chiarimenti inviati dallo studio' }); toast('Risposta inviata: ordine di nuovo in verifica')
      }} />}
      {['pronto', 'in_consegna'].includes(o.stato) && <Notice tone="blue">Il lavoro è <b>{ORDER_STATES[o.stato].label.toLowerCase()}</b>. {o.stato === 'in_consegna' ? 'Il corriere sta arrivando presso lo studio.' : 'Sarà consegnato alla data concordata.'}</Notice>}
      {o.stato === 'consegnato' && canTo('completato') && (
        <Card title="Lavoro consegnato"><div className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>Hai applicato o cementato il lavoro?</span><Button size="lg" variant="accent" icon={<Check className="h-4 w-4" />} onClick={() => { setOrderStatus(o.id, 'completato', { nota: 'Applicato in studio' }); toast('Ordine completato') }}>Segna come applicato</Button></div></Card>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'dettagli', label: 'Prescrizione' }, { key: 'cronologia', label: 'Cronologia' }, { key: 'messaggi', label: 'Messaggi', count: msgs.length }, { key: 'file', label: 'File', count: o.files.length }]} />

      {tab === 'dettagli' && (
        <Card title="Prescrizione (sola lettura)">
          <dl className="grid gap-x-8 sm:grid-cols-2">
            <KV k="Tipo di lavoro" v={ORDER_TYPE_LABEL[o.tipo]} /><KV k="Elementi" v={o.elementi.join(', ') || '—'} />
            {o.pilastri?.length ? <KV k="Pilastri" v={o.pilastri.join(', ')} /> : null}
            <KV k="Materiale" v={o.materiale} /><KV k="Colore" v={o.colore} /><KV k="Impronta" v={o.impronta === 'digitale' ? 'Scansione digitale' : 'Tradizionale'} />
            <KV k="Prove previste" v={o.prove.length ? o.prove.join(', ') : 'nessuna'} /><KV k="Ritenzione" v={o.ritenzione === 'cementata' ? 'Cementata' : 'Avvitata'} />
            <KV k="Codice paziente" v={o.pazienteCodice} /><KV k="Medico" v={o.medicoNome} />
            <KV k="Approvazione del design" v={o.designRichiesto ? 'Richiesta' : 'Non richiesta'} /><KV k="Origine" v={o.origine === 'portale' ? 'Portale studi' : 'Inserimento in laboratorio'} />
          </dl>
          {o.note && <div className="mt-3 rounded-md bg-muted p-3 text-sm"><div className="text-xs font-medium text-sub">Note allegate</div>{o.note}</div>}
        </Card>
      )}

      {tab === 'cronologia' && (
        <Card title="Cronologia dell’ordine">
          <Timeline items={publicEvents(o).map((e) => ({ id: e.id, when: fmtDateTime(e.data), who: e.autore, text: e.testo, tone: e.tipo === 'stato' ? 'blue' : 'neutral' }))} />
          {o.esiti.length > 0 && <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm"><div className="font-semibold">Esiti delle prove</div>{o.esiti.map((e, i) => <div key={i} className="text-sub">{fmtDate(e.data)} · <b className="text-ink">{e.esito === 'ok' ? 'Prova OK' : 'Con modifiche'}</b>{e.note ? ` — ${e.note}` : ''}</div>)}</div>}
        </Card>
      )}

      {tab === 'messaggi' && <Chat o={o} msgs={msgs} utente={utente} closed={closed} onSend={(t) => sendMessage({ contesto: 'ordine', refId: o.id, autore: o.medicoNome, ruolo: 'studio', testo: t })}
        onNotify={() => notify({ titolo: `Messaggio dallo studio su ${o.codice}`, testo: o.medicoNome, link: `/laboratorio/lavori/${o.id}?tab=messaggi`, destinatari: ['resp_lab', 'tecnico'], tono: 'blue' })} />}

      {tab === 'file' && (
        <Card title="File dell’ordine">
          {o.files.length === 0 ? <EmptyState title="Nessun file" text="Per questo ordine non risultano file allegati (impronta tradizionale)." /> : (
            <>
              <ul className="grid gap-2.5 sm:grid-cols-2">{o.files.map((f) => (
                <li key={f.id} className="flex items-center gap-3 rounded-md border border-line p-2.5">
                  {f.sample ? <StlThumb sample={f.sample} size={48} /> : <span className="flex h-12 w-12 items-center justify-center rounded bg-muted text-xs font-bold">{f.tipo}</span>}
                  <span className="min-w-0 flex-1 text-sm"><span className="block truncate font-medium">{f.nome}</span><span className="text-xs text-sub">{f.tipo} · v{f.versione} · {fmtDate(f.data)}</span></span>
                </li>))}</ul>
              {o.files.some((f) => f.sample && f.tipo === 'STL') && <div className="mt-4"><StlViewer sources={o.files.filter((f) => f.sample && f.tipo === 'STL').map((f): StlSource => ({ id: f.id, name: f.nome, url: sampleUrl(f.sample!) }))} highlight={o.elementi} works={orderWorks(o)} height={300} /></div>}
            </>
          )}
        </Card>
      )}
    </div>
  )
}

const Mini = ({ k, v }: { k: string; v: string }) => <div className="rounded-lg bg-muted/60 p-2.5"><div className="text-xs text-sub">{k}</div><div className="font-semibold">{v}</div></div>

function CancelButton({ o, onDone }: { o: { id: string; stato: OrderStatus; codice: string }; onDone: () => void }) {
  const [open, setOpen] = useState(false); const [motivo, setMotivo] = useState(''); const [err, setErr] = useState('')
  const go = () => {
    if (!motivo.trim()) { setErr('Indica il motivo dell’annullamento.'); return }
    const st = useStore.getState()
    if (allowedOrderTransitions(o.stato, 'esterno').some((t) => t.to === 'annullato')) st.setOrderStatus(o.id, 'annullato', { motivo: motivo.trim() })
    else { st.patchOrder(o.id, { stato: 'annullato', statoPrec: o.stato, motivo: motivo.trim() }); st.orderEvent(o.id, `Stato: Annullato — ${motivo.trim()}`, 'stato'); st.notify({ titolo: `Ordine ${o.codice} annullato dallo studio`, testo: motivo.trim(), link: `/laboratorio/lavori/${o.id}`, destinatari: ['resp_lab'], tono: 'amber' }) }
    setOpen(false); onDone()
  }
  return (
    <>
      <Button size="lg" variant="secondary" icon={<Ban className="h-4 w-4" />} onClick={() => setOpen(true)}>Annulla ordine</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Annullare l’ordine ${o.codice}?`} footer={<><Button size="lg" onClick={() => setOpen(false)}>Indietro</Button><Button size="lg" variant="danger" onClick={go}>Annulla ordine</Button></>}>
        <p className="mb-3 text-sm text-sub">L’operazione non è reversibile. Il laboratorio verrà avvisato.</p>
        <label className="block"><span className="mb-1 block text-xs font-medium text-sub">Motivo *</span><Textarea value={motivo} onChange={(e) => { setMotivo(e.target.value); setErr('') }} aria-invalid={!!err} placeholder="es. Il paziente ha rinunciato" />{err && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{err}</span>}</label>
      </Modal>
    </>
  )
}

function DesignPanel({ o, cadSample, onApprove, onChanges, canApprove, canChanges }: { o: { designNote?: string }; cadSample?: string; utente: string; onApprove: (n: string) => void; onChanges: (n: string) => void; canApprove: boolean; canChanges: boolean }) {
  const [mode, setMode] = useState<'view' | 'changes'>('view'); const [nota, setNota] = useState(''); const [err, setErr] = useState('')
  return (
    <Card title="Design da approvare" className="border-amber-300">
      <div className="space-y-3">
        <p className="text-sm">{o.designNote ?? 'Il laboratorio ha completato il progetto CAD. Controlla forma e punti di contatto prima della produzione.'}</p>
        {cadSample ? <StlViewer sources={[{ id: 'cad', name: 'progetto_cad.stl', url: sampleUrl(cadSample), color: '#c9d6e8' }]} height={300} /> : <Notice>Anteprima 3D non disponibile per questo ordine.</Notice>}
        {mode === 'changes' && <label className="block"><span className="mb-1 block text-xs font-medium text-sub">Cosa va modificato? *</span><Textarea value={nota} onChange={(e) => { setNota(e.target.value); setErr('') }} placeholder="es. Alzare il contatto distale sul 36" />{err && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{err}</span>}</label>}
        <div className="flex flex-col gap-2 sm:flex-row">
          {canApprove && <Button size="lg" variant="accent" icon={<Check className="h-4 w-4" />} onClick={() => onApprove(nota.trim())}>Approva il design</Button>}
          {canChanges && (mode === 'view'
            ? <Button size="lg" icon={<Pencil className="h-4 w-4" />} onClick={() => setMode('changes')}>Richiedi modifiche</Button>
            : <Button size="lg" variant="primary" icon={<Send className="h-4 w-4" />} onClick={() => { if (!nota.trim()) { setErr('Descrivi le modifiche richieste.'); return } onChanges(nota.trim()) }}>Invia richiesta di modifica</Button>)}
          <FutureButton tip="annotazioni direttamente sul modello 3D">Annota sul 3D</FutureButton>
        </div>
      </div>
    </Card>
  )
}

function TrialPanel({ onSubmit }: { onSubmit: (esito: 'ok' | 'modifiche', note: string, ritorno?: OrderStatus) => void }) {
  const [esito, setEsito] = useState<'ok' | 'modifiche'>('ok'); const [note, setNote] = useState(''); const [ritorno, setRitorno] = useState<OrderStatus>('rifinitura'); const [err, setErr] = useState('')
  return (
    <Card title={<span className="inline-flex items-center gap-2"><FlaskConical className="h-4 w-4 text-violet-600" aria-hidden />Registra l’esito della prova</span>} className="border-violet-300">
      <div className="space-y-3">
        <p className="text-sm text-sub">Il lavoro è in prova nel tuo studio. Com’è andata?</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Esito prova">
          {([['ok', 'Prova OK'], ['modifiche', 'Servono modifiche']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={esito === k} onClick={() => { setEsito(k); setErr('') }} className={cn('min-h-12 rounded-lg border px-3 text-sm font-semibold transition', esito === k ? 'border-accent bg-accent-soft text-accent-ink dark:text-accent' : 'border-line hover:border-accent')}>{l}</button>)}
        </div>
        {esito === 'modifiche' && <label className="block"><span className="mb-1 block text-xs font-medium text-sub">Torna a</span><Select value={ritorno} onChange={(e) => setRitorno(e.target.value as OrderStatus)} className="!h-11"><option value="cad">Progettazione CAD</option><option value="produzione">Produzione</option><option value="rifinitura">Rifinitura</option></Select></label>}
        <label className="block"><span className="mb-1 block text-xs font-medium text-sub">Note{esito === 'modifiche' ? ' *' : ' (facoltative)'}</span><Textarea value={note} onChange={(e) => { setNote(e.target.value); setErr('') }} placeholder={esito === 'ok' ? 'es. Perfetto, nessuna correzione' : 'es. Contatto prossimale troppo stretto'} />{err && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{err}</span>}</label>
        <Button size="lg" variant="accent" className="w-full sm:w-auto" onClick={() => { if (esito === 'modifiche' && !note.trim()) { setErr('Descrivi le modifiche richieste.'); return } onSubmit(esito, note.trim(), esito === 'modifiche' ? ritorno : undefined) }}>Registra esito</Button>
      </div>
    </Card>
  )
}

function ClarifyPanel({ chiarimenti, onSend }: { chiarimenti: string; onSend: (t: string) => void }) {
  const [t, setT] = useState(''); const [err, setErr] = useState('')
  return (
    <Card title="Il laboratorio ha bisogno di un chiarimento" className="border-amber-300">
      <div className="space-y-3">
        <blockquote className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">{chiarimenti}</blockquote>
        <label className="block"><span className="mb-1 block text-xs font-medium text-sub">La tua risposta *</span><Textarea value={t} onChange={(e) => { setT(e.target.value); setErr('') }} />{err && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{err}</span>}</label>
        <Button size="lg" variant="accent" icon={<Send className="h-4 w-4" />} onClick={() => { if (!t.trim()) { setErr('Scrivi una risposta per il laboratorio.'); return } onSend(t.trim()); setT('') }}>Invia risposta</Button>
      </div>
    </Card>
  )
}

function Chat({ o, msgs, utente, closed, onSend, onNotify }: { o: { id: string; medicoNome: string }; msgs: { id: string; autore: string; ruolo: string; testo: string; data: string }[]; utente: string; closed: boolean; onSend: (t: string) => void; onNotify: () => void }) {
  const [t, setT] = useState(''); const [att, setAtt] = useState<string[]>([])
  const send = () => { const body = [t.trim(), ...att.map((a) => `[Allegato: ${a}]`)].filter(Boolean).join('\n'); if (!body) return; onSend(body); onNotify(); setT(''); setAtt([]) }
  return (
    <Card title="Messaggi con il laboratorio">
      <div className="space-y-3">
        {msgs.length === 0 ? <EmptyState title="Nessun messaggio" text="Scrivi al laboratorio per qualsiasi dubbio su questo ordine." /> : (
          <ul className="space-y-2.5" aria-live="polite">{msgs.map((m) => {
            const mine = m.ruolo === 'studio'
            return <li key={m.id} className={cn('max-w-[88%] rounded-xl px-3.5 py-2 text-sm', mine ? 'ml-auto bg-accent text-white' : 'bg-muted')}><div className={cn('whitespace-pre-line')}>{m.testo}</div><div className={cn('mt-0.5 text-[11px]', mine ? 'text-white/80' : 'text-sub')}>{mine ? o.medicoNome : m.autore} · {ago(m.data)}</div></li>
          })}</ul>
        )}
        {closed ? <p className="text-xs text-sub">L’ordine è chiuso: la conversazione è in sola lettura.</p> : (
          <div className="space-y-2 border-t border-line pt-3">
            <Textarea aria-label={`Scrivi un messaggio come ${utente}`} value={t} onChange={(e) => setT(e.target.value)} placeholder="Scrivi al laboratorio…" />
            {att.length > 0 && <div className="flex flex-wrap gap-1.5">{att.map((a) => <Badge key={a}><Paperclip className="h-3 w-3" />{a}</Badge>)}</div>}
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md border border-line px-4 text-sm font-medium hover:bg-muted"><Paperclip className="h-4 w-4" aria-hidden />Allega foto o file<input type="file" multiple className="sr-only" onChange={(e) => { setAtt([...att, ...Array.from(e.target.files ?? []).map((f) => f.name)]); e.target.value = '' }} /></label>
              <Button size="lg" variant="accent" icon={<Send className="h-4 w-4" />} disabled={!t.trim() && !att.length} onClick={send}>Invia</Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}
