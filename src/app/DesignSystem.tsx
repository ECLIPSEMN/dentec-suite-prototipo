import { useState, type ReactNode } from 'react'
import { Bell, Plus, Trash2, Users } from 'lucide-react'
import { PageHeader, SignaturePad, FileDropzone, Kanban, PrintSheet, QrLabel, Qr } from '@/components/domain/misc'
import { Odontogram, OdontoLegend, ToothPicker } from '@/components/domain/Odontogram'
import { StlViewer, sampleUrl } from '@/components/domain/StlViewer'
import { StlThumb } from '@/components/domain/StlThumb'
import { ClinicalAlerts, OriginBadge, OrderStatusPill } from '@/components/domain/badges'
import { DdtSheet } from '@/components/domain/docs'
import { DataTable } from '@/components/ui/DataTable'
import { Avatar, Badge, Button, Card, Checkbox, Combobox, ConfirmDialog, DatePicker, Drawer, EmptyState, Field, FutureButton, IconButton, Input, Modal, Radio, Select, Skeleton, StatCard, StatusPill, StatusStepper, Switch, Tabs, Textarea, TimePicker, Timeline, Tooltip } from '@/components/ui/base'
import { TONE, type Tone } from '@/domain/status'
import { ORDER_FLOW, ORDER_STATES, APPT_STATES, PLAN_STATES } from '@/domain/machines'
import { toast } from '@/store/ui'
import { useStore } from '@/store'
import { eur, fmtDate } from '@/lib/dates'
import { pName } from '@/lib/helpers'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import type { ToothMark } from '@/domain/types'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="mb-8 scroll-mt-4"><h2 className="mb-3 border-b border-line pb-1 text-base font-semibold">{title}</h2><div className="space-y-4">{children}</div></section>
}
const SECTIONS = [['colori', 'Colori e stati'], ['form', 'Form'], ['nav', 'Navigazione e contenitori'], ['dati', 'Dati'], ['dominio', 'Dominio'], ['stampa', 'Stampa']] as const

export function DesignSystem() {
  const s = useStore()
  const [tab, setTab] = useState('uno'); const [modal, setModal] = useState(false); const [drawer, setDrawer] = useState(false); const [confirm, setConfirm] = useState(false)
  const [sw, setSw] = useState(true); const [cb, setCb] = useState('p1'); const [sel, setSel] = useState<number[]>([36]); const [surf, setSurf] = useState<Record<number, ('M' | 'O' | 'D' | 'V' | 'L')[]>>({})
  const [print, setPrint] = useState(false); const [teeth, setTeeth] = useState<number[]>([13, 12, 11]); const [pil, setPil] = useState<number[]>([13, 11])
  const p = s.patients[1]
  const marks: ToothMark[] = p.denti
  const order = s.orders.find((o) => o.files.some((f) => f.sample)) ?? s.orders[0]
  const [cols, setCols] = useState([{ key: 'a', label: 'Da fare', items: [{ id: 'k1', t: 'Preparare kit' }, { id: 'k2', t: 'Chiamare paziente' }] }, { key: 'b', label: 'In corso', wip: 2, items: [{ id: 'k3', t: 'Scansione arcata' }] }, { key: 'c', label: 'Fatto', items: [] as { id: string; t: string }[] }])
  return (
    <div>
      <PageHeader title="Design system" sub="Componenti, stati e pattern riusati in tutta l’applicazione" crumbs={[{ label: 'Dentec Suite' }, { label: 'Design system' }]} />
      <nav className="mb-6 flex flex-wrap gap-2">{SECTIONS.map(([id, l]) => <a key={id} href={`#/design-system`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }} className="rounded-full bg-muted px-3 py-1 text-xs font-medium hover:bg-accent-soft">{l}</a>)}</nav>

      <Section id="colori" title="Colori, aree e palette degli stati">
        <div className="grid gap-3 sm:grid-cols-3">
          {[['Clinica', 'teal', '#0d9488'], ['Laboratorio', 'indaco', '#4f46e5'], ['Amministrazione', 'ardesia', '#475569']].map(([n, c, hex]) => <div key={n} className="flex items-center gap-3 rounded-lg border border-line p-3"><span className="h-10 w-10 rounded-lg" style={{ background: hex }} /><div><div className="text-sm font-semibold">{n}</div><div className="text-xs text-sub">accento {c} · sidebar, header, indicatore d’area</div></div></div>)}
        </div>
        <div className="flex flex-wrap gap-2">{(Object.keys(TONE) as Tone[]).map((t) => <StatusPill key={t} tone={t} label={TONE[t].label} />)}</div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card title="Stati ordine di laboratorio">{(Object.keys(ORDER_STATES) as (keyof typeof ORDER_STATES)[]).map((k) => <div key={k} className="mb-1.5"><StatusPill label={ORDER_STATES[k].label} tone={ORDER_STATES[k].tone} /></div>)}</Card>
          <Card title="Stati appuntamento">{(Object.keys(APPT_STATES) as (keyof typeof APPT_STATES)[]).map((k) => <div key={k} className="mb-1.5"><StatusPill label={APPT_STATES[k].label} tone={APPT_STATES[k].tone} /></div>)}</Card>
          <Card title="Stati piano di cura / preventivo">{(Object.keys(PLAN_STATES) as (keyof typeof PLAN_STATES)[]).map((k) => <div key={k} className="mb-1.5"><StatusPill label={PLAN_STATES[k].label} tone={PLAN_STATES[k].tone} /></div>)}</Card>
        </div>
        <div className="flex flex-wrap items-center gap-3"><span className="text-sm text-sub">Provenienza:</span><OriginBadge clienteId="dentec" /><OriginBadge clienteId="c1" /><OriginBadge clienteId="c3" /><span className="ml-4 text-sm text-sub">Alert clinici:</span><ClinicalAlerts alerts={[{ kind: 'allergia', nota: 'Penicillina' }, { kind: 'anticoagulanti', nota: 'Warfarin' }]} /></div>
      </Section>

      <Section id="form" title="Form">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">Primario</Button><Button variant="accent">Accento area</Button><Button>Secondario</Button><Button variant="ghost">Ghost</Button><Button variant="danger" icon={<Trash2 className="h-4 w-4" />}>Elimina</Button><Button size="sm">Piccolo</Button><Button size="lg">Grande (tablet)</Button><Button disabled>Disabilitato</Button>
          <IconButton label="Notifiche"><Bell className="h-4 w-4" /></IconButton><FutureButton tip="aprirà il file nel software CAD della postazione">Apri in CAD</FutureButton>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Input" hint="Testo di aiuto"><Input placeholder="Cognome" /></Field>
          <Field label="Input con errore" error="Campo obbligatorio"><Input invalid defaultValue="" /></Field>
          <Field label="Select"><Select><option>Dott. Ferrante</option><option>Dott.ssa Lombardi</option></Select></Field>
          <Field label="Combobox con ricerca"><Combobox value={cb} onChange={setCb} options={s.patients.slice(0, 30).map((x) => ({ value: x.id, label: pName(x), sub: x.citta }))} placeholder="Cerca paziente…" /></Field>
          <Field label="DatePicker"><DatePicker /></Field><Field label="TimePicker"><TimePicker defaultValue="09:30" /></Field>
          <Field label="Textarea" className="md:col-span-2"><Textarea placeholder="Note per il tecnico…" /></Field>
          <div className="space-y-2"><Checkbox label="Checkbox" defaultChecked /><div className="flex gap-3"><Radio name="r" label="Radio A" defaultChecked /><Radio name="r" label="Radio B" /></div><Switch checked={sw} onChange={setSw} label="Switch" /></div>
        </div>
      </Section>

      <Section id="nav" title="Navigazione e contenitori">
        <Tabs value={tab} onChange={setTab} tabs={[{ key: 'uno', label: 'Panoramica' }, { key: 'due', label: 'Anamnesi', count: 3 }, { key: 'tre', label: 'Pagamenti' }]} />
        <div className="grid gap-4 md:grid-cols-3">
          <Card title="Card" actions={<Button size="sm">Azione</Button>}>Contenuto della card con bordo sottile e ombra minima.</Card>
          <Card title="Overlay"><div className="flex flex-wrap gap-2"><Button onClick={() => setModal(true)}>Modal</Button><Button onClick={() => setDrawer(true)}>Drawer laterale</Button><Button onClick={() => setConfirm(true)}>ConfirmDialog</Button><Button onClick={() => toast('Operazione completata')}>Toast</Button><Button onClick={() => toast('Qualcosa non va', 'red')}>Toast errore</Button></div></Card>
          <Card title="Tooltip"><Tooltip text="Spiega cosa fa il pulsante"><Button>Passa il mouse</Button></Tooltip></Card>
        </div>
        <Modal open={modal} onClose={() => setModal(false)} title="Esempio di modale" footer={<><Button onClick={() => setModal(false)}>Annulla</Button><Button variant="accent" onClick={() => { setModal(false); toast('Salvato') }}>Salva</Button></>}>Contenuto del modale. Si chiude con Esc.</Modal>
        <Drawer open={drawer} onClose={() => setDrawer(false)} title="Anteprima laterale" footer={<Button variant="accent">Apri scheda</Button>}>Pannello di anteprima: si apre dal clic su una riga delle liste.</Drawer>
        <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => toast('Confermato')} title="Spostare l’appuntamento?" text="Il laboratorio sarà notificato e la scadenza del lavoro verrà aggiornata." />
      </Section>

      <Section id="dati" title="Dati">
        <div className="flex flex-wrap items-center gap-3"><Badge>Neutro</Badge><Badge tone="blue">In corso</Badge><Badge tone="amber">Attenzione</Badge><Badge tone="red">Ritardo</Badge><Badge tone="green">Completato</Badge><Badge tone="violet">In prova</Badge><Avatar name="Elena Lombardi" color="#2563eb" /><Avatar name="Marco Ferrante" color="#0d9488" size={40} /></div>
        <div className="grid gap-3 sm:grid-cols-4"><StatCard label="Produzione oggi" value={eur(2480)} sub="+12% sulla media" icon={<Users className="h-4 w-4" />} /><StatCard label="Lavori in ritardo" value="3" tone="red" sub="2 interni, 1 esterno" /><StatCard label="Accettazione preventivi" value="64%" tone="green" /><StatCard label="Da confermare" value="7" tone="amber" /></div>
        <Card title="StatusStepper (flusso ordine)"><StatusStepper steps={ORDER_FLOW.map((k) => ({ key: k, label: ORDER_STATES[k].label }))} current="produzione" /></Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Timeline delle attività"><Timeline items={[{ id: '1', when: 'Oggi 09:12', who: 'A. Pugliese', text: 'Ordine accettato', tone: 'green' }, { id: '2', when: 'Ieri 17:30', who: 'L. Mancini', text: 'Progetto CAD caricato', tone: 'blue' }, { id: '3', when: 'Ieri 11:00', text: 'Richiesti chiarimenti', tone: 'amber' }]} /></Card>
          <Card title="Skeleton ed EmptyState"><Skeleton className="mb-2 h-4 w-2/3" /><Skeleton className="mb-4 h-4 w-1/2" /><EmptyState title="Nessun elemento" text="Quando ci saranno elementi compariranno qui." action={<Button size="sm" icon={<Plus className="h-4 w-4" />}>Nuovo</Button>} /></Card>
        </div>
        <DataTable id="ds-demo" rows={s.orders.slice(0, 25)} searchText={(o) => o.codice + o.medicoNome} pageSize={6} bulkActions={[{ label: 'Segna come letti', run: (r) => toast(`${r.length} elementi aggiornati`) }]}
          filters={[{ key: 'st', label: 'Stato', options: [{ value: 'cad', label: 'CAD' }, { value: 'produzione', label: 'Produzione' }, { value: 'pronto', label: 'Pronto' }], test: (o, v) => o.stato === v }]} views={[{ name: 'In produzione', filters: { st: 'produzione' } }]}
          onRowClick={(o) => toast(`Aperto ${o.codice}`, 'blue')} cols={[
            { key: 'th', header: '', width: '60px', render: (o) => <StlThumb sample={o.files.find((f) => f.sample)?.sample} size={44} /> },
            { key: 'c', header: 'Codice', sort: (o) => o.codice, render: (o) => <b>{o.codice}</b> }, { key: 'o', header: 'Provenienza', render: (o) => <OriginBadge clienteId={o.clienteId} /> },
            { key: 't', header: 'Tipo', sort: (o) => o.tipo, render: (o) => ORDER_TYPE_LABEL[o.tipo] }, { key: 's', header: 'Stato', render: (o) => <OrderStatusPill s={o.stato} /> }, { key: 'p', header: 'Promessa', sort: (o) => o.promessa, render: (o) => fmtDate(o.promessa) },
          ]} />
        <Card title="Kanban (drag & drop con limiti WIP)">
          <Kanban columns={cols} render={(i) => <div className="rounded-md border border-line bg-surface p-2.5 text-sm shadow-card">{(i as { t: string }).t}</div>}
            onMove={(id, from, to) => setCols((c) => { const item = c.find((x) => x.key === from)!.items.find((x) => x.id === id)!; return c.map((x) => x.key === from ? { ...x, items: x.items.filter((y) => y.id !== id) } : x.key === to ? { ...x, items: [...x.items, item] } : x) })} />
        </Card>
      </Section>

      <Section id="dominio" title="Componenti di dominio">
        <Card title="Odontogramma FDI (permanenti e decidui, superfici M/O/D/V/L)">
          <Odontogram marks={marks} selected={sel} onSelect={setSel} surfSel={surf} onSurface={(f, x) => setSurf((m) => ({ ...m, [f]: (m[f] ?? []).includes(x) ? (m[f] ?? []).filter((y) => y !== x) : [...(m[f] ?? []), x] }))} />
          <div className="mt-3"><OdontoLegend /></div>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Selettore elementi (ponte: pilastri / intermedi)"><ToothPicker value={teeth} onChange={setTeeth} pilastri={pil} onPilastri={setPil} bridge /></Card>
          <Card title="Canvas per la firma"><SignaturePad /></Card>
          <Card title="FileDropzone con anteprima"><FileDropzone accept="image/*,.stl" hint="Immagini, STL, PDF" /></Card>
          <Card title="Etichetta con QR code"><div className="flex items-center gap-4"><QrLabel code={order.codice} line1="Corona · 36" line2="Studio Lorusso" line3="Paz. ROM · A3" /><Qr value="demo" size={70} /></div></Card>
        </div>
        <Card title="Viewer STL (three.js) — trascina qui un file .stl reale per vederlo in locale">
          <div className="mb-2 flex gap-2"><StlThumb sample="arcata-sup" size={72} /><StlThumb sample="edentula-sup" size={72} /><StlThumb sample="scanbody-inf" size={72} /></div>
          <StlViewer height={380} highlight={[36, 46]} works={{ 36: { titolo: "Corona in zirconia", righe: ["Colore A2"] }, 46: { titolo: "Corona in zirconia", righe: ["Colore A2"] } }} sources={[{ id: 'a', name: 'arcata_inf.stl', url: sampleUrl('scanbody-inf') }, { id: 'b', name: 'arcata_sup.stl', url: sampleUrl('arcata-sup'), visible: false }, { id: 'c', name: 'morso.stl', url: sampleUrl('morso'), visible: false }]} />
        </Card>
      </Section>

      <Section id="stampa" title="Layout di stampa A4">
        <p className="text-sm text-sub">Preventivi, consensi, DDT, dichiarazioni di conformità, fatture ed etichette usano lo stesso foglio A4 con <code>@media print</code> dedicato.</p>
        <Button onClick={() => setPrint(true)}>Anteprima DDT di esempio</Button>
        <Modal open={print} onClose={() => setPrint(false)} title="Anteprima di stampa" wide>
          <PrintSheet onClose={() => setPrint(false)}>{s.docs.find((d) => d.tipo === 'DDT') && <DdtSheet doc={s.docs.find((d) => d.tipo === 'DDT')!} orders={s.orders.filter((o) => s.docs.find((d) => d.tipo === 'DDT')!.ordini.includes(o.id))} />}</PrintSheet>
        </Modal>
      </Section>
    </div>
  )
}
