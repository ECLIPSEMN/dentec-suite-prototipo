import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { differenceInCalendarDays, format, startOfMonth, startOfWeek, subDays, subMonths } from 'date-fns'
import { Download } from 'lucide-react'
import { Card, EmptyState, FutureButton, Select, StatCard } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { useStore } from '@/store'
import { useCan } from '@/lib/helpers'
import { eur, parseISO } from '@/lib/dates'
import { APPT_KIND_LABEL, DOCTORS, ORDER_TYPE_LABEL, POLTRONE, PRESTAZIONI } from '@/mocks/base'

const C = { a: '#0d9488', b: '#2563eb', c: '#d97706', d: '#7c3aed', e: '#e11d48', g: '#64748b' }
const PALETTE = [C.a, C.b, C.c, C.d, C.e, C.g, '#0891b2', '#65a30d']
const PRICE_FALLBACK: Record<string, number> = { prova: 0, consegna: 0, cementazione: 0, controllo: 40, urgenza: 60, protesi_impronta: 80 }
const priceOf = (tipo: string) => { const l = PRESTAZIONI.filter((p) => p.tipo === tipo); return l.length ? l.reduce((a, p) => a + p.prezzo, 0) / l.length : PRICE_FALLBACK[tipo] ?? 0 }
const axis = { fontSize: 11, fill: '#64748b' }

function Chart({ title, sub, children, h = 240 }: { title: string; sub?: string; children: React.ReactNode; h?: number }) {
  return <Card title={title}>{sub && <p className="-mt-1 mb-2 text-xs text-sub">{sub}</p>}<div style={{ height: h }} role="img" aria-label={title}><ResponsiveContainer width="100%" height="100%">{children as React.ReactElement}</ResponsiveContainer></div></Card>
}

export function ReportClinica() {
  const allowed = useCan('report.clinica')
  const s = useStore()
  const [days, setDays] = useState('30'); const [doc, setDoc] = useState('')
  const now = new Date(); const from = subDays(now, Number(days))
  const inP = (iso: string) => { const d = parseISO(iso); return d >= from && d <= now }
  const docOfPat = (pid: string) => s.patients.find((p) => p.id === pid)?.medicoId

  const d = useMemo(() => {
    const appts = s.appointments.filter((a) => inP(a.inizio) && (!doc || a.medicoId === doc))
    const done = appts.filter((a) => a.stato === 'completato')
    const prod = (a: typeof appts[number]) => priceOf(a.tipo)
    const group = <K extends string>(key: (a: typeof appts[number]) => K) => { const m = new Map<K, number>(); done.forEach((a) => m.set(key(a), (m.get(key(a)) ?? 0) + prod(a))); return [...m].map(([name, value]) => ({ name, value: Math.round(value) })).sort((x, y) => y.value - x.value) }
    const perMedico = group((a) => (DOCTORS.find((x) => x.id === a.medicoId)?.nome.replace(/^Dott\.(ssa)? /, '') ?? a.medicoId) as string)
    const perPoltrona = POLTRONE.map((p) => ({ name: p, value: Math.round(done.filter((a) => a.poltrona === p).reduce((x, a) => x + prod(a), 0)) }))
    const perPrest = group((a) => APPT_KIND_LABEL[a.tipo]).slice(0, 8)
    const totalProd = done.reduce((x, a) => x + prod(a), 0)
    // agenda: settimane
    const weeks = new Map<string, { name: string; ore: number; np: number; tot: number }>()
    appts.filter((a) => !['annullato', 'da_riprogrammare'].includes(a.stato)).forEach((a) => {
      const k = format(startOfWeek(parseISO(a.inizio), { weekStartsOn: 1 }), 'dd/MM'); const w = weeks.get(k) ?? { name: k, ore: 0, np: 0, tot: 0 }
      w.ore += a.durata / 60; w.tot++; if (a.stato === 'non_presentato') w.np++; weeks.set(k, w)
    })
    const cap = POLTRONE.length * 8 * 6
    const agenda = [...weeks.values()].map((w) => ({ name: w.name, occupazione: Math.min(100, Math.round((w.ore / cap) * 100)), nonPresentati: w.tot ? Math.round((w.np / w.tot) * 100) : 0 }))
    const relevant = appts.filter((a) => !['annullato', 'da_riprogrammare'].includes(a.stato))
    const npRate = relevant.length ? Math.round((relevant.filter((a) => a.stato === 'non_presentato').length / relevant.length) * 100) : 0
    const occRate = agenda.length ? Math.round(agenda.reduce((x, w) => x + w.occupazione, 0) / agenda.length) : 0
    // preventivi
    const qs = s.quotes.filter((q) => inP(q.creato) && (!doc || q.medicoId === doc) && q.stato !== 'bozza')
    const acc = qs.filter((q) => ['accettato', 'parziale', 'in_corso', 'completato'].includes(q.stato)).length
    const qPie = [{ name: 'Accettati', value: acc }, { name: 'Presentati', value: qs.filter((q) => q.stato === 'presentato').length }, { name: 'Rifiutati', value: qs.filter((q) => q.stato === 'rifiutato').length }, { name: 'Scaduti', value: qs.filter((q) => q.stato === 'scaduto').length }].filter((x) => x.value > 0)
    const accRate = qs.length ? Math.round((acc / qs.length) * 100) : 0
    // incassato vs fatturato
    const money = new Map<string, { name: string; incassato: number; fatturato: number }>()
    const mw = (iso: string) => { const k = format(startOfWeek(parseISO(iso), { weekStartsOn: 1 }), 'dd/MM'); const w = money.get(k) ?? { name: k, incassato: 0, fatturato: 0 }; money.set(k, w); return w }
    s.payments.filter((p) => inP(p.data) && (!doc || docOfPat(p.pazienteId) === doc)).forEach((p) => { mw(p.data).incassato += p.importo })
    s.docs.filter((x) => ['FATTURA', 'RICEVUTA'].includes(x.tipo) && x.stato !== 'bozza' && inP(x.data) && x.pazienteId && (!doc || docOfPat(x.pazienteId) === doc)).forEach((x) => { mw(x.data).fatturato += x.importo })
    const moneyArr = [...money.values()].sort((a, b) => a.name.split('/').reverse().join('').localeCompare(b.name.split('/').reverse().join('')))
    const incassato = moneyArr.reduce((x, w) => x + w.incassato, 0); const fatturato = moneyArr.reduce((x, w) => x + w.fatturato, 0)
    // pazienti
    const pats = s.patients.filter((p) => !doc || p.medicoId === doc)
    const nuovi = pats.filter((p) => inP(p.creato)).length
    const lastVisit = (pid: string) => s.appointments.filter((a) => a.pazienteId === pid && a.stato === 'completato').sort((a, b) => b.inizio.localeCompare(a.inizio))[0]?.inizio
    const persi = pats.filter((p) => { const l = lastVisit(p.id); return !l || differenceInCalendarDays(now, parseISO(l)) > 365 }).length
    const months = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(now, 5 - i))).map((m) => ({ name: format(m, 'MMM'), nuovi: pats.filter((p) => format(startOfMonth(parseISO(p.creato)), 'yyyy-MM') === format(m, 'yyyy-MM')).length }))
    // laboratorio
    const lab = s.orders.filter((o) => o.clienteId === 'dentec' && ['consegnato', 'completato'].includes(o.stato) && (!doc || o.medicoId === doc))
    const days_ = (o: typeof lab[number]) => { const ev = [...o.eventi].reverse().find((e) => /Consegnato/.test(e.testo)); return Math.max(1, differenceInCalendarDays(parseISO(ev?.data ?? o.promessa), parseISO(o.creato))) }
    const byType = new Map<string, number[]>(); lab.forEach((o) => byType.set(o.tipo, [...(byType.get(o.tipo) ?? []), days_(o)]))
    const labArr = [...byType].map(([t, v]) => ({ name: ORDER_TYPE_LABEL[t] ?? t, giorni: Math.round((v.reduce((x, y) => x + y, 0) / v.length) * 10) / 10, n: v.length }))
    const labAvg = lab.length ? Math.round((lab.reduce((x, o) => x + days_(o), 0) / lab.length) * 10) / 10 : 0
    return { perMedico, perPoltrona, perPrest, totalProd, agenda, npRate, occRate, qPie, accRate, qN: qs.length, moneyArr, incassato, fatturato, nuovi, persi, months, labArr, labAvg, labN: lab.length, doneN: done.length }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.appointments, s.quotes, s.payments, s.docs, s.patients, s.orders, days, doc])

  if (!allowed) return <><PageHeader title="Report clinica" /><Card><EmptyState title="Report non disponibili" text="I report della clinica sono riservati a direzione e amministrazione." /></Card></>
  const tip = { contentStyle: { borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 } }
  const empty = (arr: unknown[]) => arr.length === 0

  return (
    <div>
      <PageHeader title="Report clinica" sub="Indicatori calcolati sui dati dello studio. La produzione è stimata dagli appuntamenti completati e dal tariffario."
        actions={<>
          <Select aria-label="Periodo" className="w-40" value={days} onChange={(e) => setDays(e.target.value)}><option value="30">Ultimi 30 giorni</option><option value="90">Ultimi 90 giorni</option></Select>
          <Select aria-label="Medico" className="w-52" value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">Tutti i medici</option>{DOCTORS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select>
          <FutureButton icon={<Download className="h-4 w-4" />} tip="esportazione dei report in PDF / Excel">Esporta</FutureButton></>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Produzione stimata" value={eur(d.totalProd)} sub={`${d.doneN} sedute completate`} tone="green" />
        <StatCard label="Occupazione agenda" value={`${d.occRate}%`} sub="media settimanale" />
        <StatCard label="Non presentati" value={`${d.npRate}%`} tone={d.npRate > 8 ? 'red' : 'neutral'} sub="sugli appuntamenti" />
        <StatCard label="Accettazione preventivi" value={`${d.accRate}%`} sub={`${d.qN} preventivi`} tone={d.accRate >= 50 ? 'green' : 'amber'} />
        <StatCard label="Tempo medio lavori lab" value={`${d.labAvg} gg`} sub={`${d.labN} lavori interni consegnati`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Chart title="Produzione per medico (€)">{empty(d.perMedico) ? <EmptyChart /> : <BarChart data={d.perMedico}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} /><RTooltip {...tip} formatter={(v) => eur(Number(v))} /><Bar dataKey="value" name="Produzione" fill={C.a} radius={[4, 4, 0, 0]} /></BarChart>}</Chart>
        <Chart title="Produzione per poltrona (€)"><BarChart data={d.perPoltrona}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} /><RTooltip {...tip} formatter={(v) => eur(Number(v))} /><Bar dataKey="value" name="Produzione" fill={C.b} radius={[4, 4, 0, 0]} /></BarChart></Chart>
        <Chart title="Produzione per prestazione (€)">{empty(d.perPrest) ? <EmptyChart /> : <BarChart data={d.perPrest} layout="vertical" margin={{ left: 20 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tick={axis} /><YAxis type="category" dataKey="name" tick={axis} width={110} /><RTooltip {...tip} formatter={(v) => eur(Number(v))} /><Bar dataKey="value" name="Produzione" fill={C.d} radius={[0, 4, 4, 0]} /></BarChart>}</Chart>
        <Chart title="Occupazione agenda e non presentati (%)">{empty(d.agenda) ? <EmptyChart /> : <LineChart data={d.agenda}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} unit="%" /><RTooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} /><Line type="monotone" dataKey="occupazione" name="Occupazione" stroke={C.a} strokeWidth={2} dot /><Line type="monotone" dataKey="nonPresentati" name="Non presentati" stroke={C.e} strokeWidth={2} dot /></LineChart>}</Chart>
        <Chart title="Preventivi: esito" sub={`Tasso di accettazione ${d.accRate}%`}>{empty(d.qPie) ? <EmptyChart /> : <PieChart><Pie data={d.qPie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} label={(e) => `${e.name} ${e.value}`}>{d.qPie.map((_, i) => <Cell key={i} fill={[C.a, C.c, C.e, C.g][i % 4]} />)}</Pie><RTooltip {...tip} /></PieChart>}</Chart>
        <Chart title="Incassato vs fatturato (€ per settimana)" sub={`Incassato ${eur(d.incassato)} · fatturato ${eur(d.fatturato)}`}>{empty(d.moneyArr) ? <EmptyChart /> : <BarChart data={d.moneyArr}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} /><RTooltip {...tip} formatter={(v) => eur(Number(v))} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="incassato" name="Incassato" fill={C.a} radius={[4, 4, 0, 0]} /><Bar dataKey="fatturato" name="Fatturato" fill={C.b} radius={[4, 4, 0, 0]} /></BarChart>}</Chart>
        <Chart title="Pazienti nuovi per mese" sub={`${d.nuovi} nuovi nel periodo · ${d.persi} senza visite da oltre 12 mesi (persi)`}><BarChart data={d.months}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis tick={axis} allowDecimals={false} /><RTooltip {...tip} /><Bar dataKey="nuovi" name="Nuovi pazienti" fill={C.c} radius={[4, 4, 0, 0]} /></BarChart></Chart>
        <Chart title="Tempi medi lavori di laboratorio interni (giorni)" sub="Dalla prescrizione alla consegna">{empty(d.labArr) ? <EmptyChart /> : <BarChart data={d.labArr}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} interval={0} angle={-15} textAnchor="end" height={50} /><YAxis tick={axis} /><RTooltip {...tip} /><Bar dataKey="giorni" name="Giorni medi" fill={C.d} radius={[4, 4, 0, 0]}>{d.labArr.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Bar></BarChart>}</Chart>
      </div>
    </div>
  )
}
function EmptyChart(_p: { width?: number; height?: number }) { return <div className="flex h-full items-center justify-center text-sm text-sub">Nessun dato nel periodo selezionato</div> }
