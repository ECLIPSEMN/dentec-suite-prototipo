import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, Pause, Play, Send } from 'lucide-react'
import { useStore } from '@/store'
import { Avatar, Badge, Button, Card, EmptyState, Select } from '@/components/ui/base'
import { PageHeader } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { StlThumb } from '@/components/domain/StlThumb'
import { ORDER_TYPE_LABEL, TECHS } from '@/mocks/base'
import { fmtDate } from '@/lib/dates'
import { staffColor } from '@/lib/helpers'
import { advancePhase, currentPhase, Elapsed, fmtMin, useTimers } from './_lavoro/phases'
import { byPriority, dueTone, IN_LAB, UrgBadge, usePatientLabel, useVisibleOrders } from './_lavoro/shared'

export function CodaTecnico() {
  const orders = useVisibleOrders(); const role = useStore((s) => s.role); const userId = useStore((s) => s.userId)
  const timers = useTimers((s) => s.running); const start = useTimers((s) => s.start); const stop = useTimers((s) => s.stop)
  const nav = useNavigate(); const label = usePatientLabel()
  const isTech = role === 'tecnico'
  const [pick, setPick] = useState(TECHS.some((t) => t.id === userId) ? userId : TECHS[0].id)
  const sel = isTech ? userId : pick
  const queue = useMemo(() => orders.filter((o) => IN_LAB.includes(o.stato) && (o.tecnicoId === sel || (currentPhase(o) !== null && o.fasi[currentPhase(o)!]?.tecnicoId === sel))).sort(byPriority), [orders, sel])
  const tech = TECHS.find((t) => t.id === sel)
  const done = orders.filter((o) => o.tecnicoId === sel && ['pronto', 'in_consegna', 'in_prova', 'consegnato'].includes(o.stato)).length
  const minutes = queue.reduce((a, o) => a + o.fasi.reduce((b, f) => b + f.minuti, 0), 0)

  return (
    <div>
      <PageHeader title={isTech ? 'La mia coda' : `Coda di ${tech?.nome ?? ''}`} sub="Lavori in ordine di priorità: prima gli urgenti, poi per scadenza"
        actions={!isTech && <Select aria-label="Scegli il tecnico" className="w-64" value={pick} onChange={(e) => setPick(e.target.value)}>{TECHS.map((t) => <option key={t.id} value={t.id}>{t.nome} — {t.sub}</option>)}</Select>} />
      {tech && <div className="mb-4 flex flex-wrap items-center gap-3 text-sm"><Avatar name={tech.nome} color={staffColor(tech.id)} size={36} /><div><div className="font-semibold">{tech.nome}</div><div className="text-xs text-sub">{tech.sub}</div></div>
        <Badge tone={queue.length > (tech.capacita ?? 99) ? 'red' : 'blue'}>In coda {queue.length} / capacità {tech.capacita}</Badge><Badge tone="green">Completati e usciti: {done}</Badge><Badge>Tempo registrato: {fmtMin(minutes)}</Badge></div>}
      {queue.length === 0 ? <Card><EmptyState title="Coda vuota" text="Nessun lavoro assegnato in questo momento. Nuovi lavori arrivano dopo l’accettazione in posta in arrivo." /></Card> : (
        <ul className="space-y-3">
          {queue.map((o, i) => {
            const k = currentPhase(o); const run = timers[o.id]
            return (
              <li key={o.id}><Card className={o.urgenza === 'urgente' ? 'border-red-300 dark:border-red-800' : undefined}>
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold">{i + 1}</span>
                  <StlThumb sample={o.files.find((f) => f.sample)?.sample} size={72} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2"><button className="font-semibold text-accent hover:underline" onClick={() => nav(`/laboratorio/lavori/${o.id}`)}>{o.codice}</button><OrderStatusPill s={o.stato} /><OriginBadge clienteId={o.clienteId} /><UrgBadge o={o} /><LateBadge o={o} /></div>
                    <div className="text-sm">{ORDER_TYPE_LABEL[o.tipo]} · elementi {o.elementi.slice(0, 6).join(', ')} · {o.materiale} {o.colore}</div>
                    <div className="text-xs text-sub">Paziente {label(o)} · fase corrente: <b>{k !== null ? o.fasi[k]?.fase : '—'}</b> · scadenza <span className={dueTone(o)}>{fmtDate(o.promessa)}</span></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button icon={<ExternalLink className="h-4 w-4" />} onClick={() => nav(`/laboratorio/lavori/${o.id}?tab=fasi`)}>Apri lavoro</Button>
                    {k !== null && (run ? <Button variant="danger" icon={<Pause className="h-4 w-4" />} onClick={() => stop(o.id)}>Ferma <Elapsed since={run.since} /></Button> : <Button icon={<Play className="h-4 w-4" />} onClick={() => start(o.id, k)}>Avvia timer</Button>)}
                    {k !== null && <Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={() => advancePhase(o, k, role)}>Avanza fase</Button>}
                  </div>
                </div>
              </Card></li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
