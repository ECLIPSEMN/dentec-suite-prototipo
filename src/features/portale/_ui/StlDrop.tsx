import { useRef, useState } from 'react'
import { FileUp, X } from 'lucide-react'
import { IconButton } from '@/components/ui/base'
import { toast } from '@/store/ui'
import { cn, uid } from '@/lib/utils'
import type { OrderFile } from '@/domain/types'

export interface WFile { id: string; nome: string; size: number; tipo: OrderFile['tipo']; data?: ArrayBuffer; sample?: string }

const kindOf = (name: string): OrderFile['tipo'] | null => {
  const e = name.split('.').pop()?.toLowerCase() ?? ''
  if (e === 'stl') return 'STL'
  if (e === 'ply') return 'PLY'
  if (['jpg', 'jpeg', 'png'].includes(e)) return 'FOTO'
  if (e === 'pdf') return 'PDF'
  return null
}

/** Area di caricamento: i file STL vengono letti davvero (FileReader) per l'anteprima 3D; nulla viene inviato in rete. */
export function StlDrop({ files, onChange }: { files: WFile[]; onChange: (f: WFile[]) => void }) {
  const [over, setOver] = useState(false)
  const inp = useRef<HTMLInputElement>(null)
  const filesRef = useRef(files); filesRef.current = files
  const push = (nf: WFile) => { const next = [...filesRef.current, nf]; filesRef.current = next; onChange(next) }
  const add = (list: File[]) => {
    list.forEach((f) => {
      const tipo = kindOf(f.name)
      if (!tipo) { toast(`${f.name}: formato non supportato (usa STL, PLY, JPG, PNG o PDF)`, 'red'); return }
      if (tipo === 'STL') {
        const r = new FileReader()
        r.onload = () => push({ id: uid('wf'), nome: f.name, size: f.size, tipo, data: r.result as ArrayBuffer })
        r.onerror = () => toast(`Impossibile leggere ${f.name}`, 'red')
        r.readAsArrayBuffer(f)
      } else push({ id: uid('wf'), nome: f.name, size: f.size, tipo })
    })
  }
  return (
    <div className="space-y-2.5">
      <div role="button" tabIndex={0} aria-label="Carica file di scansione: clicca o trascina qui" onClick={() => inp.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), inp.current?.click())}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(Array.from(e.dataTransfer.files)) }}
        className={cn('flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm transition', over ? 'border-accent bg-accent-soft' : 'border-line hover:border-accent')}>
        <FileUp className="h-7 w-7 text-sub" aria-hidden />
        <span className="font-medium">Trascina qui le scansioni o tocca per scegliere</span>
        <span className="text-xs text-sub">STL per l’anteprima 3D · anche PLY, foto del colore (JPG/PNG), PDF</span>
        <input ref={inp} type="file" multiple accept=".stl,.ply,.jpg,.jpeg,.png,.pdf" className="sr-only" tabIndex={-1} onChange={(e) => { if (e.target.files) add(Array.from(e.target.files)); e.target.value = '' }} />
      </div>
      {files.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="File caricati">
          {files.map((f) => (
            <li key={f.id} className="flex min-h-12 items-center gap-2 rounded-md border border-line bg-surface p-2 text-sm">
              <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded bg-muted text-xs font-bold">{f.tipo}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.nome}</span><span className="text-xs text-sub">{f.sample ? 'file di esempio' : `${Math.max(1, Math.round(f.size / 1024))} KB`}</span></span>
              <IconButton label={`Rimuovi ${f.nome}`} className="!h-11 !w-11" onClick={() => onChange(files.filter((x) => x.id !== f.id))}><X className="h-4 w-4" /></IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
