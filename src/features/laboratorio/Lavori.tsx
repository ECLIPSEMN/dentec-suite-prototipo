import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { addDays, endOfDay, parseISO, startOfDay } from 'date-fns'
import { useStore } from '@/store'
import { useUI, toast } from '@/store/ui'
import { Badge, Button } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef, type ViewDef } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { StlThumb } from '@/components/domain/StlThumb'
import { ORDER_STATES, type OrderStatus } from '@/domain/machines'
import { isLate, isOverdue } from '@/domain/sync'
import type { LabOrder } from '@/domain/types'
import { CLIENTS, ORDER_TYPE_LABEL, TECHS } from '@/mocks/base'
import { fmtDate, sameDay } from '@/lib/dates'
import { staffName, useCan } from '@/lib/helpers'
import { byPriority, dueTone, isActive, TechAvatar, UrgBadge, usePatientLabel, useVisibleOrders } from './_lavoro/shared'

const FILTRI: Record<string, string> = { ritardo: 'In ritardo', miei: 'I miei lavori', spedire: 'Da spedire oggi', prova: 'In prova', oggi: 'Consegne di oggi', esterni: 'Studi esterni' }
const toSpedire = (o: LabOrder) => ['pronto', 'in_consegna'].includes(o.stato) && parseISO(o.promessa) <= endOfDay(new Date())

export function LavoriList() {
  const all = useVisibleOrders(); const role = useStore((s) => s.role); const userId = useStore((s) => s.userId)
  const patchOrder = useStore((s) => s.patchOrder); const openDrawer = useUI((s) => s.openDrawer)
  const canPlan = useCan('lab.pianifica'); const label = usePatientLabel()
  const [sp, setSp] = useSearchParams(); const filtro = sp.get('filtro') ?? ''

  const rows = useMemo(() => {
    let r = role === 'tecnico' ? all.filter((o) => isActive(o) || o.stato === 'in_prova') : all
    if (filtro === 'ritardo') r = r.filter((o) => isActive(o) && (isLate(o) || isOverdue(o)))
    else if (filtro === 'miei') r = r.filter((o) => o.tecnicoId === userId && isActive(o))
    else if (filtro === 'spedire') r = r.filter(toSpedire)
    else if (filtro === 'prova') r = r.filter((o) => o.stato === 'in_prova')
    else if (filtro === 'oggi') r = r.filter((o) => isActive(o) && sameDay(o.promessa, new Date()))
    else if (filtro === 'esterni') r = r.filter((o) => o.clienteId !== 'dentec' && isActive(o))
    else if (filtro.startsWith('cliente:')) r = r.filter((o) => o.clienteId === filtro.slice(8))
    return [...r].sort(byPriority)
  }, [all, role, filtro, userId])

  const clientOpts = CLIENTS.filter((c) => role !== 'odontoiatra' || c.interno).map((c) => ({ value: c.id, label: c.interno ? 'Dentec (interno)' : c.nome }))
  const filters: FilterDef<LabOrder>[] = [
    { key: 'orig', label: 'Provenienza', options: [{ value: 'interni', label: 'Dentec (interni)' }, { value: 'esterni', label: 'Tutti gli esterni' }, ...clientOpts.filter((c) => c.value !== 'dentec')], test: (o, v) => (v === 'interni' ? o.clienteId === 'dentec' : v === 'esterni' ? o.clienteId !== 'dentec' : o.clienteId === v) },
    { key: 'tipo', label: 'Tipo', options: Object.entries(ORDER_TYPE_LABEL).map(([value, label]) => ({ value, label })), test: (o, v) => o.tipo === v },
    { key: 'fase', label: 'Fase', options: (Object.keys(ORDER_STATES) as OrderStatus[]).filter((s) => s !== 'bozza').map((s) => ({ value: s, label: ORDER_STATES[s].label })), test: (o, v) => o.stato === v },
    { key: 'tecnico', label: 'Tecnico', options: TECHS.map((t) => ({ value: t.id, label: t.nome })), test: (o, v) => o.tecnicoId === v },
    { key: 'scad', label: 'Scadenza', options: [{ value: 'oggi', label: 'Oggi' }, { value: 'domani', label: 'Domani' }, { value: 'sett', label: 'Questa settimana' }, { value: 'scaduti', label: 'Scaduti' }, { value: 'spedire', label: 'Da spedire oggi' }], test: (o, v) => {
      const p = parseISO(o.promessa); const now = new Date()
      if (v === 'oggi') return sameDay(p, now); if (v === 'domani') return sameDay(p, addDays(now, 1))
      if (v === 'sett') return p >= startOfDay(now) && p <= endOfDay(addDays(now, 7)); if (v === 'scaduti') return p < startOfDay(now) && isActive(o)
      return toSpedire(o)
    } },
    { key: 'urg', label: 'Urgenza', options: [{ value: 'urgente', label: 'Urgente' }, { value: 'normale', label: 'Normale' }], test: (o, v) => o.urgenza === v },
    { key: 'ritardo', label: 'Ritardo', options: [{ value: 'si', label: 'Solo in ritardo' }], test: (o) => isActive(o) && (isLate(o) || isOverdue(o)) },
  ]
  const views: ViewDef[] = [
    { name: 'I miei lavori', filters: { tecnico: userId } },
    { name: 'In ritardo', filters: { ritardo: 'si' } },
    { name: 'Da spedire oggi', filters: { scad: 'spedire' } },
    { name: 'In prova', filters: { fase: 'in_prova' } },
  ]
  const cols: Col<LabOrder>[] = [
    { key: 'thumb', header: '', width: '64px', render: (o) => <StlThumb sample={o.files.find((f) => f.sample)?.sample} size={48} /> },
    { key: 'codice', header: 'Codice', sort: (o) => o.codice, render: (o) => <span className="font-semibold">{o.codice}</span> },
    { key: 'orig', header: 'Provenienza', sort: (o) => o.clienteId, render: (o) => <OriginBadge clienteId={o.clienteId} /> },
    { key: 'tipo', header: 'Lavoro', sort: (o) => o.tipo, render: (o) => <span>{ORDER_TYPE_LABEL[o.tipo]} <span className="text-xs text-sub">· {o.elementi.slice(0, 4).join(',')}{o.elementi.length > 4 && '…'}</span></span> },
    { key: 'paz', header: 'Paziente', defaultHidden: false, render: (o) => <span className="text-xs">{label(o)}</span> },
    { key: 'medico', header: 'Medico', defaultHidden: true, render: (o) => <span className="text-xs">{o.medicoNome}</span> },
    { key: 'stato', header: 'Fase', sort: (o) => ORDER_STATES[o.stato].label, render: (o) => <OrderStatusPill s={o.stato} /> },
    { key: 'tec', header: 'Tecnico', sort: (o) => staffName(o.tecnicoId), render: (o) => <TechAvatar id={o.tecnicoId} /> },
    { key: 'scad', header: 'Scadenza promessa', sort: (o) => o.promessa, render: (o) => <span className={`inline-flex items-center gap-1.5 tabular-nums ${dueTone(o)}`}>{fmtDate(o.promessa)}<LateBadge o={o} /></span> },
    { key: 'urg', header: 'Urgenza', sort: (o) => urgSort(o), render: (o) => <UrgBadge o={o} /> },
  ]
  const bulk = canPlan ? TECHS.map((t) => ({ label: `Assegna a ${t.nome.split(' ')[0]}`, run: (sel: LabOrder[]) => { sel.forEach((o) => patchOrder(o.id, { tecnicoId: t.id })); toast(`${sel.length} lavori assegnati a ${t.nome}`) } })) : undefined

  return (
    <div>
      <PageHeader title="Lavori" sub={role === 'odontoiatra' ? 'I lavori della clinica Dentec' : 'Tutti i lavori del laboratorio, interni ed esterni'} />
      {filtro && (
        <div className="mb-3 flex items-center gap-2 text-sm"><Badge tone="blue">Filtro attivo: {FILTRI[filtro] ?? (filtro.startsWith('cliente:') ? `Studio ${CLIENTS.find((c) => c.id === filtro.slice(8))?.nome ?? ''}` : filtro)}</Badge>
          <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={() => setSp({}, { replace: true })}>Rimuovi</Button></div>
      )}
      <DataTable id="lab-lavori" rows={rows} cols={cols} filters={filters} views={views} bulkActions={bulk} pageSize={10}
        searchText={(o) => `${o.codice} ${o.pazienteCodice} ${o.medicoNome} ${ORDER_TYPE_LABEL[o.tipo]} ${CLIENTS.find((c) => c.id === o.clienteId)?.nome ?? ''} ${o.elementi.join(' ')}`}
        onRowClick={(o) => openDrawer({ kind: 'ordine', id: o.id })} />
    </div>
  )
}
const urgSort = (o: LabOrder) => (o.urgenza === 'urgente' ? 0 : 1)
