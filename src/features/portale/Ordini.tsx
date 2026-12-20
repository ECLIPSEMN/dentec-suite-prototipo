import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PackagePlus, Repeat, Search } from 'lucide-react'
import { Button, EmptyState, Input } from '@/components/ui/base'
import { ORDER_STATES } from '@/domain/machines'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import { cn } from '@/lib/utils'
import { OrderCard, READY, isActive, linkBtn, useStudioOrders } from './_ui/shared'

const FILTERS = [
  { key: 'attivi', label: 'Attivi' },
  { key: 'pronti', label: 'Pronti' },
  { key: 'consegnati', label: 'Consegnati' },
  { key: 'tutti', label: 'Tutti' },
] as const
type FKey = (typeof FILTERS)[number]['key']

export function PortaleOrdini() {
  const orders = useStudioOrders()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [f, setF] = useState<FKey>('attivi')

  const counts = useMemo(() => ({
    attivi: orders.filter(isActive).length,
    pronti: orders.filter((o) => READY.includes(o.stato)).length,
    consegnati: orders.filter((o) => ['consegnato', 'completato'].includes(o.stato)).length,
    tutti: orders.length,
  }), [orders])

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return orders.filter((o) => {
      if (f === 'attivi' && !isActive(o)) return false
      if (f === 'pronti' && !READY.includes(o.stato)) return false
      if (f === 'consegnati' && !['consegnato', 'completato'].includes(o.stato)) return false
      if (!t) return true
      return [o.codice, o.pazienteCodice, o.medicoNome, ORDER_TYPE_LABEL[o.tipo], o.materiale, ORDER_STATES[o.stato].label, o.elementi.join(' ')].join(' ').toLowerCase().includes(t)
    })
  }, [orders, q, f])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-xl font-semibold tracking-tight sm:text-2xl">I miei ordini</h1><p className="text-sm text-sub">Segui lo stato di ogni lavoro, dall’invio alla consegna.</p></div>
        <Link to="/portale/nuovo-ordine" className={cn(linkBtn('accent'), 'w-full sm:w-auto')}><PackagePlus className="h-4 w-4" aria-hidden />Nuovo ordine</Link>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-sub" aria-hidden />
        <Input aria-label="Cerca ordini" placeholder="Cerca per codice, codice paziente, medico, tipo…" value={q} onChange={(e) => setQ(e.target.value)} className="!h-11 pl-9" />
      </div>

      <div role="tablist" aria-label="Filtra per stato" className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((x) => (
          <button key={x.key} role="tab" aria-selected={f === x.key} onClick={() => setF(x.key)} className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition', f === x.key ? 'border-accent bg-accent-soft text-accent-ink dark:text-accent' : 'border-line bg-surface text-sub hover:text-ink')}>
            {x.label}<span className="rounded-full bg-muted px-1.5 text-xs">{counts[x.key]}</span>
          </button>
        ))}
      </div>

      {list.length === 0
        ? <div className="rounded-lg border border-dashed border-line bg-surface"><EmptyState icon={<Search className="h-8 w-8" />} title="Nessun ordine trovato" text={q ? 'Prova con un’altra ricerca o cambia filtro.' : 'In questa categoria non ci sono ordini.'} action={q || f !== 'tutti' ? <Button size="lg" onClick={() => { setQ(''); setF('tutti') }}>Mostra tutti gli ordini</Button> : undefined} /></div>
        : <div className="grid gap-3 md:grid-cols-2">{list.map((o) => (
          <OrderCard key={o.id} o={o} actions={<Button size="lg" variant="secondary" icon={<Repeat className="h-4 w-4" />} aria-label={`Ripeti ordine ${o.codice}`} onClick={() => nav(`/portale/nuovo-ordine?ripeti=${o.id}`)}>Ripeti ordine</Button>} />
        ))}</div>}
    </div>
  )
}
