import { useState } from 'react'
import { parseISO } from 'date-fns'
import { Check, CheckCircle2, Clock, Pause, Play, Plus, Send, ThumbsUp, Wrench } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, Radio, Select, StatusPill, Textarea } from '@/components/ui/base'
import { FileDropzone } from '@/components/domain/misc'
import { StlViewer } from '@/components/domain/StlViewer'
import { StlThumb } from '@/components/domain/StlThumb'
import { allowedOrderTransitions, ORDER_STATES, type OrderStatus } from '@/domain/machines'
import { can } from '@/domain/roles'
import type { LabOrder, OrderFile } from '@/domain/types'
import { APPT_KIND_LABEL, STAFF } from '@/mocks/base'
import { ago, fmtDate, fmtDateTime } from '@/lib/dates'
import { TECH_LIST, orderSources, orderWorks } from './shared'
import { advancePhase, currentPhase, Elapsed, fmtMin, PHASE_NEXT, useTimers } from './phases'
import { OrderStatusPill } from '@/components/domain/badges'
import { apptLabWarning } from '@/domain/sync'

/* ───────── Fasi ───────── */
export function TabFasi({ o, canEdit }: { o: LabOrder; canEdit: boolean }) {
  const role = useStore((s) => s.role); const patchOrder = useStore((s) => s.patchOrder)
  const run = useTimers((s) => s.running[o.id]); const start = useTimers((s) => s.start); const stop = useTimers((s) => s.stop)
  const cur = currentPhase(o)
  const setPhase = (k: number, p: Partial<LabOrder['fasi'][number]>) => patchOrder(o.id, { fasi: o.fasi.map((f, i) => (i === k ? { ...f, ...p } : f)) })
  const photo = (k: number, l: File[]) => {
    const nf: OrderFile[] = l.map((f, i) => ({ id: `f_${Date.now()}_${i}`, nome: f.name, tipo: 'FOTO', versione: 1, nota: `Foto fase "${o.fasi[k].fase}"`, data: new Date().toISOString() }))
    patchOrder(o.id, { files: [...o.files, ...nf] }); useStore.getState().orderEvent(o.id, `Foto aggiunta alla fase "${o.fasi[k].fase}"`, 'file'); toast('Foto salvata nei file del lavoro')
  }
  const total = o.fasi.reduce((a, f) => a + f.minuti, 0)
  if (!o.fasi.length) return <EmptyState title="Fasi non ancora pianificate" text="Le fasi vengono create all’accettazione dell’ordine." />
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm"><span className="font-medium">Tempo totale registrato:</span><Badge tone="blue"><Clock className="h-3 w-3" />{fmtMin(total)}</Badge>{cur === null && <span className="text-sub">Il lavoro non è in una fase di lavorazione interna.</span>}</div>
      {o.fasi.map((f, k) => {
        const done = f.checklist.length > 0 && f.checklist.every((c) => c.ok); const isCur = cur === k; const timing = run?.phase === k
        const canAdvance = canEdit && isCur && (PHASE_NEXT[k] === null || ['accettato', 'cad', 'produzione', 'rifinitura', 'qualita', 'rientrato'].includes(o.stato))
        return (
          <Card key={k} className={isCur ? 'ring-2 ring-accent' : undefined}
            title={<span className="inline-flex flex-wrap items-center gap-2"><span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-emerald-600 text-white' : isCur ? 'bg-accent text-white' : 'bg-muted text-sub'}`}>{done ? <Check className="h-3.5 w-3.5" /> : k + 1}</span>{f.fase}{isCur && <Badge tone="blue">Fase corrente</Badge>}{done && <Badge tone="green">Completata</Badge>}</span>}
            actions={canEdit && <>
              {timing ? <Button size="sm" variant="danger" icon={<Pause className="h-3.5 w-3.5" />} onClick={() => stop(o.id)}>Ferma <Elapsed since={run.since} /></Button> : <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} onClick={() => start(o.id, k)}>Avvia timer</Button>}
              {canAdvance && <Button size="sm" variant="accent" icon={<Send className="h-3.5 w-3.5" />} onClick={() => advancePhase(o, k, role)}>{PHASE_NEXT[k] === null ? 'Completa fase' : 'Avanza fase'}</Button>}
            </>}>
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-2">
                <Field label="Tecnico assegnato">{canEdit ? <Select value={f.tecnicoId ?? ''} onChange={(e) => { setPhase(k, { tecnicoId: e.target.value || undefined }); toast('Tecnico di fase aggiornato') }}><option value="">Non assegnato</option>{TECH_LIST.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</Select> : <div className="text-sm">{STAFF.find((s) => s.id === f.tecnicoId)?.nome ?? '—'}</div>}</Field>
                <div className="text-sm"><span className="text-sub">Tempo registrato:</span> <b>{fmtMin(f.minuti)}</b>{timing && <span className="ml-2 text-xs text-accent">in corso <Elapsed since={run.since} /></span>}</div>
              </div>
              <div><div className="mb-1 text-xs font-medium text-sub">Checklist operativa ({f.checklist.filter((c) => c.ok).length}/{f.checklist.length})</div>
                <ul className="space-y-1">{f.checklist.map((c, i) => <li key={i}><Checkbox checked={c.ok} disabled={!canEdit} label={<span className={c.ok ? 'text-sub line-through' : ''}>{c.t}</span>} onChange={(e) => setPhase(k, { checklist: f.checklist.map((x, j) => (j === i ? { ...x, ok: e.target.checked } : x)) })} /></li>)}</ul></div>
              <div className="space-y-2">
                <Field label="Note di fase">{canEdit ? <Textarea key={`${o.id}-${k}`} defaultValue={f.note ?? ''} placeholder="Annotazioni del tecnico…" onBlur={(e) => { if (e.target.value !== (f.note ?? '')) { setPhase(k, { note: e.target.value }); toast('Nota salvata') } }} /> : <p className="text-sm">{f.note || '—'}</p>}</Field>
                {canEdit && <FileDropzone onFiles={(l) => photo(k, l)} accept="image/*" label="Aggiungi foto" />}
              </div>
            </div>
          </Card>
        )
      })}
    </div>
  )
}

/* ───────── Materiali e lotti ───────── */
export function TabMateriali({ o, canEdit }: { o: LabOrder; canEdit: boolean }) {
  const stock = useStore((s) => s.stock).filter((x) => x.area === 'laboratorio')
  const useMat = useStore((s) => s.useMaterial); const patchOrder = useStore((s) => s.patchOrder); const orderEvent = useStore((s) => s.orderEvent)
  const [art, setArt] = useState(''); const [lot, setLot] = useState(''); const [qta, setQta] = useState(1)
  const item = stock.find((s) => s.id === art)
  const lots = (item?.lotti ?? []).filter((l) => l.qta > 0 && parseISO(l.scadenza) > new Date())
  const expired = (item?.lotti ?? []).filter((l) => parseISO(l.scadenza) <= new Date())
  const lotSel = lots.find((l) => l.lotto === lot)
  const add = () => {
    if (!item || !lotSel) return toast('Scegli articolo e lotto', 'red')
    if (qta < 1 || qta > lotSel.qta) return toast(`Quantità non valida (disponibili ${lotSel.qta})`, 'red')
    useMat({ articoloId: item.id, lotto: lotSel.lotto, qta, ordineId: o.id, pazienteId: o.pazienteId, causale: `Lavoro ${o.codice}` })
    const cur = useStore.getState().orders.find((x) => x.id === o.id)!
    const ex = cur.materiali.find((m) => m.articoloId === item.id && m.lotto === lotSel.lotto)
    patchOrder(o.id, { materiali: ex ? cur.materiali.map((m) => (m === ex ? { ...m, qta: m.qta + qta } : m)) : [...cur.materiali, { articoloId: item.id, nome: item.nome, lotto: lotSel.lotto, qta }] })
    orderEvent(o.id, `Materiale usato: ${item.nome} · lotto ${lotSel.lotto} × ${qta}`, 'nota'); toast(`${item.nome}: ${qta} ${item.unita} scaricati dal magazzino`); setLot(''); setQta(1)
  }
  return (
    <div className="space-y-4">
      <Card title="Materiali usati e tracciabilità" pad={false}>
        {o.materiali.length === 0 ? <EmptyState title="Nessun materiale registrato" text="Aggiungi i materiali dal magazzino: il lotto resterà tracciato sul lavoro." /> : (
          <table className="w-full text-sm"><thead><tr className="border-b border-line bg-muted/40 text-left text-xs text-sub"><th className="px-4 py-2">Materiale</th><th className="px-4 py-2">Lotto</th><th className="px-4 py-2 text-right">Q.tà</th></tr></thead>
            <tbody>{o.materiali.map((m, i) => <tr key={i} className="border-b border-line/70 last:border-0"><td className="px-4 py-2">{m.nome}</td><td className="px-4 py-2 font-mono text-xs">{m.lotto}</td><td className="px-4 py-2 text-right tabular-nums">{m.qta}</td></tr>)}</tbody></table>
        )}
      </Card>
      <p className="text-xs text-sub">I materiali e i lotti qui registrati alimentano automaticamente la <b>dichiarazione di conformità</b> (Reg. UE 2017/745, Allegato XIII) generabile dalla scheda «Documenti».</p>
      {canEdit && (
        <Card title="Aggiungi dal magazzino del laboratorio">
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Articolo" className="md:col-span-2"><Select value={art} onChange={(e) => { setArt(e.target.value); setLot('') }}><option value="">Seleziona…</option>{stock.map((s) => <option key={s.id} value={s.id}>{s.nome} ({s.lotti.reduce((a, l) => a + l.qta, 0)} {s.unita})</option>)}</Select></Field>
            <Field label="Lotto (non scaduto)" error={item && lots.length === 0 ? 'Nessun lotto disponibile' : undefined}><Select value={lot} onChange={(e) => setLot(e.target.value)} disabled={!item}><option value="">Seleziona…</option>{lots.map((l) => <option key={l.lotto} value={l.lotto}>{l.lotto} · scad. {fmtDate(l.scadenza)} · {l.qta}</option>)}</Select></Field>
            <Field label="Quantità"><Input type="number" min={1} value={qta} onChange={(e) => setQta(Math.max(1, +e.target.value))} /></Field>
          </div>
          {expired.length > 0 && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Lotti scaduti non selezionabili: {expired.map((l) => l.lotto).join(', ')}.</p>}
          <div className="mt-3"><Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={add}>Scarica dal magazzino e traccia</Button></div>
        </Card>
      )}
    </div>
  )
}

/* ───────── Approvazione design ───────── */
export function TabDesign({ o, canEdit }: { o: LabOrder; canEdit: boolean }) {
  const role = useStore((s) => s.role); const { patchOrder, setOrderStatus, sendMessage, orderEvent } = useStore()
  const [modal, setModal] = useState(false); const [note, setNote] = useState(''); const [err, setErr] = useState('')
  const trans = allowedOrderTransitions(o.stato, role)
  const canSend = o.stato === 'cad' && trans.some((t) => t.to === 'design_approvazione')
  const canApprove = o.stato === 'design_approvazione' && trans.some((t) => t.to === 'produzione')
  const canModify = o.stato === 'design_approvazione' && trans.some((t) => t.to === 'cad')
  const cadFiles = o.files.filter((f) => f.tipo === 'CAD' || /progetto/i.test(f.nome))
  const upload = (l: File[]) => {
    const nf: OrderFile[] = l.map((f, i) => { const same = o.files.filter((x) => x.nome === f.name); return { id: `f_${Date.now()}_${i}`, nome: f.name, tipo: /\.(png|jpe?g)$/i.test(f.name) ? 'FOTO' : 'CAD', versione: same.length + 1, nota: 'proposta di design', data: new Date().toISOString(), sample: cadFiles[0]?.sample ?? 'arcata-sup' } })
    patchOrder(o.id, { files: [...o.files, ...nf] }); orderEvent(o.id, `Design caricato: ${nf.map((f) => f.nome).join(', ')}`, 'file'); toast('Design caricato')
  }
  const actor = STAFF.find((s) => s.id === useStore.getState().userId)?.nome ?? 'Utente'
  const modify = () => {
    if (!note.trim()) return setErr('Indica le modifiche richieste.')
    patchOrder(o.id, { designNote: `Modifiche richieste: ${note.trim()}` })
    sendMessage({ contesto: 'ordine', refId: o.id, autore: actor, ruolo: role === 'esterno' ? 'studio' : role === 'resp_lab' ? 'lab' : 'clinica', testo: `Richiesta modifiche al design: ${note.trim()}` })
    setOrderStatus(o.id, 'cad', { nota: note.trim() }); toast('Richiesta di modifica inviata al laboratorio', 'amber'); setModal(false); setNote('')
  }
  return (
    <div className="space-y-4">
      <Card title="Stato dell’approvazione">
        <div className="flex flex-wrap items-center gap-3"><OrderStatusPill s={o.stato} />{o.designNote && <span className="text-sm">{o.designNote}</span>}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {canSend && <Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={() => { setOrderStatus(o.id, 'design_approvazione', { nota: 'Design inviato per approvazione' }); toast('Design inviato in approvazione', 'blue') }}>Invia in approvazione</Button>}
          {canApprove && <Button variant="accent" icon={<ThumbsUp className="h-4 w-4" />} onClick={() => { setOrderStatus(o.id, 'produzione', { nota: 'Design approvato' }); patchOrder(o.id, { designNote: 'Design approvato' }); toast('Design approvato: il lavoro passa in produzione') }}>Approva</Button>}
          {canModify && <Button onClick={() => { setErr(''); setModal(true) }}>Richiedi modifiche</Button>}
          {!canSend && !canApprove && !canModify && <span className="text-sm text-sub">{o.stato === 'design_approvazione' ? 'In attesa dell’approvazione del prescrittore.' : 'Nessuna azione disponibile in questa fase.'}</span>}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Proposta di progetto">
          <StlViewer sources={cadFiles.length ? cadFiles.filter((f) => f.sample).map((f) => ({ id: f.id, name: `${f.nome} v${f.versione}`, url: orderSources(o).find((s) => s.id === f.id)?.url })) : orderSources(o).slice(0, 1)} highlight={o.elementi} works={orderWorks(o)} height={300} mini />
        </Card>
        <div className="space-y-4">
          <Card title="File del progetto" pad={false}>
            {cadFiles.length === 0 ? <EmptyState title="Nessun progetto caricato" text="Carica lo STL del progetto o uno screenshot dal CAD." /> : <ul className="divide-y divide-line">{cadFiles.map((f) => <li key={f.id} className="flex items-center gap-3 px-4 py-2 text-sm"><StlThumb sample={f.sample} size={44} /><span className="flex-1">{f.nome} <Badge>v{f.versione}</Badge></span><span className="text-xs text-sub">{fmtDate(f.data)}</span></li>)}</ul>}
          </Card>
          {canEdit && <Card title="Carica progetto o screenshot"><FileDropzone onFiles={upload} accept=".stl,image/*" label="Trascina STL o screenshot del design" /></Card>}
        </div>
      </div>
      <Modal open={modal} onClose={() => setModal(false)} title="Richiedi modifiche al design" footer={<><Button onClick={() => setModal(false)}>Annulla</Button><Button variant="accent" onClick={modify}>Invia richiesta</Button></>}>
        <Field label="Modifiche richieste" error={err}><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Es. ridurre il punto di contatto mesiale sul 21." /></Field>
      </Modal>
    </div>
  )
}

/* ───────── Prove ───────── */
export function TabProve({ o }: { o: LabOrder }) {
  const role = useStore((s) => s.role); const appts = useStore((s) => s.appointments)
  const { trialOutcome, patchOrder, setOrderStatus } = useStore(); const nav = useNavigate()
  const appt = appts.find((a) => a.id === o.apptId || a.labOrderId === o.id)
  const w = appt ? apptLabWarning(appt, o) : undefined
  const [esito, setEsito] = useState<'ok' | 'modifiche'>('ok'); const [note, setNote] = useState(''); const [ritorno, setRitorno] = useState<OrderStatus>('rifinitura'); const [err, setErr] = useState('')
  const canOutcome = o.stato === 'in_prova' && (can(role, 'lab.prova.esito') || role === 'esterno' || allowedOrderTransitions('in_prova', role).length > 0)
  const canRestart = o.stato === 'rientrato' && allowedOrderTransitions('rientrato', role).length > 0
  const last = o.esiti[o.esiti.length - 1]
  const submit = () => {
    if (esito === 'modifiche' && !note.trim()) return setErr('Descrivi le modifiche richieste.')
    trialOutcome(o.id, { esito, note: note.trim() || 'Prova superata senza modifiche', ritorno: esito === 'modifiche' ? ritorno : undefined })
    if (esito === 'modifiche' && allowedOrderTransitions('rientrato', role).some((t) => t.to === ritorno)) setOrderStatus(o.id, ritorno, { nota: 'Rientro dalla prova' })
    toast(esito === 'ok' ? 'Prova OK: lavoro pronto per la consegna definitiva' : `Prova con modifiche: il lavoro torna a ${ORDER_STATES[ritorno].label}`, esito === 'ok' ? 'green' : 'amber'); setNote('')
  }
  const newScan = (l: File[]) => { patchOrder(o.id, { files: [...o.files, ...l.map((f, i) => ({ id: `f_${Date.now()}_${i}`, nome: f.name, tipo: 'STL' as const, versione: 1, nota: 'nuova scansione dopo la prova', data: new Date().toISOString() }))] }); toast('Nuova scansione allegata') }
  return (
    <div className="space-y-4">
      <Card title="Tappe di prova">
        {o.prove.length === 0 ? <p className="text-sm text-sub">Questo lavoro non prevede prove intermedie.</p> : (
          <ol className="space-y-2">{o.prove.map((p, i) => {
            const e = o.esiti[i]; const isCur = !e && o.stato === 'in_prova' && i === o.esiti.length
            return <li key={i} className="flex flex-wrap items-center gap-2 rounded-md border border-line p-2.5 text-sm">
              <StatusPill label={e ? (e.esito === 'ok' ? 'Superata' : 'Con modifiche') : isCur ? 'In prova in clinica' : 'Da fare'} tone={e ? (e.esito === 'ok' ? 'green' : 'amber') : isCur ? 'violet' : 'neutral'} />
              <b>{p}</b><span className="text-sub">{e ? `esito del ${fmtDate(e.data)}` : isCur && appt ? `appuntamento ${fmtDateTime(appt.inizio)}` : ''}</span></li>
          })}</ol>
        )}
        {appt && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-sub">Appuntamento collegato:</span><b>{APPT_KIND_LABEL[appt.tipo]} — {fmtDateTime(appt.inizio)}</b>{role !== 'tecnico' && <Button size="sm" variant="ghost" onClick={() => nav(`/clinica/agenda?appt=${appt.id}`)}>Apri in agenda</Button>}</div>}
        {w && w.level !== 'ok' && <p className={`mt-2 rounded-md p-2 text-sm ${w.level === 'red' ? 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200'}`}>{w.msg}</p>}
      </Card>

      {canOutcome && (
        <Card title="Registra l’esito della prova">
          <div className="space-y-3">
            <div className="flex gap-6"><Radio name="esito" label="Prova OK" checked={esito === 'ok'} onChange={() => setEsito('ok')} /><Radio name="esito" label="Servono modifiche" checked={esito === 'modifiche'} onChange={() => setEsito('modifiche')} /></div>
            <Field label="Note" error={err}><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={esito === 'ok' ? 'Facoltativo' : 'Descrivi le modifiche (contatti, colore, occlusione…)'} /></Field>
            {esito === 'modifiche' && <Field label="Il lavoro torna a"><Select value={ritorno} onChange={(e) => setRitorno(e.target.value as OrderStatus)}><option value="cad">Progettazione CAD</option><option value="produzione">Produzione</option><option value="rifinitura">Rifinitura</option></Select></Field>}
            <div className="grid gap-3 sm:grid-cols-2"><div><div className="mb-1 text-xs font-medium text-sub">Foto della prova</div><FileDropzone accept="image/*" label="Aggiungi foto" onFiles={(l) => toast(`${l.length} foto allegate all’esito`, 'blue')} /></div>
              {esito === 'modifiche' && <div><div className="mb-1 text-xs font-medium text-sub">Nuova scansione (facoltativa)</div><FileDropzone accept=".stl,.ply" label="Aggiungi scansione" onFiles={newScan} /></div>}</div>
            <Button variant="accent" icon={<CheckCircle2 className="h-4 w-4" />} onClick={submit}>Registra esito</Button>
          </div>
        </Card>
      )}
      {canRestart && (
        <Card title="Lavoro rientrato con modifiche"><div className="space-y-2 text-sm">{last && <p>{last.note}</p>}<div className="flex flex-wrap gap-2">{allowedOrderTransitions('rientrato', role).map((t) => <Button key={t.to} variant={t.to === last?.ritorno ? 'accent' : 'secondary'} icon={<Wrench className="h-4 w-4" />} onClick={() => { setOrderStatus(o.id, t.to, { nota: 'Rientro dalla prova' }); toast(t.label) }}>{t.label}</Button>)}</div></div></Card>
      )}
      <Card title="Storico esiti" pad={false}>
        {o.esiti.length === 0 ? <EmptyState title="Nessuna prova registrata" text="Gli esiti delle prove in clinica compariranno qui." /> : (
          <ul className="divide-y divide-line">{[...o.esiti].reverse().map((e, i) => <li key={i} className="px-4 py-2.5 text-sm"><div className="flex items-center gap-2"><StatusPill label={e.esito === 'ok' ? 'OK' : 'Con modifiche'} tone={e.esito === 'ok' ? 'green' : 'amber'} /><span className="text-xs text-sub">{fmtDateTime(e.data)} · {ago(e.data)}</span>{e.ritorno && <span className="text-xs">→ {ORDER_STATES[e.ritorno].label}</span>}</div><p className="mt-1">{e.note}</p></li>)}</ul>
        )}
      </Card>
    </div>
  )
}
