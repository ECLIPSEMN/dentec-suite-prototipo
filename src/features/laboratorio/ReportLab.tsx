import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { Clock, Download, Percent, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill } from '@/components/domain/badges'
import { Badge, Card, FutureButton, Select, StatCard } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { eur, fmtDate } from '@/lib/dates'
import { clientName, staffName } from '@/lib/helpers'
import { ORDER_STATES } from '@/domain/machines'
import { isLate, isOverdue } from '@/domain/sync'
import { ORDER_TYPE_LABEL, TECHS, STAFF } from '@/mocks/base'
import type { LabOrder } from '@/domain/types'
import { AXIS, CHART, ChartCard, EST_NOTE, PALETTE, TOOLTIP_STYLE, isLiveOrder, lastMonths, lastStateChange, monthKey, onTime, pct, withEstimate } from './_gestione/shared'
import { differenceInCalendarDays, parseISO } from 'date-fns'

const READY = ['pronto', 'in_consegna', 'in_prova', 'rientrato', 'consegnato', 'completato']
const short = (n: string) => n.replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria|Dott\.ssa) /, '').replace('Dentec Ginosa (clinica)', 'Dentec')

export function ReportLab() {
  const orders = useStore((s) => s.orders); const machines = useStore((s) => s.machines); const ncs = useStore((s) => s.ncs); const openDrawer = useUI((s) => s.openDrawer)
  const [period, setPeriod] = useState('90')
  const since = Date.now() - Number(period) * 86400000
  const inP = useMemo(() => orders.filter((o) => isLiveOrder(o) && parseISO(o.creato).getTime() >= since), [orders, since])
  const live = orders.filter(isLiveOrder)
  const months = useMemo(() => lastMonths(6), [])

  const monthly = useMemo(() => {
    const mk = (f: (o: LabOrder) => boolean, val: (o: LabOrder) => number, seed: string) => withEstimate(months.map((m) => live.filter((o) => f(o) && monthKey(o.creato) === m.key).reduce((a, o) => a + val(o), 0)), seed)
    const n = mk(() => true, () => 1, 'n'); const f = mk(() => true, (o) => o.prezzo, 'f'); const ni = mk((o) => o.clienteId === 'dentec', () => 1, 'ni'); const ne = mk((o) => o.clienteId !== 'dentec', () => 1, 'ne')
    return months.map((m, i) => ({ mese: m.label, Lavori: n[i].v, Fatturato: f[i].v, Interni: ni[i].v, Esterni: ne[i].v }))
  }, [months, live])
  const split = [{ name: 'Clinica Dentec', value: inP.filter((o) => o.clienteId === 'dentec').length }, { name: 'Studi esterni', value: inP.filter((o) => o.clienteId !== 'dentec').length }]
  const fattSplit = { int: inP.filter((o) => o.clienteId === 'dentec').reduce((a, o) => a + o.prezzo, 0), ext: inP.filter((o) => o.clienteId !== 'dentec').reduce((a, o) => a + o.prezzo, 0) }
  const byStudio = useMemo(() => [...new Set(inP.map((o) => o.clienteId))].map((id) => ({ nome: short(clientName(id)), Fatturato: inP.filter((o) => o.clienteId === id).reduce((a, o) => a + o.prezzo, 0), Lavori: inP.filter((o) => o.clienteId === id).length })).sort((a, b) => b.Fatturato - a.Fatturato), [inP])
  const byType = useMemo(() => [...new Set(inP.map((o) => o.tipo))].map((t) => ({ nome: ORDER_TYPE_LABEL[t], Lavori: inP.filter((o) => o.tipo === t).length, Fatturato: inP.filter((o) => o.tipo === t).reduce((a, o) => a + o.prezzo, 0) })).sort((a, b) => b.Lavori - a.Lavori), [inP])

  const ready = inP.filter((o) => READY.includes(o.stato))
  const okN = ready.filter(onTime).length; const puntuale = pct(okN, ready.length)
  const punctByStudio = [...new Set(ready.map((o) => o.clienteId))].map((id) => { const l = ready.filter((o) => o.clienteId === id); return { nome: short(clientName(id)), 'In orario %': pct(l.filter(onTime).length, l.length) } })
  const ritardi = live.filter((o) => isOverdue(o) || isLate(o))
  const ritardoGg = (o: LabOrder) => Math.max(differenceInCalendarDays(new Date(), parseISO(o.promessa)) * (isOverdue(o) ? 1 : 0), differenceInCalendarDays(parseISO(o.stimata), parseISO(o.promessa)))

  const phases = useMemo(() => { const m = new Map<string, number[]>(); inP.forEach((o) => o.fasi.forEach((f) => { if (f.minuti > 0) m.set(f.fase, [...(m.get(f.fase) ?? []), f.minuti]) })); return [...m].map(([fase, v]) => ({ fase, 'Ore medie': Math.round((v.reduce((a, b) => a + b, 0) / v.length / 60) * 10) / 10, n: v.length })) }, [inP])
  const stages = useMemo(() => { const m = new Map<string, number[]>(); live.filter((o) => !['consegnato', 'completato', 'inviato', 'pronto'].includes(o.stato)).forEach((o) => m.set(o.stato, [...(m.get(o.stato) ?? []), Math.max(0, (Date.now() - parseISO(lastStateChange(o)).getTime()) / 86400000)])); return [...m].map(([st, v]) => ({ stato: ORDER_STATES[st as keyof typeof ORDER_STATES].label, 'Giorni medi': Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10, n: v.length })).sort((a, b) => b['Giorni medi'] - a['Giorni medi']) }, [live])
  const bottle = stages[0]

  const prod = TECHS.map((t) => { const mine = inP.filter((o) => o.fasi.some((f) => f.tecnicoId === t.id && f.minuti > 0) || o.tecnicoId === t.id); const min = inP.reduce((a, o) => a + o.fasi.filter((f) => f.tecnicoId === t.id).reduce((x, f) => x + f.minuti, 0), 0); const carico = live.filter((o) => o.tecnicoId === t.id && !['consegnato', 'completato', 'pronto', 'in_consegna', 'in_prova'].includes(o.stato)).length
    return { nome: staffName(t.id).split(' ')[0], Lavori: mine.length, Ore: Math.round(min / 6) / 10, 'Carico %': Math.min(150, pct(carico, STAFF.find((s) => s.id === t.id)?.capacita ?? 6)), carico } })
  const util = machines.map((m) => ({ nome: m.nome.replace(/ \d.*$/, '').replace('Scanner da laboratorio', 'Scanner'), 'Utilizzo %': m.stato === 'manutenzione' ? 0 : Math.min(100, (m.stato === 'in_lavoro' ? 35 : 10) + m.coda.length * 15 + m.nesting.length * 10), stato: m.stato, coda: m.coda.length }))
  const rifN = ncs.length + live.filter((o) => o.rifacimentoDi).length

  const lateCols: Col<LabOrder>[] = [
    { key: 'c', header: 'Lavoro', sort: (o) => o.codice, render: (o) => <span className="font-medium">{o.codice}</span> },
    { key: 's', header: 'Studio', render: (o) => short(clientName(o.clienteId)) },
    { key: 't', header: 'Tipo', render: (o) => ORDER_TYPE_LABEL[o.tipo] },
    { key: 'st', header: 'Stato', render: (o) => <OrderStatusPill s={o.stato} /> },
    { key: 'p', header: 'Promessa', sort: (o) => o.promessa, render: (o) => fmtDate(o.promessa) },
    { key: 'e', header: 'Stimata', sort: (o) => o.stimata, render: (o) => fmtDate(o.stimata) },
    { key: 'g', header: 'Ritardo', align: 'right', sort: (o) => ritardoGg(o), render: (o) => <><LateBadge o={o} /> <b>{ritardoGg(o)} gg</b></> },
    { key: 'tec', header: 'Tecnico', render: (o) => staffName(o.tecnicoId) },
  ]
  const grid = <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" />

  return (
    <div>
      <PageHeader title="Report laboratorio" crumbs={[{ label: 'Laboratorio' }, { label: 'Report' }]} sub="Volumi, puntualità, tempi per fase, produttività e macchinari"
        actions={<><Select aria-label="Periodo" value={period} onChange={(e) => setPeriod(e.target.value)} className="w-44"><option value="30">Ultimi 30 giorni</option><option value="90">Ultimi 90 giorni</option><option value="180">Ultimi 6 mesi</option><option value="365">Ultimo anno</option></Select><FutureButton tip="esportazione in Excel/PDF dei report del periodo" icon={<Download className="h-4 w-4" />}>Esporta</FutureButton></>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Lavori ricevuti" value={inP.length} sub={`${fattSplit.ext ? Math.round(pct(split[1].value, inP.length)) : 0}% da studi esterni`} icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Valore lavori" value={eur(fattSplit.int + fattSplit.ext)} sub={`esterni ${eur(fattSplit.ext)} · interni ${eur(fattSplit.int)}`} />
        <StatCard label="Puntualità" value={`${puntuale}%`} tone={puntuale >= 85 ? 'green' : puntuale >= 70 ? 'amber' : 'red'} sub={`${okN}/${ready.length} pronti entro la data promessa`} icon={<Clock className="h-4 w-4" />} />
        <StatCard label="Tasso di rifacimento" value={`${pct(rifN, live.length)}%`} sub={`${rifN} casi su ${live.length} lavori`} icon={<Percent className="h-4 w-4" />} />
      </div>

      <h2 className="mb-2 text-sm font-semibold">Volume e fatturato</h2>
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Volume e fatturato per mese" note={EST_NOTE} actions={<Badge>6 mesi</Badge>}>
          <ResponsiveContainer width="100%" height="100%"><ComposedChart data={monthly}>{grid}<XAxis dataKey="mese" tick={AXIS} /><YAxis yAxisId="l" tick={AXIS} allowDecimals={false} /><YAxis yAxisId="r" orientation="right" tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v, n) => (n === 'Fatturato' ? eur(Number(v)) : v)} /><Legend /><Bar yAxisId="l" dataKey="Lavori" fill={CHART.blue} radius={[4, 4, 0, 0]} /><Line yAxisId="r" dataKey="Fatturato" stroke={CHART.green} strokeWidth={2} dot={false} /></ComposedChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Interno contro esterno" note={`Valore: clinica ${eur(fattSplit.int)} · esterni ${eur(fattSplit.ext)}`}>
          <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={split} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80} label={(p) => `${p.name} ${p.value}`}>{split.map((_, i) => <Cell key={i} fill={[CHART.teal, CHART.indigo][i]} />)}</Pie><RTooltip contentStyle={TOOLTIP_STYLE} /></PieChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Interni ed esterni per mese" note={EST_NOTE}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={monthly}>{grid}<XAxis dataKey="mese" tick={AXIS} /><YAxis tick={AXIS} allowDecimals={false} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Legend /><Bar dataKey="Interni" stackId="a" fill={CHART.teal} /><Bar dataKey="Esterni" stackId="a" fill={CHART.indigo} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Fatturato per studio"><ResponsiveContainer width="100%" height="100%"><BarChart data={byStudio} layout="vertical">{grid}<XAxis type="number" tick={AXIS} /><YAxis type="category" dataKey="nome" tick={AXIS} width={110} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Bar dataKey="Fatturato" fill={CHART.blue} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Per tipo di lavoro"><ResponsiveContainer width="100%" height="100%"><BarChart data={byType} layout="vertical">{grid}<XAxis type="number" tick={AXIS} allowDecimals={false} /><YAxis type="category" dataKey="nome" tick={AXIS} width={110} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Lavori" fill={CHART.violet} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Valore per tipo di lavoro"><ResponsiveContainer width="100%" height="100%"><BarChart data={byType} layout="vertical">{grid}<XAxis type="number" tick={AXIS} /><YAxis type="category" dataKey="nome" tick={AXIS} width={110} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Bar dataKey="Fatturato" fill={CHART.green} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
      </div>

      <h2 className="mb-2 text-sm font-semibold">Puntualità</h2>
      <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <ChartCard title="Consegne in orario per studio (%)" note="Data in cui il lavoro è risultato pronto confrontata con la data promessa.">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={punctByStudio}>{grid}<XAxis dataKey="nome" tick={AXIS} interval={0} angle={-15} height={50} /><YAxis tick={AXIS} domain={[0, 100]} unit="%" /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="In orario %" radius={[4, 4, 0, 0]}>{punctByStudio.map((p, i) => <Cell key={i} fill={p['In orario %'] >= 85 ? CHART.green : p['In orario %'] >= 70 ? CHART.amber : CHART.red} />)}</Bar></BarChart></ResponsiveContainer>
        </ChartCard>
        <div><div className="mb-2 flex items-center gap-2 text-sm font-medium">Lavori in ritardo o a rischio <Badge tone={ritardi.length ? 'red' : 'green'}>{ritardi.length}</Badge></div>
          <DataTable id="lab-report-ritardi" rows={ritardi} cols={lateCols} searchText={(o) => `${o.codice} ${clientName(o.clienteId)}`} onRowClick={(o) => openDrawer({ kind: 'ordine', id: o.id })} pageSize={5} /></div>
      </div>

      <h2 className="mb-2 text-sm font-semibold">Tempi per fase e colli di bottiglia</h2>
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Tempo medio lavorato per fase (ore)" note="Somma dei minuti registrati dai tecnici su ogni fase."><ResponsiveContainer width="100%" height="100%"><BarChart data={phases} layout="vertical">{grid}<XAxis type="number" tick={AXIS} /><YAxis type="category" dataKey="fase" tick={AXIS} width={150} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Ore medie" fill={CHART.indigo} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Giorni medi nello stato (lavori aperti)" note={bottle ? `Collo di bottiglia: «${bottle.stato}» (${bottle['Giorni medi']} gg in media, ${bottle.n} lavori).` : undefined}><ResponsiveContainer width="100%" height="100%"><BarChart data={stages} layout="vertical">{grid}<XAxis type="number" tick={AXIS} /><YAxis type="category" dataKey="stato" tick={AXIS} width={150} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Giorni medi" radius={[0, 4, 4, 0]}>{stages.map((_, i) => <Cell key={i} fill={i === 0 ? CHART.red : PALETTE[0]} />)}</Bar></BarChart></ResponsiveContainer></ChartCard>
      </div>

      <h2 className="mb-2 text-sm font-semibold">Produttività e macchinari</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Produttività per tecnico" note="Ore registrate e lavori seguiti nel periodo."><ResponsiveContainer width="100%" height="100%"><BarChart data={prod}>{grid}<XAxis dataKey="nome" tick={AXIS} /><YAxis yAxisId="l" tick={AXIS} /><YAxis yAxisId="r" orientation="right" tick={AXIS} allowDecimals={false} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Legend /><Bar yAxisId="l" dataKey="Ore" fill={CHART.teal} radius={[4, 4, 0, 0]} /><Bar yAxisId="r" dataKey="Lavori" fill={CHART.blue} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Utilizzo dei macchinari (%)" note="Stima da stato macchina, coda di lavoro e nesting."><ResponsiveContainer width="100%" height="100%"><BarChart data={util} layout="vertical">{grid}<XAxis type="number" domain={[0, 100]} tick={AXIS} unit="%" /><YAxis type="category" dataKey="nome" tick={AXIS} width={130} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Utilizzo %" radius={[0, 4, 4, 0]}>{util.map((u, i) => <Cell key={i} fill={u.stato === 'manutenzione' ? CHART.slate : u['Utilizzo %'] > 85 ? CHART.red : CHART.green} />)}</Bar></BarChart></ResponsiveContainer></ChartCard>
      </div>
      <Card className="mt-4"><div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">{prod.map((p) => <span key={p.nome}><b>{p.nome}</b> <span className="text-sub">in carico {p.carico} · {p['Carico %']}% capacità</span></span>)}</div></Card>
    </div>
  )
}
