import { useMemo, useState } from 'react'
import { addDays, differenceInCalendarDays, eachDayOfInterval, format, parseISO, startOfDay, startOfWeek } from 'date-fns'
import { it } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { Button, Card, EmptyState, IconButton, Select } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { OriginBadge } from '@/components/domain/badges'
import { ORDER_STATES } from '@/domain/machines'
import { TONE } from '@/domain/status'
import { isLate } from '@/domain/sync'
import { CLIENTS, ORDER_TYPE_LABEL, TECHS } from '@/mocks/base'
import { fmtDate, WEEK } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { isActive, useVisibleOrders } from './_lavoro/shared'

const DAYS = 21
export function CalendarioConsegne() {
  const orders = useVisibleOrders(); const openDrawer = useUI((s) => s.openDrawer); void useStore
  const [off, setOff] = useState(0); const [studio, setStudio] = useState(''); const [tech, setTech] = useState('')
  const start = addDays(startOfWeek(new Date(), WEEK), off * 7); const end = addDays(start, DAYS - 1)
  const days = eachDayOfInterval({ start, end })
  const today = startOfDay(new Date())
  const rows = useMemo(() => orders.filter((o) => (isActive(o) || o.stato === 'in_prova') && (!studio || (studio === 'interni' ? o.clienteId === 'dentec' : o.clienteId === studio)) && (!tech || o.tecnicoId === tech)
    && parseISO(o.promessa) >= start && startOfDay(parseISO(o.creato)) <= end || false).sort((a, b) => a.promessa.localeCompare(b.promessa)).slice(0, 60), [orders, studio, tech, start, end])
  const pct = (d: Date) => Math.max(0, Math.min(100, (differenceInCalendarDays(d, start) / DAYS) * 100))
  const todayPct = ((differenceInCalendarDays(today, start) + 0.5) / DAYS) * 100

  return (
    <div>
      <PageHeader title="Calendario consegne" sub="Gantt semplificato: dalla data di creazione alla scadenza promessa (3 settimane)"
        actions={<><Select aria-label="Filtra per studio" className="w-auto" value={studio} onChange={(e) => setStudio(e.target.value)}><option value="">Studio: tutti</option><option value="interni">Dentec (interni)</option>{CLIENTS.filter((c) => !c.interno).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Select>
          <Select aria-label="Filtra per tecnico" className="w-auto" value={tech} onChange={(e) => setTech(e.target.value)}><option value="">Tecnico: tutti</option>{TECHS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</Select></>} />
      <div className="mb-3 flex items-center gap-2">
        <IconButton label="Settimana precedente" onClick={() => setOff(off - 1)}><ChevronLeft className="h-4 w-4" /></IconButton>
        <Button size="sm" onClick={() => setOff(0)}>Oggi</Button>
        <IconButton label="Settimana successiva" onClick={() => setOff(off + 1)}><ChevronRight className="h-4 w-4" /></IconButton>
        <span className="text-sm font-medium">{fmtDate(start)} – {fmtDate(end)}</span>
        <div className="ml-auto hidden flex-wrap items-center gap-3 text-xs text-sub md:flex">{(['blue', 'amber', 'violet', 'green'] as const).map((t) => <span key={t} className="inline-flex items-center gap-1"><span className={cn('h-2.5 w-2.5 rounded-sm', TONE[t].bar)} />{t === 'blue' ? 'In lavorazione' : t === 'amber' ? 'In attesa' : t === 'violet' ? 'In prova' : 'Pronto'}</span>)}<span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-red-500/50" />Ritardo stimato</span></div>
      </div>
      <Card pad={false}>
        {rows.length === 0 ? <EmptyState title="Nessuna scadenza in questo periodo" text="Cambia settimana o rimuovi i filtri." /> : (
          <div className="overflow-x-auto">
            <div className="min-w-[900px]">
              <div className="flex border-b border-line bg-muted/40 text-[11px] text-sub">
                <div className="w-56 shrink-0 px-3 py-1.5 font-medium">Ordine</div>
                <div className="relative flex flex-1">{days.map((d) => <div key={d.toISOString()} className={cn('flex-1 border-l border-line/60 py-1 text-center', [0, 6].includes(d.getDay()) && 'bg-muted', +d === +today && 'font-bold text-accent')}><div>{format(d, 'EEEEE', { locale: it })}</div><div>{format(d, 'd')}</div></div>)}</div>
              </div>
              <div className="relative">
                {rows.map((o) => {
                  const a = parseISO(o.creato); const b = parseISO(o.promessa); const e = parseISO(o.stimata)
                  const tone = ORDER_STATES[o.stato].tone; const left = pct(a); const width = Math.max(1.5, pct(addDays(startOfDay(b), 1)) - left); const late = isLate(o)
                  return (
                    <div key={o.id} className="flex h-9 items-center border-b border-line/60 hover:bg-muted/50">
                      <button onClick={() => openDrawer({ kind: 'ordine', id: o.id })} className="flex w-56 shrink-0 items-center gap-2 truncate px-3 text-left text-xs" title={`${o.codice} · ${ORDER_TYPE_LABEL[o.tipo]}`}>
                        <span className="font-semibold">{o.codice}</span><span className="truncate text-sub">{ORDER_TYPE_LABEL[o.tipo]}</span>
                      </button>
                      <div className="relative h-full flex-1">
                        <button onClick={() => openDrawer({ kind: 'ordine', id: o.id })} aria-label={`${o.codice}: dal ${fmtDate(a)} al ${fmtDate(b)} — ${ORDER_STATES[o.stato].label}`} title={`${o.codice} · ${ORDER_STATES[o.stato].label} · promessa ${fmtDate(b)}`}
                          style={{ left: `${left}%`, width: `${width}%` }} className={cn('absolute top-2 flex h-5 items-center overflow-hidden rounded px-1.5 text-[10px] font-medium text-white', TONE[tone].bar, o.urgenza === 'urgente' && 'ring-2 ring-red-600')}>
                          <span className="truncate">{o.clienteId === 'dentec' ? 'Dentec' : CLIENTS.find((c) => c.id === o.clienteId)?.citta}</span>
                        </button>
                        {late && e > b && <div style={{ left: `${pct(addDays(startOfDay(b), 1))}%`, width: `${Math.max(0, pct(addDays(startOfDay(e), 1)) - pct(addDays(startOfDay(b), 1)))}%` }} className="absolute top-3.5 h-2 rounded bg-red-500/50" aria-hidden />}
                      </div>
                    </div>
                  )
                })}
                {todayPct >= 0 && todayPct <= 100 && <div className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-red-500" style={{ left: `calc(14rem + (100% - 14rem) * ${todayPct / 100})` }}><span className="absolute -top-0 left-1 rounded bg-red-500 px-1 text-[10px] text-white">oggi</span></div>}
              </div>
            </div>
          </div>
        )}
      </Card>
      <p className="mt-2 flex items-center gap-2 text-xs text-sub"><OriginBadge clienteId="dentec" /> e <OriginBadge clienteId="c1" /> sono riportati nell’anteprima dell’ordine. Contorno rosso = urgente. Max 60 righe mostrate.</p>
    </div>
  )
}
