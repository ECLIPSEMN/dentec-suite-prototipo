import { useState } from 'react'
import { CheckCircle2, Eye, FileMinus2, Receipt, Send } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, StatCard } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { useCan } from '@/lib/helpers'
import { eur, fmtDate } from '@/lib/dates'
import type { Doc } from '@/domain/types'
import { isDocOverdue } from '@/features/laboratorio/_gestione/shared'
import { AreaBadge, DOC_LABEL, DocDrawer, DocPreview, DocStatusPill, docArea, useDocActions, usePartyName } from './_shared'
import { parseISO } from 'date-fns'

export function FattureAmm() {
  const docs = useStore((s) => s.docs); const party = usePartyName(); const act = useDocActions()
  const canAct = useCan('amm.fatture') || useCan('lab.fatture')
  const [sel, setSel] = useState<string | null>(null); const [prev, setPrev] = useState<Doc | null>(null)
  const rows = [...docs].sort((a, b) => b.data.localeCompare(a.data))
  const inv = docs.filter((d) => d.tipo === 'FATTURA' || d.tipo === 'FATTURA_LAB')
  const open = inv.filter((d) => ['emessa', 'inviata_sdi', 'scaduta', 'insoluta'].includes(d.stato))
  const stsDa = docs.filter((d) => d.tipo === 'FATTURA' && d.stato !== 'bozza' && !d.tsInviato).length
  const sdiDa = docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.stato === 'emessa').length

  const cols: Col<Doc>[] = [
    { key: 'n', header: 'Numero', sort: (d) => d.numero, render: (d) => <span className="font-medium">{d.numero}</span> },
    { key: 't', header: 'Tipo', sort: (d) => d.tipo, render: (d) => DOC_LABEL[d.tipo] },
    { key: 'a', header: 'Area', render: (d) => <AreaBadge doc={d} /> },
    { key: 'p', header: 'Intestatario', sort: (d) => party(d), render: (d) => party(d) },
    { key: 'd', header: 'Data', sort: (d) => d.data, render: (d) => fmtDate(d.data) },
    { key: 'sc', header: 'Scadenza', defaultHidden: true, sort: (d) => d.scadenza ?? '', render: (d) => (d.scadenza ? fmtDate(d.scadenza) : '—') },
    { key: 'i', header: 'Importo', align: 'right', sort: (d) => d.importo, render: (d) => eur(d.importo) },
    { key: 'e', header: 'Invio', render: (d) => (d.tipo === 'FATTURA' ? (d.tsInviato ? <Badge tone="green">STS</Badge> : d.stato === 'bozza' ? '—' : <Badge tone="amber">STS da inviare</Badge>) : d.tipo === 'FATTURA_LAB' ? (d.stato === 'emessa' ? <Badge tone="amber">SDI da inviare</Badge> : d.stato === 'bozza' ? '—' : <Badge tone="green">SDI</Badge>) : <span className="text-sub">—</span>) },
    { key: 's', header: 'Stato', sort: (d) => d.stato, render: (d) => <DocStatusPill doc={d} /> },
    { key: 'x', header: '', render: (d) => (
      <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="ghost" aria-label={`Anteprima ${d.numero}`} icon={<Eye className="h-3.5 w-3.5" />} onClick={() => setPrev(d)} />
        {canAct && (d.tipo === 'FATTURA' || d.tipo === 'FATTURA_LAB') && ['emessa', 'inviata_sdi', 'scaduta', 'insoluta'].includes(d.stato) && <Button size="sm" variant="ghost" aria-label={`Segna pagata ${d.numero}`} icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => act.markPaid(d)} />}
      </span>) },
  ]
  return (
    <div>
      <PageHeader title="Fatturazione" sub="Tutti i documenti di clinica e laboratorio in un unico elenco" crumbs={[{ label: 'Amministrazione' }, { label: 'Fatture' }]} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Documenti" value={docs.length} sub={`${inv.length} fatture`} icon={<Receipt className="h-4 w-4" />} />
        <StatCard label="Da incassare" value={eur(open.reduce((a, d) => a + d.importo, 0))} sub={`${open.length} fatture aperte`} />
        <StatCard label="Da inviare a SDI" value={sdiDa} tone={sdiDa ? 'amber' : undefined} sub="fatture laboratorio" icon={<Send className="h-4 w-4" />} />
        <StatCard label="Da trasmettere a STS" value={stsDa} tone={stsDa ? 'amber' : undefined} sub="fatture sanitarie" icon={<FileMinus2 className="h-4 w-4" />} />
      </div>
      <DataTable id="amm-fatture" rows={rows} cols={cols} pageSize={12} onRowClick={(d) => setSel(d.id)} searchText={(d) => `${d.numero} ${party(d)} ${DOC_LABEL[d.tipo]}`}
        views={[{ name: 'Da incassare', filters: { stato: 'aperte' } }, { name: 'Scadute', filters: { stato: 'scadute' } }, { name: 'Laboratorio', filters: { area: 'laboratorio' } }]}
        filters={[
          { key: 'tipo', label: 'Tipo', options: (Object.keys(DOC_LABEL) as Doc['tipo'][]).map((t) => ({ value: t, label: DOC_LABEL[t] })), test: (d, v) => d.tipo === v },
          { key: 'stato', label: 'Stato', options: [{ value: 'bozza', label: 'Bozza' }, { value: 'aperte', label: 'Da incassare' }, { value: 'scadute', label: 'Scadute' }, { value: 'pagata', label: 'Pagate' }], test: (d, v) => (v === 'aperte' ? ['emessa', 'inviata_sdi'].includes(d.stato) && d.tipo !== 'DDT' : v === 'scadute' ? isDocOverdue(d) : d.stato === v) },
          { key: 'area', label: 'Area', options: [{ value: 'clinica', label: 'Clinica' }, { value: 'laboratorio', label: 'Laboratorio' }], test: (d, v) => docArea(d) === v },
          { key: 'per', label: 'Periodo', options: [{ value: '7', label: 'Ultimi 7 giorni' }, { value: '30', label: 'Ultimi 30 giorni' }, { value: '90', label: 'Ultimi 90 giorni' }], test: (d, v) => Date.now() - parseISO(d.data).getTime() <= Number(v) * 86400000 },
        ]}
        bulkActions={canAct ? [{ label: 'Segna pagate', run: (s) => s.filter((d) => (d.tipo === 'FATTURA' || d.tipo === 'FATTURA_LAB') && ['emessa', 'inviata_sdi', 'scaduta', 'insoluta'].includes(d.stato)).forEach(act.markPaid) }, { label: 'Invia a SDI', run: (s) => s.filter((d) => d.tipo === 'FATTURA_LAB' && d.stato === 'emessa').forEach(act.sendSdi) }, { label: 'Invia a STS', run: (s) => s.filter((d) => d.tipo === 'FATTURA' && !d.tsInviato && d.stato !== 'bozza').forEach(act.sendSts) }] : undefined} />
      <DocDrawer doc={docs.find((d) => d.id === sel)} onClose={() => setSel(null)} />
      {prev && <DocPreview doc={prev} onClose={() => setPrev(null)} />}
    </div>
  )
}
