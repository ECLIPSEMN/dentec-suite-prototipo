import { useMemo, useState } from 'react'
import { Camera, Image as ImageIcon, Scan } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Card, EmptyState, Field, FutureButton, Input, Modal, Select } from '@/components/ui/base'
import { FileDropzone } from '@/components/domain/misc'
import { StlViewer, sampleUrl } from '@/components/domain/StlViewer'
import { StlThumb } from '@/components/domain/StlThumb'
import type { Attachment, Patient } from '@/domain/types'
import { fmtDate } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { uid } from '@/lib/utils'
import { NOW, PazMissing, usePaz } from '../_paziente/shared'

const TIPI: Attachment['tipo'][] = ['RX', 'OPT', 'CBCT', 'Foto intraorale', 'Foto extraorale', 'STL']
/** Anteprime dei file caricati in sessione (non persistite). */
const blobs = new Map<string, { url?: string; buf?: ArrayBuffer }>()

export function Placeholder({ tipo, className = '' }: { tipo: Attachment['tipo']; className?: string }) {
  const dark = tipo === 'RX' || tipo === 'OPT' || tipo === 'CBCT'
  return (
    <svg viewBox="0 0 160 110" className={`w-full ${className}`} role="img" aria-label={`Anteprima segnaposto ${tipo}`}>
      <defs>
        <linearGradient id={`g-${tipo}`} x1="0" y1="0" x2="1" y2="1">{dark ? <><stop offset="0" stopColor="#1e293b" /><stop offset="1" stopColor="#475569" /></> : <><stop offset="0" stopColor="#fde8e0" /><stop offset="1" stopColor="#f5b7a5" /></>}</linearGradient>
      </defs>
      <rect width="160" height="110" fill={`url(#g-${tipo})`} />
      {tipo === 'OPT' && <g fill="none" stroke="#e2e8f0" strokeWidth="1.5" opacity=".85"><path d="M15 60 Q80 20 145 60" /><path d="M15 66 Q80 100 145 66" /><path d="M30 55 v20 M45 45 v28 M60 40 v30 M75 38 v30 M85 38 v30 M100 40 v30 M115 45 v28 M130 55 v20" /></g>}
      {tipo === 'RX' && <g fill="#e2e8f0" opacity=".85"><rect x="40" y="25" width="22" height="55" rx="8" /><rect x="72" y="20" width="22" height="60" rx="8" /><rect x="104" y="25" width="22" height="55" rx="8" /><rect x="30" y="82" width="110" height="10" rx="4" opacity=".4" /></g>}
      {tipo === 'CBCT' && <g stroke="#94a3b8" fill="none"><rect x="12" y="12" width="64" height="40" /><rect x="84" y="12" width="64" height="40" /><rect x="12" y="58" width="64" height="40" /><rect x="84" y="58" width="64" height="40" /><circle cx="44" cy="32" r="12" /><ellipse cx="116" cy="32" rx="22" ry="10" /><path d="M20 90 Q44 60 68 90" /><path d="M92 90 Q116 62 140 90" /></g>}
      {(tipo === 'Foto intraorale' || tipo === 'Foto extraorale') && <g>{tipo === 'Foto intraorale' ? <><path d="M25 55 Q80 15 135 55 Q80 95 25 55Z" fill="#c0392b" opacity=".75" /><g fill="#fff">{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={48 + i * 12} y="46" width="10" height="16" rx="3" />)}</g></> : <><circle cx="80" cy="50" r="30" fill="#fbd5c4" stroke="#d99a80" /><path d="M64 62 Q80 74 96 62" stroke="#a94438" strokeWidth="2" fill="none" /><circle cx="70" cy="44" r="2.5" fill="#533" /><circle cx="90" cy="44" r="2.5" fill="#533" /></>}</g>}
      {tipo === 'STL' && <g fill="#94a3b8" opacity=".9"><path d="M20 70 Q80 5 140 70 L128 82 Q80 40 32 82Z" /></g>}
    </svg>
  )
}

export function PazImaging() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const all = useStore((s) => s.attachments); const canUp = useCan('paziente.edit') || useCan('clinica.note')
  const [tipo, setTipo] = useState(''); const [dente, setDente] = useState(''); const [view, setView] = useState<Attachment | null>(null)
  const [upTipo, setUpTipo] = useState<Attachment['tipo']>('RX'); const [upDenti, setUpDenti] = useState('')
  const mine = useMemo(() => all.filter((a) => a.pazienteId === p.id).sort((a, b) => b.data.localeCompare(a.data)), [all, p.id])
  const shown = mine.filter((a) => (!tipo || a.tipo === tipo) && (!dente || a.denti.includes(Number(dente))))
  const teethInUse = [...new Set(mine.flatMap((a) => a.denti))].sort((a, b) => a - b)

  const onFiles = (files: File[]) => {
    const denti = upDenti.split(/[\s,;]+/).map(Number).filter((n) => n >= 11 && n <= 48)
    files.forEach(async (f) => {
      const isStl = /\.(stl|ply)$/i.test(f.name); const isImg = f.type.startsWith('image/')
      const id = uid('im')
      const entry: { url?: string; buf?: ArrayBuffer } = {}
      if (isImg) entry.url = URL.createObjectURL(f)
      if (isStl) entry.buf = await f.arrayBuffer()
      blobs.set(id, entry)
      const t: Attachment['tipo'] = isStl ? 'STL' : upTipo === 'STL' ? 'Foto intraorale' : upTipo
      useStore.setState((s) => ({ attachments: [{ id, pazienteId: p.id, tipo: t, data: NOW(), denti, nome: f.name }, ...s.attachments] }))
    })
    toast(`${files.length} file caricat${files.length === 1 ? 'o' : 'i'} nella cartella imaging`)
  }

  return (
    <div className="space-y-4">
      {canUp && (
        <Card title="Carica nuovi file">
          <div className="mb-3 grid max-w-xl gap-3 sm:grid-cols-2">
            <Field label="Tipo di file"><Select value={upTipo} onChange={(e) => setUpTipo(e.target.value as Attachment['tipo'])}>{TIPI.map((t) => <option key={t}>{t}</option>)}</Select></Field>
            <Field label="Denti interessati (FDI)" hint="Facoltativo, es. 36, 37"><Input value={upDenti} onChange={(e) => setUpDenti(e.target.value)} /></Field>
          </div>
          <FileDropzone onFiles={onFiles} accept="image/*,.stl,.ply,.dcm" hint="Immagini, STL/PLY, DICOM. In produzione i file saranno archiviati nel sistema documentale." />
        </Card>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label="Filtra per tipo" className="w-auto" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Tipo: tutti</option>{TIPI.map((t) => <option key={t}>{t}</option>)}</Select>
        <Select aria-label="Filtra per dente" className="w-auto" value={dente} onChange={(e) => setDente(e.target.value)}><option value="">Dente: tutti</option>{teethInUse.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
        <span className="text-sm text-sub">{shown.length} file</span>
      </div>
      {shown.length === 0 ? <Card><EmptyState icon={<ImageIcon className="h-9 w-9" />} title={mine.length ? 'Nessun file con questi filtri' : 'Nessun file di imaging'} text="Radiografie, OPT, CBCT, fotografie e scansioni STL del paziente compariranno qui." /></Card> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((a) => {
            const b = blobs.get(a.id)
            return (
              <div key={a.id} className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
                <button onClick={() => setView(a)} className="block w-full" aria-label={`Apri ${a.nome}`}>
                  {a.tipo === 'STL' && a.sample ? <div className="flex h-[132px] items-center justify-center bg-muted"><StlThumb sample={a.sample} size={120} /></div> : b?.url ? <img src={b.url} alt={a.nome} className="h-[132px] w-full object-cover" /> : <Placeholder tipo={a.tipo} className="h-[132px] object-cover" />}
                </button>
                <div className="space-y-1 p-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{a.nome}</span><Badge tone={a.tipo === 'STL' ? 'violet' : 'neutral'}>{a.tipo}</Badge></div>
                  <div className="text-xs text-sub">{fmtDate(a.data)} · {a.denti.length ? `denti ${a.denti.join(', ')}` : 'nessun dente taggato'}</div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {view && <Viewer a={view} onClose={() => setView(null)} />}
    </div>
  )
}

function Viewer({ a, onClose }: { a: Attachment; onClose: () => void }) {
  const b = blobs.get(a.id)
  const isStl = a.tipo === 'STL'
  const src = isStl ? (a.sample ? [{ id: a.id, name: a.nome, url: sampleUrl(a.sample) }] : b?.buf ? [{ id: a.id, name: a.nome, data: b.buf }] : []) : []
  return (
    <Modal wide open onClose={onClose} title={`${a.nome} · ${fmtDate(a.data)}`} footer={!isStl ? <FutureButton tip="aprirà il file direttamente nel software di imaging (es. Sidexis, Romexis, Exocad)" icon={<Scan className="h-4 w-4" />}>Apri nel software</FutureButton> : undefined}>
      {isStl ? (src.length ? <StlViewer sources={src} highlight={a.denti} works={Object.fromEntries(a.denti.map((d) => [d, { titolo: 'Dente taggato', righe: [a.nome] }]))} height={440} /> : <EmptyState icon={<Camera className="h-9 w-9" />} title="Anteprima non più disponibile" text="Il file STL caricato in una sessione precedente non è conservato nel prototipo. Ricaricalo per visualizzarlo." />)
        : b?.url ? <img src={b.url} alt={a.nome} className="mx-auto max-h-[60vh] rounded-lg" /> : <div className="mx-auto max-w-xl overflow-hidden rounded-lg"><Placeholder tipo={a.tipo} /></div>}
      <p className="mt-3 text-xs text-sub">{a.tipo} · {a.denti.length ? `Denti: ${a.denti.join(', ')}` : 'Nessun dente taggato'}{!isStl && !b?.url && ' · Anteprima segnaposto: in produzione qui compare l’immagine reale.'}</p>
    </Modal>
  )
}
