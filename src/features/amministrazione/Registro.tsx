import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, ScrollText } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Drawer, EmptyState, KV, Tabs, Timeline } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { ROLE_LABEL } from '@/domain/roles'
import type { ActivityLog } from '@/domain/types'
import { ago, fmtDateTime } from '@/lib/dates'
import { parseISO } from 'date-fns'

export function Registro() {
  const activity = useStore((s) => s.activity); const nav = useNavigate()
  const [tab, setTab] = useState('tab'); const [sel, setSel] = useState<ActivityLog | null>(null)
  const users = useMemo(() => [...new Set(activity.map((a) => a.utente))].sort(), [activity])
  const ruoli = useMemo(() => [...new Set(activity.map((a) => a.ruolo))], [activity])
  const cols: Col<ActivityLog>[] = [
    { key: 'd', header: 'Data e ora', sort: (a) => a.data, render: (a) => fmtDateTime(a.data) },
    { key: 'u', header: 'Utente', sort: (a) => a.utente, render: (a) => <span className="font-medium">{a.utente}</span> },
    { key: 'r', header: 'Ruolo', render: (a) => <Badge>{ROLE_LABEL[a.ruolo]}</Badge> },
    { key: 'a', header: 'Azione', render: (a) => a.azione },
    { key: 'e', header: 'Entità', sort: (a) => a.entita, render: (a) => a.link ? <button className="inline-flex items-center gap-1 text-accent hover:underline" onClick={(e) => { e.stopPropagation(); nav(a.link!) }}>{a.entita}<ExternalLink className="h-3 w-3" /></button> : a.entita },
  ]
  return (
    <div>
      <PageHeader title="Registro attività" sub="Tutte le azioni svolte nel gestionale, con utente, ruolo ed entità" crumbs={[{ label: 'Impostazioni', to: '/impostazioni' }, { label: 'Registro attività' }]} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'tab', label: 'Tabella', count: activity.length }, { key: 'time', label: 'Cronologia compatta' }]} />
      {tab === 'tab' ? (
        <DataTable id="registro" rows={activity} cols={cols} searchText={(a) => `${a.utente} ${a.azione} ${a.entita}`} pageSize={15} onRowClick={setSel}
          empty={<EmptyState icon={<ScrollText className="h-8 w-8" />} title="Nessuna attività registrata" text="Le azioni compariranno qui man mano che usi il gestionale." />}
          filters={[
            { key: 'u', label: 'Utente', options: users.map((u) => ({ value: u, label: u })), test: (a, v) => a.utente === v },
            { key: 'r', label: 'Ruolo', options: ruoli.map((r) => ({ value: r, label: ROLE_LABEL[r] })), test: (a, v) => a.ruolo === v },
            { key: 'p', label: 'Periodo', options: [{ value: '1', label: 'Oggi' }, { value: '7', label: 'Ultimi 7 giorni' }, { value: '30', label: 'Ultimi 30 giorni' }], test: (a, v) => Date.now() - parseISO(a.data).getTime() <= Number(v) * 86400000 },
          ]} />
      ) : (
        <div className="max-w-2xl rounded-lg border border-line bg-surface p-5 shadow-card"><Timeline items={activity.slice(0, 40).map((a) => ({ id: a.id, when: `${ago(a.data)} · ${fmtDateTime(a.data)}`, who: `${a.utente} (${ROLE_LABEL[a.ruolo]})`, text: <>{a.azione} — <b>{a.entita}</b></> }))} /></div>
      )}
      <Drawer open={!!sel} onClose={() => setSel(null)} title="Dettaglio attività" footer={sel?.link ? <Button variant="accent" icon={<ExternalLink className="h-4 w-4" />} onClick={() => { const l = sel.link!; setSel(null); nav(l) }}>Apri entità</Button> : undefined}>
        {sel && <dl className="divide-y divide-line"><KV k="Quando" v={fmtDateTime(sel.data)} /><KV k="Utente" v={sel.utente} /><KV k="Ruolo" v={ROLE_LABEL[sel.ruolo]} /><KV k="Azione" v={sel.azione} /><KV k="Entità" v={sel.entita} /></dl>}
      </Drawer>
    </div>
  )
}
