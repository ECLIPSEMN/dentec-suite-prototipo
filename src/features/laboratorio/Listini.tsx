import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Minus, Percent, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Card, Drawer, Field, Input, KV, Modal, Select, StatCard, Tabs } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { useCan } from '@/lib/helpers'
import { eur } from '@/lib/dates'
import { CATALOG, PRICELISTS } from '@/mocks/base'
import type { CatalogItem } from '@/domain/types'
import { PHASES, basePrice, phaseDays, priceOf, totalDays, useCatalogTimes, useClients, usePriceOv, pct } from './_gestione/shared'

type Row = CatalogItem & { id: string }
const ROWS: Row[] = CATALOG.map((c) => ({ ...c, id: c.tipo }))

export function Listini() {
  const canEdit = useCan('lab.listini'); const log = useStore((s) => s.log)
  const [tab, setTab] = useState('catalogo'); const clients = useClients()
  const [tOv, setTOv] = useCatalogTimes(); const [pOv, setPOv] = usePriceOv()
  const [sel, setSel] = useState<Row | null>(null)
  const [lst, setLst] = useState('A'); const [bulk, setBulk] = useState(false); const [bulkPct, setBulkPct] = useState('3'); const [bulkTarget, setBulkTarget] = useState('A')
  const [base, setBase] = useState('A')
  const orders = useStore((s) => s.orders)

  const catCols: Col<Row>[] = [
    { key: 'n', header: 'Tipo di lavoro', sort: (r) => r.nome, render: (r) => <span className="font-medium">{r.nome}</span> },
    ...PHASES.map((p): Col<Row> => ({ key: p, header: `${p} (gg)`, align: 'right', render: (r) => <span className={tOv[r.tipo]?.[p] !== undefined ? 'font-semibold text-accent' : ''}>{phaseDays(r, tOv, p)}</span> })),
    { key: 'tot', header: 'Totale gg', align: 'right', sort: (r) => totalDays(r, tOv), render: (r) => <b>{totalDays(r, tOv)}</b> },
    { key: 'prove', header: 'Prove previste', render: (r) => (r.prove.length ? r.prove.join(', ') : <span className="text-sub">nessuna</span>) },
    { key: 'mat', header: 'Materiali compatibili', render: (r) => <span className="text-sub">{r.materiali.join(', ')}</span> },
    { key: 'ord', header: 'Ordini', align: 'right', sort: (r) => orders.filter((o) => o.tipo === r.tipo).length, render: (r) => orders.filter((o) => o.tipo === r.tipo).length },
  ]
  const setDays = (tipo: string, ph: string, v: number) => setTOv((p) => ({ ...p, [tipo]: { ...p[tipo], [ph]: Math.max(0, Math.min(30, v)) } }))
  const setPrice = (listino: string, tipo: string, v: number) => setPOv((p) => ({ ...p, [listino]: { ...p[listino], [tipo]: Math.max(0, v) } }))
  const applyBulk = () => {
    const n = Number(bulkPct); if (!Number.isFinite(n) || n === 0) { toast('Inserisci una percentuale diversa da zero', 'amber'); return }
    const targets = bulkTarget === 'tutti' ? PRICELISTS.map((l) => l.id) : [bulkTarget]
    setPOv((p) => { const nx = { ...p }; targets.forEach((l) => { nx[l] = { ...nx[l] }; CATALOG.forEach((c) => { nx[l][c.tipo] = Math.round(priceOf(c, l, p) * (1 + n / 100) * 100) / 100 }) }); return nx })
    log(`Aumento listino ${n > 0 ? '+' : ''}${n}%`, targets.join(', '), '/laboratorio/listini')
    toast(`Listin${targets.length > 1 ? 'i' : 'o'} ${targets.join(', ')}: ${n > 0 ? '+' : ''}${n}% applicato a tutte le voci`); setBulk(false)
  }
  const usage = (l: string) => clients.filter((c) => c.listino === l)
  const edited = Object.values(pOv).reduce((a, x) => a + Object.keys(x).length, 0) + Object.values(tOv).reduce((a, x) => a + Object.keys(x).length, 0)
  const priceCols: Col<Row>[] = [
    { key: 'n', header: 'Tipo di lavoro', sort: (r) => r.nome, render: (r) => <span className="font-medium">{r.nome}</span> },
    { key: 'base', header: 'Listino base', align: 'right', render: (r) => <span className="text-sub">{eur(basePrice(r, lst))}</span> },
    { key: 'p', header: 'Prezzo attuale', align: 'right', sort: (r) => priceOf(r, lst, pOv), render: (r) => canEdit
      ? <Input aria-label={`Prezzo ${r.nome}`} type="number" step="0.5" min={0} className="ml-auto h-8 w-28 text-right" value={priceOf(r, lst, pOv)} onClick={(e) => e.stopPropagation()} onChange={(e) => setPrice(lst, r.tipo, Number(e.target.value))} />
      : <b>{eur(priceOf(r, lst, pOv))}</b> },
    { key: 'd', header: 'Variazione', align: 'right', render: (r) => { const d = pct(priceOf(r, lst, pOv) - basePrice(r, lst), basePrice(r, lst)); return d === 0 ? <span className="text-sub">—</span> : <Badge tone={d > 0 ? 'amber' : 'blue'}>{d > 0 ? '+' : ''}{d}%</Badge> } },
  ]
  const cmp = useMemo(() => ROWS.map((r) => ({ ...r, vals: PRICELISTS.map((l) => priceOf(r, l.id, pOv)) })), [pOv])
  const bi = PRICELISTS.findIndex((l) => l.id === base)

  return (
    <div>
      <PageHeader title="Listini e catalogo" crumbs={[{ label: 'Laboratorio' }, { label: 'Listini' }]} sub="Tipi di lavoro, tempi standard per fase, prove, materiali e prezzi per listino"
        actions={canEdit && <Button variant="accent" icon={<Percent className="h-4 w-4" />} onClick={() => setBulk(true)}>Aumento percentuale di massa</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Tipi di lavoro" value={CATALOG.length} sub="nel catalogo" />
        <StatCard label="Listini attivi" value={PRICELISTS.length} sub={`${clients.filter((c) => !c.interno).length} studi assegnati`} />
        <StatCard label="Tempo medio standard" value={`${(ROWS.reduce((a, r) => a + totalDays(r, tOv), 0) / ROWS.length).toFixed(1)} gg`} sub="somma delle fasi" icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Modifiche locali" value={edited} sub="prezzi e tempi personalizzati" tone={edited ? 'blue' : undefined} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'catalogo', label: 'Catalogo e tempi' }, { key: 'listini', label: 'Listini prezzi' }, { key: 'confronto', label: 'Confronto listini' }]} />

      {tab === 'catalogo' && <DataTable id="lab-catalogo" rows={ROWS} cols={catCols} searchText={(r) => `${r.nome} ${r.materiali.join(' ')} ${r.prove.join(' ')}`} onRowClick={setSel} pageSize={12}
        filters={[{ key: 'prove', label: 'Prove', options: [{ value: 'con', label: 'Con prove' }, { value: 'senza', label: 'Senza prove' }], test: (r, v) => (v === 'con' ? r.prove.length > 0 : r.prove.length === 0) }]} />}

      {tab === 'listini' && (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <div className="space-y-2">
            {PRICELISTS.map((l) => (
              <button key={l.id} onClick={() => setLst(l.id)} className={`w-full rounded-lg border p-3 text-left transition ${lst === l.id ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-accent'}`}>
                <div className="text-sm font-semibold">{l.nome}</div>
                <div className="mt-0.5 text-xs text-sub">Coefficiente × {l.moltiplicatore} · {usage(l.id).length ? usage(l.id).map((c) => c.nome.replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria) /, '')).join(', ') : 'nessuno studio'}</div>
              </button>))}
          </div>
          <div>
            <DataTable id={`lab-prezzi-${lst}`} rows={ROWS} cols={priceCols} searchText={(r) => r.nome} pageSize={12} />
            <p className="mt-2 text-xs text-sub">{canEdit ? 'Modifica i prezzi direttamente nella tabella: le variazioni sono salvate in locale per la demo.' : 'Sola lettura per il tuo ruolo.'} Il listino Interno è il costo di trasferimento verso la clinica Dentec.</p>
          </div>
        </div>
      )}

      {tab === 'confronto' && (
        <Card title="Confronto tra listini" actions={<Field className="w-44"><Select aria-label="Listino di riferimento" value={base} onChange={(e) => setBase(e.target.value)}>{PRICELISTS.map((l) => <option key={l.id} value={l.id}>Riferimento: {l.id}</option>)}</Select></Field>} pad={false}>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="border-b border-line bg-muted/40 text-left text-xs font-medium text-sub"><th className="px-4 py-2">Tipo di lavoro</th>{PRICELISTS.map((l) => <th key={l.id} className="px-4 py-2 text-right">{l.id}</th>)}</tr></thead>
            <tbody>{cmp.map((r) => (
              <tr key={r.id} className="h-11 border-b border-line/70 last:border-0"><td className="px-4 font-medium">{r.nome}</td>
                {r.vals.map((v, i) => { const d = i === bi ? 0 : pct(v - r.vals[bi], r.vals[bi]); return (
                  <td key={i} className={`px-4 text-right tabular-nums ${i === bi ? 'bg-accent-soft/50' : ''}`}>{eur(v)}
                    {i !== bi && <span className={`ml-2 inline-flex items-center text-xs ${d > 0 ? 'text-amber-700 dark:text-amber-300' : d < 0 ? 'text-blue-700 dark:text-blue-300' : 'text-sub'}`}>{d > 0 ? <ArrowUp className="h-3 w-3" /> : d < 0 ? <ArrowDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}{d > 0 ? '+' : ''}{d}%</span>}</td>) })}</tr>))}
            </tbody></table></div>
        </Card>
      )}

      <Drawer open={!!sel} onClose={() => setSel(null)} title={sel?.nome ?? ''} width={480}>
        {sel && (
          <div className="space-y-5">
            <div><div className="mb-2 text-xs font-semibold text-sub">Tempi standard per fase (giorni lavorativi)</div>
              <div className="grid grid-cols-2 gap-3">{PHASES.map((p) => canEdit
                ? <Field key={p} label={p}><Input type="number" min={0} max={30} value={phaseDays(sel, tOv, p)} onChange={(e) => setDays(sel.tipo, p, Number(e.target.value))} /></Field>
                : <KV key={p} k={p} v={`${phaseDays(sel, tOv, p)} gg`} />)}</div>
              <div className="mt-2 flex items-center justify-between text-sm"><span className="text-sub">Totale produzione</span><b>{totalDays(sel, tOv)} gg</b></div>
              {tOv[sel.tipo] && canEdit && <Button size="sm" variant="ghost" className="mt-1" onClick={() => { setTOv((p) => { const n = { ...p }; delete n[sel.tipo]; return n }); toast('Tempi ripristinati ai valori standard', 'blue') }}>Ripristina tempi standard</Button>}
            </div>
            <div><div className="mb-1 text-xs font-semibold text-sub">Prove previste</div>{sel.prove.length ? <ul className="flex flex-wrap gap-1.5">{sel.prove.map((p) => <li key={p}><Badge tone="violet">{p}</Badge></li>)}</ul> : <span className="text-sm text-sub">Nessuna prova: consegna diretta.</span>}</div>
            <div><div className="mb-1 text-xs font-semibold text-sub">Materiali compatibili</div><ul className="flex flex-wrap gap-1.5">{sel.materiali.map((m) => <li key={m}><Badge>{m}</Badge></li>)}</ul></div>
            <div><div className="mb-1 text-xs font-semibold text-sub">Prezzi per listino</div><dl className="divide-y divide-line">{PRICELISTS.map((l) => <KV key={l.id} k={l.id} v={eur(priceOf(sel, l.id, pOv))} />)}</dl></div>
          </div>)}
      </Drawer>

      <Modal open={bulk} onClose={() => setBulk(false)} title="Aumento percentuale di massa" footer={<><Button onClick={() => setBulk(false)}>Annulla</Button><Button variant="accent" onClick={applyBulk}>Applica</Button></>}>
        <div className="space-y-4">
          <Field label="Listino" hint="L’aumento si applica a tutte le voci del catalogo."><Select value={bulkTarget} onChange={(e) => setBulkTarget(e.target.value)}>{PRICELISTS.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}<option value="tutti">Tutti i listini</option></Select></Field>
          <Field label="Variazione %" hint="Usa un valore negativo per una riduzione."><Input type="number" step="0.5" value={bulkPct} onChange={(e) => setBulkPct(e.target.value)} /></Field>
          <div className="rounded-md bg-muted p-3 text-xs">Anteprima: corona listino {bulkTarget === 'tutti' ? 'A' : bulkTarget} {eur(priceOf(CATALOG[0], bulkTarget === 'tutti' ? 'A' : bulkTarget, pOv))} → <b>{eur(priceOf(CATALOG[0], bulkTarget === 'tutti' ? 'A' : bulkTarget, pOv) * (1 + (Number(bulkPct) || 0) / 100))}</b></div>
        </div>
      </Modal>
    </div>
  )
}
