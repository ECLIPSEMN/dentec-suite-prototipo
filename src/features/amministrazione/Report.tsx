import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { Download, Percent, Scale, TrendingUp, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { FutureButton, Select, StatCard } from '@/components/ui/base'
import { useStore } from '@/store'
import { eur } from '@/lib/dates'
import { staffName } from '@/lib/helpers'
import { CLIENTS } from '@/mocks/base'
import { AXIS, CHART, ChartCard, EST_NOTE, PALETTE, TOOLTIP_STYLE, clinicPrice, isDelivered, pct } from '@/features/laboratorio/_gestione/shared'
import { AGING, aging, isRevenueDoc, kpis, monthlySeries } from './_shared/finance'

const short = (n: string) => n.replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria|Dott\.ssa) /, '')

export function ReportAmm() {
  const { docs, payments, installments, orders, quotes, patients } = useStore()
  const [n, setN] = useState('6')
  const series = useMemo(() => monthlySeries(docs, payments, Number(n)), [docs, payments, n])
  const k = useMemo(() => kpis(docs, payments, installments, orders, quotes), [docs, payments, installments, orders, quotes])
  const rev = docs.filter(isRevenueDoc)
  const totClin = series.reduce((a, s) => a + s.clinica, 0); const totLab = series.reduce((a, s) => a + s.lab, 0)
  const byArea = [{ name: 'Clinica', value: totClin }, { name: 'Laboratorio', value: totLab }]
  const byMedico = useMemo(() => { const m = new Map<string, number>(); rev.filter((d) => d.tipo === 'FATTURA').forEach((d) => { const id = patients.find((p) => p.id === d.pazienteId)?.medicoId ?? 'd1'; m.set(id, (m.get(id) ?? 0) + d.importo) }); return [...m].map(([id, v]) => ({ nome: staffName(id), Ricavi: v })).sort((a, b) => b.Ricavi - a.Ricavi) }, [rev, patients])
  const byStudio = useMemo(() => CLIENTS.filter((c) => !c.interno).map((c) => ({ nome: short(c.nome), Ricavi: rev.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId === c.id).reduce((a, d) => a + d.importo, 0) })).filter((x) => x.Ricavi > 0).sort((a, b) => b.Ricavi - a.Ricavi), [rev])
  const margins = useMemo(() => {
    const ext = orders.filter((o) => o.clienteId !== 'dentec' && isDelivered(o)); const int = orders.filter((o) => o.clienteId === 'dentec' && isDelivered(o))
    const e = { ricavo: ext.reduce((a, o) => a + o.prezzo, 0), costo: ext.reduce((a, o) => a + o.costoInterno, 0) }
    const i = { ricavo: int.reduce((a, o) => a + clinicPrice(o, quotes).prezzo, 0), costo: int.reduce((a, o) => a + o.costoInterno, 0) }
    return [{ nome: 'Lab · studi esterni', Ricavo: e.ricavo, Costo: e.costo, Margine: e.ricavo - e.costo }, { nome: 'Lab · clinica interna', Ricavo: i.ricavo, Costo: i.costo, Margine: i.ricavo - i.costo }]
  }, [orders, quotes])
  const ag = useMemo(() => aging(docs, installments), [docs, installments])
  const totMargin = margins.reduce((a, m) => a + m.Margine, 0)

  return (
    <div>
      <PageHeader title="Report economici" sub="Ricavi per area, medico e studio, margini, incassato contro fatturato e anzianità dei crediti" crumbs={[{ label: 'Amministrazione' }, { label: 'Report' }]}
        actions={<><Select aria-label="Intervallo" value={n} onChange={(e) => setN(e.target.value)} className="w-44"><option value="3">Ultimi 3 mesi</option><option value="6">Ultimi 6 mesi</option><option value="12">Ultimi 12 mesi</option></Select><FutureButton tip="esportazione in Excel/PDF e invio al commercialista" icon={<Download className="h-4 w-4" />}>Esporta</FutureButton></>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Ricavi nel periodo" value={eur(totClin + totLab)} sub={`clinica ${eur(totClin)} · lab ${eur(totLab)}`} icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Margine laboratorio" value={eur(totMargin)} tone="green" sub={`${pct(totMargin, margins.reduce((a, m) => a + m.Ricavo, 0))}% sul valore lavori`} icon={<Percent className="h-4 w-4" />} />
        <StatCard label="Incassato / fatturato" value={`${pct(series.reduce((a, s) => a + s.incassato, 0), series.reduce((a, s) => a + s.fatturato, 0))}%`} sub="tasso di incasso" icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Crediti aperti" value={eur(k.daIncassare)} sub={`di cui scaduti ${eur(k.insoluti)}`} tone={k.insoluti ? 'amber' : undefined} icon={<Scale className="h-4 w-4" />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Ricavi per mese e area" note={EST_NOTE}><ResponsiveContainer width="100%" height="100%"><BarChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="mese" tick={AXIS} /><YAxis tick={AXIS} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Legend /><Bar dataKey="clinica" name="Clinica" stackId="a" fill={CHART.teal} /><Bar dataKey="lab" name="Laboratorio" stackId="a" fill={CHART.indigo} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Ricavi per area"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={byArea} dataKey="value" nameKey="name" innerRadius={45} outerRadius={85} label={(p) => `${p.name} ${pct(Number(p.value), totClin + totLab)}%`}>{byArea.map((_, i) => <Cell key={i} fill={[CHART.teal, CHART.indigo][i]} />)}</Pie><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /></PieChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Incassato contro fatturato" note={EST_NOTE}><ResponsiveContainer width="100%" height="100%"><LineChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="mese" tick={AXIS} /><YAxis tick={AXIS} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Legend /><Line dataKey="fatturato" name="Fatturato" stroke={CHART.blue} strokeWidth={2} /><Line dataKey="incassato" name="Incassato" stroke={CHART.green} strokeWidth={2} /></LineChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Ricavi clinica per medico" note="Fatture emesse, attribuite al medico referente del paziente."><ResponsiveContainer width="100%" height="100%"><BarChart data={byMedico} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis type="number" tick={AXIS} /><YAxis type="category" dataKey="nome" tick={AXIS} width={140} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Bar dataKey="Ricavi" fill={CHART.teal} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Ricavi laboratorio per studio"><ResponsiveContainer width="100%" height="100%"><BarChart data={byStudio} layout="vertical"><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis type="number" tick={AXIS} /><YAxis type="category" dataKey="nome" tick={AXIS} width={110} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Bar dataKey="Ricavi" radius={[0, 4, 4, 0]}>{byStudio.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Bar></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Margine laboratorio" note="Esterni: prezzo di listino − costo interno. Interno: prezzo ricavato in clinica − costo di trasferimento."><ResponsiveContainer width="100%" height="100%"><BarChart data={margins}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="nome" tick={AXIS} /><YAxis tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Legend /><Bar dataKey="Ricavo" fill={CHART.blue} radius={[4, 4, 0, 0]} /><Bar dataKey="Costo" fill={CHART.slate} radius={[4, 4, 0, 0]} /><Bar dataKey="Margine" fill={CHART.green} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <div className="lg:col-span-3"><ChartCard title="Aging dei crediti" height={260} note={`Fasce: ${AGING.join(' · ')}. Include fatture del laboratorio e rate dei pazienti non incassate.`}><ResponsiveContainer width="100%" height="100%"><BarChart data={ag}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="fascia" tick={AXIS} /><YAxis tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Legend /><Bar dataKey="Lab" name="Fatture laboratorio" stackId="a" fill={CHART.indigo} /><Bar dataKey="Rate" name="Rate pazienti" stackId="a" fill={CHART.amber} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard></div>
      </div>
    </div>
  )
}
