import { useMemo, useState } from 'react'
import { addDays, parseISO } from 'date-fns'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, ClipboardList, Printer, Truck } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, StatCard, Tabs } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { PageHeader, PrintHeader, PrintSheet } from '@/components/domain/misc'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { useCan, pName } from '@/lib/helpers'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { uid } from '@/lib/utils'
import type { StockItem, StockMove } from '@/domain/types'
import { useLocal } from './_shared/useLocal'

interface PO { id: string; data: string; fornitore: string; righe: { articoloId: string; nome: string; qta: number; unita: string }[]; stato: 'bozza' | 'inviato' }
const tot = (a: StockItem) => a.lotti.reduce((s, l) => s + l.qta, 0)
interface LotRow { id: string; art: StockItem; lotto: string; scadenza: string; qta: number }

export function MagazzinoClinica() {
  const allowed = useCan('magazzino.clinica')
  const s = useStore()
  const [tab, setTab] = useState('articoli')
  const [move, setMove] = useState<'carico' | 'scarico' | null>(null)
  const [passport, setPassport] = useState<StockMove | null>(null)
  const [orders, setOrders] = useLocal<PO[]>('acquisti-clinica', [])
  const items = useMemo(() => s.stock.filter((x) => x.area === 'clinica'), [s.stock])
  const now = new Date()
  const lots: LotRow[] = items.flatMap((a) => a.lotti.map((l) => ({ id: `${a.id}|${l.lotto}`, art: a, lotto: l.lotto, scadenza: l.scadenza, qta: l.qta })))
  const below = items.filter((a) => tot(a) < a.scortaMin)
  const expiring = lots.filter((l) => l.qta > 0 && parseISO(l.scadenza) < addDays(now, 30))
  const moves = s.stockMoves.filter((m) => items.some((a) => a.id === m.articoloId))
  const impMoves = moves.filter((m) => items.find((a) => a.id === m.articoloId)?.impianto && m.pazienteId && m.qta < 0)
  const art = (id: string) => items.find((a) => a.id === id)
  const suppliers = [...new Set(items.map((a) => a.fornitore))]

  if (!allowed) return <><PageHeader title="Magazzino clinica" /><Card><EmptyState title="Area non disponibile" text="Il magazzino è gestito da ASO e direzione." /></Card></>

  const expState = (d: string) => (parseISO(d) < now ? 'scaduto' : parseISO(d) < addDays(now, 30) ? 'in_scadenza' : 'ok')
  const ExpBadge = ({ d }: { d: string }) => { const e = expState(d); return <span className="inline-flex items-center gap-1.5">{fmtDate(d)}{e === 'scaduto' && <Badge tone="red">Scaduto</Badge>}{e === 'in_scadenza' && <Badge tone="amber">In scadenza</Badge>}</span> }

  const artCols: Col<StockItem>[] = [
    { key: 'nome', header: 'Articolo', render: (a) => <span><b>{a.nome}</b>{a.impianto && <Badge tone="violet" className="ml-2">Impianto</Badge>}</span>, sort: (a) => a.nome },
    { key: 'cat', header: 'Categoria', render: (a) => a.categoria },
    { key: 'qta', header: 'Giacenza', render: (a) => <span className={tot(a) < a.scortaMin ? 'font-semibold text-red-600' : ''}>{tot(a)} {a.unita}</span>, align: 'right', sort: tot },
    { key: 'min', header: 'Scorta min.', render: (a) => `${a.scortaMin} ${a.unita}`, align: 'right' },
    { key: 'stato', header: 'Stato', render: (a) => (tot(a) < a.scortaMin ? <Badge tone="red"><AlertTriangle className="h-3 w-3" />Sotto scorta</Badge> : tot(a) < a.scortaMin * 1.3 ? <Badge tone="amber">In esaurimento</Badge> : <Badge tone="green">OK</Badge>) },
    { key: 'forn', header: 'Fornitore', render: (a) => a.fornitore },
  ]
  const artFilters: FilterDef<StockItem>[] = [
    { key: 'cat', label: 'Categoria', options: [...new Set(items.map((a) => a.categoria))].map((c) => ({ value: c, label: c })), test: (a, v) => a.categoria === v },
    { key: 'forn', label: 'Fornitore', options: suppliers.map((c) => ({ value: c, label: c })), test: (a, v) => a.fornitore === v },
    { key: 'scorta', label: 'Scorta', options: [{ value: 'sotto', label: 'Sotto minimo' }, { value: 'ok', label: 'Regolare' }], test: (a, v) => (v === 'sotto') === tot(a) < a.scortaMin },
  ]
  const lotCols: Col<LotRow>[] = [
    { key: 'art', header: 'Articolo', render: (l) => l.art.nome, sort: (l) => l.art.nome },
    { key: 'lotto', header: 'Lotto', render: (l) => <b>{l.lotto}</b> },
    { key: 'scad', header: 'Scadenza', render: (l) => <ExpBadge d={l.scadenza} />, sort: (l) => l.scadenza },
    { key: 'qta', header: 'Quantità', render: (l) => `${l.qta} ${l.art.unita}`, align: 'right', sort: (l) => l.qta },
  ]
  const lotFilters: FilterDef<LotRow>[] = [{ key: 'scad', label: 'Scadenza', options: [{ value: 'scaduto', label: 'Scaduti' }, { value: 'in_scadenza', label: 'In scadenza (<30 gg)' }, { value: 'ok', label: 'Regolari' }], test: (l, v) => expState(l.scadenza) === v }]
  const movCols: Col<StockMove>[] = [
    { key: 'data', header: 'Data', render: (m) => fmtDateTime(m.data), sort: (m) => m.data },
    { key: 'art', header: 'Articolo', render: (m) => art(m.articoloId)?.nome },
    { key: 'lotto', header: 'Lotto', render: (m) => m.lotto },
    { key: 'qta', header: 'Quantità', render: (m) => <span className={m.qta < 0 ? 'text-red-600' : 'text-emerald-700'}>{m.qta > 0 ? '+' : ''}{m.qta}</span>, align: 'right' },
    { key: 'causale', header: 'Causale', render: (m) => m.causale },
    { key: 'paz', header: 'Paziente', render: (m) => (m.pazienteId ? pName(s.patients.find((p) => p.id === m.pazienteId)) : '—') },
  ]
  const genPO = () => {
    const groups = new Map<string, PO['righe']>()
    below.forEach((a) => { const q = Math.max(a.scortaMin * 2 - tot(a), 1); groups.set(a.fornitore, [...(groups.get(a.fornitore) ?? []), { articoloId: a.id, nome: a.nome, qta: q, unita: a.unita }]) })
    const created: PO[] = [...groups].filter(([f]) => !orders.some((o) => o.fornitore === f && o.stato === 'bozza')).map(([fornitore, righe]) => ({ id: uid('po'), data: new Date().toISOString(), fornitore, righe, stato: 'bozza' }))
    if (!created.length) { toast(below.length ? 'Le bozze per questi fornitori esistono già.' : 'Nessun articolo sotto scorta minima.', 'blue'); return }
    setOrders([...created, ...orders]); toast(`${created.length} ordini di acquisto in bozza generati`)
  }

  return (
    <div>
      <PageHeader title="Magazzino clinica" sub="Articoli, lotti, scadenze e tracciabilità degli impianti."
        actions={<><Button icon={<ArrowDownToLine className="h-4 w-4" />} onClick={() => setMove('carico')}>Carico</Button><Button icon={<ArrowUpFromLine className="h-4 w-4" />} onClick={() => setMove('scarico')}>Scarico</Button></>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Articoli" value={items.length} icon={<Boxes className="h-4 w-4" />} />
        <StatCard label="Sotto scorta minima" value={below.length} tone={below.length ? 'red' : 'green'} icon={<AlertTriangle className="h-4 w-4" />} onClick={() => setTab('articoli')} sub={below.slice(0, 2).map((a) => a.nome.split(' ').slice(0, 2).join(' ')).join(', ')} />
        <StatCard label="Lotti in scadenza / scaduti" value={expiring.length} tone={expiring.some((l) => parseISO(l.scadenza) < now) ? 'red' : expiring.length ? 'amber' : 'green'} onClick={() => setTab('lotti')} />
        <StatCard label="Ordini di acquisto in bozza" value={orders.filter((o) => o.stato === 'bozza').length} icon={<ClipboardList className="h-4 w-4" />} onClick={() => setTab('acquisti')} />
      </div>
      {below.length > 0 && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"><AlertTriangle className="h-4 w-4" aria-hidden /><span><b>{below.length}</b> articol{below.length === 1 ? 'o è' : 'i sono'} sotto la scorta minima: {below.map((a) => a.nome).join(' · ')}</span><Button size="sm" className="ml-auto" onClick={() => { genPO(); setTab('acquisti') }}>Genera ordini di acquisto</Button></div>}
      <Tabs value={tab} onChange={setTab} className="mb-4" tabs={[{ key: 'articoli', label: 'Articoli', count: items.length }, { key: 'lotti', label: 'Lotti e scadenze', count: lots.length }, { key: 'movimenti', label: 'Carichi e scarichi' }, { key: 'fornitori', label: 'Fornitori', count: suppliers.length }, { key: 'acquisti', label: 'Ordini di acquisto', count: orders.length }, { key: 'impianti', label: 'Tracciabilità impianti', count: impMoves.length }]} />

      {tab === 'articoli' && <DataTable id="mag-clinica-art" rows={items} cols={artCols} filters={artFilters} searchText={(a) => `${a.nome} ${a.categoria} ${a.fornitore}`} views={[{ name: 'Sotto scorta', filters: { scorta: 'sotto' } }]} onRowClick={(a) => { setTab('lotti') ; toast(`Lotti di ${a.nome}`, 'blue') }} />}
      {tab === 'lotti' && <DataTable id="mag-clinica-lotti" rows={lots} cols={lotCols} filters={lotFilters} searchText={(l) => `${l.art.nome} ${l.lotto}`} views={[{ name: 'In scadenza', filters: { scad: 'in_scadenza' } }, { name: 'Scaduti', filters: { scad: 'scaduto' } }]} />}
      {tab === 'movimenti' && <DataTable id="mag-clinica-mov" rows={moves} cols={movCols} searchText={(m) => `${art(m.articoloId)?.nome} ${m.lotto} ${m.causale}`} empty={<EmptyState title="Nessun movimento" />} />}
      {tab === 'fornitori' && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{suppliers.map((f) => { const arts = items.filter((a) => a.fornitore === f); return (
          <Card key={f} title={<span className="flex items-center gap-2"><Truck className="h-4 w-4 text-sub" />{f}</span>} actions={<Badge>{arts.length} articoli</Badge>}>
            <ul className="space-y-1 text-sm">{arts.map((a) => <li key={a.id} className="flex justify-between gap-2"><span>{a.nome}</span><span className={tot(a) < a.scortaMin ? 'font-semibold text-red-600' : 'text-sub'}>{tot(a)}/{a.scortaMin}</span></li>)}</ul>
          </Card>) })}</div>)}
      {tab === 'acquisti' && (
        <div className="space-y-3">
          <div className="flex gap-2"><Button variant="accent" icon={<ClipboardList className="h-4 w-4" />} onClick={genPO}>Genera dalle scorte sotto minimo</Button></div>
          {orders.length === 0 ? <Card><EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Nessun ordine di acquisto" text="Genera le bozze dagli articoli sotto la scorta minima." /></Card> : orders.map((o) => (
            <Card key={o.id} title={<span className="flex items-center gap-2">{o.fornitore}<Badge tone={o.stato === 'bozza' ? 'neutral' : 'green'}>{o.stato === 'bozza' ? 'Bozza' : 'Inviato'}</Badge></span>} actions={<>
              {o.stato === 'bozza' && <Button size="sm" variant="accent" onClick={() => { setOrders(orders.map((x) => (x.id === o.id ? { ...x, stato: 'inviato' } : x))); s.log('Ordine di acquisto inviato', o.fornitore, '/clinica/magazzino'); toast(`Ordine a ${o.fornitore} segnato come inviato (invio reale: integrazione futura)`, 'blue') }}>Segna come inviato</Button>}
              <Button size="sm" onClick={() => { setOrders(orders.filter((x) => x.id !== o.id)); toast('Bozza eliminata') }}>Elimina</Button></>}>
              <ul className="space-y-1 text-sm">{o.righe.map((r) => <li key={r.articoloId} className="flex justify-between"><span>{r.nome}</span><b>{r.qta} {r.unita}</b></li>)}</ul><p className="mt-2 text-xs text-sub">Creato il {fmtDate(o.data)}</p></Card>))}
        </div>)}
      {tab === 'impianti' && (
        <>
          <p className="mb-2 text-sm text-sub">Per ogni impianto posizionato: lotto, paziente e dente. Da qui si stampa il passaporto implantare.</p>
          <DataTable id="mag-clinica-imp" rows={impMoves} cols={[
            { key: 'data', header: 'Data', render: (m) => fmtDate(m.data), sort: (m) => m.data },
            { key: 'art', header: 'Impianto', render: (m) => art(m.articoloId)?.nome },
            { key: 'lotto', header: 'Lotto', render: (m) => <b>{m.lotto}</b> },
            { key: 'paz', header: 'Paziente', render: (m) => pName(s.patients.find((p) => p.id === m.pazienteId)) },
            { key: 'dente', header: 'Dente', render: (m) => m.dente ?? '—' },
            { key: 'az', header: '', render: (m) => <Button size="sm" icon={<Printer className="h-3.5 w-3.5" />} onClick={(e) => { e.stopPropagation(); setPassport(m) }}>Passaporto</Button> },
          ] as Col<StockMove>[]} searchText={(m) => `${m.lotto} ${pName(s.patients.find((p) => p.id === m.pazienteId))} ${art(m.articoloId)?.nome}`} empty={<EmptyState title="Nessun impianto tracciato" text="Gli impianti scaricati in seduta con lotto compaiono qui." />} />
        </>)}

      <MoveModal kind={move} onClose={() => setMove(null)} items={items} />
      <Modal wide open={!!passport} onClose={() => setPassport(null)} title="Passaporto implantare">
        {passport && (() => {
          const a = art(passport.articoloId); const p = s.patients.find((x) => x.id === passport.pazienteId)
          const others = impMoves.filter((m) => m.pazienteId === passport.pazienteId)
          return <PrintSheet onClose={() => setPassport(null)}>
            <PrintHeader title="Passaporto implantare" />
            <div className="mb-4 rounded border border-slate-400 p-2 text-[10pt]"><b>Paziente:</b> {pName(p)} · C.F. {p?.cf}<br /><b>Data di nascita:</b> {p ? fmtDate(p.nascita) : ''}</div>
            <table className="w-full border-collapse text-[10pt]"><thead><tr>{['Data', 'Impianto', 'Fornitore', 'Lotto', 'Dente'].map((h) => <th key={h} className="border border-slate-400 bg-slate-100 px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{others.map((m) => <tr key={m.id}><td className="border border-slate-300 px-2 py-1">{fmtDate(m.data)}</td><td className="border border-slate-300 px-2 py-1">{art(m.articoloId)?.nome}</td><td className="border border-slate-300 px-2 py-1">{art(m.articoloId)?.fornitore}</td><td className="border border-slate-300 px-2 py-1">{m.lotto}</td><td className="border border-slate-300 px-2 py-1">{m.dente}</td></tr>)}</tbody></table>
            <p className="mt-3 text-[9pt] text-slate-600">Impianto di riferimento: {a?.nome}, lotto {passport.lotto}. Conservare il documento con la cartella clinica; presentare in caso di controlli o interventi successivi.</p>
            <div className="mt-14 grid grid-cols-2 gap-10 text-[9.5pt]"><div className="border-t border-slate-500 pt-1">Il medico implantologo</div><div className="border-t border-slate-500 pt-1">Il paziente (firma per ricevuta)</div></div>
          </PrintSheet>
        })()}
      </Modal>
    </div>
  )
}

function MoveModal({ kind, onClose, items }: { kind: 'carico' | 'scarico' | null; onClose: () => void; items: StockItem[] }) {
  const s = useStore()
  const [f, setF] = useState({ art: '', lotto: '', nuovo: '', scad: '', qta: '1', causale: '' })
  const [err, setErr] = useState('')
  const a = items.find((x) => x.id === f.art)
  const reset = () => { setF({ art: '', lotto: '', nuovo: '', scad: '', qta: '1', causale: '' }); setErr(''); onClose() }
  const save = () => {
    const q = Number(f.qta)
    if (!a) return setErr('Scegli l’articolo.')
    if (!q || q <= 0) return setErr('Indica una quantità valida.')
    const code = f.lotto === '__new' ? f.nuovo.trim() : f.lotto
    if (!code) return setErr('Indica il lotto.')
    if (kind === 'carico') {
      if (f.lotto === '__new' && !f.scad) return setErr('Indica la scadenza del nuovo lotto.')
      const lotti = a.lotti.some((l) => l.lotto === code) ? a.lotti.map((l) => (l.lotto === code ? { ...l, qta: l.qta + q } : l)) : [...a.lotti, { lotto: code, scadenza: new Date(f.scad).toISOString(), qta: q }]
      s.patchStock(a.id, { lotti }); s.addStockMove({ articoloId: a.id, lotto: code, qta: q, causale: f.causale || 'Carico da fornitore' })
    } else {
      const l = a.lotti.find((x) => x.lotto === code)
      if (!l || l.qta < q) return setErr(`Giacenza del lotto insufficiente (${l?.qta ?? 0}).`)
      if (parseISO(l.scadenza) < new Date() && !f.causale.toLowerCase().includes('smaltimento')) return setErr('Lotto scaduto: per scaricarlo indica “smaltimento” nella causale.')
      s.patchStock(a.id, { lotti: a.lotti.map((x) => (x.lotto === code ? { ...x, qta: x.qta - q } : x)) }); s.addStockMove({ articoloId: a.id, lotto: code, qta: -q, causale: f.causale || 'Scarico manuale' })
    }
    s.log(kind === 'carico' ? 'Carico magazzino' : 'Scarico magazzino', a.nome, '/clinica/magazzino')
    toast(`${kind === 'carico' ? 'Carico' : 'Scarico'} registrato: ${a.nome} × ${q}`); reset()
  }
  return (
    <Modal open={!!kind} onClose={reset} title={kind === 'carico' ? 'Carico di magazzino' : 'Scarico di magazzino'} footer={<><Button onClick={reset}>Annulla</Button><Button variant="accent" onClick={save}>Registra</Button></>}>
      <div className="space-y-3">
        <Field label="Articolo"><Select value={f.art} onChange={(e) => setF({ ...f, art: e.target.value, lotto: '' })}><option value="">Scegli…</option>{items.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select></Field>
        <Field label="Lotto"><Select value={f.lotto} disabled={!a} onChange={(e) => setF({ ...f, lotto: e.target.value })}><option value="">Scegli…</option>{a?.lotti.map((l) => <option key={l.lotto} value={l.lotto}>{l.lotto} · scad. {fmtDate(l.scadenza)} · {l.qta} {a.unita}</option>)}{kind === 'carico' && <option value="__new">+ Nuovo lotto…</option>}</Select></Field>
        {f.lotto === '__new' && <div className="grid gap-3 sm:grid-cols-2"><Field label="Codice lotto"><Input value={f.nuovo} onChange={(e) => setF({ ...f, nuovo: e.target.value })} /></Field><Field label="Scadenza"><Input type="date" value={f.scad} onChange={(e) => setF({ ...f, scad: e.target.value })} /></Field></div>}
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Quantità"><Input type="number" min={1} value={f.qta} onChange={(e) => setF({ ...f, qta: e.target.value })} /></Field><Field label="Causale"><Input value={f.causale} onChange={(e) => setF({ ...f, causale: e.target.value })} placeholder={kind === 'carico' ? 'Carico da fornitore' : 'Consumo / smaltimento'} /></Field></div>
        {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      </div>
    </Modal>
  )
}
