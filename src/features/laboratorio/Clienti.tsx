import { useMemo } from 'react'
import { Building2, Plus, Receipt, ShieldAlert, Truck } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, FutureButton, StatCard } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { useUI } from '@/store/ui'
import { useCan } from '@/lib/helpers'
import { eur } from '@/lib/dates'
import type { LabClient } from '@/domain/types'
import { exposure, isLiveOrder, overdueAmount, useClients } from './_gestione/shared'

interface Row extends LabClient { ordini: number; volume: number; aperti: number; ins: number; esp: number }

export function ClientiList() {
  const clients = useClients(); const orders = useStore((s) => s.orders); const docs = useStore((s) => s.docs)
  const open = useUI((s) => s.openDrawer); const canEdit = useCan('lab.clienti')
  const rows: Row[] = useMemo(() => clients.map((c) => {
    const mine = orders.filter((o) => o.clienteId === c.id && isLiveOrder(o))
    return { ...c, ordini: mine.length, volume: mine.reduce((a, o) => a + o.prezzo, 0), aperti: mine.filter((o) => !['consegnato', 'completato'].includes(o.stato)).length, ins: overdueAmount(c, docs), esp: exposure(c.id, docs) }
  }), [clients, orders, docs])
  const esterni = rows.filter((r) => !r.interno)
  const cols: Col<Row>[] = [
    { key: 'nome', header: 'Cliente', sort: (r) => r.nome, render: (r) => <span className="inline-flex items-center gap-2 font-medium"><span className="h-2.5 w-2.5 rounded-full" style={{ background: r.colore }} />{r.nome}</span> },
    { key: 'tipo', header: 'Tipo', render: (r) => (r.interno ? <Badge tone="green">Interno</Badge> : <Badge tone="blue">Esterno</Badge>) },
    { key: 'citta', header: 'Città', sort: (r) => r.citta, render: (r) => r.citta },
    { key: 'listino', header: 'Listino', render: (r) => <>{r.listino}{r.sconto > 0 && <span className="ml-1 text-xs text-sub">−{r.sconto}%</span>}</> },
    { key: 'ordini', header: 'Ordini', align: 'right', sort: (r) => r.ordini, render: (r) => <>{r.ordini}{r.aperti > 0 && <span className="ml-1 text-xs text-sub">({r.aperti} aperti)</span>}</> },
    { key: 'volume', header: 'Volume', align: 'right', sort: (r) => r.volume, render: (r) => eur(r.volume) },
    { key: 'ins', header: 'Insoluti', align: 'right', sort: (r) => r.ins, render: (r) => (r.interno ? <span className="text-sub">—</span> : r.ins > 0 ? <span className="font-medium text-red-600">{eur(r.ins)}</span> : <span className="text-sub">{eur(0)}</span>) },
    { key: 'fido', header: 'Fido', width: '12rem', render: (r) => {
      if (r.interno || !r.fido) return <span className="text-sub">—</span>
      const p = Math.min(100, Math.round((r.esp / r.fido) * 100)); const tone = r.esp > r.fido ? 'bg-red-500' : p > 75 ? 'bg-amber-500' : 'bg-emerald-500'
      return <div title={`${eur(r.esp)} esposti su ${eur(r.fido)}`}><div className="flex justify-between text-xs"><span>{eur(r.fido)}</span><span className="text-sub">{p}%</span></div><div className="mt-0.5 h-1.5 rounded bg-muted"><div className={`h-1.5 rounded ${tone}`} style={{ width: `${p}%` }} /></div></div>
    } },
    { key: 'pag', header: 'Pagamento', defaultHidden: true, render: (r) => r.pagamento },
  ]
  const filters: FilterDef<Row>[] = [
    { key: 'tipo', label: 'Tipo', options: [{ value: 'int', label: 'Interno' }, { value: 'ext', label: 'Esterni' }], test: (r, v) => (v === 'int' ? r.interno : !r.interno) },
    { key: 'listino', label: 'Listino', options: ['Interno', 'A', 'B', 'Personalizzato'].map((x) => ({ value: x, label: x })), test: (r, v) => r.listino === v },
    { key: 'citta', label: 'Città', options: [...new Set(rows.map((r) => r.citta))].sort().map((x) => ({ value: x, label: x })), test: (r, v) => r.citta === v },
    { key: 'ins', label: 'Insoluti', options: [{ value: '1', label: 'Con insoluti' }], test: (r) => r.ins > 0 },
  ]
  return (
    <div>
      <PageHeader title="Clienti del laboratorio" sub="Clinica Dentec (cliente interno) e studi esterni del territorio" crumbs={[{ label: 'Laboratorio' }, { label: 'Clienti' }]}
        actions={canEdit ? <FutureButton tip="creazione guidata dell'anagrafica con verifica P.IVA e codice SDI" icon={<Plus className="h-4 w-4" />}>Nuovo studio</FutureButton> : undefined} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Studi esterni attivi" value={esterni.length} sub="+ cliente interno Dentec" icon={<Building2 className="h-4 w-4" />} />
        <StatCard label="Volume ordini esterni" value={eur(esterni.reduce((a, r) => a + r.volume, 0))} sub={`${esterni.reduce((a, r) => a + r.ordini, 0)} lavori`} icon={<Truck className="h-4 w-4" />} />
        <StatCard label="Crediti insoluti" value={eur(esterni.reduce((a, r) => a + r.ins, 0))} tone={esterni.some((r) => r.ins > 0) ? 'red' : undefined} sub={`${esterni.filter((r) => r.ins > 0).length} studi`} icon={<Receipt className="h-4 w-4" />} />
        <StatCard label="Fido superato" value={esterni.filter((r) => r.fido && r.esp > r.fido).length} tone={esterni.some((r) => r.fido && r.esp > r.fido) ? 'amber' : undefined} sub="studi oltre il plafond" icon={<ShieldAlert className="h-4 w-4" />} />
      </div>
      <DataTable id="lab-clienti" rows={rows} cols={cols} filters={filters} searchText={(r) => `${r.nome} ${r.citta} ${r.piva ?? ''} ${r.medici.join(' ')}`} onRowClick={(r) => open({ kind: 'studio', id: r.id })} pageSize={10} />
    </div>
  )
}
