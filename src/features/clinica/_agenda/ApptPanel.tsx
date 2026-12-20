import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CalendarClock, FlaskConical, Play, UserRound } from 'lucide-react'
import { Button, Drawer, KV, StatusPill } from '@/components/ui/base'
import { ClinicalAlerts, OrderStatusPill } from '@/components/domain/badges'
import { APPT_STATES, APPT_TRANSITIONS, type ApptStatus } from '@/domain/machines'
import { can, ROLE_AREAS } from '@/domain/roles'
import { apptLabWarning, isLabAppt } from '@/domain/sync'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { APPT_KIND_LABEL } from '@/mocks/base'
import { age, fmtDate, fmtLong, fmtTime } from '@/lib/dates'
import { pName, staffName } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { ReminderLabel, STATE_ICON } from './util'

export interface PanelActions {
  onMove: (id: string, suggested?: string) => void
  onCheckIn: (id: string) => void
  onReason: (id: string, to: ApptStatus) => void
}

/** Pannello laterale con il dettaglio dell'appuntamento e le transizioni consentite al ruolo */
export function ApptPanel({ apptId, onClose, actions }: { apptId: string | null; onClose: () => void; actions: PanelActions }) {
  const appt = useStore((s) => s.appointments.find((a) => a.id === apptId))
  const patient = useStore((s) => s.patients.find((p) => p.id === appt?.pazienteId))
  const order = useStore((s) => s.orders.find((o) => o.id === appt?.labOrderId))
  const role = useStore((s) => s.role)
  const nav = useNavigate(); const openDrawer = useUI((s) => s.openDrawer)
  if (!appt) return null
  const edit = can(role, 'agenda.edit')
  const Icon = STATE_ICON[appt.stato]
  const trans = edit ? APPT_TRANSITIONS[appt.stato].filter((t) => t.roles.includes(role)) : []
  const warn = isLabAppt(appt) ? apptLabWarning(appt, order) : null
  const canSeduta = can(role, 'seduta') && ['in_poltrona', 'arrivato', 'sala_attesa'].includes(appt.stato)
  const canMove = edit && !['completato', 'in_poltrona'].includes(appt.stato)
  const labAccess = ROLE_AREAS[role].includes('laboratorio')
  const run = (to: ApptStatus, needsReason?: boolean) => {
    if (to === 'arrivato') { actions.onCheckIn(appt.id); return }
    if (needsReason) { actions.onReason(appt.id, to); return }
    useStore.getState().setApptStatus(appt.id, to)
    toast(`${pName(patient)}: ${APPT_STATES[to].label}`, 'green')
  }
  return (
    <Drawer open={!!apptId} onClose={onClose} width={460}
      title={<span className="flex items-center gap-2"><Icon className="h-5 w-5 text-sub" aria-hidden />{APPT_KIND_LABEL[appt.tipo]}</span>}
      footer={<>
        {canSeduta && <Button variant="accent" icon={<Play className="h-4 w-4" />} onClick={() => nav(`/clinica/seduta/${appt.id}`)}>Avvia seduta</Button>}
        <Button icon={<UserRound className="h-4 w-4" />} onClick={() => nav(`/clinica/pazienti/${appt.pazienteId}`)}>Apri scheda paziente</Button>
      </>}>
      <div className="space-y-4">
        <div>
          <button className="text-left text-lg font-semibold hover:text-accent hover:underline" onClick={() => openDrawer({ kind: 'paziente', id: appt.pazienteId })}>{pName(patient)}</button>
          <div className="text-sm text-sub">{patient ? `${age(patient.nascita)} anni · ${patient.telefono || 'telefono assente'}` : ''}</div>
          {patient && patient.alerts.length > 0 && <div className="mt-2"><ClinicalAlerts alerts={patient.alerts} /></div>}
        </div>
        <div className="flex items-center gap-2"><StatusPill label={APPT_STATES[appt.stato].label} tone={APPT_STATES[appt.stato].tone} />{appt.motivo && <span className="text-xs text-sub">Motivo: {appt.motivo}</span>}</div>
        <dl className="divide-y divide-line rounded-lg border border-line px-3">
          <KV k="Quando" v={`${fmtLong(appt.inizio)} · ${fmtTime(appt.inizio)}`} />
          <KV k="Durata" v={`${appt.durata} min`} />
          <KV k="Medico / operatore" v={staffName(appt.medicoId)} />
          <KV k="Poltrona" v={appt.poltrona} />
          <KV k="Promemoria" v={ReminderLabel(appt.reminder)} />
          {appt.note && <KV k="Note" v={<span className="font-normal">{appt.note}</span>} />}
        </dl>

        {warn && (
          <div className={cn('rounded-lg border p-3 text-sm', warn.level === 'red' ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40' : warn.level === 'amber' ? 'border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40' : 'border-line bg-muted/50')}>
            <div className="mb-1 flex items-center gap-2 font-semibold"><FlaskConical className="h-4 w-4" aria-hidden />Lavoro di laboratorio{order && <span className="font-normal text-sub">· {order.codice}</span>}{warn.level !== 'ok' && <AlertTriangle className={cn('h-4 w-4', warn.level === 'red' ? 'text-red-600' : 'text-amber-600')} aria-label="Avviso" />}</div>
            {order && <div className="mb-1.5 flex flex-wrap items-center gap-2"><OrderStatusPill s={order.stato} /><span className="text-xs text-sub">pronto stimato {fmtDate(order.stimata)}</span></div>}
            <p className={cn(warn.level === 'red' && 'font-medium text-red-800 dark:text-red-200', warn.level === 'amber' && 'text-amber-900 dark:text-amber-200')}>{warn.msg}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {warn.suggested && edit && <Button size="sm" variant="accent" icon={<CalendarClock className="h-3.5 w-3.5" />} onClick={() => actions.onMove(appt.id, warn.suggested)}>Riprogramma a {fmtDate(warn.suggested)}</Button>}
              {order && (labAccess ? <Link to={`/laboratorio/lavori/${order.id}`}><Button size="sm" icon={<ArrowRight className="h-3.5 w-3.5" />}>Apri lavoro</Button></Link> : <Button size="sm" icon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => openDrawer({ kind: 'ordine', id: order.id })}>Apri lavoro</Button>)}
              {!order && can(role, 'lab.prescrivi') && <Link to={`/clinica/prescrizione-lab?paziente=${appt.pazienteId}&appt=${appt.id}`}><Button size="sm" variant="accent">Crea prescrizione</Button></Link>}
            </div>
          </div>
        )}

        {trans.length > 0 && (
          <div>
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-sub">Azioni</div>
            <div className="flex flex-wrap gap-2">
              {trans.map((t) => <Button key={t.to} variant={['annullato', 'non_presentato'].includes(t.to) ? 'danger' : t.to === 'arrivato' ? 'accent' : 'secondary'} onClick={() => run(t.to, t.needsReason)}>{t.label}</Button>)}
              {canMove && <Button icon={<CalendarClock className="h-4 w-4" />} onClick={() => actions.onMove(appt.id)}>Sposta</Button>}
            </div>
          </div>
        )}
        {trans.length === 0 && canMove && <Button icon={<CalendarClock className="h-4 w-4" />} onClick={() => actions.onMove(appt.id)}>Sposta</Button>}
        {!edit && <p className="rounded-md bg-muted px-3 py-2 text-xs text-sub">Agenda in sola lettura per il tuo ruolo.</p>}
      </div>
    </Drawer>
  )
}
