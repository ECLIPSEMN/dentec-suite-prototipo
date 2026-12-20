import { useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { cn, initials } from '@/lib/utils'
import { TONE, type Tone } from '@/domain/status'
import { useUI } from '@/store/ui'

/* ───────── Button ───────── */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent'
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-ink text-surface hover:opacity-90',
  accent: 'bg-accent text-white hover:opacity-90',
  secondary: 'bg-surface text-ink border border-line hover:bg-muted',
  ghost: 'text-ink hover:bg-muted',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}
export function Button({ variant = 'secondary', size = 'md', className, icon, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode }) {
  return (
    <button type="button" {...p} className={cn('inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap', size === 'sm' ? 'h-7 px-2.5 text-xs' : size === 'lg' ? 'h-11 px-5 text-base' : 'h-9 px-3.5 text-sm', BTN[variant], className)}>
      {icon}{children}
    </button>
  )
}
export function IconButton({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" aria-label={label} title={label} {...p} className={cn('inline-flex h-8 w-8 items-center justify-center rounded-md text-sub hover:bg-muted hover:text-ink transition', className)}>{children}</button>
}
/** Azione non ancora implementata: mai un pulsante morto. */
export function FutureButton({ children, tip, icon, size = 'md' }: { children: ReactNode; tip: string; icon?: ReactNode; size?: 'sm' | 'md' }) {
  return (
    <Tooltip text={`Integrazione futura — ${tip}`}>
      <Button size={size} icon={icon} onClick={() => useUI.getState().toast(`Integrazione futura: ${tip}`, 'blue')} className="border-dashed">
        {children}<span className="ml-1 rounded bg-muted px-1 text-[10px] font-semibold uppercase text-sub">Integr. futura</span>
      </Button>
    </Tooltip>
  )
}

/* ───────── Tooltip ───────── */
export function Tooltip({ text, children, className }: { text: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span className={cn('relative inline-flex', className)} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} aria-describedby={open ? id : undefined}>
      {children}
      {open && <span id={id} role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-50 mt-1.5 w-max max-w-xs -translate-x-1/2 rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium text-surface shadow-pop">{text}</span>}
    </span>
  )
}

/* ───────── Form ───────── */
const FIELD = 'h-9 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-sub/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:bg-muted'
export function Field({ label, hint, error, children, className }: { label?: string; hint?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="mb-1 block text-xs font-medium text-sub">{label}</span>}
      {children}
      {error ? <span className="mt-1 block text-xs font-medium text-red-600" role="alert">{error}</span> : hint ? <span className="mt-1 block text-xs text-sub">{hint}</span> : null}
    </label>
  )
}
export function Input({ className, invalid, ...p }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) { return <input {...p} aria-invalid={invalid || undefined} className={cn(FIELD, invalid && 'border-red-500', className)} /> }
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...p} className={cn(FIELD, 'h-auto min-h-[72px] py-2', className)} /> }
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...p} className={cn(FIELD, 'pr-8', className)}>{children}</select> }
export const DatePicker = (p: InputHTMLAttributes<HTMLInputElement>) => <Input type="date" {...p} />
export const TimePicker = ({ step = 900, ...p }: InputHTMLAttributes<HTMLInputElement>) => <Input type="time" step={step} {...p} />
export function Checkbox({ label, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode }) {
  return <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm', className)}><input type="checkbox" {...p} className="h-4 w-4 rounded border-line accent-[rgb(var(--accent))]" />{label}</label>
}
export function Radio({ label, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode }) {
  return <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm', className)}><input type="radio" {...p} className="h-4 w-4 accent-[rgb(var(--accent))]" />{label}</label>
}
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 text-sm">
      <span className={cn('relative h-5 w-9 rounded-full transition', checked ? 'bg-accent' : 'bg-line')}><span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} /></span>
      {label}
    </button>
  )
}
export interface Option { value: string; label: string; sub?: string }
export function Combobox({ options, value, onChange, placeholder = 'Cerca…', className }: { options: Option[]; value?: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [hi, setHi] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const sel = options.find((o) => o.value === value)
  const list = useMemo(() => options.filter((o) => (o.label + ' ' + (o.sub ?? '')).toLowerCase().includes(q.toLowerCase())).slice(0, 50), [options, q])
  useEffect(() => { const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  const pick = (o: Option) => { onChange(o.value); setOpen(false); setQ('') }
  return (
    <div ref={ref} className={cn('relative', className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-sub" aria-hidden />
        <input role="combobox" aria-expanded={open} aria-label={placeholder} className={cn(FIELD, 'pl-8 pr-8')} placeholder={sel ? sel.label : placeholder} value={open ? q : sel?.label ?? ''} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0) }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) } else if (e.key === 'Enter' && list[hi]) { e.preventDefault(); pick(list[hi]) } else if (e.key === 'Escape') setOpen(false) }} />
        <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-sub" aria-hidden />
      </div>
      {open && (
        <ul role="listbox" className="absolute z-40 mt-1 max-h-64 w-full overflow-auto rounded-md border border-line bg-surface py-1 shadow-pop">
          {list.length === 0 && <li className="px-3 py-2 text-sm text-sub">Nessun risultato</li>}
          {list.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} onMouseDown={(e) => { e.preventDefault(); pick(o) }} onMouseEnter={() => setHi(i)} className={cn('flex cursor-pointer items-center justify-between px-3 py-1.5 text-sm', i === hi && 'bg-muted')}>
              <span>{o.label}{o.sub && <span className="ml-2 text-xs text-sub">{o.sub}</span>}</span>{o.value === value && <Check className="h-4 w-4 text-accent" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ───────── Contenitori ───────── */
export function Card({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn('rounded-lg border border-line bg-surface shadow-card', className)}>
      {(title || actions) && <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5"><h3 className="text-sm font-semibold">{title}</h3><div className="flex items-center gap-1.5">{actions}</div></header>}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  )
}
export function Tabs({ tabs, value, onChange, className }: { tabs: { key: string; label: ReactNode; count?: number }[]; value: string; onChange: (k: string) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('flex gap-0.5 overflow-x-auto border-b border-line', className)}>
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)} className={cn('relative whitespace-nowrap px-3 py-2 text-sm font-medium transition', value === t.key ? 'text-accent-ink dark:text-accent' : 'text-sub hover:text-ink')}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{t.count}</span>}
          {value === t.key && <span className="absolute inset-x-1 -bottom-px h-0.5 rounded bg-accent" />}
        </button>
      ))}
    </div>
  )
}
function useEscape(onClose: () => void) { useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [onClose]) }
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEscape(onClose)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="absolute inset-0 bg-black/40 no-print" onClick={onClose} />
      <div className={cn('relative flex max-h-[90vh] w-full flex-col rounded-xl border border-line bg-surface shadow-pop', wide ? 'max-w-4xl' : 'max-w-lg')}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3"><h2 className="text-base font-semibold">{title}</h2><IconButton label="Chiudi" onClick={onClose}><X className="h-4 w-4" /></IconButton></header>
        <div className="overflow-auto p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>, document.body)
}
export function Drawer({ open, onClose, title, children, footer, width = 520 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: number }) {
  useEscape(onClose)
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[55] no-print" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside style={{ width }} className="absolute right-0 top-0 flex h-full max-w-full flex-col border-l border-line bg-surface shadow-pop">
        <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-3"><div className="min-w-0 flex-1 text-base font-semibold">{title}</div><IconButton label="Chiudi pannello" onClick={onClose}><X className="h-4 w-4" /></IconButton></header>
        <div className="flex-1 overflow-auto p-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </aside>
    </div>, document.body)
}
export function ConfirmDialog({ open, onClose, onConfirm, title, text, confirmLabel = 'Conferma', danger }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; text: ReactNode; confirmLabel?: string; danger?: boolean }) {
  return <Modal open={open} onClose={onClose} title={title} footer={<><Button onClick={onClose}>Annulla</Button><Button variant={danger ? 'danger' : 'accent'} onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Button></>}><div className="text-sm text-sub">{text}</div></Modal>
}
export function Toaster() {
  const { toasts, dismiss } = useUI()
  return createPortal(
    <div className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 no-print" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} role="status" className="flex max-w-sm items-start gap-2 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm shadow-pop">
          <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', TONE[(t.tone ?? 'green') as Tone].dot)} />
          <span className="flex-1">{t.text}</span><button aria-label="Chiudi notifica" onClick={() => dismiss(t.id)}><X className="h-3.5 w-3.5 text-sub" /></button>
        </div>
      ))}
    </div>, document.body)
}

/* ───────── Dati ───────── */
export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONE[tone].pill, className)}>{children}</span>
}
export function StatusPill({ label, tone }: { label: string; tone: Tone }) {
  return <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', TONE[tone].pill)}><span className={cn('h-1.5 w-1.5 rounded-full', TONE[tone].dot)} />{label}</span>
}
export function Avatar({ name, color = '#64748b', size = 32 }: { name: string; color?: string; size?: number }) {
  return <span aria-hidden style={{ width: size, height: size, background: color, fontSize: size * 0.38 }} className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white">{initials(name)}</span>
}
export function StatCard({ label, value, sub, tone, icon, onClick }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; icon?: ReactNode; onClick?: () => void }) {
  const C = onClick ? 'button' : 'div'
  return (
    <C onClick={onClick} className={cn('rounded-lg border border-line bg-surface p-4 text-left shadow-card', onClick && 'transition hover:border-accent')}>
      <div className="flex items-center justify-between text-xs font-medium text-sub"><span>{label}</span>{icon}</div>
      <div className={cn('mt-1.5 text-2xl font-semibold tabular-nums', tone && TONE[tone].text)}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-sub">{sub}</div>}
    </C>
  )
}
export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">{icon && <div className="text-sub/60">{icon}</div>}<div className="font-medium">{title}</div>{text && <p className="max-w-sm text-sm text-sub">{text}</p>}{action}</div>
}
export function Skeleton({ className }: { className?: string }) { return <div className={cn('animate-pulse rounded bg-muted', className)} /> }
export function Timeline({ items }: { items: { id: string; when: string; who?: string; text: ReactNode; tone?: Tone; icon?: ReactNode }[] }) {
  if (!items.length) return <EmptyState title="Nessuna attività" text="La cronologia comparirà qui." />
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {items.map((i) => (
        <li key={i.id} className="relative">
          <span className={cn('absolute -left-[26px] top-1 flex h-3 w-3 items-center justify-center rounded-full ring-4 ring-surface', TONE[i.tone ?? 'neutral'].dot)} />
          <div className="text-sm">{i.icon}{i.text}</div>
          <div className="text-xs text-sub">{i.when}{i.who && ` · ${i.who}`}</div>
        </li>
      ))}
    </ol>
  )
}
export function StatusStepper({ steps, current, tones }: { steps: { key: string; label: string }[]; current: string; tones?: Tone }) {
  const idx = steps.findIndex((s) => s.key === current)
  return (
    <ol className="flex w-full items-start" aria-label="Avanzamento">
      {steps.map((s, i) => {
        const done = idx >= 0 && i < idx, cur = i === idx
        return (
          <li key={s.key} className="flex flex-1 flex-col items-center text-center" aria-current={cur ? 'step' : undefined}>
            <div className="flex w-full items-center">
              <span className={cn('h-0.5 flex-1', i === 0 ? 'opacity-0' : done || cur ? 'bg-accent' : 'bg-line')} />
              <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold', done ? 'border-accent bg-accent text-white' : cur ? cn('bg-surface', tones === 'violet' ? 'border-violet-500 text-violet-600' : 'border-accent text-accent') : 'border-line bg-surface text-sub')}>{done ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
              <span className={cn('h-0.5 flex-1', i === steps.length - 1 ? 'opacity-0' : done ? 'bg-accent' : 'bg-line')} />
            </div>
            <span className={cn('mt-1 px-0.5 text-[11px] leading-tight', cur ? 'font-semibold text-ink' : 'text-sub')}>{s.label}</span>
          </li>
        )
      })}
    </ol>
  )
}
export function KV({ k, v }: { k: string; v: ReactNode }) { return <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-sub">{k}</dt><dd className="text-right font-medium">{v}</dd></div> }
export function Spinner() { return <div className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" /> }
