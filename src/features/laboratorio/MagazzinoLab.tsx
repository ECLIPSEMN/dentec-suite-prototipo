import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ClipboardList, PackageSearch, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Card, DatePicker, Drawer, EmptyState, Field, Input, KV, Modal, Select, StatCard, StatusPill, Tabs } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, staffName } from '@/lib/helpers'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import type { LabOrder, StockItem } from '@/domain/types'
import { AXIS, CHART, ChartCard, TOOLTIP_STYLE, lk, useLocal } from './_gestione/shared'
import { uid } from '@/lib/utils'
import { addDays, format, parseISO } from 'date-fns'

interface PO { id: string; fornitore: string; data: string; stato: 'bozza' | 'inviato'; righe: { articoloId: string; nome: string; qta: number; unita: string }[] }
const NO_PO: PO[] = []
const daysTo = (iso: string) => Math.ceil((parseISO(iso).getTime() - Date.now()) / 86400000)
const total = (s: StockItem) => s.lotti.reduce((a, l) => a + l.qta, 0)
const lotState = (iso: string) => { const d = daysTo(iso); return d < 0 ? 'scaduto' : d < 30 ? 'scadenza' : 'ok' }
const LOT_TONE = { scaduto: 'red', scadenza: 'amber', ok: 'neutral' } as const
const itemFlags = (s: StockItem) => ({ low: total(s) < s.scortaMin, exp: s.lotti.some((l) => l.qta > 0 && lotState(l.scadenza) === 'scadenza'), dead: s.lotti.some((l) => l.qta > 0 && lotState(l.scadenza) === 'scaduto') })
const LotBadge = ({ l, unita }: { l: StockItem['lotti'][number]; unita?: string }) => { const st = lotState(l.scadenza); return <Badge tone={LOT_TONE[st]}>{l.lotto} · {l.qta}{unita ? ` ${unita}` : ''}{st !== 'ok' && ` · ${st === 'scaduto' ? 'scaduto' : `scade tra ${daysTo(l.scadenza)} gg`}`}</Badge> }

export function MagazzinoLab() {
  const stock = useStore((s) => s.stock).filter((s) => s.area === 'laboratorio'); const moves = useStore((s) => s.stockMoves); const orders = useStore((s) => s.orders)
  const { patchStock, addStockMove, useMaterial, patchOrder, log } = useStore.getState()
  const canEdit = useCan('lab.magazzino'); const openDrawer = useUI((s) => s.openDrawer)
  const [tab, setTab] = useState('giacenze'); const [sel, setSel] = useState<string | null>(null); const [mov, setMov] = useState<{ id: string; kind: 'carico' | 'scarico' } | null>(null)
  const [po, setPo] = useLocal<PO[]>(lk('po'), NO_PO)
  const item = stock.find((s) => s.id === sel)
  const lows = stock.filter((s) => itemFlags(s).low)
  const nExp = stock.reduce((a, s) => a + s.lotti.filter((l) => l.qta > 0 && lotState(l.scadenza) === 'scadenza').length, 0)
  const nDead = stock.reduce((a, s) => a + s.lotti.filter((l) => l.qta > 0 && lotState(l.scadenza) === 'scaduto').length, 0)
  const names = Object.fromEntries(stock.map((s) => [s.id, s.nome]))

  const used = useMemo(() => orders.filter((o) => o.materiali.length > 0).map((o) => ({ ...o, id: o.id })), [orders])
  const byArticle = useMemo(() => Object.values(used.flatMap((o) => o.materiali).reduce<Record<string, { nome: string; Consumo: number }>>((a, m) => { const k = m.nome; a[k] = a[k] ?? { nome: k.length > 22 ? k.slice(0, 21) + '…' : k, Consumo: 0 }; a[k].Consumo += m.qta; return a }, {})), [used])
  const suppliers = [...new Set(stock.map((s) => s.fornitore))].sort()

  const makeDraft = (forn: string) => {
    const righe = stock.filter((s) => s.fornitore === forn && itemFlags(s).low).map((s) => ({ articoloId: s.id, nome: s.nome, qta: Math.max(1, s.scortaMin * 2 - total(s)), unita: s.unita }))
    if (!righe.length) return false
    setPo((p) => [{ id: uid('po'), fornitore: forn, data: new Date().toISOString(), stato: 'bozza', righe }, ...p.filter((x) => !(x.fornitore === forn && x.stato === 'bozza'))])
    log('Bozza ordine d’acquisto', forn, '/laboratorio/magazzino'); return true
  }
  const draftAll = () => { const n = suppliers.filter(makeDraft).length; toast(n ? `${n} bozz${n === 1 ? 'a' : 'e'} di ordine d’acquisto create dalle scorte basse` : 'Nessuna scorta sotto il minimo', n ? 'green' : 'blue'); if (n) setTab('fornitori') }

  const cols: Col<StockItem>[] = [
    { key: 'n', header: 'Articolo', sort: (s) => s.nome, render: (s) => <span className="font-medium">{s.nome}</span> },
    { key: 'cat', header: 'Categoria', sort: (s) => s.categoria, render: (s) => s.categoria },
    { key: 'g', header: 'Giacenza', align: 'right', sort: (s) => total(s), render: (s) => <span className={itemFlags(s).low ? 'font-semibold text-red-600' : ''}>{total(s)} {s.unita}</span> },
    { key: 'm', header: 'Scorta min.', width: '9rem', render: (s) => { const p = Math.min(100, Math.round((total(s) / (s.scortaMin * 2)) * 100)); return <div><div className="text-xs text-sub">min {s.scortaMin}</div><div className="mt-0.5 h-1.5 rounded bg-muted"><div className={`h-1.5 rounded ${itemFlags(s).low ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${p}%` }} /></div></div> } },
    { key: 'l', header: 'Lotti', render: (s) => <span className="flex flex-wrap gap-1">{s.lotti.slice(0, 2).map((l) => <LotBadge key={l.lotto} l={l} />)}{s.lotti.length > 2 && <Badge>+{s.lotti.length - 2}</Badge>}</span> },
    { key: 'st', header: 'Stato', render: (s) => { const f = itemFlags(s); return f.dead ? <StatusPill label="Lotto scaduto" tone="red" /> : f.low ? <StatusPill label="Sotto scorta" tone="red" /> : f.exp ? <StatusPill label="In scadenza" tone="amber" /> : <StatusPill label="Disponibile" tone="green" /> } },
    { key: 'f', header: 'Fornitore', defaultHidden: true, render: (s) => s.fornitore },
  ]
  const movCols: Col<(typeof moves)[number]>[] = [
    { key: 'd', header: 'Data', sort: (m) => m.data, render: (m) => fmtDateTime(m.data) },
    { key: 'a', header: 'Articolo', render: (m) => names[m.articoloId] ?? m.articoloId },
    { key: 'l', header: 'Lotto', render: (m) => m.lotto },
    { key: 'q', header: 'Quantità', align: 'right', sort: (m) => m.qta, render: (m) => <span className={m.qta < 0 ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}>{m.qta > 0 ? '+' : ''}{m.qta}</span> },
    { key: 'c', header: 'Causale', render: (m) => m.causale },
    { key: 'o', header: 'Lavoro', render: (m) => { const o = orders.find((x) => x.id === m.ordineId); return o ? <button className="text-accent hover:underline" onClick={(e) => { e.stopPropagation(); openDrawer({ kind: 'ordine', id: o.id }) }}>{o.codice}</button> : '—' } },
  ]
  const labMoves = moves.filter((m) => stock.some((s) => s.id === m.articoloId))
  const useCols: Col<LabOrder>[] = [
    { key: 'c', header: 'Lavoro', sort: (o) => o.codice, render: (o) => <span className="font-medium">{o.codice}</span> },
    { key: 't', header: 'Tipo', render: (o) => ORDER_TYPE_LABEL[o.tipo] },
    { key: 'tec', header: 'Tecnico', render: (o) => staffName(o.tecnicoId) },
    { key: 'm', header: 'Materiali e lotti', render: (o) => <span className="flex flex-wrap gap-1">{o.materiali.map((m, i) => <Badge key={i}>{m.nome} · {m.lotto} ×{m.qta}</Badge>)}</span> },
  ]

  return (
    <div>
      <PageHeader title="Magazzino laboratorio" crumbs={[{ label: 'Laboratorio' }, { label: 'Magazzino' }]} sub="Dischi, blocchetti, resine, leghe e polveri: lotti, scadenze e scorte minime"
        actions={canEdit && <><Button icon={<ClipboardList className="h-4 w-4" />} onClick={draftAll}>Bozza ordine dalle scorte basse</Button><Button variant="accent" icon={<ArrowDownToLine className="h-4 w-4" />} onClick={() => setMov({ id: stock[0].id, kind: 'carico' })}>Carico / scarico</Button></>} />
      {(lows.length > 0 || nDead > 0 || nExp > 0) && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm dark:border-red-900 dark:bg-red-950">
          <AlertTriangle className="h-4 w-4 text-red-600" /><b className="text-red-800 dark:text-red-200">Avvisi di magazzino</b>
          {lows.map((s) => <button key={s.id} onClick={() => setSel(s.id)}><Badge tone="red">{s.nome}: {total(s)}/{s.scortaMin} sotto scorta</Badge></button>)}
          {nExp > 0 && <Badge tone="amber">{nExp} lotti in scadenza &lt; 30 gg</Badge>}{nDead > 0 && <Badge tone="red">{nDead} lotti scaduti</Badge>}
        </div>)}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Articoli" value={stock.length} sub={`${suppliers.length} fornitori`} icon={<PackageSearch className="h-4 w-4" />} />
        <StatCard label="Sotto scorta minima" value={lows.length} tone={lows.length ? 'red' : 'green'} sub="da riordinare" />
        <StatCard label="Lotti in scadenza" value={nExp} tone={nExp ? 'amber' : undefined} sub="entro 30 giorni" />
        <StatCard label="Lotti scaduti" value={nDead} tone={nDead ? 'red' : undefined} sub="da non utilizzare" />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'giacenze', label: 'Giacenze e lotti' }, { key: 'consumo', label: 'Consumo per lavoro', count: used.length }, { key: 'fornitori', label: 'Fornitori e ordini', count: po.length || undefined }, { key: 'mov', label: 'Movimenti', count: labMoves.length }]} />

      {tab === 'giacenze' && <DataTable id="lab-stock" rows={stock} cols={cols} searchText={(s) => `${s.nome} ${s.categoria} ${s.fornitore} ${s.lotti.map((l) => l.lotto).join(' ')}`} onRowClick={(s) => setSel(s.id)} pageSize={12}
        filters={[{ key: 'cat', label: 'Categoria', options: [...new Set(stock.map((s) => s.categoria))].map((x) => ({ value: x, label: x })), test: (s, v) => s.categoria === v }, { key: 'st', label: 'Stato', options: [{ value: 'low', label: 'Sotto scorta' }, { value: 'exp', label: 'In scadenza' }, { value: 'dead', label: 'Scaduto' }], test: (s, v) => itemFlags(s)[v as 'low' | 'exp' | 'dead'] }]} />}

      {tab === 'consumo' && (
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <DataTable id="lab-consumo" rows={used} cols={useCols} searchText={(o) => `${o.codice} ${o.materiali.map((m) => m.nome + m.lotto).join(' ')}`} onRowClick={(o) => openDrawer({ kind: 'ordine', id: o.id })} pageSize={10} />
          <ChartCard title="Consumo per articolo" height={300}><ResponsiveContainer width="100%" height="100%"><BarChart data={byArticle} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis type="number" tick={AXIS} allowDecimals={false} /><YAxis type="category" dataKey="nome" tick={AXIS} width={120} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Consumo" fill={CHART.teal} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        </div>
      )}

      {tab === 'fornitori' && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{suppliers.map((f) => { const its = stock.filter((s) => s.fornitore === f); const lo = its.filter((s) => itemFlags(s).low); return (
            <Card key={f} title={f} actions={lo.length ? <Badge tone="red">{lo.length} sotto scorta</Badge> : <Badge tone="green">Scorte ok</Badge>}>
              <ul className="space-y-1 text-sm">{its.map((s) => <li key={s.id} className="flex justify-between"><span>{s.nome}</span><span className={itemFlags(s).low ? 'font-semibold text-red-600' : 'text-sub'}>{total(s)}/{s.scortaMin}</span></li>)}</ul>
              {canEdit && lo.length > 0 && <Button size="sm" variant="accent" className="mt-3" onClick={() => { makeDraft(f); toast(`Bozza ordine per ${f} creata`) }}>Crea bozza d’ordine</Button>}
            </Card>) })}</div>
          <Card title="Ordini d’acquisto" pad={false}>
            {po.length === 0 ? <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Nessun ordine d’acquisto" text="Crea una bozza dalle scorte basse: le quantità proposte portano l’articolo al doppio della scorta minima." /> : (
              <ul>{po.map((o) => (
                <li key={o.id} className="border-b border-line/70 px-4 py-3 last:border-0">
                  <div className="flex flex-wrap items-center gap-2"><b className="text-sm">{o.fornitore}</b><Badge tone={o.stato === 'bozza' ? 'neutral' : 'green'}>{o.stato === 'bozza' ? 'Bozza' : 'Inviato'}</Badge><span className="text-xs text-sub">{fmtDate(o.data)}</span>
                    {canEdit && <span className="ml-auto flex gap-1.5">{o.stato === 'bozza' && <Button size="sm" variant="accent" onClick={() => { setPo((p) => p.map((x) => (x.id === o.id ? { ...x, stato: 'inviato' } : x))); log('Ordine d’acquisto inviato (simulato)', o.fornitore, '/laboratorio/magazzino'); toast(`Ordine a ${o.fornitore} inviato (simulato)`, 'blue') }}>Invia al fornitore</Button>}<Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setPo((p) => p.filter((x) => x.id !== o.id))}>Elimina</Button></span>}</div>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">{o.righe.map((r) => <li key={r.articoloId} className="flex items-center justify-between gap-2 rounded-md border border-line px-2.5 py-1 text-sm"><span>{r.nome}</span>{o.stato === 'bozza' && canEdit ? <span className="flex items-center gap-1"><Input aria-label={`Quantità ${r.nome}`} type="number" min={1} className="h-7 w-16 text-right" value={r.qta} onChange={(e) => setPo((p) => p.map((x) => (x.id === o.id ? { ...x, righe: x.righe.map((y) => (y.articoloId === r.articoloId ? { ...y, qta: Math.max(1, Number(e.target.value)) } : y)) } : x)))} /><span className="text-xs text-sub">{r.unita}</span></span> : <b>{r.qta} {r.unita}</b>}</li>)}</ul>
                </li>))}</ul>)}
          </Card>
        </div>
      )}

      {tab === 'mov' && <DataTable id="lab-stock-moves" rows={labMoves} cols={movCols} searchText={(m) => `${names[m.articoloId]} ${m.lotto} ${m.causale}`} pageSize={12}
        filters={[{ key: 'tipo', label: 'Tipo', options: [{ value: 'c', label: 'Carichi' }, { value: 's', label: 'Scarichi' }], test: (m, v) => (v === 'c' ? m.qta > 0 : m.qta < 0) }]} />}

      <Drawer open={!!item} onClose={() => setSel(null)} title={item?.nome ?? ''} width={520}
        footer={item && canEdit ? <><Button icon={<ArrowDownToLine className="h-4 w-4" />} onClick={() => setMov({ id: item.id, kind: 'carico' })}>Carico</Button><Button variant="accent" icon={<ArrowUpFromLine className="h-4 w-4" />} onClick={() => setMov({ id: item.id, kind: 'scarico' })}>Scarico</Button></> : undefined}>
        {item && (
          <div className="space-y-5">
            <dl className="divide-y divide-line"><KV k="Categoria" v={item.categoria} /><KV k="Fornitore" v={item.fornitore} /><KV k="Giacenza" v={<b className={itemFlags(item).low ? 'text-red-600' : ''}>{total(item)} {item.unita}</b>} /><KV k="Scorta minima" v={`${item.scortaMin} ${item.unita}`} /></dl>
            <div><div className="mb-1 text-xs font-semibold text-sub">Lotti</div>
              <table className="w-full text-sm"><thead><tr className="text-left text-xs text-sub"><th className="py-1">Lotto</th><th>Scadenza</th><th className="text-right">Q.tà</th></tr></thead>
                <tbody>{[...item.lotti].sort((a, b) => a.scadenza.localeCompare(b.scadenza)).map((l) => { const st = lotState(l.scadenza); return <tr key={l.lotto} className="h-9 border-t border-line/70"><td className="font-medium">{l.lotto}</td><td><Badge tone={LOT_TONE[st]}>{fmtDate(l.scadenza)}{st === 'scaduto' ? ' · scaduto' : st === 'scadenza' ? ` · ${daysTo(l.scadenza)} gg` : ''}</Badge></td><td className="text-right tabular-nums">{l.qta}</td></tr> })}</tbody></table>
              <p className="mt-1 text-xs text-sub">Lo scarico propone prima i lotti con scadenza più vicina (FEFO).</p></div>
            <div><div className="mb-1 text-xs font-semibold text-sub">Consumo per lavoro</div>
              {(() => { const rows = orders.filter((o) => o.materiali.some((m) => m.articoloId === item.id)); return rows.length ? <ul className="space-y-1">{rows.slice(0, 8).map((o) => <li key={o.id}><button className="flex w-full justify-between rounded-md border border-line px-2.5 py-1.5 text-sm hover:bg-muted" onClick={() => openDrawer({ kind: 'ordine', id: o.id })}><span>{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</span><span className="text-sub">{o.materiali.filter((m) => m.articoloId === item.id).map((m) => `${m.lotto} ×${m.qta}`).join(', ')}</span></button></li>)}</ul> : <p className="text-sm text-sub">Nessun lavoro ha ancora consumato questo articolo.</p> })()}</div>
            <div><div className="mb-1 text-xs font-semibold text-sub">Ultimi movimenti</div>
              {(() => { const m = moves.filter((x) => x.articoloId === item.id).slice(0, 6); return m.length ? <ul className="space-y-1 text-sm">{m.map((x) => <li key={x.id} className="flex justify-between border-b border-line/60 py-1"><span>{fmtDate(x.data)} · {x.causale} <span className="text-xs text-sub">({x.lotto})</span></span><b className={x.qta < 0 ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}>{x.qta > 0 ? '+' : ''}{x.qta}</b></li>)}</ul> : <p className="text-sm text-sub">Nessun movimento registrato.</p> })()}</div>
          </div>)}
      </Drawer>

      {mov && <MovModal key={mov.id + mov.kind} stock={stock} orders={orders} init={mov} onClose={() => setMov(null)}
        onSubmit={(p) => {
          const it = stock.find((s) => s.id === p.articoloId)!
          if (p.kind === 'carico') {
            const exists = it.lotti.some((l) => l.lotto === p.lotto)
            patchStock(it.id, { lotti: exists ? it.lotti.map((l) => (l.lotto === p.lotto ? { ...l, qta: l.qta + p.qta } : l)) : [...it.lotti, { lotto: p.lotto, scadenza: p.scadenza, qta: p.qta }] })
            addStockMove({ articoloId: it.id, lotto: p.lotto, qta: p.qta, causale: p.causale || 'Carico da fornitore' })
            toast(`Carico registrato: ${it.nome} +${p.qta} ${it.unita} (lotto ${p.lotto})`)
          } else {
            useMaterial({ articoloId: it.id, lotto: p.lotto, qta: p.qta, ordineId: p.ordineId || undefined, causale: p.causale || 'Scarico manuale' })
            if (p.ordineId) { const o = orders.find((x) => x.id === p.ordineId); if (o) patchOrder(o.id, { materiali: [...o.materiali, { articoloId: it.id, nome: it.nome, lotto: p.lotto, qta: p.qta }] }) }
            toast(`Scarico registrato: ${it.nome} −${p.qta} ${it.unita}${p.ordineId ? ' (collegato al lavoro)' : ''}`, 'blue')
          }
          log(`${p.kind === 'carico' ? 'Carico' : 'Scarico'} magazzino lab`, it.nome, '/laboratorio/magazzino'); setMov(null)
        }} />}
    </div>
  )
}

function MovModal({ stock, orders, init, onClose, onSubmit }: { stock: StockItem[]; orders: LabOrder[]; init: { id: string; kind: 'carico' | 'scarico' }; onClose: () => void; onSubmit: (p: { kind: 'carico' | 'scarico'; articoloId: string; lotto: string; qta: number; scadenza: string; causale: string; ordineId: string }) => void }) {
  const [kind, setKind] = useState(init.kind); const [art, setArt] = useState(init.id); const it = stock.find((s) => s.id === art)!
  const fefo = [...it.lotti].filter((l) => l.qta > 0).sort((a, b) => a.scadenza.localeCompare(b.scadenza))
  const [lotto, setLotto] = useState(''); const [nuovo, setNuovo] = useState(''); const [qta, setQta] = useState('1'); const [scad, setScad] = useState(format(addDays(new Date(), 365), 'yyyy-MM-dd')); const [caus, setCaus] = useState(''); const [ord, setOrd] = useState('')
  const lot = kind === 'scarico' ? lotto || fefo[0]?.lotto || '' : lotto === '__new' ? nuovo.trim() : lotto || it.lotti[0]?.lotto || ''
  const q = Number(qta); const avail = it.lotti.find((l) => l.lotto === lot)?.qta ?? 0
  const err = !lot ? 'Indica il lotto' : !(q > 0) ? 'Quantità non valida' : kind === 'scarico' && q > avail ? `Disponibili solo ${avail} ${it.unita} nel lotto` : ''
  const live = orders.filter((o) => ['accettato', 'cad', 'produzione', 'rifinitura', 'qualita'].includes(o.stato))
  return (
    <Modal open onClose={onClose} title="Movimento di magazzino" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!!err} onClick={() => onSubmit({ kind, articoloId: art, lotto: lot, qta: q, scadenza: new Date(scad).toISOString(), causale: caus, ordineId: ord })}>Registra {kind}</Button></>}>
      <div className="space-y-3">
        <div className="flex gap-2">{(['carico', 'scarico'] as const).map((k) => <Button key={k} variant={kind === k ? 'accent' : 'secondary'} onClick={() => { setKind(k); setLotto('') }}>{k === 'carico' ? 'Carico' : 'Scarico'}</Button>)}</div>
        <Field label="Articolo"><Select value={art} onChange={(e) => { setArt(e.target.value); setLotto('') }}>{stock.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select></Field>
        <Field label="Lotto" error={err && lot !== '' ? err : undefined}><Select value={lotto || (kind === 'scarico' ? fefo[0]?.lotto ?? '' : it.lotti[0]?.lotto ?? '')} onChange={(e) => setLotto(e.target.value)}>{(kind === 'scarico' ? fefo : it.lotti).map((l) => <option key={l.lotto} value={l.lotto}>{l.lotto} · {l.qta} {it.unita} · scad. {fmtDate(l.scadenza)}</option>)}{kind === 'carico' && <option value="__new">Nuovo lotto…</option>}</Select></Field>
        {kind === 'carico' && lotto === '__new' && <div className="grid grid-cols-2 gap-3"><Field label="Codice lotto"><Input value={nuovo} onChange={(e) => setNuovo(e.target.value)} placeholder="es. ZR-25A001" /></Field><Field label="Scadenza"><DatePicker value={scad} onChange={(e) => setScad(e.target.value)} /></Field></div>}
        <div className="grid grid-cols-2 gap-3"><Field label={`Quantità (${it.unita})`}><Input type="number" min={1} value={qta} onChange={(e) => setQta(e.target.value)} /></Field><Field label="Causale"><Input value={caus} onChange={(e) => setCaus(e.target.value)} placeholder={kind === 'carico' ? 'Carico da fornitore' : 'Scarico manuale'} /></Field></div>
        {kind === 'scarico' && <Field label="Lavoro collegato (tracciabilità lotto)" hint="Il lotto viene registrato sulla dichiarazione di conformità."><Select value={ord} onChange={(e) => setOrd(e.target.value)}><option value="">Nessuno</option>{live.map((o) => <option key={o.id} value={o.id}>{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</option>)}</Select></Field>}
        {err && lot === '' && <p className="text-xs text-red-600" role="alert">{err}</p>}
      </div>
    </Modal>
  )
}
