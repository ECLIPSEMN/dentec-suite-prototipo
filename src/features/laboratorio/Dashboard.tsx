import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Boxes, CalendarClock, ClipboardCheck, Inbox, Stethoscope } from 'lucide-react'
import { addDays } from 'date-fns'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { Badge, Card, StatCard, StatusPill } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { KANBAN_COLUMNS } from '@/domain/machines'
import { isLate, isOverdue } from '@/domain/sync'
import type { LabOrder, Machine } from '@/domain/types'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import { TECHS } from '@/mocks/base'
import { fmtDate, sameDay } from '@/lib/dates'
import { clientName } from '@/lib/helpers'
import { INBOX, isActive, UrgBadge, useVisibleOrders } from './_lavoro/shared'
import type { Tone } from '@/domain/status'

const MACH_TONE: Record<Machine['stato'], { label: string; tone: Tone }> = {
  libera: { label: 'Libera', tone: 'green' }, in_lavoro: { label: 'In lavoro', tone: 'blue' }, manutenzione: { label: 'Manutenzione', tone: 'amber' },
}
const C_INT = '#0d9488', C_EXT = '#6366f1'

function MiniList({ orders, empty, onOpen }: { orders: LabOrder[]; empty: string; onOpen: (o: LabOrder) => void }) {
  if (!orders.length) return <p className="py-4 text-center text-sm text-sub">{empty}</p>
  return (
    <ul className="divide-y divide-line">
      {orders.slice(0, 6).map((o) => (
        <li key={o.id}>
          <button onClick={() => onOpen(o)} className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm hover:bg-muted/60">
            <span className="min-w-0"><span className="font-semibold">{o.codice}</span> <span className="text-sub">{ORDER_TYPE_LABEL[o.tipo]} · {o.elementi.slice(0, 3).join(',')}</span><span className="block"><OriginBadge clienteId={o.clienteId} /></span></span>
            <span className="flex shrink-0 flex-col items-end gap-1"><OrderStatusPill s={o.stato} /><span className="flex gap-1"><UrgBadge o={o} /><LateBadge o={o} /></span></span>
          </button>
        </li>
      ))}
      {orders.length > 6 && <li className="py-1.5 text-center text-xs text-sub">+ altri {orders.length - 6}</li>}
    </ul>
  )
}

export function LabDashboard() {
  const orders = useVisibleOrders(); const machines = useStore((s) => s.machines)
  const nav = useNavigate(); const openDrawer = useUI((s) => s.openDrawer)
  const open = (o: LabOrder) => openDrawer({ kind: 'ordine', id: o.id })
  const d = useMemo(() => {
    const now = new Date(); const tomorrow = addDays(now, 1)
    const active = orders.filter(isActive)
    const lab = active.filter((o) => !INBOX.includes(o.stato))
    const interni = active.filter((o) => o.clienteId === 'dentec'); const esterni = active.filter((o) => o.clienteId !== 'dentec')
    const fasi = KANBAN_COLUMNS.map((c) => {
      const l = active.filter((o) => c.states.includes(o.stato))
      return { name: c.label.replace(' / ', '/'), Dentec: l.filter((o) => o.clienteId === 'dentec').length, Esterni: l.filter((o) => o.clienteId !== 'dentec').length, wip: c.wip }
    })
    const tecnici = TECHS.map((t) => ({ name: t.nome.split(' ')[0], Capacità: t.capacita ?? 0, Assegnati: lab.filter((o) => o.tecnicoId === t.id).length }))
    const perStudio = Object.entries(esterni.reduce<Record<string, number>>((m, o) => { const n = clientName(o.clienteId).replace(/^(Studio (Dentistico|Odontoiatrico)|Odontoiatria|Dott\.ssa) /, ''); m[n] = (m[n] ?? 0) + 1; return m }, {})).map(([name, v]) => ({ name, v }))
    return {
      active, interni, esterni, fasi, tecnici, perStudio,
      oggi: active.filter((o) => sameDay(o.promessa, now)), domani: active.filter((o) => sameDay(o.promessa, tomorrow)),
      ritardi: active.filter((o) => isLate(o) || isOverdue(o)),
      inArrivo: orders.filter((o) => o.stato === 'inviato' || o.stato === 'in_verifica'),
      prova: orders.filter((o) => o.stato === 'in_prova'), design: orders.filter((o) => o.stato === 'design_approvazione'),
    }
  }, [orders])
  const pie = [{ name: 'Dentec (interno)', value: d.interni.length, fill: C_INT }, { name: 'Studi esterni', value: d.esterni.length, fill: C_EXT }]

  return (
    <div>
      <PageHeader title="Dashboard laboratorio" sub="Carico di lavoro, scadenze e ordini da gestire" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Lavori attivi" value={orders.filter(isActive).length} sub={`${d.interni.length} Dentec · ${d.esterni.length} esterni`} icon={<Boxes className="h-4 w-4" />} onClick={() => nav('/laboratorio/lavori')} />
        <StatCard label="Interni (Dentec)" value={d.interni.length} sub="legati ad agenda e piano di cura" tone="green" icon={<Stethoscope className="h-4 w-4" />} onClick={() => nav('/laboratorio/lavori?filtro=cliente:dentec')} />
        <StatCard label="Esterni (studi)" value={d.esterni.length} sub={`${d.perStudio.length} studi attivi`} icon={<Stethoscope className="h-4 w-4" />} onClick={() => nav('/laboratorio/lavori?filtro=esterni')} />
        <StatCard label="Da verificare" value={d.inArrivo.length} sub="in posta in arrivo" tone={d.inArrivo.length ? 'amber' : undefined} icon={<Inbox className="h-4 w-4" />} onClick={() => nav('/laboratorio/posta')} />
        <StatCard label="Consegne oggi" value={d.oggi.length} sub={`domani ${d.domani.length}`} icon={<CalendarClock className="h-4 w-4" />} onClick={() => nav('/laboratorio/lavori?filtro=oggi')} />
        <StatCard label="In ritardo" value={d.ritardi.length} sub="stima oltre la promessa" tone={d.ritardi.length ? 'red' : 'green'} icon={<AlertTriangle className="h-4 w-4" />} onClick={() => nav('/laboratorio/lavori?filtro=ritardo')} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Carico per fase (Dentec vs esterni)" className="lg:col-span-2">
          <div className="h-64" role="img" aria-label="Grafico del carico per fase">
            <ResponsiveContainer>
              <BarChart data={d.fasi} margin={{ left: -16, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} height={50} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <RTooltip /><Legend />
                <Bar dataKey="Dentec" stackId="a" fill={C_INT} /><Bar dataKey="Esterni" stackId="a" fill={C_EXT} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-xs text-sub">Limiti WIP: {KANBAN_COLUMNS.filter((c) => c.wip).map((c) => `${c.label} ${c.wip}`).join(' · ')}. <button className="font-medium text-accent hover:underline" onClick={() => nav('/laboratorio/produzione')}>Apri il Kanban</button></p>
        </Card>
        <Card title="Volume interno vs esterno">
          <div className="h-52" role="img" aria-label="Grafico a torta interni ed esterni">
            <ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={42} outerRadius={72} paddingAngle={2}>{pie.map((p) => <Cell key={p.name} fill={p.fill} />)}</Pie><RTooltip /><Legend /></PieChart></ResponsiveContainer>
          </div>
          <div className="mt-1 space-y-1 text-xs">
            {d.perStudio.sort((a, b) => b.v - a.v).map((s) => <div key={s.name} className="flex justify-between"><span className="text-sub">{s.name}</span><b>{s.v}</b></div>)}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Carico per tecnico (capacità vs assegnato)" className="lg:col-span-2">
          <div className="h-56" role="img" aria-label="Grafico del carico per tecnico">
            <ResponsiveContainer>
              <BarChart data={d.tecnici} layout="vertical" margin={{ left: 10, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={70} />
                <RTooltip /><Legend />
                <Bar dataKey="Capacità" fill="#cbd5e1" radius={[0, 3, 3, 0]} /><Bar dataKey="Assegnati" radius={[0, 3, 3, 0]}>{d.tecnici.map((t) => <Cell key={t.name} fill={t.Assegnati > t.Capacità ? '#dc2626' : '#2563eb'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {d.tecnici.some((t) => t.Assegnati > t.Capacità) && <p className="mt-1 text-xs font-medium text-red-700 dark:text-red-300">Barra rossa: tecnico oltre la capacità. Riassegna dalla lista lavori (azione di massa).</p>}
        </Card>
        <Card title="Macchinari" actions={<button className="text-xs font-medium text-accent hover:underline" onClick={() => nav('/laboratorio/produzione/macchinari')}>Gestisci</button>}>
          <ul className="divide-y divide-line">
            {machines.map((m) => (
              <li key={m.id}><button className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm hover:bg-muted/60" onClick={() => nav('/laboratorio/produzione/macchinari')}>
                <span className="min-w-0"><span className="block truncate font-medium">{m.nome}</span><span className="text-xs text-sub">Coda: {m.coda.length} lavori{m.nesting.length ? ` · ${m.nesting.length} nesting` : ''}</span></span>
                <StatusPill label={MACH_TONE[m.stato].label} tone={MACH_TONE[m.stato].tone} />
              </button></li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card title={<span className="inline-flex items-center gap-2">Consegne di oggi <Badge tone="blue">{d.oggi.length}</Badge></span>} actions={<span className="text-xs text-sub">domani: {d.domani.length}</span>}>
          <MiniList orders={d.oggi} empty="Nessuna consegna prevista oggi." onOpen={open} />
          {d.domani.length > 0 && <><div className="mt-2 border-t border-line pt-2 text-xs font-semibold text-sub">Domani ({fmtDate(addDays(new Date(), 1))})</div><MiniList orders={d.domani} empty="" onOpen={open} /></>}
        </Card>
        <Card title={<span className="inline-flex items-center gap-2">Ritardi <Badge tone={d.ritardi.length ? 'red' : 'green'}>{d.ritardi.length}</Badge></span>} actions={<button className="text-xs font-medium text-accent hover:underline" onClick={() => nav('/laboratorio/lavori?filtro=ritardo')}>Vedi tutti</button>}>
          <MiniList orders={d.ritardi} empty="Nessun ritardo: ottimo." onOpen={open} />
        </Card>
        <Card title={<span className="inline-flex items-center gap-2"><ClipboardCheck className="h-4 w-4" />Ordini in arrivo da verificare <Badge tone="amber">{d.inArrivo.length}</Badge></span>} actions={<button className="text-xs font-medium text-accent hover:underline" onClick={() => nav('/laboratorio/posta')}>Apri la posta</button>}>
          <MiniList orders={d.inArrivo} empty="Posta in arrivo vuota." onOpen={open} />
        </Card>
        <Card title={<span className="inline-flex items-center gap-2">In prova in clinica <Badge tone="violet">{d.prova.length}</Badge></span>} actions={<button className="text-xs font-medium text-accent hover:underline" onClick={() => nav('/laboratorio/lavori?filtro=prova')}>Vedi</button>}>
          <MiniList orders={d.prova} empty="Nessun lavoro in prova." onOpen={open} />
        </Card>
        <Card title={<span className="inline-flex items-center gap-2">Design in attesa di approvazione <Badge tone="amber">{d.design.length}</Badge></span>}>
          <MiniList orders={d.design} empty="Nessun design in attesa." onOpen={open} />
        </Card>
        <Card title="Scorciatoie">
          <div className="grid gap-2">
            {[['/laboratorio/posta?nuovo=1', 'Inserisci ordine manuale (cedolino)'], ['/laboratorio/produzione', 'Kanban di produzione'], ['/laboratorio/produzione/calendario', 'Calendario consegne'], ['/laboratorio/lavori?filtro=spedire', 'Da spedire oggi']].map(([to, l]) => <button key={to} onClick={() => nav(to)} className="rounded-md border border-line px-3 py-2 text-left text-sm font-medium hover:bg-muted">{l}</button>)}
          </div>
        </Card>
      </div>
    </div>
  )
}
