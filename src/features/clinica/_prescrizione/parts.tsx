import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Eraser, ImagePlus, Save } from 'lucide-react'
import { Button, Card, Badge } from '@/components/ui/base'
import { cn } from '@/lib/utils'
import { VITA_3D, VITA_CLASSIC } from './logic'

export function Section({ n, title, hint, children, id }: { n: number; title: string; hint?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-4">
      <Card title={<span className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-white">{n}</span>{title}{hint && <span className="text-xs font-normal text-sub">{hint}</span>}</span>}>
        <div className="space-y-4">{children}</div>
      </Card>
    </section>
  )
}

function Swatch({ code, color, on, onPick }: { code: string; color: string; on: boolean; onPick: () => void }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on} aria-label={`Colore ${code}`} className={cn('relative flex h-12 w-12 flex-col items-center justify-end rounded-md border-2 pb-0.5 text-[10px] font-semibold text-slate-800 transition', on ? 'border-accent ring-2 ring-accent/40' : 'border-line hover:border-accent')} style={{ background: color }}>
      {code}{on && <Check className="absolute right-0.5 top-0.5 h-3 w-3 text-accent" />}
    </button>
  )
}
export function ColorPicker({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [scale, setScale] = useState<'vita' | '3d'>(value && value in VITA_3D ? '3d' : 'vita')
  const map = scale === 'vita' ? VITA_CLASSIC : VITA_3D
  return (
    <div className={cn('rounded-md border p-3', invalid ? 'border-red-500' : 'border-line')} aria-invalid={invalid || undefined}>
      <div className="mb-2 flex items-center gap-2">
        <div role="tablist" className="inline-flex rounded-md bg-muted p-0.5 text-xs font-medium">
          {([['vita', 'VITA classica A1–D4'], ['3d', '3D-Master']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={scale === k} type="button" onClick={() => setScale(k)} className={cn('rounded px-2.5 py-1', scale === k ? 'bg-surface shadow-card' : 'text-sub')}>{l}</button>)}
        </div>
        {value ? <Badge tone="blue">Selezionato: {value}</Badge> : <span className="text-xs text-sub">Nessun colore scelto</span>}
      </div>
      <div className="flex flex-wrap gap-1.5">{Object.entries(map).map(([c, h]) => <Swatch key={c} code={c} color={h} on={value === c} onPick={() => onChange(c)} />)}</div>
    </div>
  )
}

/** Canvas per annotazioni a mano libera (penna rossa) su foto o segnaposto. */
export function AnnotationCanvas({ onSave, saved }: { onSave: (dataUrl: string) => void; saved: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null); const drawing = useRef(false); const img = useRef<HTMLImageElement | null>(null)
  const [dirty, setDirty] = useState(false)
  const W = 560, H = 300
  const base = () => {
    const c = ref.current!; const g = c.getContext('2d')!
    g.fillStyle = '#f1f5f9'; g.fillRect(0, 0, W, H)
    if (img.current) {
      const r = Math.min(W / img.current.width, H / img.current.height); const w = img.current.width * r, h = img.current.height * r
      g.drawImage(img.current, (W - w) / 2, (H - h) / 2, w, h)
    } else {
      g.fillStyle = '#e2e8f0'; g.strokeStyle = '#94a3b8'; g.lineWidth = 2
      for (let i = 0; i < 8; i++) { const x = 90 + i * 55; const y = 150 + Math.abs(3.5 - i) * 6; g.beginPath(); g.roundRect(x - 22, y - 38, 44, 76, 14); g.fill(); g.stroke() }
      g.fillStyle = '#64748b'; g.font = '13px sans-serif'; g.fillText('Foto segnaposto: disegna qui le indicazioni per il tecnico', 100, 280)
    }
    g.strokeStyle = '#dc2626'; g.lineWidth = 3; g.lineCap = 'round'
  }
  useEffect(() => { const c = ref.current!; c.width = W; c.height = H; base() }, [])
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  const load = (f?: File) => {
    if (!f) return
    const i = new Image(); i.onload = () => { img.current = i; base(); setDirty(false) }; i.src = URL.createObjectURL(f)
  }
  return (
    <div className="space-y-2">
      <canvas ref={ref} aria-label="Area di annotazione: disegna con la penna rossa" style={{ touchAction: 'none' }} className="w-full max-w-[560px] cursor-crosshair rounded-md border border-line bg-white"
        onPointerDown={(e) => { drawing.current = true; const g = ref.current!.getContext('2d')!; const p = pos(e); g.beginPath(); g.moveTo(p.x, p.y); ref.current!.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (!drawing.current) return; const g = ref.current!.getContext('2d')!; const p = pos(e); g.lineTo(p.x, p.y); g.stroke(); setDirty(true) }}
        onPointerUp={() => { drawing.current = false }} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-line px-3 text-sm font-medium hover:bg-muted">
          <ImagePlus className="h-4 w-4" aria-hidden />Carica foto / screenshot
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => load(e.target.files?.[0])} />
        </label>
        <Button icon={<Eraser className="h-4 w-4" />} onClick={() => { base(); setDirty(false) }}>Cancella disegno</Button>
        <Button variant="accent" icon={<Save className="h-4 w-4" />} disabled={!dirty} onClick={() => onSave(ref.current!.toDataURL('image/jpeg', 0.7))}>Salva annotazione</Button>
        {saved && <Badge tone="green"><Check className="h-3 w-3" />Annotazione allegata</Badge>}
      </div>
    </div>
  )
}
