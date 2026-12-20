import { useEffect, useState } from 'react'
import { Box, Download, ExternalLink, FileUp, Upload } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, EmptyState, FutureButton, KV, Modal, Select, Radio } from '@/components/ui/base'
import { FileDropzone } from '@/components/domain/misc'
import { StlViewer } from '@/components/domain/StlViewer'
import { StlThumb } from '@/components/domain/StlThumb'
import type { LabOrder, OrderFile } from '@/domain/types'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { orderSources, orderWorks } from './shared'

/* ───────── Prescrizione (sola lettura) ───────── */
export function TabPrescrizione({ o }: { o: LabOrder }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Lavoro">
        <dl className="divide-y divide-line">
          <KV k="Elementi" v={o.elementi.join(', ')} />{o.pilastri && <KV k="Pilastri" v={o.pilastri.join(', ')} />}
          <KV k="Materiale" v={o.materiale} /><KV k="Colore" v={o.colore} />{o.coloreMoncone && <KV k="Colore moncone" v={o.coloreMoncone} />}
          <KV k="Margine" v={o.margine} /><KV k="Ritenzione" v={o.ritenzione === 'avvitata' ? 'Avvitata' : 'Cementata'} />
          <KV k="Impronta" v={o.impronta === 'digitale' ? 'Digitale (scansione intraorale)' : `Tradizionale${o.ritiroImpronta ? ` — ritiro ${fmtDateTime(o.ritiroImpronta)}` : ''}`} />
          <KV k="Prove richieste" v={o.prove.length ? o.prove.join(', ') : 'Nessuna'} />
          <KV k="Approvazione design" v={o.designRichiesto ? 'Richiesta' : 'Non richiesta'} />
        </dl>
      </Card>
      {o.implantare ? (
        <Card title="Dati implantari">
          <dl className="divide-y divide-line"><KV k="Sistema" v={o.implantare.sistema} /><KV k="Diametro" v={`${o.implantare.diametro} mm`} /><KV k="Piattaforma" v={o.implantare.piattaforma} /><KV k="Connessione" v={o.implantare.connessione} /><KV k="Abutment" v={o.implantare.abutment} /><KV k="Scanbody" v={o.implantare.scanbody ? 'Presente' : 'Mancante'} /></dl>
        </Card>
      ) : <Card title="Dati implantari"><p className="text-sm text-sub">Lavoro non implantare.</p></Card>}
      <Card title="Note del medico" className="lg:col-span-2">
        <p className="text-sm">{o.note || 'Nessuna nota.'}</p>
        {o.annotazioni && (o.annotazioni.startsWith('data:image') ? <div className="mt-2 rounded-md bg-muted p-2.5 text-sm"><b>Annotazioni disegnate dal medico:</b><img src={o.annotazioni} alt="Annotazioni disegnate su foto" className="mt-1 max-h-72 rounded border border-line" /></div> : <p className="mt-2 rounded-md bg-muted p-2.5 text-sm"><b>Annotazioni su foto:</b> {o.annotazioni}</p>)}
        {o.chiarimenti && <p className="mt-2 rounded-md bg-amber-50 p-2.5 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"><b>Chiarimenti:</b> {o.chiarimenti}</p>}
      </Card>
    </div>
  )
}

/* ───────── Viewer 3D ───────── */
export function TabViewer({ o }: { o: LabOrder }) {
  const [arch, setArch] = useState<'tutte' | 'sup' | 'inf' | 'morso'>('tutte')
  const src = orderSources(o).map((s) => {
    const n = s.name.toLowerCase()
    const on = arch === 'tutte' || (arch === 'sup' && (n.includes('sup') || n.includes('progetto'))) || (arch === 'inf' && n.includes('inf')) || (arch === 'morso' && n.includes('morso'))
    return { ...s, visible: on }
  })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-medium">Arcata:</span>
        {([['tutte', 'Tutte (sovrapposte)'], ['sup', 'Superiore'], ['inf', 'Inferiore'], ['morso', 'Morso']] as const).map(([k, l]) => <Radio key={k} name={`arch-${o.id}`} label={l} checked={arch === k} onChange={() => setArch(k)} />)}
      </div>
      <StlViewer sources={src} highlight={o.elementi} works={orderWorks(o)} height={460} />
      <div className="flex items-start gap-2 rounded-md border border-dashed border-line bg-muted/40 p-3 text-sm"><Upload className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden /><span><b>Trascina qui un file .stl reale per visualizzarlo in locale.</b> Il file resta nel tuo browser e non viene inviato a nessun server. Usa i cursori di opacità per sovrapporre più scansioni; gli elementi del lavoro ({o.elementi.join(', ')}) sono evidenziati.</span></div>
      {src.length === 0 && <EmptyState icon={<Box className="h-8 w-8" />} title="Nessuna scansione 3D allegata" text="Carica un file dalla scheda File, oppure trascina qui un .stl dal tuo computer." />}
    </div>
  )
}

/* ───────── Apri in CAD (simulato) ───────── */
export function CadModal({ o, file, onClose }: { o: LabOrder; file?: OrderFile; onClose: () => void }) {
  const cad = useStore((s) => s.settings.cad); const orderEvent = useStore((s) => s.orderEvent)
  const [pct, setPct] = useState(0)
  const name = cad === 'exocad' ? 'exocad DentalCAD' : '3Shape Dental System'
  useEffect(() => {
    setPct(0); const t = setInterval(() => setPct((p) => { if (p >= 100) { clearInterval(t); return 100 } return Math.min(100, p + 6 + Math.round(Math.random() * 6)) }), 220)
    orderEvent(o.id, `Aperto in ${name}: ${file?.nome ?? 'nuovo progetto'} (simulato)`, 'file')
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const msgs = ['Connessione alla postazione CAD LAB-PC-02…', 'Trasferimento scansioni…', 'Creazione del caso con i parametri di prescrizione…', 'Apertura del progetto…']
  return (
    <Modal open onClose={onClose} title={`Apri in ${name}`} footer={<Button variant="accent" onClick={onClose}>{pct >= 100 ? 'Chiudi' : 'Annulla'}</Button>}>
      <div className="space-y-4">
        <div className="text-sm"><b>{o.codice}</b> — {file ? file.nome : 'tutti i file del lavoro'} · elementi {o.elementi.join(', ')}</div>
        <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-muted"><div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
        <div className="text-sm text-sub">{pct >= 100 ? `Progetto aperto in ${name} sulla postazione (simulazione).` : msgs[Math.min(3, Math.floor(pct / 26))]}</div>
        <div className="rounded-md border border-dashed border-line bg-muted/40 p-3 text-xs"><b>Integrazione futura:</b> il pulsante avvierà {name} sulla postazione del tecnico passando i file STL e i parametri di prescrizione (margine, materiale, colore, elementi) tramite {cad === 'exocad' ? 'exocad Case / DentalDB' : '3Shape Unite / Communicate'}; il progetto finito tornerà qui come file CAD.</div>
      </div>
    </Modal>
  )
}

/* ───────── File e versioni ───────── */
const extType = (n: string): OrderFile['tipo'] => (/\.stl$/i.test(n) ? 'STL' : /\.ply$/i.test(n) ? 'PLY' : /\.(jpe?g|png|heic)$/i.test(n) ? 'FOTO' : /\.pdf$/i.test(n) ? 'PDF' : 'CAD')
export function TabFile({ o, canEdit, onCad }: { o: LabOrder; canEdit: boolean; onCad: (f?: OrderFile) => void }) {
  const patchOrder = useStore((s) => s.patchOrder); const orderEvent = useStore((s) => s.orderEvent)
  const [target, setTarget] = useState('__new')
  const names = Array.from(new Set(o.files.map((f) => f.nome)))
  const latest = (n: string) => Math.max(...o.files.filter((f) => f.nome === n).map((f) => f.versione), 0)
  const add = (list: File[], forceCad?: boolean) => {
    const now = new Date().toISOString(); const nf: OrderFile[] = []
    list.forEach((f, i) => {
      const nome = !forceCad && target !== '__new' ? target : f.name
      const prev = [...o.files, ...nf].filter((x) => x.nome === nome)
      const base = [...prev].sort((a, b) => b.versione - a.versione)[0]
      nf.push({ id: `f_${Date.now()}_${i}`, nome, tipo: forceCad ? 'CAD' : extType(f.name), versione: (base?.versione ?? 0) + 1, nota: forceCad ? 'progetto CAD caricato dal laboratorio' : base ? 'nuova versione caricata' : undefined, data: now, sample: base?.sample })
    })
    patchOrder(o.id, { files: [...o.files, ...nf] })
    orderEvent(o.id, `${nf.length} file caricati: ${nf.map((f) => `${f.nome} v${f.versione}`).join(', ')}`, 'file'); toast(`${nf.length} file aggiunti alla scheda`)
  }
  const sorted = [...o.files].sort((a, b) => a.nome.localeCompare(b.nome) || b.versione - a.versione)
  return (
    <div className="space-y-4">
      <Card title="File del lavoro" actions={canEdit && <Button size="sm" variant="accent" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => onCad()}>Apri in CAD</Button>} pad={false}>
        {sorted.length === 0 ? <EmptyState icon={<FileUp className="h-8 w-8" />} title="Nessun file" text="Carica scansioni, foto o il progetto CAD." /> : (
          <ul className="divide-y divide-line">
            {sorted.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <StlThumb sample={f.sample} size={52} />
                <div className="min-w-0 flex-1 text-sm"><div className="font-medium">{f.nome} <Badge tone={f.versione === latest(f.nome) ? 'green' : 'neutral'}>v{f.versione}{f.versione === latest(f.nome) ? ' · attuale' : ''}</Badge> <Badge>{f.tipo}</Badge></div>
                  <div className="text-xs text-sub">{f.versione > 1 ? `${f.nome.replace(/\.\w+$/, '')} v${f.versione} – ${f.nota ?? 'ricaricata'} il ${fmtDate(f.data)}` : `Caricato il ${fmtDate(f.data)}${f.nota ? ` · ${f.nota}` : ''}`}</div></div>
                <Button size="sm" icon={<Download className="h-3.5 w-3.5" />} onClick={() => toast(`Download di ${f.nome} v${f.versione} (simulato)`, 'blue')}>Scarica</Button>
                {canEdit && ['STL', 'PLY', 'CAD'].includes(f.tipo) && <Button size="sm" variant="ghost" onClick={() => onCad(f)}>Apri in CAD</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {canEdit && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Carica nuova versione o nuovo file">
            <div className="space-y-2">
              <Select aria-label="File da aggiornare" value={target} onChange={(e) => setTarget(e.target.value)}><option value="__new">Nuovo file</option>{names.map((n) => <option key={n} value={n}>Nuova versione di {n} (attuale v{latest(n)})</option>)}</Select>
              <FileDropzone onFiles={(l) => add(l)} hint="STL, PLY, JPG, PDF" />
            </div>
          </Card>
          <Card title="Progetto CAD"><div className="space-y-2"><p className="text-xs text-sub">Carica il progetto finito dal software CAD (STL/DCM). Viene archiviato come file di tipo CAD e può essere inviato in approvazione.</p><FileDropzone onFiles={(l) => add(l, true)} accept=".stl,.dcm,.constructionInfo,.zip" label="Trascina il progetto CAD" /></div></Card>
        </div>
      )}
      <div className="flex items-center gap-2 text-xs text-sub"><FutureButton size="sm" tip="sincronizzazione automatica con lo scanner intraorale (3Shape TRIOS / iTero) e importazione dei file in arrivo">Importa da scanner</FutureButton></div>
    </div>
  )
}
