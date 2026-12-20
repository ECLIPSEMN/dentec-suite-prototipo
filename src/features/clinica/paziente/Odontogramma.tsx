import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eraser, ListPlus } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, Combobox, Field, Modal, Select } from '@/components/ui/base'
import { COND_META, Odontogram, OdontoLegend } from '@/components/domain/Odontogram'
import { OrderStatusPill } from '@/components/domain/badges'
import type { Cond, Patient, Surface, ToothLevel } from '@/domain/types'
import { DOCTORS, ORDER_TYPE_LABEL, PRESTAZIONI } from '@/mocks/base'
import { eur, fmtDate } from '@/lib/dates'
import { staffName, useCan } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { NOW, PazMissing, usePaz } from '../_paziente/shared'
import { TOOTH_SPECIFIC, addVociToPlan, newItem } from '../_paziente/QuoteEditor'

const LEVELS: { key: ToothLevel; label: string; hint: string }[] = [
  { key: 'esistente', label: 'Esistente', hint: 'Stato attuale rilevato in bocca' }, { key: 'piano', label: 'Piano', hint: 'Interventi pianificati' }, { key: 'eseguito', label: 'Eseguito', hint: 'Interventi già completati' },
]

export function PazOdontogramma() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const mark = useStore((s) => s.markTooth); const unmark = useStore((s) => s.removeTooth)
  const notes = useStore((s) => s.notes); const attachments = useStore((s) => s.attachments); const orders = useStore((s) => s.orders); const quotes = useStore((s) => s.quotes)
  const canEdit = useCan('paziente.edit') || useCan('clinica.note')
  const nav = useNavigate()
  const [layer, setLayer] = useState<ToothLevel | 'tutti'>('tutti'); const [write, setWrite] = useState<ToothLevel>('esistente')
  const [selected, setSelected] = useState<number[]>([]); const [surf, setSurf] = useState<Record<number, Surface[]>>({})
  const [planOpen, setPlanOpen] = useState(false)
  const focus = selected[selected.length - 1]

  const apply = (c: Cond) => {
    if (!selected.length) return toast('Seleziona prima uno o più denti', 'amber')
    const whole = COND_META[c].whole
    if (!whole && !selected.some((f) => (surf[f] ?? []).length)) return toast('Per questa condizione seleziona anche le superfici (M, O, D, V, L) cliccandole sul dente', 'amber')
    let n = 0
    selected.forEach((f) => { const s = surf[f] ?? []; if (!whole && !s.length) return; mark(p.id, { fdi: f, level: write, cond: c, surfaces: whole ? undefined : s, data: NOW() }); n++ })
    toast(`${COND_META[c].label} registrata su ${n} dent${n === 1 ? 'e' : 'i'} (${LEVELS.find((l) => l.key === write)!.label.toLowerCase()})`)
    setSurf({})
  }
  const remove = () => {
    if (!selected.length) return toast('Seleziona prima uno o più denti', 'amber')
    selected.forEach((f) => unmark(p.id, f, write)); toast(`Livello «${write}» azzerato sui denti selezionati`, 'blue'); setSurf({})
  }
  const history = useMemo(() => {
    if (!focus) return null
    const t = String(focus)
    return {
      marks: p.denti.filter((m) => m.fdi === focus),
      notes: notes.filter((n) => n.pazienteId === p.id && (n.titolo + ' ' + n.testo).includes(t)),
      imgs: attachments.filter((a) => a.pazienteId === p.id && a.denti.includes(focus)),
      orders: orders.filter((o) => o.pazienteId === p.id && o.elementi.includes(focus)),
      plan: quotes.filter((q) => q.pazienteId === p.id).flatMap((q) => q.alternative.flatMap((a) => a.voci.filter((v) => v.denti.includes(focus)).map((v) => ({ q, a, v })))),
    }
  }, [focus, p.id, p.denti, notes, attachments, orders, quotes])

  return (
    <div className="space-y-4">
      <Card title="Odontogramma" actions={<span className="text-xs text-sub">{p.denti.length} segnalazioni registrate</span>}>
        <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-3">
          <div><div className="mb-1 text-xs font-medium text-sub">Livello visualizzato</div>
            <div className="inline-flex rounded-md border border-line p-0.5" role="group" aria-label="Livello visualizzato">
              {([['tutti', 'Tutti'], ...LEVELS.map((l) => [l.key, l.label])] as [string, string][]).map(([k, l]) => <button key={k} aria-pressed={layer === k} onClick={() => setLayer(k as ToothLevel | 'tutti')} className={cn('h-8 rounded px-3 text-sm', layer === k ? 'bg-accent text-white' : 'text-sub hover:text-ink')}>{l}</button>)}
            </div></div>
          {canEdit && <div><div className="mb-1 text-xs font-medium text-sub">Scrivi su livello</div>
            <div className="inline-flex rounded-md border border-line p-0.5" role="radiogroup" aria-label="Livello di scrittura">
              {LEVELS.map((l) => <button key={l.key} role="radio" aria-checked={write === l.key} title={l.hint} onClick={() => { setWrite(l.key); if (layer !== 'tutti') setLayer(l.key) }} className={cn('h-8 rounded px-3 text-sm', write === l.key ? 'bg-ink text-surface' : 'text-sub hover:text-ink')}>{l.label}</button>)}
            </div></div>}
        </div>
        <Odontogram marks={p.denti} layer={layer} selected={selected} onSelect={setSelected} surfSel={surf} onSurface={(f, s) => { if (!selected.includes(f)) setSelected([...selected, f]); setSurf((cur) => { const a = cur[f] ?? []; return { ...cur, [f]: a.includes(s) ? a.filter((x) => x !== s) : [...a, s] } }) }} readOnly={false} />
        <div className="mt-3"><OdontoLegend /></div>
        <p className="mt-2 text-xs text-sub">Contorno tratteggiato con «P» = intervento pianificato · spunta verde = eseguito. Per ogni dente e livello è registrata una condizione (l’ultima applicata).</p>
      </Card>

      {canEdit && (
        <Card title={<>Applica condizione <span className="font-normal text-sub">— livello «{write}» · {selected.length ? `denti ${selected.join(', ')}` : 'nessun dente selezionato'}</span></>}
          actions={<><Button size="sm" icon={<Eraser className="h-3.5 w-3.5" />} onClick={remove}>Azzera livello</Button><Button size="sm" variant="accent" icon={<ListPlus className="h-3.5 w-3.5" />} disabled={!selected.length} onClick={() => setPlanOpen(true)}>Aggiungi voce al piano di cura</Button></>}>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(COND_META) as Cond[]).map((c) => <button key={c} onClick={() => apply(c)} className="inline-flex h-9 items-center gap-2 rounded-md border border-line px-3 text-sm font-medium hover:bg-muted"><span className="h-3 w-3 rounded-sm" style={{ background: COND_META[c].color }} />{COND_META[c].label}</button>)}
          </div>
        </Card>
      )}

      {focus && history ? (
        <Card title={`Storico del dente ${focus}`} actions={<Button size="sm" variant="ghost" onClick={() => setSelected([])}>Chiudi</Button>}>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Section title="Condizioni">{history.marks.length ? history.marks.map((m, i) => <li key={i} className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COND_META[m.cond].color }} />{COND_META[m.cond].label}{m.surfaces?.length ? ` (${m.surfaces.join('')})` : ''}</span><Badge tone={m.level === 'eseguito' ? 'green' : m.level === 'piano' ? 'amber' : 'neutral'}>{m.level}</Badge></li>) : null}</Section>
            <Section title="Note cliniche">{history.notes.map((n) => <li key={n.id}><Link className="text-accent hover:underline" to={`/clinica/pazienti/${p.id}/diario`}>{n.titolo}</Link><div className="text-xs text-sub">{fmtDate(n.data)} · {staffName(n.medicoId)}</div></li>)}</Section>
            <Section title="RX e imaging">{history.imgs.map((a) => <li key={a.id}><Link className="text-accent hover:underline" to={`/clinica/pazienti/${p.id}/imaging`}>{a.nome}</Link><div className="text-xs text-sub">{a.tipo} · {fmtDate(a.data)}</div></li>)}</Section>
            <Section title="Lavori di laboratorio">{history.orders.map((o) => <li key={o.id} className="flex items-center justify-between gap-2"><Link className="text-accent hover:underline" to={`/laboratorio/lavori/${o.id}`}>{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</Link><OrderStatusPill s={o.stato} /></li>)}</Section>
            <Section title="Voci di piano" wide>{history.plan.map(({ q, v }) => <li key={v.id} className="flex items-center justify-between gap-2"><Link className="text-accent hover:underline" to={`/clinica/preventivi/${q.id}`}>{v.voce}</Link><span className="text-xs text-sub">{eur(v.prezzo)} · {v.eseguita ? 'eseguita' : q.stato}</span></li>)}</Section>
          </div>
        </Card>
      ) : <p className="text-sm text-sub">Seleziona un dente per vedere lo storico: note cliniche, RX, lavori di laboratorio e voci di piano.</p>}

      {planOpen && <PlanModal p={p} teeth={selected} onClose={() => setPlanOpen(false)} onDone={(qid, created, n) => { setPlanOpen(false); toast(`${n} vo${n === 1 ? 'ce aggiunta' : 'ci aggiunte'} ${created ? 'a un nuovo preventivo in bozza' : 'al piano di cura'}`); nav(`/clinica/preventivi/${qid}`) }} />}
    </div>
  )
}
function Section({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : []
  return <div className={cn(wide && 'md:col-span-2 xl:col-span-4')}><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-sub">{title}</div>{items.length ? <ul className="space-y-1.5 text-sm">{children}</ul> : <p className="text-sm text-sub">Nessun elemento.</p>}</div>
}

function PlanModal({ p, teeth, onClose, onDone }: { p: Patient; teeth: number[]; onClose: () => void; onDone: (quoteId: string, created: boolean, n: number) => void }) {
  const [cod, setCod] = useState(''); const [medico, setMedico] = useState(p.medicoId); const [fase, setFase] = useState(0)
  const pr = PRESTAZIONI.find((x) => x.codice === cod)
  const save = () => {
    if (!pr) return
    const items = TOOTH_SPECIFIC(pr.codice) ? teeth.map((t) => newItem(pr.codice, [t], medico, fase)) : [newItem(pr.codice, [], medico, fase)]
    const r = addVociToPlan(p.id, medico, items); onDone(r.quoteId, r.created, items.length)
  }
  return (
    <Modal open onClose={onClose} title="Aggiungi voce al piano di cura" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!pr} onClick={save}>Aggiungi al piano</Button></>}>
      <div className="space-y-3">
        <p className="text-sm text-sub">Denti selezionati: <b className="text-ink">{teeth.join(', ')}</b>. La voce viene aggiunta alla prima alternativa del piano aperto; se non esiste, si crea un nuovo preventivo in bozza.</p>
        <Field label="Prestazione"><Combobox placeholder="Cerca nel listino…" value={cod} onChange={setCod} options={PRESTAZIONI.map((x) => ({ value: x.codice, label: x.voce, sub: `${x.codice} · ${eur(x.prezzo)}` }))} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Medico"><Select value={medico} onChange={(e) => setMedico(e.target.value)}>{DOCTORS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select></Field>
          <Field label="Fase del piano"><Select value={fase} onChange={(e) => setFase(Number(e.target.value))}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>Fase {n + 1}</option>)}</Select></Field>
        </div>
        {pr && TOOTH_SPECIFIC(pr.codice) && teeth.length > 1 && <p className="text-xs text-sub">Verrà creata una voce per ciascun dente ({teeth.length} × {eur(pr.prezzo)} = {eur(teeth.length * pr.prezzo)}).</p>}
      </div>
    </Modal>
  )
}
