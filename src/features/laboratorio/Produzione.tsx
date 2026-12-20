import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarDays, Gauge, Users } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Button, Select } from '@/components/ui/base'
import { Kanban, PageHeader, type KanbanCol } from '@/components/domain/misc'
import { allowedOrderTransitions, KANBAN_COLUMNS, ORDER_STATES, ORDER_TRANSITIONS } from '@/domain/machines'
import { CLIENTS, TECHS } from '@/mocks/base'
import type { LabOrder } from '@/domain/types'
import { byPriority, JobCard, usePatientLabel, useVisibleOrders } from './_lavoro/shared'

export function Produzione() {
  const orders = useVisibleOrders(); const role = useStore((s) => s.role); const setOrderStatus = useStore((s) => s.setOrderStatus)
  const nav = useNavigate(); const label = usePatientLabel()
  const [studio, setStudio] = useState(''); const [tech, setTech] = useState('')
  const filtered = useMemo(() => orders.filter((o) => (!studio || (studio === 'interni' ? o.clienteId === 'dentec' : o.clienteId === studio)) && (!tech || o.tecnicoId === tech)), [orders, studio, tech])
  const cols: KanbanCol<LabOrder>[] = KANBAN_COLUMNS.map((c) => ({ key: c.key, label: c.label, wip: c.wip, items: filtered.filter((o) => c.states.includes(o.stato)).sort(byPriority) }))
  const over = cols.filter((c) => c.wip !== undefined && c.items.length > c.wip)

  const onMove = (id: string, _from: string, to: string) => {
    const o = orders.find((x) => x.id === id); const col = KANBAN_COLUMNS.find((c) => c.key === to); if (!o || !col) return
    if (col.states.includes(o.stato)) return
    const exists = ORDER_TRANSITIONS[o.stato].find((t) => t.to === col.enter)
    if (!exists) {
      const next = ORDER_TRANSITIONS[o.stato].map((t) => ORDER_STATES[t.to].label).join(', ')
      return toast(`Spostamento non consentito: da «${ORDER_STATES[o.stato].label}» a «${col.label}» il flusso non è previsto.${next ? ` Passaggi possibili: ${next}.` : ''}`, 'red')
    }
    if (!allowedOrderTransitions(o.stato, role).some((t) => t.to === col.enter)) return toast(`Il tuo ruolo non può eseguire «${exists.label}». Servono i ruoli: ${exists.roles.join(', ')}.`, 'red')
    const wipTarget = cols.find((c) => c.key === to)
    setOrderStatus(o.id, col.enter, { nota: 'Spostato dal Kanban' })
    if (wipTarget?.wip !== undefined && wipTarget.items.length + 1 > wipTarget.wip) toast(`${o.codice} spostato, ma la colonna «${col.label}» supera il limite WIP (${wipTarget.wip})`, 'amber')
    else toast(`${o.codice} → ${ORDER_STATES[col.enter].label}`)
  }

  return (
    <div>
      <PageHeader title="Produzione" sub="Kanban per fase: trascina una card per far avanzare il lavoro (solo passaggi consentiti dal flusso)"
        actions={<><Button size="sm" icon={<Users className="h-4 w-4" />} onClick={() => nav('/laboratorio/produzione/tecnici')}>Coda tecnici</Button><Button size="sm" icon={<CalendarDays className="h-4 w-4" />} onClick={() => nav('/laboratorio/produzione/calendario')}>Calendario</Button><Button size="sm" icon={<Gauge className="h-4 w-4" />} onClick={() => nav('/laboratorio/produzione/macchinari')}>Macchinari</Button></>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Select aria-label="Filtra per studio" className="w-auto" value={studio} onChange={(e) => setStudio(e.target.value)}><option value="">Provenienza: tutte</option><option value="interni">Dentec (interni)</option>{CLIENTS.filter((c) => !c.interno).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Select>
        <Select aria-label="Filtra per tecnico" className="w-auto" value={tech} onChange={(e) => setTech(e.target.value)}><option value="">Tecnico: tutti</option>{TECHS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</Select>
        {over.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800 ring-1 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-800"><AlertTriangle className="h-3.5 w-3.5" />Limite WIP superato: {over.map((c) => c.label).join(', ')}</span>}
        <span className="ml-auto text-xs text-sub">Contatore colonna = lavori / limite WIP</span>
      </div>
      <Kanban columns={cols} onMove={onMove} render={(o) => <JobCard o={o} label={label(o)} />} />
    </div>
  )
}
