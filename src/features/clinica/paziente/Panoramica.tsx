import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CalendarClock, ClipboardList, FlaskConical, MessageSquare, Euro, FileText, Stethoscope, FileSignature } from 'lucide-react'
import { useStore } from '@/store'
import { Badge, Button, Card, EmptyState, Timeline } from '@/components/ui/base'
import { ApptStatusPill, OrderStatusPill, PlanStatusPill } from '@/components/domain/badges'
import { apptLabWarning } from '@/domain/sync'
import { ORDER_STATES } from '@/domain/machines'
import { APPT_KIND_LABEL, ORDER_TYPE_LABEL } from '@/mocks/base'
import { eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { staffName } from '@/lib/helpers'
import { OPEN_QUOTE, PazMissing, altOf, altTotal, useComm, usePaz } from '../_paziente/shared'
import type { Tone } from '@/domain/status'
import { cn } from '@/lib/utils'

type Kind = 'appuntamenti' | 'cliniche' | 'preventivi' | 'laboratorio' | 'pagamenti' | 'documenti' | 'comunicazioni'
const KINDS: { key: Kind; label: string; icon: ReactNode }[] = [
  { key: 'appuntamenti', label: 'Appuntamenti', icon: <CalendarClock className="h-3.5 w-3.5" /> }, { key: 'cliniche', label: 'Note cliniche', icon: <Stethoscope className="h-3.5 w-3.5" /> },
  { key: 'preventivi', label: 'Preventivi', icon: <ClipboardList className="h-3.5 w-3.5" /> }, { key: 'laboratorio', label: 'Laboratorio', icon: <FlaskConical className="h-3.5 w-3.5" /> },
  { key: 'pagamenti', label: 'Pagamenti', icon: <Euro className="h-3.5 w-3.5" /> }, { key: 'documenti', label: 'Documenti', icon: <FileSignature className="h-3.5 w-3.5" /> },
  { key: 'comunicazioni', label: 'Comunicazioni', icon: <MessageSquare className="h-3.5 w-3.5" /> },
]
interface Ev { id: string; when: string; kind: Kind; text: ReactNode; tone: Tone }

export function PazPanoramica() {
  const p = usePaz()
  const appointments = useStore((s) => s.appointments); const notes = useStore((s) => s.notes); const quotes = useStore((s) => s.quotes); const orders = useStore((s) => s.orders)
  const payments = useStore((s) => s.payments); const docs = useStore((s) => s.docs); const pdocs = useStore((s) => s.patientDocs)
  const comms = useComm(p)
  const [on, setOn] = useState<Set<Kind>>(new Set(KINDS.map((k) => k.key))); const [limit, setLimit] = useState(20)
  const pid = p?.id
  const events = useMemo<Ev[]>(() => {
    if (!pid) return []
    const out: Ev[] = []
    appointments.filter((a) => a.pazienteId === pid).forEach((a) => out.push({ id: a.id, when: a.inizio, kind: 'appuntamenti', tone: a.stato === 'completato' ? 'green' : ['annullato', 'non_presentato'].includes(a.stato) ? 'red' : 'blue', text: <><b>{APPT_KIND_LABEL[a.tipo]}</b> con {staffName(a.medicoId)} · {a.poltrona} <ApptStatusPill s={a.stato} /></> }))
    notes.filter((n) => n.pazienteId === pid).forEach((n) => out.push({ id: n.id, when: n.data, kind: 'cliniche', tone: 'violet', text: <><b>{n.titolo}</b> — {staffName(n.medicoId)}{n.firmata && <> · <Badge tone="green">Firmata</Badge></>}<div className="text-xs text-sub line-clamp-2">{n.testo}</div></> }))
    quotes.filter((q) => q.pazienteId === pid).forEach((q) => { out.push({ id: q.id, when: q.creato, kind: 'preventivi', tone: 'amber', text: <>Preventivo <Link className="font-medium text-accent hover:underline" to={`/clinica/preventivi/${q.id}`}>{q.titolo}</Link> v{q.versione} creato — {eur(altTotal(altOf(q)))}</> }); if (q.firmato) out.push({ id: q.id + 'f', when: q.firmato, kind: 'preventivi', tone: 'green', text: <>Preventivo “{q.titolo}” <b>accettato</b> e firmato</> }) })
    orders.filter((o) => o.pazienteId === pid).forEach((o) => { out.push({ id: o.id, when: o.creato, kind: 'laboratorio', tone: 'blue', text: <>Lavoro <Link className="font-medium text-accent hover:underline" to={`/laboratorio/lavori/${o.id}`}>{o.codice}</Link> prescritto: {ORDER_TYPE_LABEL[o.tipo]} {o.elementi.slice(0, 4).join(', ')}</> }); o.eventi.filter((e) => e.tipo === 'stato').slice(0, 6).forEach((e) => out.push({ id: e.id, when: e.data, kind: 'laboratorio', tone: 'blue', text: <>{o.codice}: {e.testo}</> })) })
    payments.filter((x) => x.pazienteId === pid).forEach((x) => out.push({ id: x.id, when: x.data, kind: 'pagamenti', tone: 'green', text: <>Incasso {eur(x.importo)} ({x.metodo}) — {x.causale}</> }))
    docs.filter((d) => d.pazienteId === pid).forEach((d) => out.push({ id: d.id, when: d.data, kind: 'documenti', tone: 'neutral', text: <>{d.tipo === 'RICEVUTA' ? 'Ricevuta' : 'Fattura'} {d.numero} — {eur(d.importo)}</> }))
    pdocs.filter((d) => d.pazienteId === pid).forEach((d) => out.push({ id: d.id, when: d.data, kind: 'documenti', tone: 'neutral', text: <>{d.tipo}: {d.nome}{d.firmato && <> · <Badge tone="green">Firmato</Badge></>}</> }))
    comms.forEach((c) => out.push({ id: c.id, when: c.data, kind: 'comunicazioni', tone: 'neutral', text: <>{c.canale}: {c.oggetto}</> }))
    return out.sort((a, b) => b.when.localeCompare(a.when))
  }, [pid, appointments, notes, quotes, orders, payments, docs, pdocs, comms])
  if (!p) return <PazMissing />
  const shown = events.filter((e) => on.has(e.kind))
  const nextAppt = appointments.filter((a) => a.pazienteId === p.id && a.inizio > new Date().toISOString() && !['annullato', 'non_presentato', 'da_riprogrammare'].includes(a.stato)).sort((a, b) => a.inizio.localeCompare(b.inizio))[0]
  const nextOrder = nextAppt?.labOrderId ? orders.find((o) => o.id === nextAppt.labOrderId) : undefined
  const warn = nextAppt ? apptLabWarning(nextAppt, nextOrder) : undefined
  const plan = quotes.filter((q) => q.pazienteId === p.id && OPEN_QUOTE.includes(q.stato)).sort((a, b) => (b.stato === 'in_corso' ? 1 : 0) - (a.stato === 'in_corso' ? 1 : 0))[0]
  const planAlt = plan ? altOf(plan) : undefined
  const done = planAlt ? planAlt.voci.filter((v) => v.eseguita).length : 0
  const active = orders.filter((o) => o.pazienteId === p.id && !['completato', 'annullato'].includes(o.stato))

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <Card title="Cronologia del paziente" actions={<span className="text-xs text-sub">{shown.length} eventi</span>}>
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filtra per tipo">
          {KINDS.map((k) => (
            <button key={k.key} aria-pressed={on.has(k.key)} onClick={() => { const n = new Set(on); if (n.has(k.key)) n.delete(k.key); else n.add(k.key); setOn(n); setLimit(20) }}
              className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition', on.has(k.key) ? 'bg-accent text-white' : 'bg-muted text-sub hover:text-ink')}>{k.icon}{k.label}</button>
          ))}
        </div>
        {shown.length === 0 ? <EmptyState icon={<FileText className="h-8 w-8" />} title="Nessun evento" text="Seleziona almeno un tipo di evento oppure registra una nuova attività." /> : (
          <>
            <Timeline items={shown.slice(0, limit).map((e) => ({ id: e.id, when: fmtDateTime(e.when), text: e.text, tone: e.tone }))} />
            {shown.length > limit && <div className="mt-4 text-center"><Button size="sm" onClick={() => setLimit(limit + 20)}>Mostra altri {Math.min(20, shown.length - limit)}</Button></div>}
          </>
        )}
      </Card>
      <div className="space-y-4">
        <Card title="Prossimo appuntamento">
          {nextAppt ? (
            <div className="space-y-2 text-sm">
              <div className="font-semibold">{fmtDateTime(nextAppt.inizio)}</div>
              <div>{APPT_KIND_LABEL[nextAppt.tipo]} · {staffName(nextAppt.medicoId)} · {nextAppt.poltrona}</div>
              <ApptStatusPill s={nextAppt.stato} />
              {warn && warn.level !== 'ok' && <div className={cn('flex gap-2 rounded-md p-2 text-xs', warn.level === 'red' ? 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200')}><AlertTriangle className="h-4 w-4 shrink-0" />{warn.msg}</div>}
              <Link to={`/clinica/agenda?appt=${nextAppt.id}`} className="text-xs font-medium text-accent hover:underline">Apri in agenda</Link>
            </div>
          ) : <p className="text-sm text-sub">Nessun appuntamento futuro. Usa «Nuovo appuntamento» in alto.</p>}
        </Card>
        <Card title="Piano di cura aperto">
          {plan && planAlt ? (
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2"><Link to={`/clinica/preventivi/${plan.id}`} className="font-medium text-accent hover:underline">{plan.titolo}</Link><PlanStatusPill s={plan.stato} /></div>
              <div className="text-xs text-sub">{planAlt.nome} · {eur(altTotal(planAlt))}</div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-accent" style={{ width: `${planAlt.voci.length ? (done / planAlt.voci.length) * 100 : 0}%` }} /></div>
              <div className="text-xs text-sub">{done} di {planAlt.voci.length} voci eseguite · scade il {fmtDate(plan.scadenza)}</div>
            </div>
          ) : <p className="text-sm text-sub">Nessun piano di cura aperto.</p>}
        </Card>
        <Card title="Lavori di laboratorio attivi">
          {active.length === 0 ? <p className="text-sm text-sub">Nessun lavoro in corso.</p> : (
            <ul className="space-y-2.5">{active.map((o) => {
              const ap = o.apptId ? appointments.find((a) => a.id === o.apptId) : undefined
              const w = ap ? apptLabWarning(ap, o) : undefined
              return (
                <li key={o.id} className="text-sm">
                  <div className="flex items-center justify-between gap-2"><Link to={`/laboratorio/lavori/${o.id}`} className="font-medium text-accent hover:underline">{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</Link><OrderStatusPill s={o.stato} /></div>
                  <div className="text-xs text-sub">Pronto stimato {fmtDate(o.stimata)} · {ORDER_STATES[o.stato].label}</div>
                  {w && w.level !== 'ok' && <div className={cn('mt-1 flex gap-1.5 rounded p-1.5 text-xs', w.level === 'red' ? 'bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200')}><AlertTriangle className="h-3.5 w-3.5 shrink-0" />{w.msg}</div>}
                </li>
              )
            })}</ul>
          )}
        </Card>
      </div>
    </div>
  )
}
