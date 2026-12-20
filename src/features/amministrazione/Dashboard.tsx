import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Banknote, CalendarClock, Landmark, Receipt, TrendingUp, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Card, EmptyState, StatCard } from '@/components/ui/base'
import { useStore } from '@/store'
import { eur, fmtDate } from '@/lib/dates'
import { pName } from '@/lib/helpers'
import { CLIENTS } from '@/mocks/base'
import { AXIS, CHART, ChartCard, EST_NOTE, TOOLTIP_STYLE, exposure, isDocOverdue, useClients } from '@/features/laboratorio/_gestione/shared'
import { isOverdueRata, kpis, monthlySeries } from './_shared/finance'
import { parseISO } from 'date-fns'

export function AmmDashboard() {
  const { docs, payments, installments, orders, quotes, patients } = useStore(); const nav = useNavigate(); const clients = useClients()
  const k = useMemo(() => kpis(docs, payments, installments, orders, quotes), [docs, payments, installments, orders, quotes])
  const series = useMemo(() => monthlySeries(docs, payments, 6), [docs, payments])
  const over = clients.filter((c) => !c.interno && c.fido && exposure(c.id, docs) > c.fido)
  const lateDocs = docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId !== 'dentec' && d.stato !== 'pagata' && isDocOverdue(d))
  const lateRate = installments.filter(isOverdueRata)
  const soon = useMemo(() => {
    const horizon = Date.now() + 14 * 86400000
    const a = k.labOpen.filter((d) => d.scadenza && parseISO(d.scadenza).getTime() <= horizon).map((d) => ({ id: d.id, when: d.scadenza!, label: `Fattura lab ${d.numero} · ${CLIENTS.find((c) => c.id === d.clienteId)?.nome}`, amount: d.importo, late: isDocOverdue(d), to: '/amministrazione/fatture' }))
    const b = k.rateOpen.filter((i) => parseISO(i.scadenza).getTime() <= horizon).map((i) => ({ id: i.id, when: i.scadenza, label: `Rata · ${pName(patients.find((p) => p.id === i.pazienteId))}`, amount: i.importo, late: isOverdueRata(i), to: '/amministrazione/incassi' }))
    return [...a, ...b].sort((x, y) => x.when.localeCompare(y.when)).slice(0, 9)
  }, [k, patients])
  const bozze = docs.filter((d) => d.tipo === 'FATTURA' && d.stato === 'bozza').length

  return (
    <div>
      <PageHeader title="Amministrazione" sub="Quadro economico di clinica e laboratorio (ultimi 30 giorni)" crumbs={[{ label: 'Amministrazione' }]}
        actions={<><Button onClick={() => nav('/amministrazione/fatture')} icon={<Receipt className="h-4 w-4" />}>Fatture</Button><Button onClick={() => nav('/amministrazione/incassi')} icon={<Wallet className="h-4 w-4" />}>Incassi e insoluti</Button></>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Fatturato (30 gg)" value={eur(k.fatt)} sub={`clinica ${eur(k.fattClin)} · lab ${eur(k.fattLab)}`} icon={<Receipt className="h-4 w-4" />} onClick={() => nav('/amministrazione/fatture')} />
        <StatCard label="Incassato (30 gg)" value={eur(k.inc)} tone="green" sub="pazienti e studi" icon={<Banknote className="h-4 w-4" />} onClick={() => nav('/amministrazione/incassi')} />
        <StatCard label="Da incassare" value={eur(k.daIncassare)} sub={`${k.labOpen.length} fatture lab · ${k.rateOpen.length} rate`} icon={<Wallet className="h-4 w-4" />} onClick={() => nav('/amministrazione/incassi')} />
        <StatCard label="Insoluti" value={eur(k.insoluti)} tone={k.insoluti ? 'red' : undefined} sub={`lab ${eur(k.insLab)} · rate ${eur(k.insRate)}`} icon={<AlertTriangle className="h-4 w-4" />} onClick={() => nav('/amministrazione/incassi?tab=insoluti')} />
        <StatCard label="Margine lab interno" value={eur(k.margine)} tone="green" sub="prezzo clinica − costo lab" icon={<TrendingUp className="h-4 w-4" />} onClick={() => nav('/amministrazione/report')} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-[2fr_1fr]">
        <ChartCard title="Incassato e fatturato" note={EST_NOTE} height={280}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={series}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="mese" tick={AXIS} /><YAxis tick={AXIS} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Legend /><Bar dataKey="fatturato" name="Fatturato" fill={CHART.blue} radius={[4, 4, 0, 0]} /><Bar dataKey="incassato" name="Incassato" fill={CHART.green} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <Card title="Alert" actions={<Badge tone={lateDocs.length + lateRate.length + over.length ? 'red' : 'green'}>{lateDocs.length + lateRate.length + over.length}</Badge>}>
          <ul className="space-y-2 text-sm">
            {lateDocs.length > 0 && <li><Link className="flex items-start gap-2 hover:underline" to="/amministrazione/incassi?tab=insoluti"><AlertTriangle className="mt-0.5 h-4 w-4 text-red-600" /><span><b>{lateDocs.length} fatture laboratorio scadute</b> per {eur(lateDocs.reduce((a, d) => a + d.importo, 0))}</span></Link></li>}
            {lateRate.length > 0 && <li><Link className="flex items-start gap-2 hover:underline" to="/amministrazione/incassi?tab=rate"><AlertTriangle className="mt-0.5 h-4 w-4 text-red-600" /><span><b>{lateRate.length} rate scadute</b> per {eur(lateRate.reduce((a, i) => a + i.importo, 0))}</span></Link></li>}
            {over.map((c) => <li key={c.id}><Link className="flex items-start gap-2 hover:underline" to="/amministrazione/incassi?tab=fido"><Landmark className="mt-0.5 h-4 w-4 text-amber-600" /><span><b>Fido superato</b>: {c.nome} ({eur(exposure(c.id, docs))} su {eur(c.fido)})</span></Link></li>)}
            {bozze > 0 && <li><Link className="flex items-start gap-2 hover:underline" to="/amministrazione/fatture"><Receipt className="mt-0.5 h-4 w-4 text-amber-600" /><span><b>{bozze} fatture in bozza</b> da emettere (voci protesiche eseguite)</span></Link></li>}
            {lateDocs.length + lateRate.length + over.length + bozze === 0 && <li className="text-sub">Nessun alert: tutto in regola.</li>}
          </ul>
        </Card>
      </div>
      <Card title="Scadenze imminenti (14 giorni)" actions={<CalendarClock className="h-4 w-4 text-sub" />} pad={false}>
        {soon.length === 0 ? <EmptyState title="Nessuna scadenza imminente" /> : (
          <ul>{soon.map((s) => <li key={s.id}><Link to={s.to} className="flex items-center gap-3 border-b border-line/70 px-4 py-2.5 text-sm last:border-0 hover:bg-muted/50"><span className="w-24 text-xs text-sub">{fmtDate(s.when)}</span><span className="flex-1">{s.label}</span>{s.late && <Badge tone="red">Scaduta</Badge>}<b className="tabular-nums">{eur(s.amount)}</b></Link></li>)}</ul>)}
      </Card>
    </div>
  )
}
