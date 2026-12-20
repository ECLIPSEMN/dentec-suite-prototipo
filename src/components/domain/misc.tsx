import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Eraser, FileUp, Printer, X } from 'lucide-react'
import QRCode from 'qrcode'
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { Button, IconButton } from '@/components/ui/base'
import { cn } from '@/lib/utils'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

/* Intestazione di pagina: breadcrumb, titolo, azioni */
export function PageHeader({ title, crumbs = [], actions, sub, tabs }: { title: ReactNode; crumbs?: { label: string; to?: string }[]; actions?: ReactNode; sub?: ReactNode; tabs?: ReactNode }) {
  return (
    <div className="mb-4 no-print">
      {crumbs.length > 0 && <nav aria-label="Percorso" className="mb-1 flex items-center gap-1 text-xs text-sub">{crumbs.map((c, i) => <span key={i} className="inline-flex items-center gap-1">{c.to ? <Link to={c.to} className="hover:text-ink hover:underline">{c.label}</Link> : c.label}{i < crumbs.length - 1 && <ChevronRight className="h-3 w-3" />}</span>)}</nav>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>{sub && <div className="mt-0.5 text-sm text-sub">{sub}</div>}</div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
      {tabs}
    </div>
  )
}

/* Firma su canvas */
export function SignaturePad({ onChange, height = 140 }: { onChange?: (dataUrl: string | null) => void; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const drawing = useRef(false); const [empty, setEmpty] = useState(true)
  useEffect(() => { const c = ref.current!; const dpr = window.devicePixelRatio || 1; c.width = c.clientWidth * dpr; c.height = height * dpr; const g = c.getContext('2d')!; g.scale(dpr, dpr); g.lineWidth = 2; g.lineCap = 'round'; g.strokeStyle = '#111' }, [height])
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  return (
    <div>
      <canvas ref={ref} style={{ height, touchAction: 'none' }} aria-label="Area firma" className="w-full rounded-md border border-dashed border-sub/50 bg-white"
        onPointerDown={(e) => { drawing.current = true; const g = ref.current!.getContext('2d')!; const p = pos(e); g.beginPath(); g.moveTo(p.x, p.y); ref.current!.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (!drawing.current) return; const g = ref.current!.getContext('2d')!; const p = pos(e); g.lineTo(p.x, p.y); g.stroke(); if (empty) setEmpty(false) }}
        onPointerUp={() => { drawing.current = false; onChange?.(empty ? null : ref.current!.toDataURL()) }} />
      <div className="mt-1 flex justify-between text-xs text-sub"><span>Firma con il dito o il pennino</span>
        <button className="inline-flex items-center gap-1 font-medium text-accent" onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setEmpty(true); onChange?.(null) }}><Eraser className="h-3 w-3" />Cancella</button></div>
    </div>
  )
}

/* Dropzone con anteprima */
export interface DropFile { name: string; size: number; url?: string; type: string }
export function FileDropzone({ onFiles, accept, label = 'Trascina i file qui o clicca per scegliere', hint, multiple = true }: { onFiles?: (f: File[]) => void; accept?: string; label?: string; hint?: string; multiple?: boolean }) {
  const [files, setFiles] = useState<DropFile[]>([]); const [over, setOver] = useState(false); const inp = useRef<HTMLInputElement>(null)
  const add = (list: File[]) => { setFiles((p) => [...p, ...list.map((f) => ({ name: f.name, size: f.size, type: f.type, url: f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined }))]); onFiles?.(list) }
  return (
    <div>
      <div role="button" tabIndex={0} onClick={() => inp.current?.click()} onKeyDown={(e) => e.key === 'Enter' && inp.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(Array.from(e.dataTransfer.files)) }}
        className={cn('flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm transition', over ? 'border-accent bg-accent-soft' : 'border-line hover:border-accent')}>
        <FileUp className="h-6 w-6 text-sub" aria-hidden /><span className="font-medium">{label}</span>{hint && <span className="text-xs text-sub">{hint}</span>}
        <input ref={inp} type="file" multiple={multiple} accept={accept} className="sr-only" onChange={(e) => e.target.files && add(Array.from(e.target.files))} />
      </div>
      {files.length > 0 && <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">{files.map((f, i) => (
        <li key={i} className="flex items-center gap-2 rounded-md border border-line p-1.5 text-xs">
          {f.url ? <img src={f.url} alt="" className="h-9 w-9 rounded object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded bg-muted font-semibold">{f.name.split('.').pop()?.toUpperCase().slice(0, 4)}</span>}
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span><span className="text-sub">{(f.size / 1024).toFixed(0)} KB</span></span>
          <IconButton label="Rimuovi file" onClick={() => setFiles(files.filter((_, k) => k !== i))}><X className="h-3.5 w-3.5" /></IconButton>
        </li>))}</ul>}
    </div>
  )
}

/* QR code */
export function Qr({ value, size = 96 }: { value: string; size?: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(value, { margin: 0, width: size * 2 }).then(setSrc) }, [value, size])
  return src ? <img src={src} alt={`QR ${value}`} width={size} height={size} /> : <div style={{ width: size, height: size }} className="bg-muted" />
}

/* Foglio A4 stampabile */
export function PrintSheet({ children, onClose, title }: { children: ReactNode; onClose?: () => void; title?: string }) {
  return (
    <div>
      <div className="no-print mb-3 flex items-center justify-between"><div className="text-sm font-medium">{title ?? 'Anteprima di stampa A4'}</div>
        <div className="flex gap-2"><Button variant="accent" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>Stampa / Salva PDF</Button>{onClose && <Button onClick={onClose}>Chiudi</Button>}</div></div>
      <div className="overflow-auto rounded-lg bg-slate-200 p-4 dark:bg-slate-900"><div className="a4">{children}</div></div>
    </div>
  )
}
export function PrintHeader({ title, number }: { title: string; number?: string }) {
  return (
    <div className="mb-6 flex items-start justify-between border-b-2 border-slate-800 pb-3">
      <div><div className="text-lg font-bold tracking-wide">DENTEC GINOSA</div><div className="text-[9pt] text-slate-600">Clinica odontoiatrica e Laboratorio odontotecnico<br />Via Bari 12 · 74013 Ginosa (TA) · P.IVA 00000000000 (fittizia)</div></div>
      <div className="text-right"><div className="text-base font-semibold uppercase">{title}</div>{number && <div className="text-[10pt]">n. {number}</div>}</div>
    </div>
  )
}
export function QrLabel({ code, line1, line2, line3 }: { code: string; line1: string; line2: string; line3?: string }) {
  return (
    <div className="flex w-[90mm] items-center gap-3 border-2 border-slate-800 p-3 text-slate-900">
      <Qr value={`https://dentec.example/laboratorio/lavori/${code}`} size={84} />
      <div className="text-[9pt] leading-snug"><div className="text-[13pt] font-bold">{code}</div><div>{line1}</div><div>{line2}</div>{line3 && <div className="text-slate-600">{line3}</div>}</div>
    </div>
  )
}

/* Kanban con drag & drop (dnd-kit) */
export interface KanbanCol<T> { key: string; label: string; wip?: number; items: T[] }
function KCard({ id, children }: { id: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id })
  return <div ref={setNodeRef} {...listeners} {...attributes} className={cn('cursor-grab touch-none active:cursor-grabbing', isDragging && 'opacity-30')}>{children}</div>
}
function KColumn<T extends { id: string }>({ col, render }: { col: KanbanCol<T>; render: (i: T) => ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.key })
  const over = col.wip !== undefined && col.items.length > col.wip
  return (
    <div ref={setNodeRef} className={cn('flex w-64 shrink-0 flex-col rounded-lg border bg-muted/50', isOver ? 'border-accent' : 'border-line')}>
      <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold"><span>{col.label}</span>
        <span className={cn('rounded-full px-1.5 py-0.5 tabular-nums', over ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-surface text-sub')} title={col.wip !== undefined ? `Limite WIP: ${col.wip}` : undefined}>{col.items.length}{col.wip !== undefined && ` / ${col.wip}`}</span></div>
      <div className="flex min-h-[80px] flex-1 flex-col gap-2 p-2">{col.items.map((i) => <KCard key={i.id} id={i.id}>{render(i)}</KCard>)}</div>
    </div>
  )
}
export function Kanban<T extends { id: string }>({ columns, render, onMove }: { columns: KanbanCol<T>[]; render: (i: T) => ReactNode; onMove: (id: string, from: string, to: string) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const [active, setActive] = useState<T | null>(null)
  const onEnd = (e: DragEndEvent) => {
    setActive(null)
    if (!e.over) return
    const from = columns.find((c) => c.items.some((i) => i.id === e.active.id))?.key
    if (from && from !== e.over.id) onMove(String(e.active.id), from, String(e.over.id))
  }
  return (
    <DndContext sensors={sensors} onDragStart={(e) => setActive(columns.flatMap((c) => c.items).find((i) => i.id === e.active.id) ?? null)} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="flex gap-3 overflow-x-auto pb-2">{columns.map((c) => <KColumn key={c.key} col={c} render={render} />)}</div>
      <DragOverlay>{active ? <div className="rotate-1 shadow-pop">{render(active)}</div> : null}</DragOverlay>
    </DndContext>
  )
}
