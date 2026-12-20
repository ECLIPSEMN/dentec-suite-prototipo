import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Lock, NotebookPen, PenLine, Plus, Search, Trash2 } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, Textarea } from '@/components/ui/base'
import { SignaturePad } from '@/components/domain/misc'
import type { MaterialUse, Patient, SessionNote } from '@/domain/types'
import { POLTRONE } from '@/mocks/base'
import { fmtDateTime } from '@/lib/dates'
import { staffName, useCan } from '@/lib/helpers'
import { NOW, OPERATORI, PazMissing, usePaz } from '../_paziente/shared'

interface FieldDef { key: string; label: string; options?: string[]; placeholder?: string }
const TEMPLATES: Record<string, { nome: string; campi: FieldDef[] }> = {
  libera: { nome: 'Nota libera', campi: [] },
  devitalizzazione: { nome: 'Devitalizzazione', campi: [{ key: 'dente', label: 'Dente', placeholder: 'es. 46' }, { key: 'canali', label: 'Numero canali', placeholder: '3' }, { key: 'lunghezza', label: 'Lunghezza di lavoro per canale (mm)', placeholder: 'MB 20.5 · ML 21 · D 20' }, { key: 'irrigante', label: 'Irrigante', options: ['NaOCl 5%', 'NaOCl 2,5%', 'Clorexidina 2%', 'EDTA 17%'] }, { key: 'otturazione', label: 'Materiale d’otturazione', options: ['Guttaperca + cemento (onda continua)', 'Guttaperca + cemento (condensazione laterale)', 'Single cone bioceramico'] }] },
  otturazione: { nome: 'Otturazione', campi: [{ key: 'dente', label: 'Dente', placeholder: 'es. 24' }, { key: 'superfici', label: 'Superfici', placeholder: 'es. MOD' }, { key: 'materiale', label: 'Materiale', options: ['Composito nanoibrido', 'Composito bulk-fill', 'Vetroionomero'] }, { key: 'adesivo', label: 'Adesivo', options: ['Universale (self-etch)', 'Total-etch'] }, { key: 'colore', label: 'Colore', placeholder: 'es. A2' }] },
  igiene: { nome: 'Igiene professionale', campi: [{ key: 'ablazione', label: 'Ablazione', options: ['Ultrasuoni', 'Ultrasuoni + Airflow', 'Manuale'] }, { key: 'placca', label: 'Indice di placca (%)', placeholder: '20' }, { key: 'bop', label: 'Indice di sanguinamento (%)', placeholder: '10' }, { key: 'istruzioni', label: 'Istruzioni di igiene domiciliare', placeholder: 'Spazzolino sonico, scovolini 0.8' }] },
  chirurgia: { nome: 'Chirurgia / Impianto', campi: [{ key: 'sito', label: 'Sito (dente)', placeholder: 'es. 36' }, { key: 'impianto', label: 'Impianto (sistema, Ø × lunghezza)', placeholder: 'Straumann BLT 4.1 × 10' }, { key: 'lotto', label: 'Lotto impianto', placeholder: 'es. STR-77120' }, { key: 'torque', label: 'Torque di inserimento (Ncm)', placeholder: '35' }, { key: 'sutura', label: 'Sutura', options: ['Seta 4-0', 'PTFE 5-0', 'Nessuna'] }] },
  impronta: { nome: 'Impronta / scansione', campi: [{ key: 'dente', label: 'Dente / arcata', placeholder: 'es. 16 / arcata superiore' }, { key: 'tipo', label: 'Tipo', options: ['Digitale intraorale', 'Tradizionale (polivinilsilossano)'] }, { key: 'colore', label: 'Colore rilevato', placeholder: 'es. A3' }] },
}

export function PazDiario() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const notes = useStore((s) => s.notes); const signNote = useStore((s) => s.signNote); const addTo = useStore((s) => s.addToNote)
  const canNote = useCan('clinica.note'); const [sp, setSp] = useSearchParams()
  const [q, setQ] = useState(''); const [sign, setSign] = useState<SessionNote | null>(null); const [add, setAdd] = useState<SessionNote | null>(null); const [edit, setEdit] = useState<SessionNote | null>(null)
  const [txt, setTxt] = useState('')
  const mine = useMemo(() => notes.filter((n) => n.pazienteId === p.id && (n.titolo + ' ' + n.testo).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.data.localeCompare(a.data)), [notes, p.id, q])
  const open = sp.get('nuova') === '1' && canNote
  const closeNew = () => { const n = new URLSearchParams(sp); n.delete('nuova'); setSp(n, { replace: true }) }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-72"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-sub" aria-hidden /><Input aria-label="Cerca nel diario" placeholder="Cerca nel diario clinico…" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {canNote && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setSp({ nuova: '1' })}>Nuova nota</Button>}
      </div>
      {mine.length === 0 ? <Card><EmptyState icon={<NotebookPen className="h-9 w-9" />} title={q ? 'Nessuna nota corrisponde alla ricerca' : 'Il diario è vuoto'} text="Le note di seduta registrate compariranno qui, in ordine cronologico." action={canNote && !q ? <Button variant="accent" onClick={() => setSp({ nuova: '1' })}>Scrivi la prima nota</Button> : undefined} /></Card> : (
        <div className="space-y-3">{mine.map((n) => (
          <Card key={n.id} title={<span className="inline-flex flex-wrap items-center gap-2">{n.titolo}{n.firmata ? <Badge tone="green"><Lock className="h-3 w-3" />Firmata</Badge> : <Badge tone="amber">Bozza non firmata</Badge>}</span>}
            actions={canNote && (n.firmata
              ? <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setTxt(''); setAdd(n) }}>Aggiungi integrazione</Button>
              : <><Button size="sm" onClick={() => { setTxt(n.testo); setEdit(n) }}>Modifica</Button><Button size="sm" variant="accent" icon={<PenLine className="h-3.5 w-3.5" />} onClick={() => setSign(n)}>Firma</Button></>)}>
            <div className="mb-2 text-xs text-sub">{fmtDateTime(n.data)} · {staffName(n.medicoId)} · {n.poltrona}</div>
            <p className="whitespace-pre-wrap text-sm">{n.testo}</p>
            {n.materiali.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{n.materiali.map((m, i) => <Badge key={i} tone="blue">{m.nome} · lotto {m.lotto} · {m.qta}</Badge>)}</div>}
            {n.aggiunte.length > 0 && <ul className="mt-3 space-y-1.5 border-t border-line pt-2">{n.aggiunte.map((a, i) => <li key={i} className="text-sm"><span className="text-xs font-medium text-sub">Integrazione del {fmtDateTime(a.data)}: </span>{a.testo}</li>)}</ul>}
            {n.firmata && <p className="mt-2 text-xs text-sub">Nota firmata: non modificabile. Per correggere o integrare usa «Aggiungi integrazione».</p>}
          </Card>))}</div>
      )}
      {open && <NewNote p={p} onClose={closeNew} />}
      <Modal open={!!sign} onClose={() => setSign(null)} title="Firma della nota clinica" footer={<><Button onClick={() => setSign(null)}>Annulla</Button><Button variant="accent" onClick={() => { signNote(sign!.id); toast('Nota firmata: non è più modificabile'); setSign(null) }}>Firma e blocca</Button></>}>
        <p className="mb-3 text-sm text-sub">Dopo la firma la nota non potrà più essere modificata: solo integrata con un’aggiunta datata. La firma grafica è facoltativa.</p><SignaturePad />
      </Modal>
      <Modal open={!!add} onClose={() => setAdd(null)} title="Integrazione alla nota firmata" footer={<><Button onClick={() => setAdd(null)}>Annulla</Button><Button variant="accent" disabled={!txt.trim()} onClick={() => { addTo(add!.id, txt.trim()); toast('Integrazione registrata'); setAdd(null) }}>Aggiungi</Button></>}>
        <Field label="Testo dell’integrazione"><Textarea value={txt} onChange={(e) => setTxt(e.target.value)} autoFocus /></Field>
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Modifica nota (non ancora firmata)" footer={<><Button onClick={() => setEdit(null)}>Annulla</Button><Button variant="accent" disabled={!txt.trim()} onClick={() => { const id = edit!.id; useStore.setState((s) => ({ notes: s.notes.map((x) => (x.id === id && !x.firmata ? { ...x, testo: txt.trim() } : x)) })); toast('Nota aggiornata'); setEdit(null) }}>Salva</Button></>}>
        <Field label="Testo"><Textarea className="min-h-[160px]" value={txt} onChange={(e) => setTxt(e.target.value)} /></Field>
      </Modal>
    </div>
  )
}

function NewNote({ p, onClose }: { p: Patient; onClose: () => void }) {
  const addNote = useStore((s) => s.addNote); const useMat = useStore((s) => s.useMaterial); const stock = useStore((s) => s.stock)
  const [tpl, setTpl] = useState('libera'); const [vals, setVals] = useState<Record<string, string>>({}); const [libero, setLibero] = useState('')
  const [medico, setMedico] = useState(p.medicoId); const [poltrona, setPoltrona] = useState(POLTRONE[0]); const [mats, setMats] = useState<(MaterialUse & { dente?: number })[]>([])
  const [art, setArt] = useState(''); const [lotto, setLotto] = useState(''); const [qta, setQta] = useState(1)
  const t = TEMPLATES[tpl]
  const items = stock.filter((s) => s.area === 'clinica' && s.lotti.some((l) => l.qta > 0))
  const sel = items.find((s) => s.id === art)
  const testo = [...t.campi.filter((c) => vals[c.key]?.trim()).map((c) => `${c.label}: ${vals[c.key].trim()}`), libero.trim()].filter(Boolean).join('\n')
  const titolo = tpl === 'libera' ? 'Nota clinica' : `${t.nome}${vals.dente || vals.sito ? ' ' + (vals.dente || vals.sito) : ''}`
  const save = () => {
    const dente = Number(vals.dente || vals.sito) || undefined
    mats.forEach((m) => useMat({ articoloId: m.articoloId, lotto: m.lotto, qta: m.qta, pazienteId: p.id, dente, causale: titolo }))
    addNote({ pazienteId: p.id, data: NOW(), medicoId: medico, poltrona, titolo, testo, firmata: false, aggiunte: [], materiali: mats.map(({ articoloId, nome, lotto: l, qta: q }) => ({ articoloId, nome, lotto: l, qta: q })) })
    toast(mats.length ? `Nota salvata: ${mats.length} material${mats.length === 1 ? 'e scaricato' : 'i scaricati'} dal magazzino con lotto` : 'Nota clinica salvata')
    onClose()
  }
  return (
    <Modal wide open onClose={onClose} title="Nuova nota di seduta" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!testo} onClick={save}>Salva nota</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Modello"><Select value={tpl} onChange={(e) => { setTpl(e.target.value); setVals({}) }}>{Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}</Select></Field>
          <Field label="Operatore"><Select value={medico} onChange={(e) => setMedico(e.target.value)}>{OPERATORI.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Select></Field>
          <Field label="Poltrona"><Select value={poltrona} onChange={(e) => setPoltrona(e.target.value)}>{POLTRONE.map((o) => <option key={o}>{o}</option>)}</Select></Field>
        </div>
        {t.campi.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{t.campi.map((c) => <Field key={c.key} label={c.label}>{c.options ? <Select value={vals[c.key] ?? ''} onChange={(e) => setVals({ ...vals, [c.key]: e.target.value })}><option value="">—</option>{c.options.map((o) => <option key={o}>{o}</option>)}</Select> : <Input value={vals[c.key] ?? ''} placeholder={c.placeholder} onChange={(e) => setVals({ ...vals, [c.key]: e.target.value })} />}</Field>)}</div>}
        <Field label={tpl === 'libera' ? 'Testo della nota' : 'Note aggiuntive'}><Textarea value={libero} onChange={(e) => setLibero(e.target.value)} placeholder="Anestesia, decorso, indicazioni date al paziente, prossimo appuntamento…" /></Field>
        <div className="rounded-lg border border-line p-3">
          <div className="mb-2 text-sm font-semibold">Materiali e lotti usati</div>
          <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_90px_auto]">
            <Field label="Articolo"><Select value={art} onChange={(e) => { setArt(e.target.value); setLotto('') }}><option value="">Seleziona…</option>{items.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Select></Field>
            <Field label="Lotto"><Select value={lotto} onChange={(e) => setLotto(e.target.value)} disabled={!sel}><option value="">Seleziona…</option>{sel?.lotti.filter((l) => l.qta > 0).map((l) => <option key={l.lotto} value={l.lotto}>{l.lotto} ({l.qta} {sel.unita})</option>)}</Select></Field>
            <Field label="Quantità"><Input type="number" min={1} value={qta} onChange={(e) => setQta(Math.max(1, Number(e.target.value)))} /></Field>
            <Button disabled={!sel || !lotto} icon={<Plus className="h-4 w-4" />} onClick={() => { setMats([...mats, { articoloId: sel!.id, nome: sel!.nome, lotto, qta }]); setArt(''); setLotto(''); setQta(1) }}>Aggiungi</Button>
          </div>
          {mats.length > 0 && <ul className="mt-2 space-y-1">{mats.map((m, i) => <li key={i} className="flex items-center justify-between rounded bg-muted px-2 py-1 text-sm"><span>{m.nome} · lotto <b>{m.lotto}</b> · {m.qta}</span><button aria-label="Rimuovi materiale" onClick={() => setMats(mats.filter((_, k) => k !== i))}><Trash2 className="h-4 w-4 text-sub" /></button></li>)}</ul>}
          <p className="mt-2 text-xs text-sub">Alla registrazione la nota scarica i materiali dal magazzino, ne conserva il lotto e segnala eventuali scorte sotto soglia.</p>
        </div>
      </div>
    </Modal>
  )
}
