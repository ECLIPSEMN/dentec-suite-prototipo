import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, BellRing, CheckCircle2, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Card, EmptyState, Field, Modal, Select, StatCard, StatusPill, Tabs } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, pName } from '@/lib/helpers'
import { eur, fmtDate } from '@/lib/dates'
import type { Doc, Installment, Payment } from '@/domain/types'
import { AXIS, CHART, ChartCard, PALETTE, TOOLTIP_STYLE, exposure, isDocOverdue, lk, overdueAmount, useClients, useLocal } from '@/features/laboratorio/_gestione/shared'
import { DocDrawer } from './_shared'
import { isOverdueRata } from './_shared/finance'
import { parseISO } from 'date-fns'

const NO_S: Record<string, string[]> = {}
const METODI: Payment['metodo'][] = ['contanti', 'POS', 'bonifico', 'finanziamento']
const SOLL = ['1° sollecito (e-mail)', '2° sollecito (PEC)', 'Diffida formale']

export function IncassiAmm() {
  const [sp, setSp] = useSearchParams(); const tab = sp.get('tab') ?? 'incassi'
  const { payments, installments, docs, patients } = useStore(); const { payInstallment, addPayment, log } = useStore.getState()
  const canAct = useCan('amm.fatture') || useCan('cassa'); const openDrawer = useUI((s) => s.openDrawer); const clients = useClients()
  const [per, setPer] = useState('30'); const [pay, setPay] = useState<Installment | null>(null); const [metodo, setMetodo] = useState<Payment['metodo']>('bonifico'); const [docId, setDocId] = useState<string | null>(null)
  const [soll, setSoll] = useLocal<Record<string, string[]>>(lk('solleciti'), NO_S)
  const pn = (id: string) => pName(patients.find((p) => p.id === id))
  const since = per === 'all' ? 0 : Date.now() - Number(per) * 86400000
  const pays = useMemo(() => payments.filter((p) => parseISO(p.data).getTime() >= since).sort((a, b) => b.data.localeCompare(a.data)), [payments, since])
  const byMetodo = METODI.map((m) => ({ name: m, value: pays.filter((p) => p.metodo === m).reduce((a, p) => a + p.importo, 0) })).filter((x) => x.value > 0)
  const rate = [...installments].sort((a, b) => a.scadenza.localeCompare(b.scadenza))
  const lateRate = rate.filter(isOverdueRata)
  const insDocs = docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId !== 'dentec' && d.stato !== 'pagata' && isDocOverdue(d))
  const sollecita = (key: string, label: string) => { const n = soll[key]?.length ?? 0; setSoll((p) => ({ ...p, [key]: [...(p[key] ?? []), new Date().toISOString()] })); log('Sollecito di pagamento', `${label} · ${SOLL[Math.min(n, 2)]}`, '/amministrazione/incassi'); toast(`${SOLL[Math.min(n, 2)]} inviato a ${label} (simulato)`, 'blue') }
  const solRata = (i: Installment) => { useStore.setState((s) => ({ installments: s.installments.map((x) => (x.id === i.id ? { ...x, sollecitata: true } : x)) })); log('Sollecito rata', pn(i.pazienteId), '/amministrazione/incassi'); toast(`Sollecito inviato a ${pn(i.pazienteId)} (simulato)`, 'blue') }
  const incassa = () => { if (!pay) return; payInstallment(pay.id); addPayment({ pazienteId: pay.pazienteId, data: new Date().toISOString(), importo: pay.importo, metodo, causale: 'Pagamento rata' }); toast(`Rata di ${pn(pay.pazienteId)} incassata: ${eur(pay.importo)}`); setPay(null) }

  const payCols: Col<Payment>[] = [
    { key: 'd', header: 'Data', sort: (p) => p.data, render: (p) => fmtDate(p.data) },
    { key: 'p', header: 'Paziente', sort: (p) => pn(p.pazienteId), render: (p) => pn(p.pazienteId) },
    { key: 'c', header: 'Causale', render: (p) => p.causale },
    { key: 'm', header: 'Metodo', render: (p) => <Badge>{p.metodo}</Badge> },
    { key: 'i', header: 'Importo', align: 'right', sort: (p) => p.importo, render: (p) => <b>{eur(p.importo)}</b> },
  ]
  const rateCols: Col<Installment>[] = [
    { key: 's', header: 'Scadenza', sort: (i) => i.scadenza, render: (i) => fmtDate(i.scadenza) },
    { key: 'p', header: 'Paziente', sort: (i) => pn(i.pazienteId), render: (i) => pn(i.pazienteId) },
    { key: 'i', header: 'Importo', align: 'right', sort: (i) => i.importo, render: (i) => eur(i.importo) },
    { key: 'st', header: 'Stato', render: (i) => (i.pagata ? <StatusPill label="Pagata" tone="green" /> : isOverdueRata(i) ? <StatusPill label={i.sollecitata ? 'Scaduta · sollecitata' : 'Scaduta'} tone="red" /> : <StatusPill label="In scadenza" tone="amber" />) },
    { key: 'a', header: '', render: (i) => !i.pagata && canAct ? <span className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>{isOverdueRata(i) && !i.sollecitata && <Button size="sm" icon={<BellRing className="h-3.5 w-3.5" />} onClick={() => solRata(i)}>Sollecita</Button>}<Button size="sm" variant="accent" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => { setMetodo('bonifico'); setPay(i) }}>Incassa</Button></span> : null },
  ]
  const insCols: Col<Doc>[] = [
    { key: 'n', header: 'Fattura', render: (d) => <span className="font-medium">{d.numero}</span> },
    { key: 's', header: 'Studio', render: (d) => clients.find((c) => c.id === d.clienteId)?.nome },
    { key: 'sc', header: 'Scadenza', sort: (d) => d.scadenza ?? '', render: (d) => (d.scadenza ? fmtDate(d.scadenza) : '—') },
    { key: 'g', header: 'Ritardo', align: 'right', sort: (d) => d.scadenza ?? '', render: (d) => <span className="font-medium text-red-600">{d.scadenza ? Math.max(0, Math.floor((Date.now() - parseISO(d.scadenza).getTime()) / 86400000)) : 0} gg</span> },
    { key: 'i', header: 'Importo', align: 'right', sort: (d) => d.importo, render: (d) => eur(d.importo) },
    { key: 'so', header: 'Solleciti', render: (d) => (soll[d.id]?.length ? <Badge tone="amber">{soll[d.id].length} · ultimo {fmtDate(soll[d.id].at(-1)!)}</Badge> : <span className="text-sub">nessuno</span>) },
    { key: 'a', header: '', render: (d) => canAct ? <span className="flex justify-end" onClick={(e) => e.stopPropagation()}><Button size="sm" icon={<BellRing className="h-3.5 w-3.5" />} onClick={() => sollecita(d.id, `${clients.find((c) => c.id === d.clienteId)?.nome} (${d.numero})`)}>Sollecita</Button></span> : null },
  ]

  return (
    <div>
      <PageHeader title="Incassi e insoluti" sub="Incassi per metodo, rate dei pazienti, crediti verso gli studi e fido" crumbs={[{ label: 'Amministrazione' }, { label: 'Incassi' }]} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Incassato nel periodo" value={eur(pays.reduce((a, p) => a + p.importo, 0))} tone="green" sub={`${pays.length} incassi`} icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Rate scadute" value={eur(lateRate.reduce((a, i) => a + i.importo, 0))} tone={lateRate.length ? 'red' : undefined} sub={`${lateRate.length} rate`} icon={<AlertTriangle className="h-4 w-4" />} />
        <StatCard label="Rate in arrivo" value={eur(rate.filter((i) => !i.pagata && !isOverdueRata(i)).reduce((a, i) => a + i.importo, 0))} sub="non ancora scadute" />
        <StatCard label="Insoluti studi" value={eur(clients.filter((c) => !c.interno).reduce((a, c) => a + overdueAmount(c, docs), 0))} tone="red" sub={`${insDocs.length} fatture scadute`} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={(k) => setSp({ tab: k }, { replace: true })} tabs={[{ key: 'incassi', label: 'Incassi' }, { key: 'rate', label: 'Rate', count: lateRate.length || undefined }, { key: 'insoluti', label: 'Insoluti laboratorio', count: insDocs.length || undefined }, { key: 'fido', label: 'Fido per studio' }]} />

      {tab === 'incassi' && (
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <DataTable id="amm-incassi" rows={pays} cols={payCols} searchText={(p) => `${pn(p.pazienteId)} ${p.causale}`} pageSize={10} onRowClick={(p) => openDrawer({ kind: 'paziente', id: p.pazienteId })}
            toolbar={<Select aria-label="Periodo" value={per} onChange={(e) => setPer(e.target.value)} className="w-auto"><option value="7">Ultimi 7 giorni</option><option value="30">Ultimi 30 giorni</option><option value="90">Ultimi 90 giorni</option><option value="all">Tutto</option></Select>}
            filters={[{ key: 'm', label: 'Metodo', options: METODI.map((m) => ({ value: m, label: m })), test: (p, v) => p.metodo === v }]} />
          <ChartCard title="Incassi per metodo" height={280}>
            {byMetodo.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={byMetodo} dataKey="value" nameKey="name" outerRadius={85} label={(p) => String(p.name)}>{byMetodo.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Pie><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /></PieChart></ResponsiveContainer> : <EmptyState title="Nessun incasso nel periodo" />}
          </ChartCard>
        </div>
      )}

      {tab === 'rate' && <DataTable id="amm-rate" rows={rate} cols={rateCols} searchText={(i) => pn(i.pazienteId)} pageSize={12} onRowClick={(i) => openDrawer({ kind: 'paziente', id: i.pazienteId })}
        filters={[{ key: 'st', label: 'Stato', options: [{ value: 'scadute', label: 'Scadute' }, { value: 'avenire', label: 'In scadenza' }, { value: 'pagate', label: 'Pagate' }], test: (i, v) => (v === 'pagate' ? i.pagata : v === 'scadute' ? isOverdueRata(i) : !i.pagata && !isOverdueRata(i)) }]}
        views={[{ name: 'Scadute', filters: { st: 'scadute' } }]} />}

      {tab === 'insoluti' && (
        <div className="space-y-4">
          <DataTable id="amm-insoluti" rows={insDocs} cols={insCols} searchText={(d) => `${d.numero} ${clients.find((c) => c.id === d.clienteId)?.nome}`} onRowClick={(d) => setDocId(d.id)} pageSize={8} empty={<EmptyState title="Nessun insoluto" text="Tutte le fatture del laboratorio sono in regola." />} />
          <Card title="Insoluti per studio" pad={false}><ul>{clients.filter((c) => !c.interno).map((c) => ({ c, v: overdueAmount(c, docs) })).filter((x) => x.v > 0).map(({ c, v }) => <li key={c.id} className="flex items-center gap-3 border-b border-line/70 px-4 py-2.5 text-sm last:border-0"><button className="font-medium hover:underline" onClick={() => openDrawer({ kind: 'studio', id: c.id })}>{c.nome}</button><span className="text-xs text-sub">{c.pagamento}</span><b className="ml-auto text-red-600">{eur(v)}</b>{canAct && <Button size="sm" icon={<BellRing className="h-3.5 w-3.5" />} onClick={() => sollecita(`c:${c.id}`, c.nome)}>Sollecita studio{soll[`c:${c.id}`]?.length ? ` (${soll[`c:${c.id}`].length})` : ''}</Button>}</li>)}</ul></Card>
        </div>
      )}

      {tab === 'fido' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Esposizione e fido (€)" height={300}><ResponsiveContainer width="100%" height="100%"><BarChart data={clients.filter((c) => !c.interno).map((c) => ({ nome: c.nome.replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria|Dott\.ssa) /, ''), Esposizione: exposure(c.id, docs), Fido: c.fido }))}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="nome" tick={AXIS} interval={0} angle={-15} height={50} /><YAxis tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Bar dataKey="Fido" fill={CHART.slate} radius={[4, 4, 0, 0]} /><Bar dataKey="Esposizione" fill={CHART.blue} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
          <Card title="Utilizzo del fido"><ul className="space-y-3">{clients.filter((c) => !c.interno).map((c) => { const e = exposure(c.id, docs); const p = c.fido ? Math.round((e / c.fido) * 100) : 0; return (
            <li key={c.id}><div className="flex justify-between text-sm"><button className="font-medium hover:underline" onClick={() => openDrawer({ kind: 'studio', id: c.id })}>{c.nome}</button><span className={e > c.fido ? 'font-semibold text-red-600' : 'text-sub'}>{eur(e)} / {eur(c.fido)} · {p}%</span></div><div className="mt-1 h-2 rounded bg-muted"><div className={`h-2 rounded ${e > c.fido ? 'bg-red-500' : p > 75 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, p)}%` }} /></div></li>) })}</ul></Card>
        </div>
      )}

      <Modal open={!!pay} onClose={() => setPay(null)} title="Incassa rata" footer={<><Button onClick={() => setPay(null)}>Annulla</Button><Button variant="accent" onClick={incassa}>Registra incasso</Button></>}>
        {pay && <div className="space-y-3 text-sm"><p>Rata di <b>{pn(pay.pazienteId)}</b> in scadenza il {fmtDate(pay.scadenza)}: <b>{eur(pay.importo)}</b>.</p><Field label="Metodo di pagamento"><Select value={metodo} onChange={(e) => setMetodo(e.target.value as Payment['metodo'])}>{METODI.map((m) => <option key={m}>{m}</option>)}</Select></Field></div>}
      </Modal>
      <DocDrawer doc={docs.find((d) => d.id === docId)} onClose={() => setDocId(null)} />
    </div>
  )
}
