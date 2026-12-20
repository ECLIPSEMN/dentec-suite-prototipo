import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, Send } from 'lucide-react'
import { addDays, format } from 'date-fns'
import { useStore } from '@/store'
import { Button, Field, Input, Select, Switch, Textarea } from '@/components/ui/base'
import { ToothPicker } from '@/components/domain/Odontogram'
import { StlViewer, sampleUrl, type StlSource } from '@/components/domain/StlViewer'
import { CATALOG, ORDER_TYPE_LABEL } from '@/mocks/base'
import type { LabOrderType, OrderFile } from '@/domain/types'
import { eur, fmtDate } from '@/lib/dates'
import { cn, uid } from '@/lib/utils'
import { toast } from '@/store/ui'
import { NO_COLOR, STANDARD_PHASES, VITA_3D, VITA_CLASSICA, Notice, estimateReady, indicativePrice, linkBtn, useStudio } from './_ui/shared'
import { StlDrop, type WFile } from './_ui/StlDrop'

const STEPS = ['Tipo di lavoro', 'Elementi', 'Materiale e colore', 'Scansioni', 'Prove e data', 'Riepilogo']
const TYPE_HINT: Record<string, string> = {
  corona: 'Singola o multipla', ponte: 'Con pilastri', faccetta: 'Estetica anteriore', intarsio: 'Inlay / onlay', barra_impianti: 'Su impianti',
  protesi_totale: 'Arcata completa', scheletrata: 'Protesi parziale', provvisorio: 'Resina stampata', bite: 'Placca / bite', modello: 'Studio o lavoro', dima: 'Chirurgia guidata',
}
const SAMPLES: WFile[] = [
  { id: 's1', nome: 'arcata_sup.stl', size: 0, tipo: 'STL', sample: 'arcata-sup' },
  { id: 's2', nome: 'arcata_inf.stl', size: 0, tipo: 'STL', sample: 'arcata-inf' },
  { id: 's3', nome: 'morso.stl', size: 0, tipo: 'STL', sample: 'morso' },
]
const guessSample = (n: string) => (/inf|lower/i.test(n) ? 'arcata-inf' : /morso|bite/i.test(n) ? 'morso' : 'arcata-sup')

export function NuovoOrdine() {
  const { id: studio, client, utente } = useStudio()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const orders = useStore((s) => s.orders)
  const addOrder = useStore((s) => s.addOrder)
  const src = useMemo(() => { const r = sp.get('ripeti'); return r ? orders.find((o) => o.id === r && o.clienteId === studio) : undefined }, [sp, orders, studio])

  const [step, setStep] = useState(0)
  const [tried, setTried] = useState(false)
  const [tipo, setTipo] = useState<LabOrderType | ''>(src?.tipo ?? '')
  const [elementi, setElementi] = useState<number[]>(src?.elementi ?? [])
  const [pilastri, setPilastri] = useState<number[]>(src?.pilastri ?? [])
  const [materiale, setMateriale] = useState(src?.materiale ?? '')
  const [sistema, setSistema] = useState<'VITA classica' | '3D-Master'>('VITA classica')
  const [colore, setColore] = useState(src && src.colore !== '—' ? src.colore : '')
  const [impronta, setImpronta] = useState<'digitale' | 'tradizionale'>(src?.impronta ?? 'digitale')
  const [files, setFiles] = useState<WFile[]>(src ? src.files.filter((f) => f.tipo === 'STL' || f.tipo === 'PLY').map((f) => ({ id: uid('wf'), nome: f.nome, size: 0, tipo: f.tipo, sample: f.sample ?? guessSample(f.nome) })) : [])
  const [prove, setProve] = useState<string[]>(src?.prove ?? [])
  const [urgente, setUrgente] = useState(src?.urgenza === 'urgente')
  const [data, setData] = useState('')
  const [medico, setMedico] = useState(src && client.medici.includes(src.medicoNome) ? src.medicoNome : client.medici[0] ?? utente)
  const [codice, setCodice] = useState(src?.pazienteCodice ?? '')
  const [note, setNote] = useState(src?.note ?? '')
  const [okFile, setOkFile] = useState(false), [okColor, setOkColor] = useState(false), [okElem, setOkElem] = useState(false)
  const [doneId, setDoneId] = useState<string | null>(null)

  const cat = CATALOG.find((c) => c.tipo === tipo)
  const needColor = !!tipo && !NO_COLOR.includes(tipo)
  const carico = orders.filter((o) => ['cad', 'produzione', 'rifinitura', 'qualita', 'accettato'].includes(o.stato)).length
  const est = tipo ? estimateReady(tipo, prove, urgente, carico) : null
  const prezzo = tipo ? indicativePrice(tipo, client, elementi.length, urgente) : 0
  const minDate = format(addDays(new Date(), 1), 'yyyy-MM-dd')
  const wantDate = data ? new Date(data + 'T12:00:00') : null
  const tooEarly = !!(wantDate && est && wantDate < est.data)

  const errors = (s: number): string[] => {
    const e: string[] = []
    if (s === 0 && !tipo) e.push('Scegli il tipo di lavoro.')
    if (s === 1) {
      if (!elementi.length) e.push('Seleziona almeno un elemento dentale.')
      if (tipo === 'ponte') { if (elementi.length < 3) e.push('Un ponte richiede almeno 3 elementi (2 pilastri e 1 intermedio).'); if (pilastri.length < 2) e.push('Indica almeno 2 pilastri: tocca due volte un elemento già selezionato.') }
    }
    if (s === 2) { if (!materiale) e.push('Scegli il materiale.'); if (needColor && !colore) e.push('Scegli il colore.') }
    if (s === 3 && impronta === 'digitale' && !files.some((f) => f.tipo === 'STL' || f.tipo === 'PLY')) e.push('Carica almeno una scansione STL/PLY oppure scegli “impronta tradizionale”.')
    if (s === 4) {
      if (!codice.trim()) e.push('Inserisci il codice interno del paziente (mai il nome).')
      else if (!/^[A-Za-z0-9._\-/]{2,24}$/.test(codice.trim())) e.push('Il codice paziente può contenere solo lettere, numeri e - . _ / (2-24 caratteri).')
      if (!medico) e.push('Scegli il medico prescrittore.')
    }
    if (s === 5) { if (!okFile && (impronta === 'digitale' || files.length)) e.push('Conferma la verifica dei file.'); if (needColor && !okColor) e.push('Conferma il colore.'); if (!okElem) e.push('Conferma gli elementi.') }
    return e
  }
  const cur = tried ? errors(step) : []
  const next = () => { if (errors(step).length) { setTried(true); return } setTried(false); setStep(step + 1) }
  const back = () => { setTried(false); setStep(Math.max(0, step - 1)) }

  const sources = useMemo<StlSource[]>(() => files.filter((f) => f.data || f.sample).map((f) => ({ id: f.id, name: f.nome, data: f.data, url: f.data ? undefined : sampleUrl(f.sample!) })), [files])

  const submit = () => {
    if (errors(5).length) { setTried(true); return }
    if (!tipo) return
    const now = new Date().toISOString()
    const ofiles: OrderFile[] = files.map((f) => ({ id: uid('f'), nome: f.nome, tipo: f.tipo, versione: 1, data: now, sample: f.sample ?? (f.tipo === 'STL' ? guessSample(f.nome) : undefined), nota: 'Caricato dal portale' }))
    const id = addOrder({
      clienteId: studio, origine: 'portale', pazienteCodice: codice.trim().toUpperCase(), medicoNome: medico, tipo, elementi, pilastri: tipo === 'ponte' ? pilastri : undefined,
      materiale, colore: needColor ? colore : '—', margine: 'Chamfer', ritenzione: 'cementata', impronta, prove, urgenza: urgente ? 'urgente' : 'normale', stato: 'inviato',
      creato: now, promessa: wantDate ? wantDate.toISOString() : est!.data.toISOString(), stimata: est!.data.toISOString(), note, alertClinici: [], files: ofiles, fasi: STANDARD_PHASES(),
      materiali: [], esiti: [], designRichiesto: client.approvazioneDesign, prezzo, costoInterno: Math.round(prezzo * 0.45),
      eventi: ofiles.length ? [{ id: uid('ev'), data: now, autore: medico, tipo: 'file', testo: `${ofiles.length} file caricati dallo studio` }] : [],
    })
    setDoneId(id); toast('Ordine inviato al laboratorio')
  }

  if (doneId) {
    const o = orders.find((x) => x.id === doneId)
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-line bg-surface p-6 text-center shadow-card">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" aria-hidden />
        <h1 className="text-xl font-semibold">Ordine inviato</h1>
        <p className="text-sm text-sub">Il laboratorio lo prenderà in verifica a breve. Ti avviseremo a ogni cambio di stato.</p>
        <div className="rounded-lg bg-muted p-3"><div className="text-xs text-sub">Codice ordine</div><div className="font-mono text-2xl font-bold">{o?.codice ?? '…'}</div><div className="text-xs text-sub">Pronto stimato {est && fmtDate(est.data)}</div></div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link to={`/portale/ordini/${doneId}`} className={linkBtn('accent')}>Segui l’ordine</Link>
          <Link to="/portale" className={linkBtn()}>Torna alla home</Link>
        </div>
      </div>
    )
  }

  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])
  const colors = sistema === 'VITA classica' ? VITA_CLASSICA : VITA_3D

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{src ? `Ripeti ordine ${src.codice}` : 'Nuovo ordine'}</h1>
        {src && <p className="text-sm text-sub">I campi sono precompilati dall’ordine precedente: controlla e aggiorna il codice paziente.</p>}
      </div>

      <div aria-label={`Passo ${step + 1} di ${STEPS.length}: ${STEPS[step]}`}>
        <div className="mb-1 flex items-center justify-between text-xs font-medium"><span className="text-accent">Passo {step + 1} di {STEPS.length}</span><span className="text-sub">{STEPS[step]}</span></div>
        <div role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} className="flex gap-1">
          {STEPS.map((s, i) => <span key={s} className={cn('h-1.5 flex-1 rounded-full', i <= step ? 'bg-accent' : 'bg-line')} />)}
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface p-4 shadow-card sm:p-5">
        {step === 0 && (
          <Group title="Che lavoro devi ordinare?">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Tipo di lavoro">
              {CATALOG.map((c) => (
                <button key={c.tipo} role="radio" aria-checked={tipo === c.tipo} onClick={() => { setTipo(c.tipo); if (!c.materiali.includes(materiale)) setMateriale(''); setProve((p) => p.filter((x) => c.prove.includes(x))) }}
                  className={cn('min-h-[72px] rounded-lg border p-3 text-left transition', tipo === c.tipo ? 'border-accent bg-accent-soft ring-2 ring-accent/30' : 'border-line hover:border-accent')}>
                  <span className="block text-sm font-semibold">{c.nome}</span><span className="block text-xs text-sub">{TYPE_HINT[c.tipo]}</span>
                </button>
              ))}
            </div>
          </Group>
        )}

        {step === 1 && (
          <Group title="Quali elementi?" sub={tipo === 'ponte' ? 'Seleziona tutti gli elementi del ponte, poi tocca di nuovo i pilastri.' : 'Tocca i denti coinvolti (numerazione FDI).'}>
            <div className="overflow-x-auto pb-1"><div className="min-w-[560px]"><ToothPicker value={elementi} pilastri={pilastri} onChange={(v) => { setElementi(v); setPilastri((p) => p.filter((x) => v.includes(x))) }} onPilastri={setPilastri} bridge={tipo === 'ponte'} /></div></div>
            <p className="text-sm" aria-live="polite">Selezionati: <b>{elementi.length ? [...elementi].sort((a, b) => a - b).join(', ') : 'nessuno'}</b>{tipo === 'ponte' && pilastri.length > 0 && <> · pilastri: <b>{pilastri.join(', ')}</b></>}</p>
          </Group>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <Group title="Materiale">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Materiale">
                {cat?.materiali.map((m) => <Chip key={m} on={materiale === m} onClick={() => setMateriale(m)}>{m}</Chip>)}
              </div>
            </Group>
            {needColor ? (
              <Group title="Colore">
                <div className="flex gap-2">{(['VITA classica', '3D-Master'] as const).map((s) => <Chip key={s} on={sistema === s} onClick={() => { setSistema(s); setColore('') }}>{s}</Chip>)}</div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="radiogroup" aria-label={`Colore ${sistema}`}>
                  {colors.map((c) => <button key={c} role="radio" aria-checked={colore === c} onClick={() => setColore(c)} className={cn('min-h-11 rounded-md border text-sm font-semibold transition', colore === c ? 'border-accent bg-accent text-white' : 'border-line hover:border-accent')}>{c}</button>)}
                </div>
                {colore && <p className="text-sm">Colore scelto: <b>{colore}</b> ({sistema})</p>}
              </Group>
            ) : <Notice>Per {ORDER_TYPE_LABEL[tipo || 'modello'].toLowerCase()} non serve indicare il colore.</Notice>}
          </div>
        )}

        {step === 3 && (
          <Group title="Scansioni e impronte" sub="I file restano sul tuo dispositivo finché non invii l’ordine (prototipo: nessun upload reale).">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo di impronta">
              <Chip on={impronta === 'digitale'} onClick={() => setImpronta('digitale')}>Scansione digitale</Chip>
              <Chip on={impronta === 'tradizionale'} onClick={() => setImpronta('tradizionale')}>Impronta tradizionale (ritiro)</Chip>
            </div>
            {impronta === 'tradizionale' && <Notice>Il corriere ritirerà l’impronta presso lo studio. Puoi comunque allegare foto o PDF.</Notice>}
            <StlDrop files={files} onChange={setFiles} />
            <div><Button size="lg" onClick={() => { const names = new Set(files.map((f) => f.nome)); setFiles([...files, ...SAMPLES.filter((s) => !names.has(s.nome)).map((s) => ({ ...s, id: uid('wf') }))]) }}>Usa file di esempio</Button></div>
            {sources.length > 0 && <div><h3 className="mb-1.5 text-sm font-semibold">Anteprima 3D</h3><StlViewer sources={sources} height={300} /></div>}
          </Group>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <Group title="Paziente e prescrittore">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Codice interno paziente *" hint="Il codice del tuo gestionale: non inserire nome o cognome." error={cur.find((m) => m.includes('codice'))}><Input value={codice} onChange={(e) => setCodice(e.target.value)} placeholder="es. P-2041" className="!h-11" autoComplete="off" /></Field>
                <Field label="Medico prescrittore *"><Select value={medico} onChange={(e) => setMedico(e.target.value)} className="!h-11">{client.medici.map((m) => <option key={m}>{m}</option>)}</Select></Field>
              </div>
            </Group>
            {cat && cat.prove.length > 0 && (
              <Group title="Prove previste" sub="Ogni prova aggiunge circa 2 giorni lavorativi.">
                <div className="flex flex-wrap gap-2">{cat.prove.map((p) => <Chip multi key={p} on={prove.includes(p)} onClick={() => setProve(toggle(prove, p))}>{p}</Chip>)}</div>
              </Group>
            )}
            <Group title="Consegna">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Data di consegna desiderata" hint="Facoltativa."><Input type="date" min={minDate} value={data} onChange={(e) => setData(e.target.value)} className="!h-11" /></Field>
                <div className="flex items-end pb-1"><Switch checked={urgente} onChange={setUrgente} label="Lavoro urgente (+20%)" /></div>
              </div>
              <Field label="Note per il laboratorio"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Indicazioni particolari, occlusione, forma…" /></Field>
            </Group>
            {est && (
              <div className="grid gap-2 rounded-lg bg-muted p-3 text-sm sm:grid-cols-2">
                <div><div className="text-xs text-sub">Data di pronto stimata</div><div className="text-lg font-semibold">{fmtDate(est.data)}</div><div className="text-xs text-sub">circa {est.giorni} giorni lavorativi (domeniche escluse)</div></div>
                <div><div className="text-xs text-sub">Prezzo indicativo (listino {client.listino === 'Personalizzato' ? 'personalizzato' : client.listino}{client.sconto ? `, -${client.sconto}%` : ''})</div><div className="text-lg font-semibold">{eur(prezzo)}</div><div className="text-xs text-sub">IVA esclusa · il prezzo definitivo è in fattura</div></div>
              </div>
            )}
            {tooEarly && <Notice tone="amber"><AlertTriangle className="mr-1 inline h-4 w-4" aria-hidden />La data desiderata è prima della stima ({fmtDate(est!.data)}): il laboratorio ti confermerà se è fattibile.</Notice>}
          </div>
        )}

        {step === 5 && (
          <Group title="Controlla e invia">
            <dl className="divide-y divide-line rounded-lg border border-line text-sm">
              {([
                ['Lavoro', `${ORDER_TYPE_LABEL[tipo || 'corona']} · ${materiale}`], ['Elementi', `${[...elementi].sort((a, b) => a - b).join(', ')}${tipo === 'ponte' ? ` (pilastri ${pilastri.join(', ')})` : ''}`],
                ['Colore', needColor ? `${colore} (${sistema})` : 'non richiesto'], ['Paziente', `Codice ${codice.trim().toUpperCase()}`], ['Medico', medico],
                ['Impronta', impronta === 'digitale' ? `Digitale · ${files.length} file` : `Tradizionale · ${files.length} allegati`], ['Prove', prove.length ? prove.join(', ') : 'nessuna'],
                ['Pronto stimato', est ? fmtDate(est.data) : '—'], ['Consegna desiderata', wantDate ? fmtDate(wantDate) : 'non indicata'], ['Urgenza', urgente ? 'Urgente' : 'Normale'], ['Prezzo indicativo', eur(prezzo)],
              ] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-sub">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
            </dl>
            <fieldset className="space-y-2.5"><legend className="mb-1 text-sm font-semibold">Checklist prima dell’invio</legend>
              {(impronta === 'digitale' || files.length > 0) && <Check1 on={okFile} set={setOkFile}>I file caricati sono corretti ({files.length}) e completi (arcate e morso).</Check1>}
              {needColor && <Check1 on={okColor} set={setOkColor}>Il colore {colore} è stato verificato.</Check1>}
              <Check1 on={okElem} set={setOkElem}>Gli elementi indicati ({elementi.length}) sono corretti.</Check1>
            </fieldset>
          </Group>
        )}

        {cur.length > 0 && (
          <ul role="alert" className="mt-4 space-y-1 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800 dark:bg-red-950/40 dark:text-red-200">
            {cur.map((m) => <li key={m}>{m}</li>)}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        {step > 0 ? <Button size="lg" icon={<ArrowLeft className="h-4 w-4" />} onClick={back}>Indietro</Button> : <Button size="lg" onClick={() => nav('/portale/ordini')}>Annulla</Button>}
        {step < STEPS.length - 1
          ? <Button size="lg" variant="accent" onClick={next}>Avanti<ArrowRight className="h-4 w-4" /></Button>
          : <Button size="lg" variant="accent" icon={<Send className="h-4 w-4" />} onClick={submit}>Invia ordine</Button>}
      </div>
    </div>
  )
}

function Group({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return <div className="space-y-3"><div><h2 className="text-base font-semibold">{title}</h2>{sub && <p className="text-sm text-sub">{sub}</p>}</div>{children}</div>
}
function Chip({ on, onClick, children, multi }: { on: boolean; onClick: () => void; children: ReactNode; multi?: boolean }) {
  return <button type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={on} onClick={onClick} className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition', on ? 'border-accent bg-accent-soft text-accent-ink dark:text-accent' : 'border-line hover:border-accent')}>{on && <Check className="h-4 w-4" aria-hidden />}{children}</button>
}
function Check1({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line p-2.5 text-sm"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]" /><span>{children}</span></label>
}
