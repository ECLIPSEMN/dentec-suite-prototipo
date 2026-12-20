import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardList, ExternalLink, Plus } from 'lucide-react'
import { useStore } from '@/store'
import { Button, Card, EmptyState } from '@/components/ui/base'
import { PlanStatusPill } from '@/components/domain/badges'
import { eur, fmtDate } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { PazMissing, altOf, altTotal, usePaz } from '../_paziente/shared'
import { NewQuoteModal, QuotePanel } from '../_paziente/QuoteEditor'

export function PazPiani() {
  const p = usePaz(); const quotes = useStore((s) => s.quotes); const canNew = useCan('piano.edit')
  const mine = useMemo(() => quotes.filter((q) => q.pazienteId === p?.id).sort((a, b) => b.creato.localeCompare(a.creato)), [quotes, p?.id])
  const [sel, setSel] = useState<string>(''); const [open, setOpen] = useState(false)
  if (!p) return <PazMissing />
  const cur = mine.find((q) => q.id === sel) ?? mine[0]
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-sub">{mine.length} preventiv{mine.length === 1 ? 'o' : 'i'} · ogni preventivo può avere più piani alternativi confrontabili</div>
        {canNew && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Nuovo preventivo</Button>}
      </div>
      {mine.length === 0 ? (
        <Card><EmptyState icon={<ClipboardList className="h-9 w-9" />} title="Nessun piano di cura" text="Crea un preventivo con una o più alternative terapeutiche, oppure aggiungi voci dall’odontogramma." action={canNew ? <Button variant="accent" onClick={() => setOpen(true)}>Nuovo preventivo</Button> : undefined} /></Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[260px_1fr]">
          <div className="space-y-2">{mine.map((q) => (
            <button key={q.id} onClick={() => setSel(q.id)} className={cn('w-full rounded-lg border p-3 text-left transition', cur?.id === q.id ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:bg-muted')} aria-pressed={cur?.id === q.id}>
              <div className="flex items-start justify-between gap-2"><span className="text-sm font-semibold">{q.titolo}</span><span className="text-xs text-sub">v{q.versione}</span></div>
              <div className="mt-1 flex items-center justify-between"><PlanStatusPill s={q.stato} /><span className="text-sm font-semibold tabular-nums">{eur(altTotal(altOf(q)))}</span></div>
              <div className="mt-1 text-xs text-sub">{fmtDate(q.creato)} · {q.alternative.length} alternativ{q.alternative.length === 1 ? 'a' : 'e'}</div>
            </button>))}
          </div>
          <div>
            {cur && <><div className="mb-2 flex justify-end"><Link to={`/clinica/preventivi/${cur.id}`}><Button size="sm" variant="ghost" icon={<ExternalLink className="h-3.5 w-3.5" />}>Apri a pagina intera</Button></Link></div><QuotePanel key={cur.id} quote={cur} /></>}
          </div>
        </div>
      )}
      {open && <NewQuoteModal open onClose={() => setOpen(false)} pazienteId={p.id} />}
    </div>
  )
}
