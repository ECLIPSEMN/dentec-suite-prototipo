import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Bookmark, ChevronLeft, ChevronRight, Columns3, Rows3, Search, SearchX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, Checkbox, EmptyState, IconButton, Input, Select } from './base'
import { toast } from '@/store/ui'

export interface Col<T> { key: string; header: string; render: (r: T) => ReactNode; sort?: (r: T) => string | number; width?: string; align?: 'right'; defaultHidden?: boolean }
export interface FilterDef<T> { key: string; label: string; options: { value: string; label: string }[]; test: (r: T, v: string) => boolean }
export interface ViewDef { name: string; filters: Record<string, string>; search?: string }

export function DataTable<T extends { id: string }>({ id, rows, cols, filters = [], views = [], searchText, onRowClick, bulkActions, pageSize = 12, empty, toolbar }: {
  id: string; rows: T[]; cols: Col<T>[]; filters?: FilterDef<T>[]; views?: ViewDef[]; searchText?: (r: T) => string
  onRowClick?: (r: T) => void; bulkActions?: { label: string; run: (sel: T[]) => void }[]; pageSize?: number; empty?: ReactNode; toolbar?: ReactNode
}) {
  const [q, setQ] = useState(''); const [fv, setFv] = useState<Record<string, string>>({})
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const [page, setPage] = useState(0); const [sel, setSel] = useState<Set<string>>(new Set())
  const [compact, setCompact] = useState(false); const [colMenu, setColMenu] = useState(false)
  const [hidden, setHidden] = useState<Set<string>>(new Set(cols.filter((c) => c.defaultHidden).map((c) => c.key)))
  const storeKey = `dt-views-${id}`
  const [mine, setMine] = useState<ViewDef[]>(() => { try { return JSON.parse(localStorage.getItem(storeKey) ?? '[]') } catch { return [] } })
  const [active, setActive] = useState<string>('Tutti')
  useEffect(() => localStorage.setItem(storeKey, JSON.stringify(mine)), [mine, storeKey])

  const filtered = useMemo(() => {
    let r = rows
    if (q && searchText) { const s = q.toLowerCase(); r = r.filter((x) => searchText(x).toLowerCase().includes(s)) }
    for (const f of filters) { const v = fv[f.key]; if (v) r = r.filter((x) => f.test(x, v)) }
    if (sort) { const c = cols.find((x) => x.key === sort.key); if (c?.sort) r = [...r].sort((a, b) => { const x = c.sort!(a), y = c.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir }) }
    return r
  }, [rows, q, fv, sort, filters, cols, searchText])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const cur = Math.min(page, pages - 1)
  const slice = filtered.slice(cur * pageSize, cur * pageSize + pageSize)
  const visible = cols.filter((c) => !hidden.has(c.key))
  const allViews = [{ name: 'Tutti', filters: {} }, ...views, ...mine]
  const apply = (v: ViewDef) => { setActive(v.name); setFv(v.filters); setQ(v.search ?? ''); setPage(0) }
  const selected = rows.filter((r) => sel.has(r.id))
  const anyFilter = q || Object.values(fv).some(Boolean)

  return (
    <div className="rounded-lg border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        {searchText && <div className="relative w-56"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-sub" aria-hidden /><Input aria-label="Cerca nella tabella" placeholder="Cerca…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); setActive('') }} className="pl-8" /></div>}
        {filters.map((f) => (
          <Select key={f.key} aria-label={f.label} value={fv[f.key] ?? ''} onChange={(e) => { setFv({ ...fv, [f.key]: e.target.value }); setPage(0); setActive('') }} className="w-auto min-w-[8.5rem]">
            <option value="">{f.label}: tutti</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        ))}
        {anyFilter && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setFv({}); setActive('Tutti') }}>Azzera</Button>}
        <div className="ml-auto flex items-center gap-1">
          {toolbar}
          <div className="relative">
            <IconButton label="Colonne" onClick={() => setColMenu(!colMenu)}><Columns3 className="h-4 w-4" /></IconButton>
            {colMenu && <div className="absolute right-0 z-30 mt-1 w-52 rounded-md border border-line bg-surface p-2 shadow-pop">{cols.map((c) => <div key={c.key} className="py-1"><Checkbox checked={!hidden.has(c.key)} onChange={() => { const n = new Set(hidden); n.has(c.key) ? n.delete(c.key) : n.add(c.key); setHidden(n) }} label={c.header || c.key} /></div>)}</div>}
          </div>
          <IconButton label={compact ? 'Righe standard' : 'Righe compatte'} onClick={() => setCompact(!compact)}><Rows3 className="h-4 w-4" /></IconButton>
        </div>
      </div>
      {(allViews.length > 1 || anyFilter) && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
          <Bookmark className="h-3.5 w-3.5 text-sub" aria-hidden />
          {allViews.map((v) => <button key={v.name} onClick={() => apply(v)} className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', active === v.name ? 'bg-accent text-white' : 'bg-muted text-sub hover:text-ink')}>{v.name}</button>)}
          {anyFilter && <button className="ml-1 text-xs font-medium text-accent hover:underline" onClick={() => { const name = window.prompt('Nome della vista') ; if (name) { setMine([...mine, { name, filters: fv, search: q }]); setActive(name); toast('Vista salvata') } }}>+ Salva vista</button>}
        </div>
      )}
      {selected.length > 0 && bulkActions && (
        <div className="flex items-center gap-2 border-b border-line bg-accent-soft px-3 py-2 text-sm"><b>{selected.length}</b> selezionat{selected.length === 1 ? 'o' : 'i'}
          {bulkActions.map((a) => <Button key={a.label} size="sm" onClick={() => { a.run(selected); setSel(new Set()) }}>{a.label}</Button>)}
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Deseleziona</Button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className={cn('w-full text-sm', compact && 'row-compact')}>
          <thead><tr className="border-b border-line bg-muted/40 text-left text-xs font-medium text-sub">
            {bulkActions && <th className="w-10 px-3"><Checkbox aria-label="Seleziona tutti" checked={slice.length > 0 && slice.every((r) => sel.has(r.id))} onChange={(e) => { const n = new Set(sel); slice.forEach((r) => (e.target.checked ? n.add(r.id) : n.delete(r.id))); setSel(n) }} /></th>}
            {visible.map((c) => (
              <th key={c.key} style={{ width: c.width }} className={cn('px-3 py-2', c.align === 'right' && 'text-right')} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                {c.sort ? <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort(sort?.key === c.key ? (sort.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 })}>{c.header}{sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</button> : c.header}
              </th>
            ))}
          </tr></thead>
          <tbody>
            {slice.map((r) => (
              <tr key={r.id} tabIndex={onRowClick ? 0 : undefined} onClick={() => onRowClick?.(r)} onKeyDown={(e) => { if (e.key === 'Enter') onRowClick?.(r) }} className={cn('h-10 border-b border-line/70 last:border-0', onRowClick && 'cursor-pointer hover:bg-muted/50', sel.has(r.id) && 'bg-accent-soft/60')}>
                {bulkActions && <td className="px-3" onClick={(e) => e.stopPropagation()}><Checkbox aria-label="Seleziona riga" checked={sel.has(r.id)} onChange={() => { const n = new Set(sel); n.has(r.id) ? n.delete(r.id) : n.add(r.id); setSel(n) }} /></td>}
                {visible.map((c) => <td key={c.key} className={cn('px-3', c.align === 'right' && 'text-right tabular-nums')}>{c.render(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (empty ?? <EmptyState icon={<SearchX className="h-8 w-8" />} title="Nessun risultato" text={anyFilter ? 'Prova a cambiare i filtri o la ricerca.' : 'Non ci sono ancora elementi.'} />)}
      </div>
      <div className="flex items-center justify-between border-t border-line px-3 py-2 text-xs text-sub">
        <span>{filtered.length} element{filtered.length === 1 ? 'o' : 'i'}</span>
        <div className="flex items-center gap-1"><IconButton label="Pagina precedente" disabled={cur === 0} onClick={() => setPage(cur - 1)}><ChevronLeft className="h-4 w-4" /></IconButton>{cur + 1} / {pages}<IconButton label="Pagina successiva" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}><ChevronRight className="h-4 w-4" /></IconButton></div>
      </div>
    </div>
  )
}
