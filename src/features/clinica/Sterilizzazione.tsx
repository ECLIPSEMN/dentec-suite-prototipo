import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Flame, Plus, ShieldAlert } from 'lucide-react'
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, Select, StatCard, StatusPill, Tabs } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/domain/misc'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, pName } from '@/lib/helpers'
import { fmtDate, fmtDateTime, sameDay } from '@/lib/dates'
import { STAFF } from '@/mocks/base'
import type { SterCycle } from '@/domain/types'

const KITS = ['Kit conservativa', 'Kit chirurgia', 'Kit igiene', 'Kit endodonzia', 'Kit implantologia', 'Kit protesi']
interface KitRow { id: string; ciclo: SterCycle; nome: string; pazienteId?: string }

export function Sterilizzazione() {
  const allowed = useCan('sterilizzazione')
  const s = useStore(); const { openDrawer } = useUI()
  const [tab, setTab] = useState('cicli')
  const [open, setOpen] = useState(false)
  const flagged = (c: SterCycle) => s.activity.some((a) => a.azione === 'Non conformità sterilizzazione' && a.entita === c.numero)
  const pat = (id?: string) => (id ? pName(s.patients.find((p) => p.id === id)) : '')

  if (!allowed) return <><PageHeader title="Sterilizzazione" /><Card><EmptyState title="Area non disponibile" text="Il registro della sterilizzazione è gestito da ASO e direzione." /></Card></>

  const sorted = [...s.ster].sort((a, b) => b.data.localeCompare(a.data))
  const kits: KitRow[] = sorted.flatMap((c) => c.kit.map((k, i) => ({ id: `${c.id}-${i}`, ciclo: c, nome: k.nome, pazienteId: k.pazienteId })))
  const bad = s.ster.filter((c) => c.esito === 'non_conforme')
  const today = s.ster.filter((c) => sameDay(c.data, new Date()))

  const flag = (c: SterCycle) => {
    s.log('Non conformità sterilizzazione', c.numero, '/clinica/sterilizzazione')
    s.notify({ titolo: 'Ciclo di sterilizzazione non conforme', testo: `${c.numero}: ritirare i kit collegati e ripetere il ciclo.`, link: '/clinica/sterilizzazione', destinatari: ['titolare', 'aso'], tono: 'red' })
    toast(`Non conformità segnalata per ${c.numero}: direzione e ASO avvisati`, 'red')
  }
  const cols: Col<SterCycle>[] = [
    { key: 'n', header: 'Ciclo', render: (c) => <b>{c.numero}</b>, sort: (c) => c.numero },
    { key: 'data', header: 'Data e ora', render: (c) => fmtDateTime(c.data), sort: (c) => c.data },
    { key: 'auto', header: 'Autoclave', render: (c) => c.autoclave },
    { key: 'esito', header: 'Esito', render: (c) => <StatusPill label={c.esito === 'conforme' ? 'Conforme' : 'Non conforme'} tone={c.esito === 'conforme' ? 'green' : 'red'} /> },
    { key: 'bd', header: 'Test BD', render: (c) => (c.testBD ? <Badge tone="green">Eseguito</Badge> : <span className="text-sub">—</span>) },
    { key: 'op', header: 'Operatore', render: (c) => c.operatore },
    { key: 'kit', header: 'Kit', render: (c) => <span className="text-sub">{c.kit.length} kit · {c.kit.filter((k) => k.pazienteId).length} assegnati</span> },
    { key: 'az', header: '', render: (c) => c.esito === 'non_conforme' ? (flagged(c) ? <Badge tone="red">Segnalata</Badge> : <Button size="sm" variant="danger" icon={<ShieldAlert className="h-3.5 w-3.5" />} onClick={(e) => { e.stopPropagation(); flag(c) }}>Segnala non conformità</Button>) : null },
  ]
  const filters: FilterDef<SterCycle>[] = [
    { key: 'esito', label: 'Esito', options: [{ value: 'conforme', label: 'Conforme' }, { value: 'non_conforme', label: 'Non conforme' }], test: (c, v) => c.esito === v },
    { key: 'bd', label: 'Test BD', options: [{ value: 'si', label: 'Con test BD' }, { value: 'no', label: 'Senza' }], test: (c, v) => c.testBD === (v === 'si') },
  ]
  const kitCols: Col<KitRow>[] = [
    { key: 'kit', header: 'Kit', render: (k) => <b>{k.nome}</b> },
    { key: 'ciclo', header: 'Ciclo', render: (k) => <span className={k.ciclo.esito === 'non_conforme' ? 'font-semibold text-red-600' : ''}>{k.ciclo.numero}</span> },
    { key: 'data', header: 'Data ciclo', render: (k) => fmtDate(k.ciclo.data), sort: (k) => k.ciclo.data },
    { key: 'esito', header: 'Esito ciclo', render: (k) => <StatusPill label={k.ciclo.esito === 'conforme' ? 'Conforme' : 'Non conforme'} tone={k.ciclo.esito === 'conforme' ? 'green' : 'red'} /> },
    { key: 'paz', header: 'Paziente', render: (k) => (k.pazienteId ? <button className="font-medium text-accent hover:underline" onClick={(e) => { e.stopPropagation(); openDrawer({ kind: 'paziente', id: k.pazienteId! }) }}>{pat(k.pazienteId)}</button> : <span className="text-sub">Non assegnato</span>) },
  ]
  const kitFilters: FilterDef<KitRow>[] = [{ key: 'ass', label: 'Assegnazione', options: [{ value: 'si', label: 'Assegnati a paziente' }, { value: 'no', label: 'Non assegnati' }], test: (k, v) => !!k.pazienteId === (v === 'si') }, { key: 'esito', label: 'Esito ciclo', options: [{ value: 'non_conforme', label: 'Non conforme' }], test: (k, v) => k.ciclo.esito === v }]

  return (
    <div>
      <PageHeader title="Sterilizzazione" sub="Cicli di autoclave e tracciabilità ciclo → kit → paziente." actions={<Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Nuovo ciclo</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard label="Cicli di oggi" value={today.length} icon={<Flame className="h-4 w-4" />} />
        <StatCard label="Cicli non conformi" value={bad.length} tone={bad.length ? 'red' : 'green'} icon={<AlertTriangle className="h-4 w-4" />} sub={`${bad.filter((c) => !flagged(c)).length} da segnalare`} />
        <StatCard label="Kit assegnati a pazienti" value={kits.filter((k) => k.pazienteId).length} icon={<CheckCircle2 className="h-4 w-4" />} />
      </div>
      <Tabs value={tab} onChange={setTab} className="mb-4" tabs={[{ key: 'cicli', label: 'Cicli', count: s.ster.length }, { key: 'tracc', label: 'Tracciabilità kit → paziente', count: kits.length }]} />
      {tab === 'cicli' && <DataTable id="ster-cicli" rows={sorted} cols={cols} filters={filters} searchText={(c) => `${c.numero} ${c.operatore} ${c.kit.map((k) => k.nome).join(' ')}`} views={[{ name: 'Non conformi', filters: { esito: 'non_conforme' } }]} empty={<EmptyState title="Nessun ciclo registrato" />} />}
      {tab === 'cicli' && bad.length > 0 && <p className="mt-2 text-xs text-sub">Le righe non conformi richiedono la segnalazione: la direzione sanitaria viene avvisata e i kit vanno ritirati e ri-sterilizzati.</p>}
      {tab === 'tracc' && <DataTable id="ster-kit" rows={kits} cols={kitCols} filters={kitFilters} searchText={(k) => `${k.nome} ${k.ciclo.numero} ${pat(k.pazienteId)}`} />}
      <NewCycle open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

function NewCycle({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore()
  const me = STAFF.find((x) => x.id === s.userId)?.nome ?? 'Sara Conte'
  const [f, setF] = useState({ autoclave: 'Autoclave Classe B (Mocom)', operatore: me, esito: 'conforme' as SterCycle['esito'], testBD: false, kit: ['Kit conservativa', 'Kit igiene'] })
  const num = `AC-${480 + s.ster.length}`
  return (
    <Modal open={open} onClose={onClose} title={`Nuovo ciclo ${num}`} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" onClick={() => {
      if (!f.kit.length) { toast('Seleziona almeno un kit nel ciclo.', 'amber'); return }
      s.addSter({ numero: num, data: new Date().toISOString(), autoclave: f.autoclave, esito: f.esito, operatore: f.operatore, testBD: f.testBD, kit: f.kit.map((nome) => ({ nome })) })
      s.log('Ciclo di sterilizzazione registrato', num, '/clinica/sterilizzazione')
      toast(f.esito === 'conforme' ? `Ciclo ${num} registrato` : `Ciclo ${num} registrato come NON conforme`, f.esito === 'conforme' ? 'green' : 'red'); onClose()
    }}>Registra ciclo</Button></>}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Autoclave"><Select value={f.autoclave} onChange={(e) => setF({ ...f, autoclave: e.target.value })}><option>Autoclave Classe B (Mocom)</option><option>Autoclave Classe B (Euronda)</option></Select></Field>
          <Field label="Operatore"><Input value={f.operatore} onChange={(e) => setF({ ...f, operatore: e.target.value })} /></Field>
          <Field label="Esito"><Select value={f.esito} onChange={(e) => setF({ ...f, esito: e.target.value as SterCycle['esito'] })}><option value="conforme">Conforme</option><option value="non_conforme">Non conforme</option></Select></Field>
          <div className="flex items-end pb-2"><Checkbox checked={f.testBD} onChange={(e) => setF({ ...f, testBD: e.target.checked })} label="Test di Bowie-Dick eseguito" /></div>
        </div>
        <div><span className="mb-1 block text-xs font-medium text-sub">Kit e buste nel ciclo</span><div className="grid grid-cols-2 gap-1.5">{KITS.map((k) => <Checkbox key={k} checked={f.kit.includes(k)} onChange={(e) => setF({ ...f, kit: e.target.checked ? [...f.kit, k] : f.kit.filter((x) => x !== k) })} label={k} />)}</div></div>
      </div>
    </Modal>
  )
}
