import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { addDays, endOfDay, format, isSameMonth, parseISO, startOfDay } from 'date-fns'
import { it } from 'date-fns/locale'
import { AlertTriangle, Armchair, CalendarClock, CheckCircle2, ClipboardList, FileSignature, FlaskConical, Phone, Percent, Receipt, TrendingUp, Wallet } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Field, Modal, Select, StatCard, StatusPill, Switch, Textarea } from '@/components/ui/base'
import { ClinicalAlerts, OrderStatusPill, PlanStatusPill } from '@/components/domain/badges'
import { PageHeader } from '@/components/domain/misc'
import { APPT_STATES } from '@/domain/machines'
import { can } from '@/domain/roles'
import { apptLabWarning, isLabAppt, isLate } from '@/domain/sync'
import type { Appointment, Quote } from '@/domain/types'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { APPT_KIND_LABEL, ORDER_TYPE_LABEL, POLTRONE } from '@/mocks/base'
import { eur, fmtDate, fmtShort, fmtTime, sameDay } from '@/lib/dates'
import { pName, staffName, useRole } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { AGENDA_STAFF, CHAIR_OWNER, absencesFor, estimateValue, isActiveAppt, openRanges, atMinutes } from './_agenda/util'

/* ───────── Mattoni di layout ───────── */
function ListCard({ title, count, icon, empty, children, actions, className }: { title: string; count?: number; icon?: ReactNode; empty: string; children?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <Card pad={false} className={className} title={<span className="inline-flex items-center gap-2">{icon}{title}{count !== undefined && <span className="rounded-full bg-muted px-1.5 text-xs font-medium text-sub">{count}</span>}</span>} actions={actions}>
      {count === 0 ? <EmptyState title={empty} /> : <ul className="divide-y divide-line">{children}</ul>}
    </Card>
  )
}
function Row({ onClick, children, right }: { onClick?: () => void; children: ReactNode; right?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      {onClick ? <button onClick={onClick} className="min-w-0 flex-1 text-left hover:text-accent">{children}</button> : <div className="min-w-0 flex-1">{children}</div>}
      {right && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
    </li>
  )
}
const Main = ({ children }: { children: ReactNode }) => <div className="truncate text-sm font-medium">{children}</div>
const Sub = ({ children }: { children: ReactNode }) => <div className="truncate text-xs text-sub">{children}</div>
const quoteTotal = (q: Quote) => { const alt = q.alternative.find((x) => x.id === q.scelta) ?? q.alternative[0]; return alt ? alt.voci.reduce((a, v) => a + v.prezzo, 0) : 0 }

/* ───────── Dati derivati comuni ───────── */
function useDash() {
  const s = useStore(); const now = new Date()
  const pMap = useMemo(() => new Map(s.patients.map((p) => [p.id, p])), [s.patients])
  const oMap = useMemo(() => new Map(s.orders.map((o) => [o.id, o])), [s.orders])
  const today = useMemo(() => s.appointments.filter((a) => sameDay(a.inizio, now)).sort((a, b) => a.inizio.localeCompare(b.inizio)), [s.appointments]) // eslint-disable-line react-hooks/exhaustive-deps
  const warnAppts = useMemo(() => s.appointments.filter((a) => parseISO(a.inizio) >= startOfDay(now) && isActiveAppt(a) && a.labOrderId && apptLabWarning(a, oMap.get(a.labOrderId)).level !== 'ok'), [s.appointments, oMap]) // eslint-disable-line react-hooks/exhaustive-deps
  return { s, now, pMap, oMap, today, warnAppts }
}
type D = ReturnType<typeof useDash>

function ApptRow({ a, d, mine }: { a: Appointment; d: D; mine?: boolean }) {
  const openDrawer = useUI((x) => x.openDrawer)
  const p = d.pMap.get(a.pazienteId); const o = a.labOrderId ? d.oMap.get(a.labOrderId) : undefined
  const w = isLabAppt(a) ? apptLabWarning(a, o) : null
  return (
    <Row onClick={() => openDrawer({ kind: 'appuntamento', id: a.id })} right={<>{o && <OrderStatusPill s={o.stato} />}<StatusPill label={APPT_STATES[a.stato].label} tone={APPT_STATES[a.stato].tone} /></>}>
      <div className="flex items-center gap-2"><span className="w-11 shrink-0 text-sm font-semibold tabular-nums">{fmtTime(a.inizio)}</span>
        <div className="min-w-0"><Main>{pName(p)} {w && w.level !== 'ok' && <AlertTriangle className={cn('inline h-3.5 w-3.5', w.level === 'red' ? 'text-red-600' : 'text-amber-600')} aria-label="Lavoro non pronto" />}</Main>
          <Sub>{APPT_KIND_LABEL[a.tipo]} · {a.durata} min · {mine ? a.poltrona : `${staffName(a.medicoId)} · ${a.poltrona}`}</Sub>
          {p && p.alerts.length > 0 && <div className="mt-0.5"><ClinicalAlerts alerts={p.alerts} compact /></div>}</div></div>
    </Row>
  )
}

/* ───────── Dashboard odontoiatra ───────── */
function DoctorDash({ d }: { d: D }) {
  const { s, pMap } = d; const nav = useNavigate(); const role = useRole()
  const [mine, setMine] = useState(true)
  const [modal, setModal] = useState<{ kind: 'mod' | 'prova'; id: string } | null>(null); const [text, setText] = useState(''); const [esito, setEsito] = useState<'ok' | 'modifiche'>('ok')
  const myAppts = d.today.filter((a) => a.medicoId === s.userId && isActiveAppt(a))
  const internal = s.orders.filter((o) => o.clienteId === 'dentec' && (!mine || o.medicoId === s.userId))
  const design = internal.filter((o) => o.stato === 'design_approvazione')
  const prova = internal.filter((o) => ['in_prova', 'rientrato'].includes(o.stato))
  const quotes = s.quotes.filter((q) => q.stato === 'presentato' && (!mine || q.medicoId === s.userId))
  const notes = s.notes.filter((n) => !n.firmata && (!mine || n.medicoId === s.userId))
  const order = modal ? s.orders.find((o) => o.id === modal.id) : undefined
  const submit = () => {
    if (!modal) return
    if (modal.kind === 'mod') { s.setOrderStatus(modal.id, 'cad', { motivo: 'Modifiche richieste al design', nota: text }); toast('Modifiche richieste: il lavoro torna in progettazione CAD', 'amber') }
    else { s.trialOutcome(modal.id, { esito, note: text }); toast(esito === 'ok' ? 'Prova OK: lavoro pronto per la consegna definitiva' : 'Prova con modifiche: il lavoro rientra in laboratorio', esito === 'ok' ? 'green' : 'amber') }
    setModal(null); setText(''); setEsito('ok')
  }
  return (
    <>
      <div className="mb-3 flex justify-end"><Switch checked={mine} onChange={setMine} label="Solo i miei pazienti e lavori" /></div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ListCard title="I miei appuntamenti di oggi" count={myAppts.length} icon={<CalendarClock className="h-4 w-4" />} empty="Nessun appuntamento oggi" actions={<Button size="sm" onClick={() => nav('/clinica/agenda')}>Apri agenda</Button>}>
          {myAppts.map((a) => <ApptRow key={a.id} a={a} d={d} mine />)}
        </ListCard>
        <ListCard title="Design da approvare" count={design.length} icon={<FlaskConical className="h-4 w-4" />} empty="Nessun design in attesa di approvazione">
          {design.map((o) => (
            <Row key={o.id} onClick={() => nav(`/laboratorio/lavori/${o.id}?tab=design`)} right={can(role, 'lab.design.approva') && <>
              <Button size="sm" variant="accent" onClick={() => { s.setOrderStatus(o.id, 'produzione', { nota: 'Design approvato dal medico' }); toast(`${o.codice}: design approvato, in produzione`, 'green') }}>Approva design</Button>
              <Button size="sm" onClick={() => { setModal({ kind: 'mod', id: o.id }); setText('') }}>Richiedi modifiche</Button></>}>
              <Main>{o.codice} · {ORDER_TYPE_LABEL[o.tipo]} {o.elementi.length > 0 && <span className="font-normal text-sub">({o.elementi.join(', ')})</span>}</Main><Sub>{pName(pMap.get(o.pazienteId ?? ''))} · promesso {fmtDate(o.promessa)}</Sub>
            </Row>))}
        </ListCard>
        <ListCard title="Lavori in prova o rientrati" count={prova.length} icon={<ClipboardList className="h-4 w-4" />} empty="Nessun lavoro in prova">
          {prova.map((o) => (
            <Row key={o.id} onClick={() => nav(`/laboratorio/lavori/${o.id}`)} right={<>{o.stato === 'in_prova' && can(role, 'lab.prova.esito') ? <Button size="sm" variant="accent" onClick={() => { setModal({ kind: 'prova', id: o.id }); setText(''); setEsito('ok') }}>Registra esito prova</Button> : <OrderStatusPill s={o.stato} />}</>}>
              <Main>{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</Main><Sub>{pName(pMap.get(o.pazienteId ?? ''))} · {o.stato === 'in_prova' ? 'in prova in clinica' : `rientrato${o.esiti.length ? `: ${o.esiti[o.esiti.length - 1].note}` : ''}`}</Sub>
            </Row>))}
        </ListCard>
        <ListCard title="Preventivi in attesa di risposta" count={quotes.length} icon={<FileSignature className="h-4 w-4" />} empty="Nessun preventivo da seguire">
          {quotes.map((q) => { const late = q.ricontatto && parseISO(q.ricontatto) < new Date(); return (
            <Row key={q.id} onClick={() => nav(`/clinica/preventivi/${q.id}`)} right={<><PlanStatusPill s={q.stato} />{q.ricontatto && <Badge tone={late ? 'red' : 'neutral'}>Ricontatto {fmtDate(q.ricontatto)}</Badge>}</>}>
              <Main>{q.titolo}</Main><Sub>{pName(pMap.get(q.pazienteId))} · da {eur(quoteTotal(q))} · scade {fmtDate(q.scadenza)}</Sub>
            </Row>) })}
        </ListCard>
        <ListCard title="Note di seduta da completare" count={notes.length} icon={<ClipboardList className="h-4 w-4" />} empty="Tutte le note sono firmate" className="xl:col-span-2">
          {notes.slice(0, 8).map((n) => (
            <Row key={n.id} onClick={() => nav(`/clinica/pazienti/${n.pazienteId}/diario`)} right={<Button size="sm" onClick={() => { s.signNote(n.id); toast('Nota firmata', 'green') }}>Firma</Button>}>
              <Main>{n.titolo}</Main><Sub>{pName(pMap.get(n.pazienteId))} · {fmtDate(n.data)}</Sub>
            </Row>))}
        </ListCard>
      </div>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.kind === 'mod' ? `Richiedi modifiche · ${order?.codice ?? ''}` : `Esito prova · ${order?.codice ?? ''}`}
        footer={<><Button onClick={() => setModal(null)}>Annulla</Button><Button variant="accent" disabled={modal?.kind === 'mod' && !text.trim()} onClick={submit}>{modal?.kind === 'mod' ? 'Invia al laboratorio' : 'Registra esito'}</Button></>}>
        <div className="space-y-3">
          {modal?.kind === 'prova' && <Field label="Esito"><Select value={esito} onChange={(e) => setEsito(e.target.value as 'ok' | 'modifiche')}><option value="ok">Prova OK → consegna definitiva</option><option value="modifiche">Servono modifiche → rientra in laboratorio</option></Select></Field>}
          <Field label={modal?.kind === 'mod' ? 'Quali modifiche servono?' : 'Note sulla prova'}><Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={modal?.kind === 'mod' ? 'Es. ridurre il contatto occlusale sul 36…' : 'Es. punto di contatto ok, lieve sovra-occlusione…'} /></Field>
        </div>
      </Modal>
    </>
  )
}

/* ───────── Dashboard segreteria ───────── */
function gaps(d: D) {
  const out: { chair: string; s: Date; e: Date; min: number }[] = []
  const day = startOfDay(d.now)
  POLTRONE.forEach((c) => {
    const busy = d.today.filter((a) => a.poltrona === c && isActiveAppt(a)).map((a) => [+parseISO(a.inizio), +parseISO(a.inizio) + a.durata * 60000] as const).sort((x, y) => x[0] - y[0])
    openRanges(day).forEach(([r0, r1]) => {
      let cur = +atMinutes(day, r0); const end = +atMinutes(day, r1)
      const push = (a: number, b: number) => {
        const s = Math.max(a, +d.now); if (b - s >= 30 * 60000) {
          const op = CHAIR_OWNER[c]; if (op && absencesFor(d.s.absences, op, new Date(s).toISOString(), Math.round((b - s) / 60000)).length) return
          out.push({ chair: c, s: new Date(s), e: new Date(b), min: Math.round((b - s) / 60000) })
        }
      }
      busy.filter(([bs, be]) => be > cur && bs < end).forEach(([bs, be]) => { if (bs > cur) push(cur, bs); cur = Math.max(cur, be) })
      if (cur < end) push(cur, end)
    })
  })
  return out.sort((a, b) => +a.s - +b.s)
}
function ReceptionDash({ d }: { d: D }) {
  const { s, pMap } = d; const nav = useNavigate(); const openDrawer = useUI((x) => x.openDrawer)
  const arrivi = d.today.filter((a) => ['prenotato', 'confermato'].includes(a.stato))
  const inSala = d.today.filter((a) => ['arrivato', 'sala_attesa'].includes(a.stato)).length
  const confirm = s.appointments.filter((a) => a.stato === 'prenotato' && parseISO(a.inizio) >= startOfDay(d.now) && parseISO(a.inizio) <= endOfDay(addDays(d.now, 2))).sort((a, b) => a.inizio.localeCompare(b.inizio))
  const buchi = useMemo(() => gaps(d), [d.today, s.absences]) // eslint-disable-line react-hooks/exhaustive-deps
  const richiami = s.recalls.filter((r) => !r.esito && parseISO(r.scadenza) <= addDays(d.now, 7)).sort((a, b) => a.scadenza.localeCompare(b.scadenza))
  const incassi = s.payments.filter((p) => sameDay(p.data, d.now))
  const rate = s.installments.filter((i) => !i.pagata && parseISO(i.scadenza) <= addDays(d.now, 7)).sort((a, b) => a.scadenza.localeCompare(b.scadenza))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Arrivi attesi" value={arrivi.length} sub={`${inSala} già in sala`} icon={<Armchair className="h-4 w-4" />} onClick={() => nav('/clinica/sala-attesa')} />
        <StatCard label="Da confermare" value={confirm.length} sub="prossimi 2 giorni" tone={confirm.length ? 'amber' : undefined} icon={<CalendarClock className="h-4 w-4" />} />
        <StatCard label="Buchi in agenda oggi" value={buchi.length} sub="slot liberi ≥ 30 min" icon={<Percent className="h-4 w-4" />} onClick={() => nav('/clinica/agenda')} />
        <StatCard label="Incassato oggi" value={eur(incassi.reduce((a, b) => a + b.importo, 0))} sub={`${incassi.length} incassi`} tone="green" icon={<Wallet className="h-4 w-4" />} onClick={() => nav('/clinica/cassa')} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ListCard title="Arrivi di oggi" count={arrivi.length} icon={<Armchair className="h-4 w-4" />} empty="Tutti i pazienti di oggi sono arrivati" actions={<Button size="sm" onClick={() => nav('/clinica/sala-attesa')}>Sala d’attesa</Button>}>
          {arrivi.slice(0, 8).map((a) => <ApptRow key={a.id} a={a} d={d} />)}
        </ListCard>
        <ListCard title="Appuntamenti da confermare" count={confirm.length} icon={<CheckCircle2 className="h-4 w-4" />} empty="Nessun appuntamento da confermare">
          {confirm.slice(0, 8).map((a) => (
            <Row key={a.id} onClick={() => openDrawer({ kind: 'appuntamento', id: a.id })} right={<Button size="sm" variant="accent" onClick={() => { s.setApptStatus(a.id, 'confermato'); toast(`${pName(pMap.get(a.pazienteId))}: appuntamento confermato`, 'green') }}>Conferma</Button>}>
              <Main>{pName(pMap.get(a.pazienteId))}</Main><Sub>{fmtShort(a.inizio)} {fmtTime(a.inizio)} · {APPT_KIND_LABEL[a.tipo]} · promemoria {a.reminder.canale} {a.reminder.stato}</Sub>
            </Row>))}
        </ListCard>
        <ListCard title="Buchi in agenda oggi" count={buchi.length} icon={<Percent className="h-4 w-4" />} empty="Nessun buco: agenda piena">
          {buchi.slice(0, 8).map((g, i) => (
            <Row key={i} right={<Button size="sm" onClick={() => nav(`/clinica/agenda?nuovo=1&slot=${encodeURIComponent(g.s.toISOString())}`)}>Prenota</Button>}>
              <Main>{g.chair} · {fmtTime(g.s)}–{fmtTime(g.e)}</Main><Sub>{g.min} minuti liberi</Sub>
            </Row>))}
        </ListCard>
        <ListCard title="Richiami da chiamare" count={richiami.length} icon={<Phone className="h-4 w-4" />} empty="Nessun richiamo in scadenza" actions={<Button size="sm" onClick={() => nav('/clinica/richiami')}>Tutti</Button>}>
          {richiami.slice(0, 8).map((r) => { const late = parseISO(r.scadenza) < d.now; return (
            <Row key={r.id} onClick={() => openDrawer({ kind: 'paziente', id: r.pazienteId })} right={<><Button size="sm" onClick={() => { s.patchRecall(r.id, { esito: 'non_risponde' }); toast('Esito registrato: non risponde', 'amber') }}>Non risponde</Button><Button size="sm" variant="accent" onClick={() => nav(`/clinica/agenda?nuovo=1&paziente=${r.pazienteId}`)}>Prenota</Button></>}>
              <Main>{pName(pMap.get(r.pazienteId))}</Main><Sub>{r.tipo} · <span className={late ? 'font-medium text-red-600' : ''}>{late ? 'scaduto il ' : 'scade il '}{fmtDate(r.scadenza)}</span></Sub>
            </Row>) })}
        </ListCard>
        <ListCard title="Incassi del giorno" count={incassi.length} icon={<Receipt className="h-4 w-4" />} empty="Nessun incasso registrato oggi">
          {incassi.map((p) => <Row key={p.id} onClick={() => openDrawer({ kind: 'paziente', id: p.pazienteId })} right={<b className="text-sm tabular-nums">{eur(p.importo)}</b>}><Main>{pName(pMap.get(p.pazienteId))}</Main><Sub>{p.causale} · {p.metodo}</Sub></Row>)}
        </ListCard>
        <ListCard title="Rate in scadenza" count={rate.length} icon={<Wallet className="h-4 w-4" />} empty="Nessuna rata in scadenza">
          {rate.slice(0, 8).map((r) => { const late = parseISO(r.scadenza) < d.now; return (
            <Row key={r.id} onClick={() => openDrawer({ kind: 'paziente', id: r.pazienteId })} right={<><b className="text-sm tabular-nums">{eur(r.importo)}</b>{can(s.role, 'cassa') && <Button size="sm" variant="accent" onClick={() => nav(`/clinica/cassa?incasso=1&paziente=${r.pazienteId}`)}>Incassa</Button>}</>}>
              <Main>{pName(pMap.get(r.pazienteId))}</Main><Sub><span className={late ? 'font-medium text-red-600' : ''}>{late ? 'Scaduta il ' : 'Scade il '}{fmtDate(r.scadenza)}</span></Sub>
            </Row>) })}
        </ListCard>
      </div>
    </div>
  )
}

/* ───────── Igienista e ASO ───────── */
function HygienistDash({ d }: { d: D }) {
  const { s, pMap } = d; const nav = useNavigate(); const openDrawer = useUI((x) => x.openDrawer)
  const mine = d.today.filter((a) => a.medicoId === s.userId && isActiveAppt(a))
  const rec = s.recalls.filter((r) => !r.esito && r.tipo === 'Igiene' && parseISO(r.scadenza) <= addDays(d.now, 14)).sort((a, b) => a.scadenza.localeCompare(b.scadenza))
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ListCard title="La mia agenda di oggi" count={mine.length} icon={<CalendarClock className="h-4 w-4" />} empty="Nessun appuntamento oggi" actions={<Button size="sm" onClick={() => nav('/clinica/agenda')}>Apri agenda</Button>}>{mine.map((a) => <ApptRow key={a.id} a={a} d={d} mine />)}</ListCard>
      <ListCard title="Richiami igiene da gestire" count={rec.length} icon={<Phone className="h-4 w-4" />} empty="Nessun richiamo in scadenza">
        {rec.slice(0, 10).map((r) => <Row key={r.id} onClick={() => openDrawer({ kind: 'paziente', id: r.pazienteId })} right={<Button size="sm" variant="accent" onClick={() => nav(`/clinica/agenda?nuovo=1&paziente=${r.pazienteId}`)}>Prenota</Button>}><Main>{pName(pMap.get(r.pazienteId))}</Main><Sub>scadenza {fmtDate(r.scadenza)}</Sub></Row>)}
      </ListCard>
    </div>
  )
}
function AsoDash({ d }: { d: D }) {
  const { s } = d; const nav = useNavigate()
  const rest = d.today.filter((a) => isActiveAppt(a) && !['completato'].includes(a.stato))
  const low = s.stock.filter((x) => x.area === 'clinica' && x.lotti.reduce((a, b) => a + b.qta, 0) < x.scortaMin)
  const last = [...s.ster].sort((a, b) => b.data.localeCompare(a.data))[0]
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ListCard title="Preparazione sedute di oggi" count={rest.length} icon={<ClipboardList className="h-4 w-4" />} empty="Nessuna seduta da preparare" className="xl:row-span-2">{rest.map((a) => <ApptRow key={a.id} a={a} d={d} />)}</ListCard>
      <Card title="Sterilizzazione" actions={<Button size="sm" onClick={() => nav('/clinica/sterilizzazione')}>Apri registro</Button>}>
        {last ? <div className="flex items-center justify-between text-sm"><div><div className="font-medium">Ultimo ciclo {last.numero}</div><div className="text-xs text-sub">{fmtDate(last.data)} {fmtTime(last.data)} · {last.autoclave} · {last.operatore}</div></div><StatusPill label={last.esito === 'conforme' ? 'Conforme' : 'Non conforme'} tone={last.esito === 'conforme' ? 'green' : 'red'} /></div> : <EmptyState title="Nessun ciclo registrato" />}
      </Card>
      <ListCard title="Scorte sotto il minimo" count={low.length} icon={<AlertTriangle className="h-4 w-4" />} empty="Tutte le scorte sono sopra il minimo" actions={<Button size="sm" onClick={() => nav('/clinica/magazzino')}>Magazzino</Button>}>
        {low.map((x) => { const tot = x.lotti.reduce((a, b) => a + b.qta, 0); return <Row key={x.id} onClick={() => nav('/clinica/magazzino')} right={<Badge tone="red">{tot} / {x.scortaMin} {x.unita}</Badge>}><Main>{x.nome}</Main><Sub>{x.categoria} · {x.fornitore}</Sub></Row> })}
      </ListCard>
    </div>
  )
}

/* ───────── Dashboard titolare (KPI) ───────── */
function OwnerDash({ d }: { d: D }) {
  const { s, now, pMap } = d; const nav = useNavigate()
  const done = s.appointments.filter((a) => a.stato === 'completato')
  const prodDay = done.filter((a) => sameDay(a.inizio, now)).reduce((x, a) => x + estimateValue(a.tipo), 0)
  const prodMonth = done.filter((a) => isSameMonth(parseISO(a.inizio), now)).reduce((x, a) => x + estimateValue(a.tipo), 0)
  const dayMin = openRanges(now).reduce((a, [x, y]) => a + (y - x), 0) * POLTRONE.length
  const booked = d.today.filter(isActiveAppt).reduce((a, x) => a + x.durata, 0)
  const occ = dayMin ? Math.min(100, Math.round((booked / dayMin) * 100)) : null
  const acc = s.quotes.filter((q) => ['accettato', 'parziale', 'in_corso', 'completato'].includes(q.stato)).length
  const dec = acc + s.quotes.filter((q) => ['rifiutato', 'scaduto'].includes(q.stato)).length
  const incassato = s.payments.filter((p) => isSameMonth(parseISO(p.data), now)).reduce((a, b) => a + b.importo, 0)
  const fatturato = s.docs.filter((x) => ['FATTURA', 'RICEVUTA'].includes(x.tipo) && x.stato !== 'bozza' && isSameMonth(parseISO(x.data), now)).reduce((a, b) => a + b.importo, 0)
  const late = s.orders.filter(isLate)
  const chart = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const day = addDays(startOfDay(now), i - 13)
    return { g: format(day, 'dd/MM', { locale: it }), Produzione: done.filter((a) => sameDay(a.inizio, day)).reduce((x, a) => x + estimateValue(a.tipo), 0), Incassi: s.payments.filter((p) => sameDay(p.data, day)).reduce((x, p) => x + p.importo, 0) }
  }), [done.length, s.payments]) // eslint-disable-line react-hooks/exhaustive-deps
  const lowStock = s.stock.filter((x) => x.area === 'clinica' && x.lotti.reduce((a, b) => a + b.qta, 0) < x.scortaMin).length
  const richiami = s.recalls.filter((r) => !r.esito && parseISO(r.scadenza) < now).length
  const rateScad = s.installments.filter((i) => !i.pagata && parseISO(i.scadenza) < now)
  const design = s.orders.filter((o) => o.clienteId === 'dentec' && o.stato === 'design_approvazione').length
  const quoteRic = s.quotes.filter((q) => q.stato === 'presentato' && q.ricontatto && parseISO(q.ricontatto) < now).length
  const attese = d.today.filter((a) => ['arrivato', 'sala_attesa'].includes(a.stato) && a.attesaDal && (+now - +parseISO(a.attesaDal)) / 60000 > 15).length
  const alerts: { tone: 'red' | 'amber' | 'blue'; text: string; to: string }[] = [
    ...(late.length ? [{ tone: 'red' as const, text: `${late.length} lavori di laboratorio in ritardo`, to: '/laboratorio/lavori?filtro=ritardo' }] : []),
    ...(d.warnAppts.length ? [{ tone: 'amber' as const, text: `${d.warnAppts.length} appuntamenti con lavoro non pronto`, to: '/clinica/agenda' }] : []),
    ...(attese ? [{ tone: 'amber' as const, text: `${attese} pazienti in sala d’attesa da oltre 15 minuti`, to: '/clinica/sala-attesa' }] : []),
    ...(rateScad.length ? [{ tone: 'amber' as const, text: `${rateScad.length} rate scadute per ${eur(rateScad.reduce((a, b) => a + b.importo, 0))}`, to: '/clinica/cassa' }] : []),
    ...(richiami ? [{ tone: 'blue' as const, text: `${richiami} richiami scaduti da contattare`, to: '/clinica/richiami' }] : []),
    ...(quoteRic ? [{ tone: 'blue' as const, text: `${quoteRic} preventivi con ricontatto scaduto`, to: '/clinica/preventivi' }] : []),
    ...(design ? [{ tone: 'blue' as const, text: `${design} design in attesa di approvazione`, to: '/laboratorio/lavori' }] : []),
    ...(lowStock ? [{ tone: 'amber' as const, text: `${lowStock} articoli di magazzino sotto scorta minima`, to: '/clinica/magazzino' }] : []),
  ]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Produzione oggi" value={eur(prodDay)} sub="stima da sedute completate" icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Produzione del mese" value={eur(prodMonth)} sub="stima da sedute completate" icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Occupazione poltrone" value={occ === null ? '—' : `${occ}%`} sub={occ === null ? 'clinica chiusa' : `${booked} / ${dayMin} min oggi`} tone={occ !== null && occ < 60 ? 'amber' : undefined} icon={<Armchair className="h-4 w-4" />} onClick={() => nav('/clinica/agenda')} />
        <StatCard label="Accettazione preventivi" value={dec ? `${Math.round((acc / dec) * 100)}%` : '—'} sub={`${acc} accettati su ${dec} decisi`} icon={<Percent className="h-4 w-4" />} onClick={() => nav('/clinica/preventivi')} />
        <StatCard label="Incassato / fatturato" value={eur(incassato)} sub={`su ${eur(fatturato)} fatturati (mese)`} tone="green" icon={<Wallet className="h-4 w-4" />} onClick={() => nav('/clinica/cassa')} />
        <StatCard label="Lavori lab in ritardo" value={late.length} sub="clicca per l’elenco" tone={late.length ? 'red' : 'green'} icon={<FlaskConical className="h-4 w-4" />} onClick={() => nav('/laboratorio/lavori?filtro=ritardo')} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Produzione e incassi · ultimi 14 giorni" className="xl:col-span-2">
          <div className="h-64" role="img" aria-label="Grafico a barre di produzione stimata e incassi degli ultimi 14 giorni">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b855" />
                <XAxis dataKey="g" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => `${Math.round(Number(v) / 100) / 10}k`} />
                <RTooltip formatter={(v) => eur(Number(v))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Produzione" fill="#0d9488" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Incassi" fill="#6366f1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <ListCard title="Da tenere d’occhio" count={alerts.length} icon={<AlertTriangle className="h-4 w-4" />} empty="Tutto sotto controllo">
          {alerts.map((a, i) => <Row key={i} onClick={() => nav(a.to)}><span className="flex items-center gap-2 text-sm"><span className={cn('h-2 w-2 shrink-0 rounded-full', a.tone === 'red' ? 'bg-red-500' : a.tone === 'amber' ? 'bg-amber-500' : 'bg-blue-500')} />{a.text}</span></Row>)}
        </ListCard>
      </div>
      <ListCard title="Agenda di oggi" count={d.today.filter(isActiveAppt).length} icon={<CalendarClock className="h-4 w-4" />} empty="Nessun appuntamento oggi" actions={<Button size="sm" onClick={() => nav('/clinica/agenda')}>Apri agenda</Button>}>
        {d.today.filter(isActiveAppt).slice(0, 8).map((a) => <ApptRow key={a.id} a={a} d={d} />)}
      </ListCard>
      <p className="text-xs text-sub">{AGENDA_STAFF.length} operatori in agenda · produzione stimata con il listino medio per tipo di prestazione ({pMap.size} pazienti in archivio).</p>
    </div>
  )
}

export function ClinicaDashboard() {
  const role = useRole(); const d = useDash()
  const hello = d.s.role === 'odontoiatra' ? staffName(d.s.userId) : null
  return (
    <div>
      <PageHeader title={role === 'odontoiatra' ? 'La mia giornata' : role === 'segreteria' ? 'Reception e segreteria' : role === 'igienista' ? 'La mia agenda' : role === 'aso' ? 'Preparazione e sterilizzazione' : 'Dashboard clinica'}
        sub={<span className="capitalize">{format(d.now, 'EEEE d MMMM yyyy', { locale: it })}{hello ? ` · ${hello}` : ''}</span>} />
      {role === 'odontoiatra' ? <DoctorDash d={d} /> : role === 'segreteria' ? <ReceptionDash d={d} /> : role === 'igienista' ? <HygienistDash d={d} /> : role === 'aso' ? <AsoDash d={d} /> : <OwnerDash d={d} />}
    </div>
  )
}
