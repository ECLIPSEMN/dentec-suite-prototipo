import { useState } from 'react'
import { ArrowDown, ArrowUp, Layers, Plus, Trash2, Wrench } from 'lucide-react'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { Badge, Button, Card, Checkbox, EmptyState, Field, FutureButton, IconButton, Input, Modal, Select, StatusPill } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { OriginBadge } from '@/components/domain/badges'
import type { Tone } from '@/domain/status'
import type { LabOrder, Machine } from '@/domain/types'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import { useCan } from '@/lib/helpers'
import { IN_LAB, useVisibleOrders } from './_lavoro/shared'

const ST: Record<Machine['stato'], { label: string; tone: Tone }> = { libera: { label: 'Libera', tone: 'green' }, in_lavoro: { label: 'In lavoro', tone: 'blue' }, manutenzione: { label: 'Manutenzione', tone: 'amber' } }

function MachineCard({ m, orders, canEdit }: { m: Machine; orders: LabOrder[]; canEdit: boolean }) {
  const patchMachine = useStore((s) => s.patchMachine); const patchOrder = useStore((s) => s.patchOrder); const openDrawer = useUI((s) => s.openDrawer)
  const byId = (id: string) => orders.find((o) => o.id === id)
  const [add, setAdd] = useState(''); const [nest, setNest] = useState(false); const [disco, setDisco] = useState(''); const [pick, setPick] = useState<string[]>([])
  const coda = m.coda.map(byId).filter((o): o is LabOrder => !!o)
  const candidates = orders.filter((o) => IN_LAB.includes(o.stato) && !m.coda.includes(o.id))
  const canNest = m.tipo === 'Fresatore' || m.tipo === 'Stampante 3D'
  const move = (i: number, d: -1 | 1) => { const c = [...m.coda]; const j = i + d; if (j < 0 || j >= c.length) return; [c[i], c[j]] = [c[j], c[i]]; patchMachine(m.id, { coda: c }) }
  const remove = (id: string) => { patchMachine(m.id, { coda: m.coda.filter((x) => x !== id), nesting: m.nesting.map((n) => ({ ...n, ordini: n.ordini.filter((x) => x !== id) })).filter((n) => n.ordini.length) }); patchOrder(id, { macchinaId: undefined }); toast('Lavoro rimosso dalla coda') }
  const addJob = () => { if (!add) return; patchMachine(m.id, { coda: [...m.coda, add] }); patchOrder(add, { macchinaId: m.id }); toast(`Lavoro aggiunto alla coda di ${m.nome}`); setAdd('') }
  const createNest = () => {
    if (!disco.trim() || pick.length < 2) return toast('Indica il disco/lotto e scegli almeno 2 lavori', 'red')
    patchMachine(m.id, { nesting: [...m.nesting, { disco: disco.trim(), ordini: pick }] }); toast(`Nesting creato: ${pick.length} elementi su ${disco.trim()}`); setNest(false); setDisco(''); setPick([])
  }
  return (
    <Card title={<span className="inline-flex flex-wrap items-center gap-2"><Wrench className="h-4 w-4 text-sub" aria-hidden />{m.nome}<StatusPill label={ST[m.stato].label} tone={ST[m.stato].tone} /></span>}
      actions={canEdit && <div role="group" aria-label={`Stato di ${m.nome}`} className="flex rounded-md border border-line p-0.5">{(Object.keys(ST) as Machine['stato'][]).map((s) => <button key={s} aria-pressed={m.stato === s} onClick={() => { patchMachine(m.id, { stato: s }); toast(`${m.nome}: ${ST[s].label}`, s === 'manutenzione' ? 'amber' : 'green') }} className={`rounded px-2 py-1 text-xs font-medium ${m.stato === s ? 'bg-accent text-white' : 'text-sub hover:text-ink'}`}>{ST[s].label}</button>)}</div>}>
      {m.stato === 'manutenzione' && <p className="mb-3 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">Macchina in manutenzione: i lavori in coda non verranno avviati finché non torna libera.</p>}
      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-sub"><span>Coda di lavoro ({coda.length})</span></div>
      {coda.length === 0 ? <EmptyState title="Coda vuota" text="Aggiungi un lavoro per pianificare l’utilizzo della macchina." /> : (
        <ol className="space-y-1.5">{coda.map((o, i) => (
          <li key={o.id} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-sm">
            <span className="w-5 text-xs text-sub">{i + 1}</span>
            <button className="font-semibold text-accent hover:underline" onClick={() => openDrawer({ kind: 'ordine', id: o.id })}>{o.codice}</button>
            <span className="min-w-0 flex-1 truncate text-xs text-sub">{ORDER_TYPE_LABEL[o.tipo]} · {o.materiale}</span><OriginBadge clienteId={o.clienteId} />
            {canEdit && <><IconButton label="Sposta su" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></IconButton><IconButton label="Sposta giù" disabled={i === coda.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></IconButton><IconButton label={`Rimuovi ${o.codice} dalla coda`} onClick={() => remove(o.id)}><Trash2 className="h-4 w-4" /></IconButton></>}
          </li>))}</ol>
      )}
      {canEdit && (
        <div className="mt-3 flex gap-2"><Select aria-label="Lavoro da aggiungere" value={add} onChange={(e) => setAdd(e.target.value)}><option value="">Aggiungi un lavoro in coda…</option>{candidates.map((o) => <option key={o.id} value={o.id}>{o.codice} — {ORDER_TYPE_LABEL[o.tipo]} ({o.materiale})</option>)}</Select><Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={addJob} disabled={!add}>Aggiungi</Button></div>
      )}
      {canNest && (
        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-1.5 flex items-center justify-between"><span className="inline-flex items-center gap-1 text-xs font-semibold text-sub"><Layers className="h-3.5 w-3.5" />Lotti di nesting ({m.nesting.length})</span>{canEdit && coda.length >= 2 && <Button size="sm" onClick={() => setNest(true)}>Nuovo nesting</Button>}</div>
          {m.nesting.length === 0 ? <p className="text-xs text-sub">Nessun nesting: raggruppa più elementi nello stesso disco per ridurre gli sprechi.</p> : (
            <ul className="space-y-1.5">{m.nesting.map((n, i) => (
              <li key={i} className="rounded-md bg-muted/60 p-2 text-sm"><div className="flex items-center justify-between"><span className="font-medium">Disco {n.disco}</span><span className="flex items-center gap-1"><Badge tone="blue">{n.ordini.length} elementi</Badge>{canEdit && <IconButton label="Elimina nesting" onClick={() => { patchMachine(m.id, { nesting: m.nesting.filter((_, k) => k !== i) }); toast('Nesting eliminato') }}><Trash2 className="h-4 w-4" /></IconButton>}</span></div>
                <div className="mt-1 flex flex-wrap gap-1">{n.ordini.map((id) => { const o = byId(id); return o ? <button key={id} onClick={() => openDrawer({ kind: 'ordine', id })} className="rounded-full bg-surface px-2 py-0.5 text-xs ring-1 ring-line hover:ring-accent">{o.codice} · {o.elementi.slice(0, 3).join(',')}</button> : null })}</div></li>))}</ul>
          )}
        </div>
      )}
      <div className="mt-3"><FutureButton size="sm" tip={`invio del job a ${m.nome} e lettura dello stato in tempo reale`}>Collega macchina</FutureButton></div>
      <Modal open={nest} onClose={() => setNest(false)} title={`Nuovo lotto di nesting — ${m.nome}`} footer={<><Button onClick={() => setNest(false)}>Annulla</Button><Button variant="accent" onClick={createNest}>Crea nesting</Button></>}>
        <div className="space-y-3"><Field label="Disco / lotto materiale"><Input value={disco} onChange={(e) => setDisco(e.target.value)} placeholder="es. ZR-24A117 · A2" /></Field>
          <div><div className="mb-1 text-xs font-medium text-sub">Lavori da annidare (min. 2)</div><ul className="space-y-1">{coda.map((o) => <li key={o.id}><Checkbox checked={pick.includes(o.id)} onChange={(e) => setPick(e.target.checked ? [...pick, o.id] : pick.filter((x) => x !== o.id))} label={`${o.codice} — ${ORDER_TYPE_LABEL[o.tipo]} (${o.materiale})`} /></li>)}</ul></div></div>
      </Modal>
    </Card>
  )
}

export function Macchinari() {
  const machines = useStore((s) => s.machines); const orders = useVisibleOrders(); const canEdit = useCan('lab.fase')
  return (
    <div>
      <PageHeader title="Macchinari" sub="Stato delle macchine, code di lavoro e lotti di nesting" />
      <div className="grid gap-4 xl:grid-cols-2">{machines.map((m) => <MachineCard key={m.id} m={m} orders={orders} canEdit={canEdit} />)}</div>
    </div>
  )
}
