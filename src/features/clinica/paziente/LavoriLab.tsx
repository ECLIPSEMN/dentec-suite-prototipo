import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { AlertTriangle, CalendarClock, FileCheck2, FlaskConical, Plus, Send } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Button, Card, ConfirmDialog, DatePicker, EmptyState, Field, Input, Modal, StatusStepper, TimePicker } from '@/components/ui/base'
import { PrintSheet } from '@/components/domain/misc'
import { ConformitaSheet } from '@/components/domain/docs'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { apptLabWarning } from '@/domain/sync'
import { ORDER_FLOW, ORDER_STATES, type OrderStatus } from '@/domain/machines'
import type { Appointment, LabOrder, Patient } from '@/domain/types'
import { APPT_KIND_LABEL, ORDER_TYPE_LABEL, STAFF } from '@/mocks/base'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { staffName, useCan } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { PazMissing, usePaz } from '../_paziente/shared'

const FLOW_MAP: Partial<Record<OrderStatus, OrderStatus>> = { design_approvazione: 'cad', sospeso: 'in_verifica', in_prova: 'in_consegna', rientrato: 'rifinitura', bozza: 'inviato' }
const steps = ORDER_FLOW.map((k) => ({ key: k, label: ORDER_STATES[k].label }))

export function PazLavoriLab() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const orders = useStore((s) => s.orders); const appts = useStore((s) => s.appointments); const canPresc = useCan('lab.prescrivi'); const canAgenda = useCan('agenda.edit')
  const mine = useMemo(() => orders.filter((o) => o.pazienteId === p.id).sort((a, b) => b.creato.localeCompare(a.creato)), [orders, p.id])
  const [rp, setRp] = useState<{ ap: Appointment; o: LabOrder; date: string; time: string; confirm: boolean } | null>(null)
  const [doc, setDoc] = useState<LabOrder | null>(null)
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><div className="text-sm text-sub">{mine.length} lavori di laboratorio collegati al fascicolo</div>
        {canPresc && <Link to={`/clinica/prescrizione-lab?paziente=${p.id}`}><Button variant="accent" icon={<Plus className="h-4 w-4" />}>Nuova prescrizione</Button></Link>}</div>
      {mine.length === 0 && <Card><EmptyState icon={<FlaskConical className="h-9 w-9" />} title="Nessun lavoro di laboratorio" text="Le prescrizioni al laboratorio di questo paziente compariranno qui con stato, date e messaggi." action={canPresc ? <Link to={`/clinica/prescrizione-lab?paziente=${p.id}`}><Button variant="accent">Prescrivi un lavoro</Button></Link> : undefined} /></Card>}
      {mine.map((o) => {
        const ap = o.apptId ? appts.find((a) => a.id === o.apptId) : appts.find((a) => a.labOrderId === o.id)
        const w = ap ? apptLabWarning(ap, o) : undefined
        return (
          <Card key={o.id} title={<span className="inline-flex flex-wrap items-center gap-2"><Link to={`/laboratorio/lavori/${o.id}`} className="text-accent hover:underline">{o.codice}</Link>{ORDER_TYPE_LABEL[o.tipo]} · elementi {o.elementi.join(', ') || '—'}<OrderStatusPill s={o.stato} /><LateBadge o={o} /><OriginBadge clienteId={o.clienteId} /></span>}
            actions={<Button size="sm" icon={<FileCheck2 className="h-3.5 w-3.5" />} onClick={() => setDoc(o)}>Dichiarazione di conformità</Button>}>
            <div className="space-y-4">
              {o.stato !== 'annullato' && <StatusStepper steps={steps} current={FLOW_MAP[o.stato] ?? o.stato} />}
              <div className="grid gap-2 text-sm sm:grid-cols-3"><div><span className="text-xs text-sub">Prescritto il</span><div className="font-medium">{fmtDate(o.creato)}</div></div><div><span className="text-xs text-sub">Pronto stimato</span><div className="font-medium">{fmtDate(o.stimata)}</div></div><div><span className="text-xs text-sub">Promesso per</span><div className="font-medium">{fmtDate(o.promessa)}</div></div></div>
              {ap ? (
                <div className={cn('flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-sm', w?.level === 'red' ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950' : w?.level === 'amber' ? 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950' : 'border-line bg-muted/40')}>
                  <div><div className="flex items-center gap-1.5 font-medium"><CalendarClock className="h-4 w-4" />{APPT_KIND_LABEL[ap.tipo]} · {fmtDateTime(ap.inizio)} · {staffName(ap.medicoId)}</div>
                    {w && w.level !== 'ok' && <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium"><AlertTriangle className="h-3.5 w-3.5" />{w.msg}</div>}{w?.level === 'ok' && <div className="text-xs text-sub">{w.msg}</div>}</div>
                  {w && w.level !== 'ok' && ['prova', 'consegna', 'cementazione'].includes(ap.tipo) && canAgenda && <Button size="sm" variant="accent" onClick={() => { const d = w.suggested ? parseISO(w.suggested) : parseISO(ap.inizio); setRp({ ap, o, date: format(d, 'yyyy-MM-dd'), time: format(parseISO(ap.inizio), 'HH:mm'), confirm: false }) }}>Riprogramma</Button>}
                </div>
              ) : <p className="text-xs text-sub">Nessun appuntamento collegato (prova o consegna) a questo lavoro.</p>}
              <Messages order={o} />
            </div>
          </Card>
        )
      })}
      {rp && !rp.confirm && (
        <Modal open onClose={() => setRp(null)} title="Riprogramma l’appuntamento" footer={<><Button onClick={() => setRp(null)}>Annulla</Button><Button variant="accent" disabled={!rp.date || !rp.time} onClick={() => setRp({ ...rp, confirm: true })}>Continua</Button></>}>
          <p className="mb-3 text-sm text-sub">Il lavoro {rp.o.codice} sarà pronto il <b>{fmtDate(rp.o.stimata)}</b>. Scegli una nuova data per {APPT_KIND_LABEL[rp.ap.tipo].toLowerCase()}.</p>
          <div className="grid grid-cols-2 gap-3"><Field label="Nuova data"><DatePicker value={rp.date} onChange={(e) => setRp({ ...rp, date: e.target.value })} /></Field><Field label="Ora"><TimePicker value={rp.time} onChange={(e) => setRp({ ...rp, time: e.target.value })} /></Field></div>
        </Modal>
      )}
      {rp?.confirm && (
        <ConfirmDialog open onClose={() => setRp(null)} title="Confermi lo spostamento?" confirmLabel="Sposta appuntamento"
          text={<>L’appuntamento passa al <b>{fmtDate(rp.date)} alle {rp.time}</b>. La scadenza del lavoro {rp.o.codice} verrà aggiornata e il laboratorio riceverà una notifica.</>}
          onConfirm={() => { useStore.getState().moveAppt(rp.ap.id, { inizio: new Date(`${rp.date}T${rp.time}`).toISOString() }); toast('Appuntamento spostato: scadenza lavoro aggiornata e laboratorio avvisato', 'blue') }} />
      )}
      {doc && (
        <Modal wide open onClose={() => setDoc(null)} title="Dichiarazione di conformità e scheda materiali">
          <PrintSheet onClose={() => setDoc(null)} title={`Conformità ${doc.codice} — anteprima A4`}><ConformitaSheet order={doc} /></PrintSheet>
        </Modal>
      )}
    </div>
  )
}

function Messages({ order }: { order: LabOrder }) {
  const all = useStore((s) => s.messages); const userId = useStore((s) => s.userId); const send = useStore((s) => s.sendMessage)
  const msgs = useMemo(() => all.filter((m) => m.contesto === 'ordine' && m.refId === order.id).sort((a, b) => a.data.localeCompare(b.data)), [all, order.id])
  const [t, setT] = useState('')
  const me = STAFF.find((s) => s.id === userId)
  return (
    <div className="rounded-md border border-line">
      <div className="border-b border-line bg-muted/40 px-3 py-1.5 text-xs font-semibold">Messaggi con il laboratorio ({msgs.length})</div>
      <div className="max-h-48 space-y-2 overflow-auto p-3">
        {msgs.length === 0 && <p className="text-xs text-sub">Nessun messaggio. Scrivi al laboratorio per chiarimenti sul lavoro.</p>}
        {msgs.map((m) => <div key={m.id} className={cn('max-w-[85%] rounded-lg px-2.5 py-1.5 text-sm', m.ruolo === 'clinica' ? 'ml-auto bg-accent-soft' : 'bg-muted')}><div className="text-[11px] font-medium text-sub">{m.autore} · {fmtDateTime(m.data)}</div>{m.testo}</div>)}
      </div>
      <form className="flex gap-2 border-t border-line p-2" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; send({ contesto: 'ordine', refId: order.id, autore: me?.nome ?? 'Clinica', ruolo: 'clinica', testo: t.trim() }); setT(''); toast('Messaggio inviato al laboratorio', 'blue') }}>
        <Input aria-label="Scrivi un messaggio al laboratorio" placeholder="Scrivi al laboratorio…" value={t} onChange={(e) => setT(e.target.value)} />
        <Button type="submit" variant="accent" icon={<Send className="h-4 w-4" />} disabled={!t.trim()}>Invia</Button>
      </form>
    </div>
  )
}
