import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, FlaskConical, Plus } from 'lucide-react'
import { Badge, Button, Card, EmptyState } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { useCan, pName, staffName } from '@/lib/helpers'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { ORDER_STATES } from '@/domain/machines'
import { apptLabWarning, isLate } from '@/domain/sync'
import { ORDER_TYPE_LABEL, APPT_KIND_LABEL } from '@/mocks/base'
import type { LabOrder } from '@/domain/types'

export function LavoriLabClinica() {
  const { orders, patients, appointments } = useStore()
  const { openDrawer } = useUI(); const nav = useNavigate()
  const canPresc = useCan('lab.prescrivi')
  const rows = useMemo(() => orders.filter((o) => o.clienteId === 'dentec').sort((a, b) => b.creato.localeCompare(a.creato)), [orders])
  const patOf = (o: LabOrder) => patients.find((p) => p.id === o.pazienteId)
  const apptOf = (o: LabOrder) => appointments.find((a) => a.id === o.apptId || a.labOrderId === o.id)
  const filters: FilterDef<LabOrder>[] = [
    { key: 'stato', label: 'Stato', options: Object.entries(ORDER_STATES).map(([v, d]) => ({ value: v, label: d.label })), test: (o, v) => o.stato === v },
    { key: 'medico', label: 'Medico', options: [...new Set(rows.map((o) => o.medicoNome))].map((m) => ({ value: m, label: m })), test: (o, v) => o.medicoNome === v },
    { key: 'ritardo', label: 'Ritardo', options: [{ value: 'si', label: 'Solo in ritardo' }, { value: 'no', label: 'Nei tempi' }], test: (o, v) => (v === 'si') === isLate(o) },
    { key: 'appt', label: 'Appuntamento', options: [{ value: 'si', label: 'Con appuntamento' }, { value: 'no', label: 'Senza appuntamento' }, { value: 'avviso', label: 'Con avviso' }], test: (o, v) => { const a = apptOf(o); return v === 'si' ? !!a : v === 'no' ? !a : !!a && apptLabWarning(a, o).level !== 'ok' } },
  ]
  const cols: Col<LabOrder>[] = [
    { key: 'codice', header: 'Codice', render: (o) => <span className="font-semibold">{o.codice}</span>, sort: (o) => o.codice, width: '90px' },
    { key: 'paz', header: 'Paziente', render: (o) => pName(patOf(o)), sort: (o) => patOf(o)?.cognome ?? '' },
    { key: 'lavoro', header: 'Lavoro', render: (o) => <span>{ORDER_TYPE_LABEL[o.tipo]}<span className="text-sub"> · {o.elementi.length ? o.elementi.join(', ') : 'arcata'}</span></span> },
    { key: 'medico', header: 'Medico', render: (o) => staffName(o.medicoId), defaultHidden: false },
    { key: 'origine', header: 'Origine', render: (o) => <OriginBadge clienteId={o.clienteId} />, defaultHidden: true },
    { key: 'stato', header: 'Stato', render: (o) => <span className="inline-flex items-center gap-1.5"><OrderStatusPill s={o.stato} /><LateBadge o={o} /></span>, sort: (o) => o.stato },
    { key: 'stimata', header: 'Pronto stimato', render: (o) => fmtDate(o.stimata), sort: (o) => o.stimata },
    { key: 'promessa', header: 'Promesso', render: (o) => fmtDate(o.promessa), sort: (o) => o.promessa },
    { key: 'appt', header: 'Appuntamento', render: (o) => {
      const a = apptOf(o); if (!a) return <span className="text-sub">—</span>
      const w = apptLabWarning(a, o)
      return <span className="inline-flex items-center gap-1.5 text-xs"><CalendarClock className="h-3.5 w-3.5 text-sub" aria-hidden />{APPT_KIND_LABEL[a.tipo]} {fmtDateTime(a.inizio).slice(0, 5)}{w.level !== 'ok' && <Badge tone={w.level === 'red' ? 'red' : 'amber'}>{w.level === 'red' ? 'Non pronto' : 'Margine stretto'}</Badge>}</span>
    } },
  ]
  return (
    <div>
      <PageHeader title="Lavori di laboratorio" sub="Tutti gli ordini della clinica al laboratorio Dentec, con stato e appuntamento collegato."
        actions={canPresc ? <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => nav('/clinica/prescrizione-lab')}>Nuova prescrizione</Button> : undefined} />
      <DataTable id="clinica-lavori-lab" rows={rows} cols={cols} filters={filters} searchText={(o) => `${o.codice} ${pName(patOf(o))} ${ORDER_TYPE_LABEL[o.tipo]} ${o.medicoNome}`}
        views={[{ name: 'In ritardo', filters: { ritardo: 'si' } }, { name: 'Con avviso appuntamento', filters: { appt: 'avviso' } }, { name: 'In prova', filters: { stato: 'in_prova' } }]}
        onRowClick={(o) => openDrawer({ kind: 'ordine', id: o.id })} pageSize={12}
        empty={<EmptyState icon={<FlaskConical className="h-8 w-8" />} title="Nessun lavoro trovato" text="Cambia i filtri oppure crea una nuova prescrizione digitale." action={canPresc ? <Button variant="accent" onClick={() => nav('/clinica/prescrizione-lab')}>Nuova prescrizione</Button> : undefined} />} />
      <Card className="mt-4"><p className="text-xs text-sub">Clicca una riga per l’anteprima dell’ordine; da lì puoi aprire la scheda completa del laboratorio con file, fasi e cronologia.</p></Card>
    </div>
  )
}
