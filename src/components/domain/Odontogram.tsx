import { useState } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Cond, Surface, ToothLevel, ToothMark } from '@/domain/types'
import { Switch } from '@/components/ui/base'

export const COND_META: Record<Cond, { label: string; color: string; letter: string; whole?: boolean }> = {
  carie: { label: 'Carie', color: '#dc2626', letter: 'C' },
  otturazione: { label: 'Otturazione', color: '#2563eb', letter: 'O' },
  devitalizzato: { label: 'Devitalizzato', color: '#7c3aed', letter: 'D', whole: true },
  corona: { label: 'Corona', color: '#d97706', letter: 'Co', whole: true },
  ponte: { label: 'Ponte', color: '#ea580c', letter: 'Po', whole: true },
  impianto: { label: 'Impianto', color: '#334155', letter: 'Im', whole: true },
  mancante: { label: 'Mancante', color: '#94a3b8', letter: '×', whole: true },
  estrarre: { label: 'Da estrarre', color: '#e11d48', letter: 'Ex', whole: true },
  faccetta: { label: 'Faccetta', color: '#0891b2', letter: 'F', whole: true },
  frattura: { label: 'Frattura', color: '#db2777', letter: 'Fr', whole: true },
  mobilita: { label: 'Mobilità', color: '#65a30d', letter: 'Mo', whole: true },
}
export const SURFACES: Surface[] = ['M', 'O', 'D', 'V', 'L']
const PERM_UP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const PERM_LO = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
const DEC_UP = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65]
const DEC_LO = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75]

export function OdontoLegend() {
  return <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{(Object.keys(COND_META) as Cond[]).map((c) => <span key={c} className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm" style={{ background: COND_META[c].color }} />{COND_META[c].label}</span>)}</div>
}

function Tooth({ fdi, marks, layer, selected, surfSel, onTooth, onSurface, readOnly }: { fdi: number; marks: ToothMark[]; layer: ToothLevel | 'tutti'; selected: boolean; surfSel: Surface[]; onTooth: (multi: boolean) => void; onSurface: (s: Surface) => void; readOnly?: boolean }) {
  const mine = marks.filter((m) => m.fdi === fdi && (layer === 'tutti' || m.level === layer))
  const ex = mine.find((m) => m.level === 'esistente'), pl = mine.find((m) => m.level === 'piano'), ok = mine.find((m) => m.level === 'eseguito')
  const main = ok ?? pl ?? ex
  const missing = ex?.cond === 'mancante' && !pl && !ok
  const surfColor = (s: Surface) => {
    for (const m of [ok, pl, ex]) if (m && !COND_META[m.cond].whole && m.surfaces?.includes(s)) return COND_META[m.cond].color
    return undefined
  }
  const whole = [ok, pl, ex].find((m) => m && COND_META[m.cond].whole)
  const pos: Record<Surface, string> = { V: 'col-start-2 row-start-1', M: 'col-start-1 row-start-2', O: 'col-start-2 row-start-2', D: 'col-start-3 row-start-2', L: 'col-start-2 row-start-3' }
  return (
    <div className={cn('flex flex-col items-center gap-0.5', missing && 'opacity-50')}>
      <span className="text-[10px] font-medium tabular-nums text-sub">{fdi}</span>
      <div onClick={(e) => !readOnly && onTooth(e.shiftKey || e.ctrlKey || e.metaKey)} role="button" tabIndex={0} aria-label={`Dente ${fdi}${main ? ', ' + COND_META[main.cond].label : ''}`} aria-pressed={selected}
        onKeyDown={(e) => { if (!readOnly && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTooth(e.shiftKey) } }}
        className={cn('relative grid h-[34px] w-[34px] grid-cols-3 grid-rows-3 overflow-hidden rounded-md border-2 bg-white dark:bg-slate-800', selected ? 'border-accent ring-2 ring-accent/40' : 'border-slate-300 dark:border-slate-600', pl && 'border-dashed', !readOnly && 'cursor-pointer')}>
        {SURFACES.map((s) => {
          const c = surfColor(s) ?? (whole ? COND_META[whole.cond].color + '55' : undefined)
          return <button key={s} type="button" tabIndex={-1} aria-label={`Superficie ${s} del dente ${fdi}`} onClick={(e) => { if (readOnly) return; e.stopPropagation(); onSurface(s) }} className={cn(pos[s], 'border border-slate-200/70 text-[7px] leading-none text-slate-400 dark:border-slate-700', surfSel.includes(s) && 'outline outline-2 -outline-offset-2 outline-[rgb(var(--accent))]')} style={{ background: c }}>{surfSel.includes(s) ? s : ''}</button>
        })}
        {whole && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-bold" style={{ color: COND_META[whole.cond].color }}>{missing ? '×' : COND_META[whole.cond].letter}</span>}
        {ok && <span className="pointer-events-none absolute right-0 top-0 rounded-bl bg-emerald-600 p-px text-white"><Check className="h-2 w-2" /></span>}
        {pl && !ok && <span className="pointer-events-none absolute bottom-0 right-0 rounded-tl bg-amber-500 px-0.5 text-[7px] font-bold text-white">P</span>}
      </div>
    </div>
  )
}

export interface OdontogramProps {
  marks: ToothMark[]; layer?: ToothLevel | 'tutti'; selected: number[]; onSelect?: (fdi: number[]) => void
  surfSel?: Record<number, Surface[]>; onSurface?: (fdi: number, s: Surface) => void; readOnly?: boolean; showDeciduous?: boolean
}
export function Odontogram({ marks, layer = 'tutti', selected, onSelect, surfSel = {}, onSurface, readOnly, showDeciduous }: OdontogramProps) {
  const [dec, setDec] = useState(!!showDeciduous)
  const toggle = (fdi: number, multi: boolean) => onSelect?.(multi ? (selected.includes(fdi) ? selected.filter((x) => x !== fdi) : [...selected, fdi]) : selected.length === 1 && selected[0] === fdi ? [] : [fdi])
  const row = (teeth: number[]) => (
    <div className="flex items-end justify-center gap-[3px]">
      {teeth.map((f, i) => <div key={f} className={cn(i === teeth.length / 2 && 'ml-3 border-l border-line pl-3')}><Tooth fdi={f} marks={marks} layer={layer} selected={selected.includes(f)} surfSel={surfSel[f] ?? []} onTooth={(m) => toggle(f, m)} onSurface={(s) => onSurface?.(f, s)} readOnly={readOnly} /></div>)}
    </div>
  )
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between"><div className="text-xs text-sub">Clic: seleziona il dente · Maiusc/Ctrl+clic: più denti · clic su una superficie: M/O/D/V/L</div><Switch checked={dec} onChange={setDec} label="Decidui" /></div>
      <div className="overflow-x-auto rounded-lg border border-line bg-muted/30 p-3">
        <div className="mx-auto w-max space-y-2">
          {dec && <>{row(DEC_UP)}</>}
          {row(PERM_UP)}
          <div className="mx-auto h-px w-full bg-line" />
          {row(PERM_LO)}
          {dec && <>{row(DEC_LO)}</>}
        </div>
      </div>
    </div>
  )
}

/** Mini-odontogramma per scegliere gli elementi di un lavoro (pilastri vs intermedi per i ponti). */
export function ToothPicker({ value, pilastri = [], onChange, onPilastri, bridge }: { value: number[]; pilastri?: number[]; onChange: (v: number[]) => void; onPilastri?: (v: number[]) => void; bridge?: boolean }) {
  const click = (f: number, e: React.MouseEvent) => {
    if (bridge && value.includes(f) && onPilastri) { onPilastri(pilastri.includes(f) ? pilastri.filter((x) => x !== f) : [...pilastri, f]); if (!e.shiftKey) return }
    onChange(value.includes(f) ? value.filter((x) => x !== f) : [...value, f])
  }
  const cell = (f: number) => {
    const on = value.includes(f), p = pilastri.includes(f)
    return <button key={f} type="button" aria-pressed={on} aria-label={`Elemento ${f}${p ? ' (pilastro)' : ''}`} onClick={(e) => click(f, e)} className={cn('h-8 w-8 rounded-md border text-[11px] font-semibold tabular-nums transition', on ? (p ? 'border-indigo-700 bg-indigo-700 text-white' : 'border-accent bg-accent text-white') : 'border-line bg-surface text-sub hover:border-accent')}>{f}</button>
  }
  const half = (arr: number[]) => <div className="flex justify-center gap-[3px]">{arr.map((f, i) => <span key={f} className={cn(i === 8 && 'ml-2')}>{cell(f)}</span>)}</div>
  return (
    <div className="space-y-1.5">
      {half(PERM_UP)}{half(PERM_LO)}
      <p className="text-xs text-sub">{bridge ? 'Ponte: primo clic = elemento intermedio, secondo clic sullo stesso = pilastro (blu scuro).' : 'Clic per selezionare/deselezionare gli elementi.'}</p>
    </div>
  )
}
