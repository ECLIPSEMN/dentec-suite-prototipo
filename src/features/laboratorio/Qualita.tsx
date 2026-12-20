import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { AlertOctagon, CheckCircle2, Percent, Plus, RefreshCcw, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Drawer, EmptyState, Field, Input, KV, Modal, Select, StatCard, StatusPill, Tabs, Textarea } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, clientName } from '@/lib/helpers'
import { eur, fmtDate } from '@/lib/dates'
import { ORDER_TYPE_LABEL, TECHS } from '@/mocks/base'
import type { Nonconformity } from '@/domain/types'
import { AXIS, CHART, ChartCard, TOOLTIP_STYLE, isLiveOrder, pct } from './_gestione/shared'

type Causa = Nonconformity['causa']
const CAUSE: Causa[] = ['scansione/impronta', 'prescrizione', 'progettazione', 'produzione', 'clinica']
const CAUSA_TONE = { 'scansione/impronta': 'amber', prescrizione: 'violet', progettazione: 'blue', produzione: 'red', clinica: 'neutral' } as const
const CAUSA_LABEL: Record<Causa, string> = { 'scansione/impronta': 'Scansione / impronta', prescrizione: 'Prescrizione', progettazione: 'Progettazione', produzione: 'Produzione', clinica: 'Clinica' }
interface Rif { id: string; data: string; ordineId: string; origine?: string; causa: Causa; costo: number; responsabile: string; fonte: 'NC' | 'Rifacimento'; stato: 'aperta' | 'chiusa'; azione: string }

export function Qualita() {
  const orders = useStore((s) => s.orders); const ncs = useStore((s) => s.ncs); const { addNC, log } = useStore.getState()
  const canQ = useCan('lab.qualita'); const openDrawer = useUI((s) => s.openDrawer)
  const [tab, setTab] = useState('stat'); const [sel, setSel] = useState<string | null>(null); const [nuova, setNuova] = useState(false); const [chiudi, setChiudi] = useState(''); const [fCausa, setFCausa] = useState('')
  const ord = (id: string) => orders.find((o) => o.id === id)

  const rifacimenti: Rif[] = useMemo(() => {
    const fromOrders: Rif[] = orders.filter((o) => o.rifacimentoDi).map((o) => ({
      id: `rf-${o.id}`, data: o.creato, ordineId: o.id, origine: o.rifacimentoDi, causa: (CAUSE.find((c) => (o.rifacimentoCausa ?? '').toLowerCase().includes(c.split('/')[0])) ?? 'produzione') as Causa,
      costo: o.costoInterno, responsabile: TECHS.find((t) => t.id === o.tecnicoId)?.nome ?? 'Laboratorio', fonte: 'Rifacimento' as const, stato: 'aperta' as const, azione: o.rifacimentoCausa ?? '',
    }))
    return [...ncs.map((n) => ({ id: n.id, data: n.data, ordineId: n.ordineId, causa: n.causa, costo: n.costo, responsabile: n.responsabile, fonte: 'NC' as const, stato: n.stato, azione: n.azione })), ...fromOrders].sort((a, b) => b.data.localeCompare(a.data))
  }, [orders, ncs])
  const live = orders.filter(isLiveOrder)
  const totCosto = rifacimenti.reduce((a, r) => a + r.costo, 0)
  const rate = pct(rifacimenti.length, live.length)

  const byClient = useMemo(() => [...new Set(live.map((o) => o.clienteId))].map((id) => { const l = live.filter((o) => o.clienteId === id); const n = rifacimenti.filter((r) => ord(r.ordineId)?.clienteId === id).length; return { nome: clientName(id).replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria|Dott\.ssa) /, '').replace('Dentec Ginosa (clinica)', 'Dentec'), 'Tasso %': pct(n, l.length), n } }), [live, rifacimenti]) // eslint-disable-line react-hooks/exhaustive-deps
  const byType = useMemo(() => [...new Set(live.map((o) => o.tipo))].map((t) => { const l = live.filter((o) => o.tipo === t); const n = rifacimenti.filter((r) => ord(r.ordineId)?.tipo === t).length; return { nome: ORDER_TYPE_LABEL[t], 'Tasso %': pct(n, l.length), n } }), [live, rifacimenti]) // eslint-disable-line react-hooks/exhaustive-deps
  const byTech = useMemo(() => TECHS.map((t) => { const l = live.filter((o) => o.tecnicoId === t.id).length || 1; const n = rifacimenti.filter((r) => r.responsabile === t.nome || ord(r.ordineId)?.tecnicoId === t.id).length; return { nome: t.nome.split(' ')[0], 'Tasso %': pct(n, l), n } }), [live, rifacimenti]) // eslint-disable-line react-hooks/exhaustive-deps
  const byCausa = CAUSE.map((c) => ({ nome: CAUSA_LABEL[c], Casi: rifacimenti.filter((r) => r.causa === c).length, Costo: rifacimenti.filter((r) => r.causa === c).reduce((a, r) => a + r.costo, 0) }))

  const rifCols: Col<Rif>[] = [
    { key: 'd', header: 'Data', sort: (r) => r.data, render: (r) => fmtDate(r.data) },
    { key: 'o', header: 'Lavoro', render: (r) => { const o = ord(r.ordineId); return o ? <button className="font-medium text-accent hover:underline" onClick={(e) => { e.stopPropagation(); openDrawer({ kind: 'ordine', id: o.id }) }}>{o.codice}</button> : r.ordineId } },
    { key: 'cl', header: 'Studio', render: (r) => clientName(ord(r.ordineId)?.clienteId) },
    { key: 'c', header: 'Causa', sort: (r) => r.causa, render: (r) => <Badge tone={CAUSA_TONE[r.causa]}>{CAUSA_LABEL[r.causa]}</Badge> },
    { key: 'f', header: 'Origine', render: (r) => (r.fonte === 'NC' ? <Badge>Non conformità</Badge> : <Badge tone="violet"><RefreshCcw className="h-3 w-3" />Rifacimento</Badge>) },
    { key: 'co', header: 'Costo', align: 'right', sort: (r) => r.costo, render: (r) => eur(r.costo) },
    { key: 'r', header: 'Responsabile', render: (r) => r.responsabile },
    { key: 's', header: 'Stato', render: (r) => <StatusPill label={r.stato === 'chiusa' ? 'Chiusa' : 'Aperta'} tone={r.stato === 'chiusa' ? 'green' : 'amber'} /> },
  ]
  const ncCols: Col<Nonconformity>[] = [
    { key: 'd', header: 'Data', sort: (n) => n.data, render: (n) => fmtDate(n.data) },
    { key: 'o', header: 'Lavoro', render: (n) => ord(n.ordineId)?.codice ?? n.ordineId },
    { key: 'c', header: 'Causa', render: (n) => <Badge tone={CAUSA_TONE[n.causa]}>{CAUSA_LABEL[n.causa]}</Badge> },
    { key: 'a', header: 'Azione correttiva', render: (n) => <span className="line-clamp-1 max-w-[22rem]">{n.azione}</span> },
    { key: 'co', header: 'Costo', align: 'right', sort: (n) => n.costo, render: (n) => eur(n.costo) },
    { key: 'r', header: 'Responsabile', render: (n) => n.responsabile },
    { key: 's', header: 'Stato', render: (n) => <StatusPill label={n.stato === 'chiusa' ? 'Chiusa' : 'Aperta'} tone={n.stato === 'chiusa' ? 'green' : 'amber'} /> },
  ]
  const nc = ncs.find((n) => n.id === sel)
  const closeNC = () => {
    if (!nc || !chiudi.trim()) return
    useStore.setState((s) => ({ ncs: s.ncs.map((n) => (n.id === nc.id ? { ...n, stato: 'chiusa' as const, azione: `${n.azione} — Chiusura: ${chiudi.trim()}` } : n)) }))
    log('Non conformità chiusa', ord(nc.ordineId)?.codice ?? nc.id, '/laboratorio/qualita'); toast('Non conformità chiusa con azione correttiva'); setChiudi('')
  }

  return (
    <div>
      <PageHeader title="Qualità" crumbs={[{ label: 'Laboratorio' }, { label: 'Qualità' }]} sub="Rifacimenti, non conformità, azioni correttive e tassi per studio, lavoro e tecnico"
        actions={canQ && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setNuova(true)}>Nuova non conformità</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Tasso di rifacimento" value={`${rate}%`} sub={`${rifacimenti.length} casi su ${live.length} lavori`} icon={<Percent className="h-4 w-4" />} tone={rate > 10 ? 'amber' : 'green'} />
        <StatCard label="NC aperte" value={ncs.filter((n) => n.stato === 'aperta').length} tone={ncs.some((n) => n.stato === 'aperta') ? 'amber' : 'green'} sub="azioni correttive da chiudere" icon={<AlertOctagon className="h-4 w-4" />} />
        <StatCard label="NC chiuse" value={ncs.filter((n) => n.stato === 'chiusa').length} sub="con azione correttiva" icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard label="Costo della non qualità" value={eur(totCosto)} sub="materiali e ore rifatte" icon={<Wallet className="h-4 w-4" />} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'stat', label: 'Statistiche' }, { key: 'rif', label: 'Rifacimenti', count: rifacimenti.length }, { key: 'nc', label: 'Non conformità', count: ncs.length }]} />

      {tab === 'stat' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Tasso di rifacimento per studio (%)"><ResponsiveContainer width="100%" height="100%"><BarChart data={byClient}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="nome" tick={AXIS} interval={0} angle={-15} height={50} /><YAxis tick={AXIS} unit="%" /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Tasso %" fill={CHART.violet} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
          <ChartCard title="Tasso di rifacimento per tipo di lavoro (%)"><ResponsiveContainer width="100%" height="100%"><BarChart data={byType}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="nome" tick={AXIS} interval={0} angle={-25} height={60} /><YAxis tick={AXIS} unit="%" /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Tasso %" fill={CHART.blue} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
          <ChartCard title="Tasso di rifacimento per tecnico (%)"><ResponsiveContainer width="100%" height="100%"><BarChart data={byTech}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="nome" tick={AXIS} /><YAxis tick={AXIS} unit="%" /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Tasso %" fill={CHART.teal} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
          <ChartCard title="Casi e costo per causa" note="La causa guida l’azione correttiva: prescrizione e scansione si risolvono con la checklist digitale lato clinica/studio."><ResponsiveContainer width="100%" height="100%"><BarChart data={byCausa}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="nome" tick={AXIS} interval={0} /><YAxis yAxisId="l" tick={AXIS} allowDecimals={false} /><YAxis yAxisId="r" orientation="right" tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar yAxisId="l" dataKey="Casi" fill={CHART.amber} radius={[4, 4, 0, 0]} /><Bar yAxisId="r" dataKey="Costo" fill={CHART.red} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        </div>
      )}

      {tab === 'rif' && <DataTable id="lab-rifacimenti" rows={rifacimenti} cols={rifCols} searchText={(r) => `${ord(r.ordineId)?.codice ?? ''} ${r.responsabile} ${r.azione}`} pageSize={10}
        onRowClick={(r) => (r.fonte === 'NC' ? setSel(r.id) : openDrawer({ kind: 'ordine', id: r.ordineId }))}
        filters={[{ key: 'causa', label: 'Causa', options: CAUSE.map((c) => ({ value: c, label: CAUSA_LABEL[c] })), test: (r, v) => r.causa === v }, { key: 'st', label: 'Stato', options: [{ value: 'aperta', label: 'Aperta' }, { value: 'chiusa', label: 'Chiusa' }], test: (r, v) => r.stato === v }]} />}

      {tab === 'nc' && <DataTable id="lab-nc" rows={fCausa ? ncs.filter((n) => n.causa === fCausa) : ncs} cols={ncCols} searchText={(n) => `${ord(n.ordineId)?.codice ?? ''} ${n.responsabile} ${n.azione}`} pageSize={10} onRowClick={(n) => setSel(n.id)}
        toolbar={<Select aria-label="Causa" value={fCausa} onChange={(e) => setFCausa(e.target.value)} className="w-auto"><option value="">Tutte le cause</option>{CAUSE.map((c) => <option key={c} value={c}>{CAUSA_LABEL[c]}</option>)}</Select>}
        empty={<EmptyState title="Nessuna non conformità" text="Le segnalazioni compaiono qui con l’azione correttiva e lo stato." />} />}

      <Drawer open={!!nc} onClose={() => { setSel(null); setChiudi('') }} title={nc ? `Non conformità · ${ord(nc.ordineId)?.codice ?? ''}` : ''} width={480}>
        {nc && (
          <div className="space-y-4">
            <StatusPill label={nc.stato === 'chiusa' ? 'Chiusa' : 'Aperta'} tone={nc.stato === 'chiusa' ? 'green' : 'amber'} />
            <dl className="divide-y divide-line"><KV k="Data" v={fmtDate(nc.data)} /><KV k="Causa" v={<Badge tone={CAUSA_TONE[nc.causa]}>{CAUSA_LABEL[nc.causa]}</Badge>} /><KV k="Studio" v={clientName(ord(nc.ordineId)?.clienteId)} /><KV k="Responsabile" v={nc.responsabile} /><KV k="Costo" v={eur(nc.costo)} /></dl>
            <div><div className="mb-1 text-xs font-semibold text-sub">Azione correttiva</div><p className="rounded-md bg-muted p-3 text-sm">{nc.azione}</p></div>
            {ord(nc.ordineId) && <Button onClick={() => openDrawer({ kind: 'ordine', id: nc.ordineId })}>Apri il lavoro</Button>}
            {nc.stato === 'aperta' && canQ && <div className="space-y-2 border-t border-line pt-4"><Field label="Esito dell’azione correttiva"><Textarea value={chiudi} onChange={(e) => setChiudi(e.target.value)} placeholder="Cosa è stato fatto per evitare che si ripeta?" /></Field><Button variant="accent" disabled={!chiudi.trim()} icon={<CheckCircle2 className="h-4 w-4" />} onClick={closeNC}>Chiudi non conformità</Button></div>}
          </div>)}
      </Drawer>
      {nuova && <NewNC onClose={() => setNuova(false)} onSave={(p) => { addNC(p); log('Non conformità aperta', ord(p.ordineId)?.codice ?? '', '/laboratorio/qualita'); toast('Non conformità registrata'); setNuova(false); setTab('nc') }} />}
    </div>
  )
}

function NewNC({ onClose, onSave }: { onClose: () => void; onSave: (n: Omit<Nonconformity, 'id' | 'data'>) => void }) {
  const orders = useStore((s) => s.orders).filter(isLiveOrder)
  const [o, setO] = useState(orders[0]?.id ?? ''); const [causa, setCausa] = useState<Causa>('produzione'); const [costo, setCosto] = useState('0'); const [resp, setResp] = useState(TECHS[0].nome); const [az, setAz] = useState('')
  return (
    <Modal open onClose={onClose} title="Nuova non conformità" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!o || !az.trim()} onClick={() => onSave({ ordineId: o, causa, costo: Math.max(0, Number(costo) || 0), responsabile: resp, azione: az.trim(), stato: 'aperta' })}>Registra</Button></>}>
      <div className="space-y-3">
        <Field label="Lavoro"><Select value={o} onChange={(e) => setO(e.target.value)}>{orders.map((x) => <option key={x.id} value={x.id}>{x.codice} · {ORDER_TYPE_LABEL[x.tipo]} · {clientName(x.clienteId)}</option>)}</Select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Causa"><Select value={causa} onChange={(e) => setCausa(e.target.value as Causa)}>{CAUSE.map((c) => <option key={c} value={c}>{CAUSA_LABEL[c]}</option>)}</Select></Field><Field label="Costo (€)"><Input type="number" min={0} value={costo} onChange={(e) => setCosto(e.target.value)} /></Field></div>
        <Field label="Responsabile"><Select value={resp} onChange={(e) => setResp(e.target.value)}>{[...TECHS.map((t) => t.nome), 'Clinica', 'Studio esterno'].map((n) => <option key={n}>{n}</option>)}</Select></Field>
        <Field label="Azione correttiva proposta"><Textarea value={az} onChange={(e) => setAz(e.target.value)} placeholder="Es. revisione checklist margini, nuova scansione…" /></Field>
      </div>
    </Modal>
  )
}
