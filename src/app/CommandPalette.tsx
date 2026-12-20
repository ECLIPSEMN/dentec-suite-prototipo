import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarPlus, FileText, FlaskConical, Receipt, Search, User, Building2 } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useUI } from '@/store/ui'
import { useStore } from '@/store'
import { NAV } from './nav'
import { pName, clientName } from '@/lib/helpers'
import { CLIENTS, ORDER_TYPE_LABEL } from '@/mocks/base'
import { cn } from '@/lib/utils'

interface Item { id: string; label: string; sub?: string; icon: typeof User; run: () => void; group: string }
export function CommandPalette() {
  const { palette, setPalette, openDrawer } = useUI(); const nav = useNavigate(); const s = useStore()
  const [q, setQ] = useState(''); const [hi, setHi] = useState(0)
  useEffect(() => { if (palette) { setQ(''); setHi(0) } }, [palette])
  const items = useMemo<Item[]>(() => {
    const query = q.trim().toLowerCase(); const out: Item[] = []
    const close = (f: () => void) => () => { setPalette(false); f() }
    const m = query.match(/^(?:nuovo|nuova)\s+appuntamento\s+(?:per\s+)?(.+)$/)
    if (m) s.patients.filter((p) => pName(p).toLowerCase().includes(m[1])).slice(0, 4).forEach((p) => out.push({ id: 'na' + p.id, group: 'Azioni rapide', label: `Nuovo appuntamento per ${pName(p)}`, icon: CalendarPlus, run: close(() => nav(`/clinica/agenda?nuovo=1&paziente=${p.id}`)) }))
    const actions = [
      { l: 'Nuovo appuntamento', to: '/clinica/agenda?nuovo=1', i: CalendarPlus }, { l: 'Nuovo paziente', to: '/clinica/pazienti?nuovo=1', i: User },
      { l: 'Nuova prescrizione al laboratorio', to: '/clinica/prescrizione-lab', i: FlaskConical }, { l: 'Nuovo preventivo', to: '/clinica/preventivi?nuovo=1', i: FileText },
    ].filter((a) => !query || a.l.toLowerCase().includes(query))
    actions.forEach((a) => out.push({ id: a.l, group: 'Azioni rapide', label: a.l, icon: a.i, run: close(() => nav(a.to)) }))
    if (query.length >= 2) {
      s.patients.filter((p) => (pName(p) + p.cf).toLowerCase().includes(query)).slice(0, 5).forEach((p) => out.push({ id: p.id, group: 'Pazienti', label: pName(p), sub: p.citta, icon: User, run: close(() => openDrawer({ kind: 'paziente', id: p.id })) }))
      s.orders.filter((o) => (o.codice + o.pazienteCodice + o.medicoNome + ORDER_TYPE_LABEL[o.tipo]).toLowerCase().includes(query)).slice(0, 5).forEach((o) => out.push({ id: o.id, group: 'Ordini', label: `${o.codice} · ${ORDER_TYPE_LABEL[o.tipo]}`, sub: clientName(o.clienteId), icon: FlaskConical, run: close(() => openDrawer({ kind: 'ordine', id: o.id })) }))
      CLIENTS.filter((c) => c.nome.toLowerCase().includes(query) || c.citta.toLowerCase().includes(query)).slice(0, 4).forEach((c) => out.push({ id: c.id, group: 'Studi', label: c.nome, sub: c.citta, icon: Building2, run: close(() => openDrawer({ kind: 'studio', id: c.id })) }))
      s.docs.filter((d) => d.numero.toLowerCase().includes(query)).slice(0, 4).forEach((d) => out.push({ id: d.id, group: 'Fatture e DDT', label: `${d.tipo.replace('_', ' ')} ${d.numero}`, icon: Receipt, run: close(() => openDrawer({ kind: 'fattura', id: d.id })) }))
    }
    Object.values(NAV).flat().filter((n) => n.roles.includes(s.role) && (!query || n.label.toLowerCase().includes(query))).slice(0, 6).forEach((n) => out.push({ id: n.to, group: 'Vai a', label: n.label, icon: n.icon, run: close(() => nav(n.to)) }))
    return out
  }, [q, s.patients, s.orders, s.docs, s.role, nav, openDrawer, setPalette])
  if (!palette) return null
  const groups = [...new Set(items.map((i) => i.group))]
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Ricerca globale">
      <div className="absolute inset-0 bg-black/40" onClick={() => setPalette(false)} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-2 border-b border-line px-4"><Search className="h-4 w-4 text-sub" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setHi(0) }} placeholder="Cerca… oppure «nuovo appuntamento per Rossi»" aria-label="Cerca" className="h-12 flex-1 bg-transparent text-sm focus:outline-none"
            onKeyDown={(e) => { if (e.key === 'Escape') setPalette(false); else if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, items.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) } else if (e.key === 'Enter') items[hi]?.run() }} /></div>
        <div className="max-h-[50vh] overflow-auto p-1.5">
          {items.length === 0 && <div className="p-6 text-center text-sm text-sub">Nessun risultato</div>}
          {groups.map((g) => (
            <div key={g}><div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-sub">{g}</div>
              {items.filter((i) => i.group === g).map((i) => { const idx = items.indexOf(i); return (
                <button key={i.id} onMouseEnter={() => setHi(idx)} onClick={i.run} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm', idx === hi && 'bg-accent-soft text-accent-ink')}><i.icon className="h-4 w-4 shrink-0" /><span className="flex-1">{i.label}</span>{i.sub && <span className="text-xs text-sub">{i.sub}</span>}</button>) })}</div>))}
        </div>
      </div>
    </div>, document.body)
}
