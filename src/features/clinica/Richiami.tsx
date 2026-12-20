import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { addMonths, differenceInCalendarDays, parseISO } from 'date-fns'
import { CalendarPlus, Megaphone, Phone, Send } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, StatusPill, Switch, Tabs, Textarea } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { PageHeader } from '@/components/domain/misc'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, pName } from '@/lib/helpers'
import { fmtDate } from '@/lib/dates'
import { uid } from '@/lib/utils'
import type { Recall } from '@/domain/types'
import type { Tone } from '@/domain/status'
import { useLocal } from './_shared/useLocal'

const ESITI: { v: NonNullable<Recall['esito']>; l: string; t: Tone }[] = [
  { v: 'prenotato', l: 'Prenotato', t: 'green' }, { v: 'non_risponde', l: 'Non risponde', t: 'amber' },
  { v: 'richiamare', l: 'Da richiamare', t: 'blue' }, { v: 'rifiuta', l: 'Rifiuta', t: 'red' },
]
const TIPI: Recall['tipo'][] = ['Igiene', 'Controllo impianti', 'Ricontrollo devitalizzazione', 'Follow-up']
interface Rule { id: string; label: string; on: boolean; mesi: number; tipo: Recall['tipo'] }
interface Campaign { id: string; data: string; nome: string; segmento: string; canale: string; testo: string; destinatari: number }
const DEFAULT_RULES: Rule[] = [
  { id: 'r1', label: 'Igiene professionale', on: true, mesi: 6, tipo: 'Igiene' },
  { id: 'r2', label: 'Controllo impianti', on: true, mesi: 12, tipo: 'Controllo impianti' },
  { id: 'r3', label: 'Ricontrollo dopo devitalizzazione', on: true, mesi: 3, tipo: 'Ricontrollo devitalizzazione' },
]
const SEGMENTI = [
  { v: 'igiene', l: 'Pazienti con igiene scaduta' }, { v: 'impianti', l: 'Pazienti con impianti da controllare' },
  { v: 'preventivi', l: 'Preventivi presentati non accettati' }, { v: 'tutti', l: 'Tutti i pazienti con consenso marketing' },
]

export function RichiamiPage() {
  const allowed = useCan('richiami')
  const s = useStore(); const { openDrawer } = useUI(); const nav = useNavigate()
  const [tab, setTab] = useState('lista')
  const [rules, setRules] = useLocal<Rule[]>('richiami-regole', DEFAULT_RULES)
  const [camps, setCamps] = useLocal<Campaign[]>('richiami-campagne', [])
  const [esitoFor, setEsitoFor] = useState<Recall | null>(null)
  const [campOpen, setCampOpen] = useState(false)
  const now = new Date()
  const pat = (id: string) => s.patients.find((p) => p.id === id)

  const candidates = useMemo(() => rules.filter((r) => r.on).map((r) => {
    const apptKinds = r.tipo === 'Igiene' ? ['igiene'] : r.tipo === 'Controllo impianti' ? ['implantologia', 'controllo'] : r.tipo === 'Ricontrollo devitalizzazione' ? ['endodonzia'] : ['controllo']
    const list = s.patients.filter((p) => {
      const last = s.appointments.filter((a) => a.pazienteId === p.id && a.stato === 'completato' && apptKinds.includes(a.tipo)).sort((a, b) => b.inizio.localeCompare(a.inizio))[0]
      if (!last || addMonths(parseISO(last.inizio), r.mesi) > now) return false
      if (s.recalls.some((c) => c.pazienteId === p.id && c.tipo === r.tipo && c.esito !== 'prenotato' && c.esito !== 'rifiuta')) return false
      return !s.appointments.some((a) => a.pazienteId === p.id && parseISO(a.inizio) > now && !['annullato', 'non_presentato'].includes(a.stato))
    })
    return { rule: r, list }
  }), [rules, s.patients, s.appointments, s.recalls])

  if (!allowed) return <><PageHeader title="Richiami e follow-up" /><Card><EmptyState title="Area non disponibile" text="I richiami sono gestiti da segreteria, igienista e direzione." /></Card></>

  const open = s.recalls.filter((r) => r.esito !== 'prenotato')
  const cols: Col<Recall>[] = [
    { key: 'paz', header: 'Paziente', render: (r) => <span><b>{pName(pat(r.pazienteId))}</b><span className="block text-xs text-sub">{pat(r.pazienteId)?.telefono}</span></span>, sort: (r) => pat(r.pazienteId)?.cognome ?? '' },
    { key: 'tipo', header: 'Motivo', render: (r) => r.tipo },
    { key: 'scad', header: 'Scadenza', render: (r) => { const d = differenceInCalendarDays(now, parseISO(r.scadenza)); return <span>{fmtDate(r.scadenza)} {d > 0 && !r.esito?.startsWith('pren') && <Badge tone="red">scaduto da {d} gg</Badge>}</span> }, sort: (r) => r.scadenza },
    { key: 'esito', header: 'Esito', render: (r) => { const e = ESITI.find((x) => x.v === r.esito); return e ? <StatusPill label={e.l} tone={e.t} /> : <StatusPill label="Da chiamare" tone="neutral" /> } },
    { key: 'nota', header: 'Nota', render: (r) => <span className="text-sub">{r.nota ?? '—'}</span>, defaultHidden: false },
    { key: 'az', header: '', render: (r) => <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}><Button size="sm" icon={<Phone className="h-3.5 w-3.5" />} onClick={() => setEsitoFor(r)}>Esito</Button><Button size="sm" variant="accent" icon={<CalendarPlus className="h-3.5 w-3.5" />} onClick={() => nav(`/clinica/agenda?nuovo=1&paziente=${r.pazienteId}`)}>Prenota</Button></span> },
  ]
  const filters: FilterDef<Recall>[] = [
    { key: 'tipo', label: 'Tipo', options: TIPI.map((t) => ({ value: t, label: t })), test: (r, v) => r.tipo === v },
    { key: 'scaduti', label: 'Scadenza', options: [{ value: 'si', label: 'Solo scaduti' }, { value: 'no', label: 'Non ancora scaduti' }], test: (r, v) => (parseISO(r.scadenza) < now) === (v === 'si') },
    { key: 'esito', label: 'Esito', options: [{ value: 'nessuno', label: 'Da chiamare' }, ...ESITI.map((e) => ({ value: e.v, label: e.l }))], test: (r, v) => (v === 'nessuno' ? !r.esito : r.esito === v) },
  ]
  const generate = () => {
    const created: Recall[] = candidates.flatMap(({ rule, list }) => list.map((p): Recall => ({ id: uid('rc'), pazienteId: p.id, tipo: rule.tipo, scadenza: new Date().toISOString() })))
    if (!created.length) { toast('Nessun nuovo richiamo da generare con le regole attuali.', 'blue'); return }
    useStore.setState((x) => ({ recalls: [...created, ...x.recalls] })); s.log('Richiami generati dalle regole', `${created.length} richiami`, '/clinica/richiami')
    toast(`${created.length} nuovi richiami aggiunti alla lista`)
  }

  return (
    <div>
      <PageHeader title="Richiami e follow-up" sub="Chi va richiamato, con quale esito, e campagne di messaggi (simulate)."
        actions={<Button variant="accent" icon={<Megaphone className="h-4 w-4" />} onClick={() => setCampOpen(true)}>Nuova campagna</Button>} />
      <Tabs value={tab} onChange={setTab} className="mb-4" tabs={[{ key: 'lista', label: 'Da chiamare', count: open.length }, { key: 'regole', label: 'Regole automatiche' }, { key: 'campagne', label: 'Campagne', count: camps.length }]} />

      {tab === 'lista' && <DataTable id="richiami" rows={s.recalls} cols={cols} filters={filters} searchText={(r) => `${pName(pat(r.pazienteId))} ${r.tipo} ${r.nota ?? ''}`} views={[{ name: 'Da chiamare', filters: { esito: 'nessuno' } }, { name: 'Scaduti', filters: { scaduti: 'si' } }, { name: 'Da richiamare', filters: { esito: 'richiamare' } }]}
        onRowClick={(r) => openDrawer({ kind: 'paziente', id: r.pazienteId })} empty={<EmptyState icon={<Phone className="h-8 w-8" />} title="Nessun richiamo" text="Quando una regola scatta, il paziente compare qui." />} />}

      {tab === 'regole' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <Card title="Regole automatiche di richiamo">
            <div className="divide-y divide-line">{rules.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-4 py-3">
                <Switch checked={r.on} onChange={(v) => { setRules(rules.map((x) => (x.id === r.id ? { ...x, on: v } : x))); toast(`Regola “${r.label}” ${v ? 'attivata' : 'disattivata'}`, 'blue') }} label={r.label} />
                <label className="ml-auto flex items-center gap-2 text-sm text-sub">dopo <Input aria-label={`Mesi per ${r.label}`} className="w-20" type="number" min={1} max={36} value={r.mesi} onChange={(e) => setRules(rules.map((x) => (x.id === r.id ? { ...x, mesi: Math.max(1, Number(e.target.value)) } : x)))} /> mesi</label>
                <Badge tone={r.on ? 'blue' : 'neutral'}>{candidates.find((c) => c.rule.id === r.id)?.list.length ?? 0} pazienti ora</Badge>
              </div>))}</div>
            <div className="mt-3 flex gap-2"><Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={generate}>Genera richiami ora</Button><Button onClick={() => { toast('Regole salvate'); }}>Salva regole</Button></div>
          </Card>
          <Card title="Come funziona"><p className="text-sm text-sub">Ogni giorno il sistema cerca i pazienti la cui ultima prestazione (igiene, controllo impianti, devitalizzazione) è più vecchia del periodo impostato e che non hanno già un appuntamento futuro. Il richiamo entra nella lista “Da chiamare”.</p></Card>
        </div>
      )}

      {tab === 'campagne' && (
        camps.length === 0 ? <Card><EmptyState icon={<Megaphone className="h-8 w-8" />} title="Nessuna campagna inviata" text="Crea una campagna SMS, WhatsApp o email: è una simulazione, nessun messaggio parte davvero." action={<Button variant="accent" onClick={() => setCampOpen(true)}>Nuova campagna</Button>} /></Card> : (
          <div className="space-y-3">{camps.map((c) => <Card key={c.id} title={<span>{c.nome} <Badge tone="blue">Simulazione</Badge></span>} actions={<span className="text-xs text-sub">{fmtDate(c.data)}</span>}>
            <div className="text-sm"><b>{c.destinatari}</b> destinatari · {c.canale} · {SEGMENTI.find((x) => x.v === c.segmento)?.l}</div><p className="mt-1 rounded-md bg-muted/50 p-2 text-sm text-sub">{c.testo}</p></Card>)}</div>)
      )}

      <EsitoModal recall={esitoFor} onClose={() => setEsitoFor(null)} name={esitoFor ? pName(pat(esitoFor.pazienteId)) : ''} />
      <CampaignModal open={campOpen} onClose={() => setCampOpen(false)} onSend={(c) => { setCamps([c, ...camps]); setTab('campagne') }} />
    </div>
  )
}

function EsitoModal({ recall, onClose, name }: { recall: Recall | null; onClose: () => void; name: string }) {
  const patch = useStore((x) => x.patchRecall)
  const [e, setE] = useState<NonNullable<Recall['esito']>>('prenotato'); const [nota, setNota] = useState('')
  const [lastId, setLastId] = useState('')
  if (recall && recall.id !== lastId) { setLastId(recall.id); setE(recall.esito ?? 'prenotato'); setNota(recall.nota ?? '') }
  return (
    <Modal open={!!recall} onClose={onClose} title={`Esito della chiamata · ${name}`} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" onClick={() => { patch(recall!.id, { esito: e, nota: nota || undefined }); toast(`Esito registrato: ${ESITI.find((x) => x.v === e)!.l}`); onClose() }}>Salva esito</Button></>}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">{ESITI.map((x) => <button key={x.v} type="button" aria-pressed={e === x.v} onClick={() => setE(x.v)} className={`h-11 rounded-md border text-sm font-medium ${e === x.v ? 'border-accent bg-accent-soft' : 'border-line hover:bg-muted'}`}>{x.l}</button>)}</div>
        <Field label="Nota"><Textarea value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="Es. richiamare giovedì pomeriggio" /></Field>
      </div>
    </Modal>
  )
}

function CampaignModal({ open, onClose, onSend }: { open: boolean; onClose: () => void; onSend: (c: Campaign) => void }) {
  const s = useStore(); const [f, setF] = useState({ nome: '', segmento: 'igiene', canale: 'SMS', testo: 'Gentile paziente, è il momento del suo controllo. Prenoti dal nostro studio: Dentec Ginosa.' })
  const [err, setErr] = useState('')
  const count = (seg: string) => {
    const ok = s.patients.filter((p) => p.consensoMarketing)
    if (seg === 'tutti') return ok.length
    if (seg === 'igiene') return ok.filter((p) => s.recalls.some((r) => r.pazienteId === p.id && r.tipo === 'Igiene' && !['prenotato', 'rifiuta'].includes(r.esito ?? ''))).length
    if (seg === 'impianti') return ok.filter((p) => p.profilo === 'implantare').length
    return ok.filter((p) => s.quotes.some((q) => q.pazienteId === p.id && q.stato === 'presentato')).length
  }
  const n = count(f.segmento)
  return (
    <Modal open={open} onClose={onClose} title="Nuova campagna di messaggi" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={() => {
      if (!f.nome.trim() || !f.testo.trim()) return setErr('Compila nome e testo del messaggio.')
      if (!n) return setErr('Nessun destinatario con consenso marketing in questo segmento.')
      onSend({ id: uid('cp'), data: new Date().toISOString(), nome: f.nome, segmento: f.segmento, canale: f.canale, testo: f.testo, destinatari: n }); s.log('Campagna messaggi (simulata)', f.nome, '/clinica/richiami'); toast(`Campagna “${f.nome}” inviata a ${n} pazienti (simulazione)`); setErr(''); onClose()
    }}>Invia (simulato)</Button></>}>
      <div className="space-y-3">
        <Field label="Nome campagna"><Input value={f.nome} invalid={!!err && !f.nome.trim()} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Es. Promemoria igiene primavera" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Segmento" hint={`${n} destinatari con consenso marketing`}><Select value={f.segmento} onChange={(e) => setF({ ...f, segmento: e.target.value })}>{SEGMENTI.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</Select></Field>
          <Field label="Canale"><Select value={f.canale} onChange={(e) => setF({ ...f, canale: e.target.value })}>{['SMS', 'WhatsApp', 'Email'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        </div>
        <Field label="Testo del messaggio"><Textarea value={f.testo} onChange={(e) => setF({ ...f, testo: e.target.value })} /></Field>
        <p className="text-xs text-sub">Integrazione futura: l’invio reale passerà dal gateway SMS/WhatsApp/email dello studio. Vengono inclusi solo i pazienti con consenso marketing.</p>
        {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      </div>
    </Modal>
  )
}
