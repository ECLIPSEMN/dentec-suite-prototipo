import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { addDays } from 'date-fns'
import { AlertTriangle, ArrowRight, Check, Copy, FlaskConical, History, PenLine, Plus, Printer, Trash2 } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, Checkbox, Combobox, ConfirmDialog, EmptyState, Field, Input, KV, Modal, Select, Switch, Tabs, Textarea, Timeline } from '@/components/ui/base'
import { PrintSheet, SignaturePad } from '@/components/domain/misc'
import { OrderStatusPill, PlanStatusPill } from '@/components/domain/badges'
import { QuoteSheet } from '@/components/domain/docs'
import { PLAN_STATES, PLAN_TRANSITIONS } from '@/domain/machines'
import { protesiDaPrescrivere } from '@/domain/sync'
import type { PlanAlt, PlanItem, Quote } from '@/domain/types'
import { DOCTORS, PRESTAZIONI } from '@/mocks/base'
import { eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { pName, staffName, useCan, useRole } from '@/lib/helpers'
import { uid } from '@/lib/utils'
import { NOW, OPERATORI, OPEN_QUOTE, altSedute, altSubtotal, altTotal } from './shared'

const ALT_FALLBACK_FASI = ['Fase unica']
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

/* ───────── Aggiunta voci a un piano (da odontogramma) ───────── */
export const TOOTH_SPECIFIC = (codice: string) => !['VIS01', 'IGI01', 'PAR01', 'ORT01', 'EST01'].includes(codice)
export function addVociToPlan(pazienteId: string, medicoId: string, items: PlanItem[]): { quoteId: string; created: boolean } {
  const st = useStore.getState()
  const mine = st.quotes.filter((q) => q.pazienteId === pazienteId)
  const target = mine.find((q) => q.stato === 'bozza') ?? mine.find((q) => OPEN_QUOTE.includes(q.stato))
  if (target) {
    const alt = target.alternative[0]
    st.upsertQuote({ ...target, alternative: target.alternative.map((a) => (a.id === alt.id ? { ...a, voci: [...a.voci, ...items] } : a)) })
    return { quoteId: target.id, created: false }
  }
  const q: Quote = {
    id: uid('q'), pazienteId, medicoId, titolo: 'Nuovo piano di cura', stato: 'bozza', versione: 1, creato: NOW(), scadenza: addDays(new Date(), 30).toISOString(),
    alternative: [{ id: uid('alt'), nome: 'Piano A', fasi: ['Fase 1'], voci: items, sconto: 0, acconto: 0, rate: 0 }],
  }
  st.upsertQuote(q)
  return { quoteId: q.id, created: true }
}
export const newItem = (codice: string, denti: number[], operatoreId: string, fase = 0): PlanItem => {
  const pr = PRESTAZIONI.find((x) => x.codice === codice)!
  return { id: uid('pi'), voce: pr.voce, codice, denti, prezzo: pr.prezzo, operatoreId, sedute: 1, fase }
}

/* ───────── Nuovo preventivo ───────── */
export function NewQuoteModal({ open, onClose, pazienteId }: { open: boolean; onClose: () => void; pazienteId?: string }) {
  const patients = useStore((s) => s.patients); const upsert = useStore((s) => s.upsertQuote); const nav = useNavigate()
  const [pid, setPid] = useState(pazienteId ?? ''); const [medico, setMedico] = useState('d2'); const [titolo, setTitolo] = useState('')
  const pat = patients.find((p) => p.id === pid)
  const go = () => {
    if (!pat) return
    const q: Quote = {
      id: uid('q'), pazienteId: pat.id, medicoId: medico || pat.medicoId, titolo: titolo.trim() || 'Nuovo piano di cura', stato: 'bozza', versione: 1, creato: NOW(), scadenza: addDays(new Date(), 30).toISOString(),
      alternative: [{ id: uid('alt'), nome: 'Piano A', fasi: ['Fase 1'], voci: [], sconto: 0, acconto: 0, rate: 0 }],
    }
    upsert(q); toast('Preventivo in bozza creato'); onClose(); nav(`/clinica/preventivi/${q.id}`)
  }
  return (
    <Modal open={open} onClose={onClose} title="Nuovo preventivo" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!pat} onClick={go}>Crea bozza</Button></>}>
      <div className="space-y-3">
        <Field label="Paziente"><Combobox placeholder="Cerca paziente…" value={pid} onChange={(v) => { setPid(v); const p = patients.find((x) => x.id === v); if (p) setMedico(p.medicoId) }} options={patients.map((p) => ({ value: p.id, label: pName(p), sub: p.citta }))} /></Field>
        <Field label="Medico"><Select value={medico} onChange={(e) => setMedico(e.target.value)}>{DOCTORS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select></Field>
        <Field label="Titolo" hint="Facoltativo: es. «Riabilitazione arcata superiore»"><Input value={titolo} onChange={(e) => setTitolo(e.target.value)} /></Field>
        <p className="text-xs text-sub">Il preventivo nasce in bozza con un Piano A vuoto: aggiungi fasi, voci dal listino e alternative nel dettaglio.</p>
      </div>
    </Modal>
  )
}

/* ───────── Accettazione con firma / rifiuto ───────── */
export function AcceptModal({ quote, mode, open, onClose }: { quote: Quote; mode: 'accettato' | 'parziale'; open: boolean; onClose: () => void }) {
  const upsert = useStore((s) => s.upsertQuote); const setStatus = useStore((s) => s.setQuoteStatus)
  const [altId, setAltId] = useState(quote.scelta ?? quote.alternative[0].id); const [sig, setSig] = useState<string | null>(null)
  const alt = quote.alternative.find((a) => a.id === altId) ?? quote.alternative[0]
  const [sel, setSel] = useState<Set<string>>(new Set(alt.voci.map((v) => v.id)))
  const pickAlt = (id: string) => { setAltId(id); setSel(new Set(quote.alternative.find((a) => a.id === id)!.voci.map((v) => v.id))) }
  const ok = !!sig && (mode === 'accettato' || sel.size > 0)
  const confirm = () => {
    upsert({ ...quote, scelta: alt.id, alternative: quote.alternative.map((a) => (a.id === alt.id ? { ...a, voci: a.voci.map((v) => ({ ...v, accettata: mode === 'accettato' ? true : sel.has(v.id) })) } : a)) })
    setStatus(quote.id, mode)
    toast(mode === 'accettato' ? 'Preventivo accettato e firmato' : 'Preventivo accettato per fasi: firma acquisita'); onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title={mode === 'accettato' ? 'Accettazione e firma del paziente' : 'Accettazione per fasi'} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!ok} onClick={confirm} icon={<PenLine className="h-4 w-4" />}>Conferma firma</Button></>}>
      <div className="space-y-3">
        {quote.alternative.length > 1 && <Field label="Piano scelto dal paziente"><Select value={altId} onChange={(e) => pickAlt(e.target.value)}>{quote.alternative.map((a) => <option key={a.id} value={a.id}>{a.nome} — {eur(altTotal(a))}</option>)}</Select></Field>}
        {mode === 'parziale' && <div><div className="mb-1 text-xs font-medium text-sub">Voci accettate</div><div className="space-y-1">{alt.voci.map((v) => <Checkbox key={v.id} checked={sel.has(v.id)} onChange={() => { const n = new Set(sel); if (n.has(v.id)) n.delete(v.id); else n.add(v.id); setSel(n) }} label={<span>{v.voce} <span className="text-sub">({eur(v.prezzo)})</span></span>} />)}</div></div>}
        <div className="rounded-md bg-muted p-3 text-sm">Totale piano <b>{alt.nome}</b>: <b>{eur(altTotal(alt))}</b>{alt.acconto > 0 && <> · acconto {eur(alt.acconto)}</>}{alt.rate > 0 && <> · {alt.rate} rate</>}</div>
        <Field label="Firma del paziente (tablet)"><SignaturePad onChange={setSig} /></Field>
        {!sig && <p className="text-xs text-amber-700">La firma è obbligatoria per registrare l’accettazione.</p>}
      </div>
    </Modal>
  )
}
export function RejectModal({ quote, open, onClose }: { quote: Quote; open: boolean; onClose: () => void }) {
  const setStatus = useStore((s) => s.setQuoteStatus); const [m, setM] = useState('')
  return (
    <Modal open={open} onClose={onClose} title="Motivo del rifiuto" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="danger" disabled={!m.trim()} onClick={() => { setStatus(quote.id, 'rifiutato', m.trim()); toast('Preventivo segnato come rifiutato', 'amber'); onClose() }}>Conferma rifiuto</Button></>}>
      <Field label="Motivo (obbligatorio)"><Select value={m} onChange={(e) => setM(e.target.value)}><option value="">Seleziona…</option>{['Costo troppo elevato', 'Vuole un secondo parere', 'Rimandato per motivi personali', 'Ha scelto un altro studio', 'Non interessato alla proposta'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
      <Field className="mt-3" label="Oppure scrivi il motivo"><Textarea value={m} onChange={(e) => setM(e.target.value)} /></Field>
    </Modal>
  )
}

/* ───────── Banner regola 4 ───────── */
export function ProtesiBanner({ quote }: { quote: Quote }) {
  const can = useCan('lab.prescrivi'); const todo = protesiDaPrescrivere(quote)
  if (!todo.length) return null
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm dark:border-blue-800 dark:bg-blue-950" role="status">
      <div className="mb-2 flex items-center gap-2 font-semibold text-blue-900 dark:text-blue-100"><FlaskConical className="h-4 w-4" />Crea prescrizioni al laboratorio</div>
      <p className="mb-2 text-xs text-blue-900/80 dark:text-blue-200">Il preventivo accettato contiene {todo.length} vo{todo.length === 1 ? 'ce' : 'ci'} protesic{todo.length === 1 ? 'a' : 'he'} senza lavoro collegato. La prescrizione si apre già compilata con paziente, denti e medico.</p>
      <div className="flex flex-wrap gap-2">
        {todo.map((v) => can
          ? <Link key={v.id} to={`/clinica/prescrizione-lab?paziente=${quote.pazienteId}&quote=${quote.id}&voce=${v.id}`}><Button size="sm" variant="accent" icon={<FlaskConical className="h-3.5 w-3.5" />}>Prescrivi: {v.voce}{v.denti.length > 0 && ` (${v.denti.join(', ')})`}</Button></Link>
          : <Badge key={v.id} tone="blue">{v.voce}: da prescrivere</Badge>)}
      </div>
    </div>
  )
}

/* ───────── Confronto alternative affiancate ───────── */
export function CompareAlts({ quote, editable }: { quote: Quote; editable: boolean }) {
  const upsert = useStore((s) => s.upsertQuote)
  const rows: { k: string; f: (a: PlanAlt) => ReactNode }[] = [
    { k: 'Fasi', f: (a) => a.fasi.length || 1 },
    { k: 'Voci', f: (a) => a.voci.length },
    { k: 'Subtotale', f: (a) => eur(altSubtotal(a)) },
    { k: 'Sconto', f: (a) => (a.sconto ? `${a.sconto}%${a.scontoMotivo ? ` · ${a.scontoMotivo}` : ''}` : '—') },
    { k: 'Totale', f: (a) => <b>{eur(altTotal(a))}</b> },
    { k: 'Acconto', f: (a) => (a.acconto ? eur(a.acconto) : '—') },
    { k: 'Rate', f: (a) => (a.rate ? `${a.rate} × ${eur(Math.max(0, altTotal(a) - a.acconto) / a.rate)}${a.finanziamento ? ' (finanz.)' : ''}` : 'Unica soluzione') },
    { k: 'Sedute previste', f: (a) => altSedute(a) },
    { k: 'Durata stimata', f: (a) => `${Math.max(1, Math.ceil(altSedute(a) * 1.5))} settimane` },
  ]
  const chosen = quote.scelta ?? quote.alternative[0].id
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead><tr className="border-b border-line text-left text-xs text-sub"><th className="w-36 py-2 pr-3 font-medium">Confronto</th>{quote.alternative.map((a) => (
          <th key={a.id} className="px-3 py-2 align-top"><div className="font-semibold text-ink">{a.nome}</div>
            {editable
              ? <button className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${chosen === a.id ? 'bg-accent text-white' : 'bg-muted text-sub hover:text-ink'}`} onClick={() => { upsert({ ...quote, scelta: a.id }); toast(`Piano proposto: ${a.nome}`) }}>{chosen === a.id && <Check className="h-3 w-3" />}{chosen === a.id ? 'Proposto' : 'Proponi'}</button>
              : chosen === a.id && quote.scelta ? <Badge tone="green">Scelto</Badge> : null}</th>))}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.k} className="border-b border-line/60 last:border-0"><td className="py-1.5 pr-3 text-sub">{r.k}</td>{quote.alternative.map((a) => <td key={a.id} className="px-3 py-1.5 tabular-nums">{r.f(a)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/* ───────── Aggiunta voce ───────── */
function VoceModal({ open, onClose, onSave, fase }: { open: boolean; onClose: () => void; onSave: (v: PlanItem) => void; fase: number }) {
  const [cod, setCod] = useState(''); const [denti, setDenti] = useState(''); const [op, setOp] = useState('d2'); const [sed, setSed] = useState(1); const [prezzo, setPrezzo] = useState(0)
  const pr = PRESTAZIONI.find((x) => x.codice === cod)
  const parsed = denti.split(/[\s,;]+/).map(Number).filter((n) => n >= 11 && n <= 85)
  return (
    <Modal open={open} onClose={onClose} title="Aggiungi voce dal listino" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!pr} onClick={() => { onSave({ id: uid('pi'), voce: pr!.voce, codice: pr!.codice, denti: parsed, prezzo, operatoreId: op, sedute: sed, fase }); setCod(''); setDenti('') }}>Aggiungi</Button></>}>
      <div className="space-y-3">
        <Field label="Prestazione"><Combobox placeholder="Cerca nel listino…" value={cod} onChange={(v) => { setCod(v); const p = PRESTAZIONI.find((x) => x.codice === v); if (p) setPrezzo(p.prezzo) }} options={PRESTAZIONI.map((p) => ({ value: p.codice, label: p.voce, sub: `${p.codice} · ${eur(p.prezzo)}` }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Denti (FDI, separati da virgola)"><Input value={denti} onChange={(e) => setDenti(e.target.value)} placeholder="es. 36, 37" /></Field>
          <Field label="Importo (€)"><Input type="number" min={0} value={prezzo} onChange={(e) => setPrezzo(Number(e.target.value))} /></Field>
          <Field label="Operatore"><Select value={op} onChange={(e) => setOp(e.target.value)}>{OPERATORI.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select></Field>
          <Field label="Sedute previste"><Input type="number" min={1} value={sed} onChange={(e) => setSed(Math.max(1, Number(e.target.value)))} /></Field>
        </div>
      </div>
    </Modal>
  )
}

function RemoveAlt({ onConfirm }: { onConfirm: () => void }) {
  const [o, setO] = useState(false)
  return <><Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setO(true)}>Rimuovi piano</Button><ConfirmDialog open={o} onClose={() => setO(false)} onConfirm={onConfirm} danger title="Rimuovere l’alternativa?" text="L’alternativa e le sue voci verranno eliminate dal preventivo." confirmLabel="Rimuovi" /></>
}

/* ───────── Editor di una alternativa ───────── */
function AltEditor({ quote, alt, editable, canExec }: { quote: Quote; alt: PlanAlt; editable: boolean; canExec: boolean }) {
  const upsert = useStore((s) => s.upsertQuote); const orders = useStore((s) => s.orders); const canLab = useCan('lab.prescrivi')
  const [addFase, setAddFase] = useState<number | null>(null)
  const [sconto, setSconto] = useState(alt.sconto); const [motivo, setMotivo] = useState(alt.scontoMotivo ?? ''); const [acconto, setAcconto] = useState(alt.acconto); const [rate, setRate] = useState(alt.rate); const [fin, setFin] = useState(!!alt.finanziamento)
  const patchAlt = (f: (a: PlanAlt) => PlanAlt) => upsert({ ...quote, alternative: quote.alternative.map((a) => (a.id === alt.id ? f(a) : a)) })
  const fasi = alt.fasi.length ? alt.fasi : ALT_FALLBACK_FASI
  const err = sconto > 0 && !motivo.trim() ? 'Indica la motivazione dello sconto' : sconto < 0 || sconto > 100 ? 'Sconto non valido' : ''
  const dirty = sconto !== alt.sconto || motivo !== (alt.scontoMotivo ?? '') || acconto !== alt.acconto || rate !== alt.rate || fin !== !!alt.finanziamento
  const rata = rate > 0 ? Math.max(0, altSubtotal(alt) * (1 - sconto / 100) - acconto) / rate : 0
  return (
    <div className="space-y-4">
      {editable && (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Nome del piano" className="w-56"><Input value={alt.nome} onChange={(e) => patchAlt((a) => ({ ...a, nome: e.target.value }))} /></Field>
          <Button size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => { const c = clone(alt); c.id = uid('alt'); c.nome = alt.nome + ' (copia)'; c.voci = c.voci.map((v) => ({ ...v, id: uid('pi') })); upsert({ ...quote, alternative: [...quote.alternative, c] }); toast('Piano duplicato') }}>Duplica piano</Button>
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { upsert({ ...quote, alternative: [...quote.alternative, { id: uid('alt'), nome: `Piano ${String.fromCharCode(65 + quote.alternative.length)}`, fasi: ['Fase 1'], voci: [], sconto: 0, acconto: 0, rate: 0 }] }); toast('Alternativa aggiunta') }}>Nuova alternativa</Button>
          {quote.alternative.length > 1 && <RemoveAlt onConfirm={() => { upsert({ ...quote, scelta: quote.scelta === alt.id ? undefined : quote.scelta, alternative: quote.alternative.filter((a) => a.id !== alt.id) }); toast('Alternativa rimossa', 'amber') }} />}
        </div>
      )}
      {fasi.map((fn, fi) => {
        const voci = alt.voci.filter((v) => Math.min(v.fase, fasi.length - 1) === fi)
        return (
          <div key={fi} className="rounded-lg border border-line">
            <div className="flex items-center justify-between gap-2 border-b border-line bg-muted/40 px-3 py-2">
              {editable && alt.fasi.length
                ? <input aria-label={`Nome fase ${fi + 1}`} className="h-7 min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 text-sm font-semibold hover:border-line focus:border-accent focus:outline-none" value={fn} onChange={(e) => patchAlt((a) => ({ ...a, fasi: a.fasi.map((f, i) => (i === fi ? e.target.value : f)) }))} />
                : <div className="text-sm font-semibold">Fase {fi + 1} · {fn}</div>}
              <div className="flex items-center gap-2 text-xs text-sub"><span className="tabular-nums">{eur(voci.reduce((t, v) => t + v.prezzo, 0))}</span>{editable && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAddFase(fi)}>Voce</Button>}</div>
            </div>
            {voci.length === 0 ? <div className="px-3 py-4 text-center text-xs text-sub">Nessuna voce in questa fase.</div> : (
              <ul className="divide-y divide-line">{voci.map((v) => {
                const o = v.labOrderId ? orders.find((x) => x.id === v.labOrderId) : undefined
                const protesica = v.codice.startsWith('PRO')
                return (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    {canExec && <Checkbox aria-label={`Eseguita: ${v.voce}`} checked={!!v.eseguita} onChange={(e) => { const on = e.target.checked; patchAlt((a) => ({ ...a, voci: a.voci.map((x) => (x.id === v.id ? { ...x, eseguita: on } : x)) })); toast(on ? 'Voce segnata come eseguita' : 'Esecuzione annullata', 'blue') }} />}
                    <div className="min-w-0 flex-1"><div className="font-medium">{v.voce}</div><div className="text-xs text-sub">{v.codice} · {staffName(v.operatoreId)} · {v.sedute} sedut{v.sedute === 1 ? 'a' : 'e'}{v.denti.length > 0 && ` · denti ${v.denti.join(', ')}`}</div></div>
                    {v.accettata === true && <Badge tone="green">Accettata</Badge>}
                    {v.eseguita && <Badge tone="green">Eseguita</Badge>}
                    {protesica && (o
                      ? <Link to={`/laboratorio/lavori/${o.id}`} className="inline-flex items-center gap-1"><span className="text-xs text-sub">{o.codice}</span><OrderStatusPill s={o.stato} /></Link>
                      : v.accettata && canLab ? <Link to={`/clinica/prescrizione-lab?paziente=${quote.pazienteId}&quote=${quote.id}&voce=${v.id}`}><Badge tone="amber"><AlertTriangle className="h-3 w-3" />Da prescrivere</Badge></Link> : <Badge tone="neutral">Senza lavoro lab</Badge>)}
                    {editable ? <Input aria-label="Importo voce" type="number" min={0} className="h-8 w-24 text-right" value={v.prezzo} onChange={(e) => patchAlt((a) => ({ ...a, voci: a.voci.map((x) => (x.id === v.id ? { ...x, prezzo: Number(e.target.value) } : x)) }))} /> : <span className="w-20 text-right tabular-nums">{eur(v.prezzo)}</span>}
                    {editable && <button aria-label={`Rimuovi ${v.voce}`} className="rounded p-1 text-sub hover:bg-muted hover:text-red-600" onClick={() => patchAlt((a) => ({ ...a, voci: a.voci.filter((x) => x.id !== v.id) }))}><Trash2 className="h-4 w-4" /></button>}
                  </li>
                )
              })}</ul>
            )}
          </div>
        )
      })}
      {editable && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => patchAlt((a) => ({ ...a, fasi: [...(a.fasi.length ? a.fasi : ALT_FALLBACK_FASI), `Fase ${(a.fasi.length || 1) + 1}`] }))}>Aggiungi fase</Button>}
      <VoceModal open={addFase !== null} onClose={() => setAddFase(null)} fase={addFase ?? 0} onSave={(v) => { patchAlt((a) => ({ ...a, fasi: a.fasi.length ? a.fasi : ALT_FALLBACK_FASI, voci: [...a.voci, v] })); toast('Voce aggiunta al piano'); setAddFase(null) }} />

      <Card title="Condizioni economiche">
        {editable ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Sconto %" error={err}><Input type="number" min={0} max={100} value={sconto} invalid={!!err} onChange={(e) => setSconto(Number(e.target.value))} /></Field>
              <Field label="Motivazione sconto" className="sm:col-span-3"><Input value={motivo} placeholder="Obbligatoria se c’è uno sconto" onChange={(e) => setMotivo(e.target.value)} /></Field>
              <Field label="Acconto (€)"><Input type="number" min={0} value={acconto} onChange={(e) => setAcconto(Number(e.target.value))} /></Field>
              <Field label="Numero rate"><Input type="number" min={0} max={36} value={rate} onChange={(e) => setRate(Math.max(0, Number(e.target.value)))} /></Field>
              <div className="flex items-end pb-1 sm:col-span-2"><Switch checked={fin} onChange={setFin} label="Finanziamento (società esterna)" /></div>
            </div>
            <div className="flex items-center justify-between rounded-md bg-muted p-2.5 text-sm"><span>Totale <b>{eur(altSubtotal(alt) * (1 - sconto / 100))}</b>{rate > 0 && <> · {rate} rate da <b>{eur(rata)}</b></>}</span>
              <Button variant="accent" size="sm" disabled={!!err || !dirty} onClick={() => { patchAlt((a) => ({ ...a, sconto, scontoMotivo: sconto > 0 ? motivo.trim() : undefined, acconto, rate, finanziamento: fin })); toast('Condizioni salvate') }}>Salva condizioni</Button></div>
          </div>
        ) : (
          <dl className="grid gap-x-8 sm:grid-cols-2"><KV k="Subtotale" v={eur(altSubtotal(alt))} /><KV k="Sconto" v={alt.sconto ? `${alt.sconto}% · ${alt.scontoMotivo ?? ''}` : '—'} /><KV k="Totale" v={<b>{eur(altTotal(alt))}</b>} /><KV k="Acconto" v={alt.acconto ? eur(alt.acconto) : '—'} /><KV k="Pagamento" v={alt.rate ? `${alt.rate} rate${alt.finanziamento ? ' · finanziamento' : ''}` : 'Unica soluzione'} /><KV k="Sedute previste" v={altSedute(alt)} /></dl>
        )}
      </Card>
    </div>
  )
}

/* ───────── Pannello completo del preventivo ───────── */
export function QuotePanel({ quote }: { quote: Quote }) {
  const role = useRole(); const nav = useNavigate()
  const upsert = useStore((s) => s.upsertQuote); const setStatus = useStore((s) => s.setQuoteStatus)
  const quotes = useStore((s) => s.quotes); const activity = useStore((s) => s.activity); const patients = useStore((s) => s.patients)
  const canEditPerm = useCan('piano.edit'); const canSeduta = useCan('seduta')
  const patient = patients.find((p) => p.id === quote.pazienteId)
  const [altId, setAltId] = useState(quote.scelta ?? quote.alternative[0].id)
  const [print, setPrint] = useState(false); const [printAlt, setPrintAlt] = useState<string>(''); const [acc, setAcc] = useState<'accettato' | 'parziale' | null>(null); const [rej, setRej] = useState(false)
  const alt = quote.alternative.find((a) => a.id === altId) ?? quote.alternative[0]
  const editable = canEditPerm && quote.stato === 'bozza'
  const trans = PLAN_TRANSITIONS[quote.stato].filter((t) => t.roles.includes(role))
  const versions = useMemo(() => quotes.filter((q) => q.pazienteId === quote.pazienteId && q.titolo === quote.titolo).sort((a, b) => b.versione - a.versione), [quotes, quote.pazienteId, quote.titolo])
  const history = useMemo(() => {
    const it: { id: string; when: string; text: ReactNode; tone?: 'green' | 'red' | 'blue' | 'amber' | 'neutral'; ts: string }[] = [{ id: 'cr', ts: quote.creato, when: fmtDateTime(quote.creato), text: <>Preventivo creato — versione {quote.versione} di {staffName(quote.medicoId)}</>, tone: 'neutral' }]
    if (quote.firmato) it.push({ id: 'fi', ts: quote.firmato, when: fmtDateTime(quote.firmato), text: 'Accettazione firmata dal paziente', tone: 'green' })
    activity.filter((a) => a.entita === quote.id).forEach((a) => it.push({ id: a.id, ts: a.data, when: fmtDateTime(a.data), text: a.azione, tone: 'blue' }))
    return it.sort((a, b) => b.ts.localeCompare(a.ts))
  }, [quote, activity])

  const doTransition = (to: Quote['stato']) => {
    if (to === 'accettato' || to === 'parziale') { setAcc(to); return }
    if (to === 'rifiutato') { setRej(true); return }
    if (to === 'presentato') {
      if (!quote.alternative.some((a) => a.voci.length)) { toast('Aggiungi almeno una voce prima di presentare il preventivo', 'red'); return }
      upsert({ ...quote, ricontatto: addDays(new Date(), 7).toISOString() }); setStatus(quote.id, 'presentato'); toast('Preventivo presentato: ricontatto fissato tra 7 giorni', 'blue'); return
    }
    if (to === 'bozza') upsert({ ...quote, scadenza: addDays(new Date(), 30).toISOString(), ricontatto: undefined })
    setStatus(quote.id, to); toast(`Preventivo: ${PLAN_STATES[to].label}`, 'blue')
  }
  const newVersion = () => {
    const c = clone(quote); c.id = uid('q'); c.versione = quote.versione + 1; c.stato = 'bozza'; c.creato = NOW(); c.scadenza = addDays(new Date(), 30).toISOString(); c.firmato = undefined; c.motivoRifiuto = undefined; c.ricontatto = undefined; c.scelta = undefined
    c.alternative = c.alternative.map((a) => ({ ...a, id: uid('alt'), voci: a.voci.map((v) => ({ ...v, id: uid('pi'), accettata: undefined, eseguita: false, labOrderId: undefined })) }))
    if (quote.stato === 'presentato') setStatus(quote.id, 'scaduto')
    upsert(c); toast(`Creata la versione ${c.versione} (bozza)`); nav(`/clinica/preventivi/${c.id}`)
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-semibold">{quote.titolo}</h2><Badge>v{quote.versione}</Badge><PlanStatusPill s={quote.stato} /></div>
            <div className="mt-1 text-xs text-sub">{patient && <><Link className="font-medium text-accent hover:underline" to={`/clinica/pazienti/${patient.id}`}>{pName(patient)}</Link> · </>}{staffName(quote.medicoId)} · creato il {fmtDate(quote.creato)} · valido fino al {fmtDate(quote.scadenza)}{quote.ricontatto && <> · ricontatto il {fmtDate(quote.ricontatto)}</>}</div>
            {quote.motivoRifiuto && <div className="mt-1 text-xs font-medium text-red-700">Motivo del rifiuto: {quote.motivoRifiuto}</div>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {trans.map((t) => <Button key={t.to} variant={['rifiutato', 'scaduto'].includes(t.to) ? 'secondary' : 'accent'} size="sm" icon={t.to === 'accettato' ? <PenLine className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />} onClick={() => doTransition(t.to)}>{t.label}</Button>)}
            {canEditPerm && <Button size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={newVersion}>Nuova versione</Button>}
            <Button size="sm" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => { setPrintAlt(alt.id); setPrint(true) }}>Stampa / PDF</Button>
          </div>
        </div>
      </Card>
      <ProtesiBanner quote={quote} />
      {quote.alternative.length > 1 && <Card title="Confronto alternative"><CompareAlts quote={quote} editable={editable} /></Card>}
      <Card pad={false}>
        <Tabs className="px-3" value={alt.id} onChange={setAltId} tabs={quote.alternative.map((a) => ({ key: a.id, label: a.nome, count: a.voci.length }))} />
        <div className="p-4">
          {alt.voci.length === 0 && !editable ? <EmptyState title="Piano vuoto" text="Questo piano non contiene ancora voci." /> : <AltEditor key={alt.id} quote={quote} alt={alt} editable={editable} canExec={(canSeduta || canEditPerm) && quote.stato === 'in_corso'} />}
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={<span className="inline-flex items-center gap-1.5"><Copy className="h-4 w-4" />Versioni</span>}>
          <ul className="space-y-1.5 text-sm">{versions.map((v) => <li key={v.id} className="flex items-center justify-between gap-2"><Link to={`/clinica/preventivi/${v.id}`} className={v.id === quote.id ? 'font-semibold' : 'text-accent hover:underline'}>Versione {v.versione}{v.id === quote.id && ' (corrente)'}</Link><span className="flex items-center gap-2 text-xs text-sub">{fmtDate(v.creato)}<PlanStatusPill s={v.stato} /></span></li>)}</ul>
        </Card>
        <Card title={<span className="inline-flex items-center gap-1.5"><History className="h-4 w-4" />Cronologia</span>}><Timeline items={history} /></Card>
      </div>
      <Modal wide open={print} onClose={() => setPrint(false)} title="Anteprima preventivo">
        {quote.alternative.length > 1 && <div className="no-print mb-3 max-w-xs"><Field label="Piano da stampare"><Select value={printAlt} onChange={(e) => setPrintAlt(e.target.value)}>{quote.alternative.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select></Field></div>}
        <PrintSheet onClose={() => setPrint(false)} title="Preventivo — anteprima A4"><QuoteSheet quote={quote} patient={patient} altId={printAlt || alt.id} /></PrintSheet>
      </Modal>
      {acc && <AcceptModal quote={quote} mode={acc} open onClose={() => setAcc(null)} />}
      {rej && <RejectModal quote={quote} open onClose={() => setRej(false)} />}
    </div>
  )
}
