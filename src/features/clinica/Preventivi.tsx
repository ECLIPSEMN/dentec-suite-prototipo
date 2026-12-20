import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { addDays, isBefore, parseISO } from 'date-fns'
import { BellRing, CalendarClock, Kanban as KanbanIcon, Plus, Table2, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { useUI } from '@/store/ui'
import { Badge, Button, Card, EmptyState, Field, Modal, StatCard, DatePicker } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { Kanban, PageHeader, type KanbanCol } from '@/components/domain/misc'
import { PlanStatusPill } from '@/components/domain/badges'
import { PLAN_STATES, PLAN_TRANSITIONS, type PlanStatus } from '@/domain/machines'
import type { Quote } from '@/domain/types'
import { DOCTORS } from '@/mocks/base'
import { eur, fmtDate, isoDay } from '@/lib/dates'
import { pName, staffName, useCan, useRole } from '@/lib/helpers'
import { altOf, altTotal } from './_paziente/shared'
import { AcceptModal, NewQuoteModal, RejectModal } from './_paziente/QuoteEditor'

type ColKey = 'bozza' | 'presentato' | 'valutazione' | 'accettato' | 'rifiutato' | 'scaduto'
const COLS: { key: ColKey; label: string; to: PlanStatus }[] = [
  { key: 'bozza', label: 'Bozza', to: 'bozza' }, { key: 'presentato', label: 'Presentato', to: 'presentato' }, { key: 'valutazione', label: 'In valutazione', to: 'presentato' },
  { key: 'accettato', label: 'Accettato', to: 'accettato' }, { key: 'rifiutato', label: 'Rifiutato', to: 'rifiutato' }, { key: 'scaduto', label: 'Scaduto', to: 'scaduto' },
]
const colOf = (q: Quote): ColKey => q.stato === 'bozza' ? 'bozza' : q.stato === 'presentato' ? (q.ricontatto ? 'valutazione' : 'presentato') : q.stato === 'rifiutato' ? 'rifiutato' : q.stato === 'scaduto' ? 'scaduto' : 'accettato'
const isAccepted = (q: Quote) => ['accettato', 'parziale', 'in_corso', 'completato'].includes(q.stato)

export function PreventiviPage() {
  const quotes = useStore((s) => s.quotes); const patients = useStore((s) => s.patients)
  const upsert = useStore((s) => s.upsertQuote); const setStatus = useStore((s) => s.setQuoteStatus)
  const role = useRole(); const canWork = useCan('preventivo.present') || useCan('piano.edit'); const canCreate = useCan('piano.edit') || useCan('preventivo.present')
  const nav = useNavigate(); const openDrawer = useUI((s) => s.openDrawer)
  const [sp, setSp] = useSearchParams(); const [view, setView] = useState<'kanban' | 'tabella'>('kanban')
  const [rej, setRej] = useState<Quote | null>(null); const [acc, setAcc] = useState<Quote | null>(null); const [rec, setRec] = useState<{ q: Quote; v: string } | null>(null)
  const nuovo = sp.get('nuovo') === '1' && canCreate

  const pat = (id: string) => patients.find((p) => p.id === id)
  const importo = (q: Quote) => (q.alternative.length ? altTotal(altOf(q)) : 0)
  const stats = useMemo(() => {
    const now = new Date()
    const pipeline = quotes.filter((q) => q.stato === 'presentato').reduce((t, q) => t + importo(q), 0)
    const ricontatti = quotes.filter((q) => q.stato === 'presentato' && q.ricontatto && isBefore(parseISO(q.ricontatto), now)).length
    const perMedico = DOCTORS.map((d) => {
      const mine = quotes.filter((q) => q.medicoId === d.id && q.stato !== 'bozza')
      const acc = mine.filter(isAccepted).length
      return { id: d.id, name: d.nome.replace(/^Dott\.(ssa)? /, ''), tasso: mine.length ? Math.round((acc / mine.length) * 100) : 0, acc, tot: mine.length }
    })
    const decided = quotes.filter((q) => isAccepted(q) || ['rifiutato', 'scaduto'].includes(q.stato))
    return { pipeline, ricontatti, perMedico, globale: decided.length ? Math.round((decided.filter(isAccepted).length / decided.length) * 100) : 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quotes])

  const move = (id: string, from: string, to: string) => {
    const q = quotes.find((x) => x.id === id); const target = COLS.find((c) => c.key === to)
    if (!q || !target || from === to) return
    if (!canWork) return toast('Il tuo ruolo non può spostare i preventivi', 'red')
    if (q.stato === 'presentato' && (to === 'valutazione' || to === 'presentato')) {
      upsert({ ...q, ricontatto: to === 'valutazione' ? addDays(new Date(), 7).toISOString() : undefined })
      return toast(to === 'valutazione' ? 'Preventivo in valutazione: ricontatto fissato tra 7 giorni' : 'Ricontatto rimosso', 'blue')
    }
    const t = PLAN_TRANSITIONS[q.stato].find((x) => x.to === target.to && x.roles.includes(role))
    if (!t) return toast(`Transizione non consentita: da «${PLAN_STATES[q.stato].label}» a «${target.label}»`, 'red')
    if (t.to === 'rifiutato') return setRej(q)
    if (t.to === 'accettato') return setAcc(q)
    if (t.to === 'presentato') {
      if (!q.alternative.some((a) => a.voci.length)) return toast('Il preventivo è vuoto: aggiungi voci prima di presentarlo', 'red')
      upsert({ ...q, ricontatto: to === 'valutazione' ? addDays(new Date(), 7).toISOString() : undefined })
    }
    setStatus(q.id, t.to); toast(`Preventivo → ${PLAN_STATES[t.to].label}`, 'blue')
  }

  const columns: KanbanCol<Quote>[] = COLS.map((c) => ({ key: c.key, label: c.label, items: quotes.filter((q) => colOf(q) === c.key).sort((a, b) => a.scadenza.localeCompare(b.scadenza)) }))
  const renderCard = (q: Quote) => {
    const p = pat(q.pazienteId); const late = q.ricontatto && q.stato === 'presentato' && isBefore(parseISO(q.ricontatto), new Date())
    return (
      <div onClick={() => nav(`/clinica/preventivi/${q.id}`)} className="cursor-pointer rounded-md border border-line bg-surface p-2.5 text-left shadow-card hover:border-accent">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate text-sm font-semibold">{p ? pName(p) : '—'}</div><div className="truncate text-xs text-sub">{q.titolo}</div></div><Badge>v{q.versione}</Badge></div>
        <div className="mt-1.5 flex items-center justify-between text-xs"><span className="text-base font-semibold tabular-nums">{eur(importo(q))}</span><span className="text-sub">{staffName(q.medicoId).replace(/^Dott\.(ssa)? /, '')}</span></div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sub"><span className="inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" />scade {fmtDate(q.scadenza)}</span></div>
        {q.stato === 'rifiutato' && q.motivoRifiuto && <div className="mt-1.5 rounded bg-red-50 px-1.5 py-1 text-xs text-red-800 dark:bg-red-950 dark:text-red-200">Motivo: {q.motivoRifiuto}</div>}
        {q.stato === 'presentato' && (
          <button onClick={(e) => { e.stopPropagation(); setRec({ q, v: q.ricontatto ? isoDay(parseISO(q.ricontatto)) : isoDay(addDays(new Date(), 7)) }) }} className={`mt-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${late ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-muted text-sub hover:text-ink'}`}><BellRing className="h-3 w-3" />{q.ricontatto ? `Ricontatto ${fmtDate(q.ricontatto)}${late ? ' (scaduto)' : ''}` : 'Imposta ricontatto'}</button>
        )}
        {['accettato', 'parziale', 'in_corso', 'completato'].includes(q.stato) && <div className="mt-1.5"><PlanStatusPill s={q.stato} /></div>}
      </div>
    )
  }

  const cols: Col<Quote>[] = [
    { key: 'pz', header: 'Paziente', render: (q) => <span className="font-medium">{pName(pat(q.pazienteId))}</span>, sort: (q) => pName(pat(q.pazienteId)) },
    { key: 'ti', header: 'Preventivo', render: (q) => <>{q.titolo} <span className="text-xs text-sub">v{q.versione}</span></>, sort: (q) => q.titolo },
    { key: 'st', header: 'Stato', render: (q) => <PlanStatusPill s={q.stato} />, sort: (q) => q.stato },
    { key: 'me', header: 'Medico', render: (q) => staffName(q.medicoId), sort: (q) => staffName(q.medicoId) },
    { key: 'im', header: 'Importo', align: 'right', render: (q) => eur(importo(q)), sort: importo },
    { key: 'sc', header: 'Scadenza', render: (q) => fmtDate(q.scadenza), sort: (q) => q.scadenza },
    { key: 'ri', header: 'Ricontatto', render: (q) => (q.ricontatto ? fmtDate(q.ricontatto) : '—'), sort: (q) => q.ricontatto ?? '' },
    { key: 'mo', header: 'Motivo rifiuto', render: (q) => q.motivoRifiuto ?? '—', defaultHidden: true },
  ]
  const filters: FilterDef<Quote>[] = [
    { key: 'stato', label: 'Stato', options: Object.entries(PLAN_STATES).map(([v, d]) => ({ value: v, label: d.label })), test: (q, v) => q.stato === v },
    { key: 'medico', label: 'Medico', options: DOCTORS.map((d) => ({ value: d.id, label: d.nome })), test: (q, v) => q.medicoId === v },
  ]
  const closeNew = () => { const n = new URLSearchParams(sp); n.delete('nuovo'); n.delete('paziente'); setSp(n, { replace: true }) }

  return (
    <div>
      <PageHeader title="Preventivi" sub="Pipeline commerciale dei piani di cura: trascina le card per cambiare stato"
        actions={<>
          <div className="inline-flex rounded-md border border-line p-0.5" role="group" aria-label="Vista">
            <button aria-pressed={view === 'kanban'} onClick={() => setView('kanban')} className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-sm ${view === 'kanban' ? 'bg-accent text-white' : 'text-sub'}`}><KanbanIcon className="h-4 w-4" />Pipeline</button>
            <button aria-pressed={view === 'tabella'} onClick={() => setView('tabella')} className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-sm ${view === 'tabella' ? 'bg-accent text-white' : 'text-sub'}`}><Table2 className="h-4 w-4" />Tabella</button>
          </div>
          {canCreate && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setSp({ nuovo: '1' })}>Nuovo preventivo</Button>}
        </>} />
      <div className="mb-4 grid gap-3 md:grid-cols-4">
        <StatCard label="Valore in pipeline" value={eur(stats.pipeline)} sub="preventivi presentati" icon={<TrendingUp className="h-4 w-4" />} />
        <StatCard label="Tasso di conversione" value={`${stats.globale}%`} sub="accettati su decisi" tone="green" />
        <StatCard label="Ricontatti scaduti" value={stats.ricontatti} sub="da richiamare oggi" tone={stats.ricontatti ? 'red' : undefined} icon={<BellRing className="h-4 w-4" />} />
        <Card title="Conversione per medico" className="md:col-span-1" pad={false}>
          <div className="h-[84px] px-2 pt-1"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.perMedico} layout="vertical" margin={{ left: 0, right: 16, top: 0, bottom: 0 }}><CartesianGrid horizontal={false} strokeOpacity={0.15} /><XAxis type="number" domain={[0, 100]} hide /><YAxis type="category" dataKey="name" width={64} tick={{ fontSize: 11 }} /><RTooltip formatter={(v) => `${v}%`} /><Bar dataKey="tasso" name="Conversione" fill="#0d9488" radius={3} /></BarChart></ResponsiveContainer></div>
        </Card>
      </div>
      {quotes.length === 0 ? <EmptyState title="Nessun preventivo" text="Crea il primo preventivo da una scheda paziente o da qui." /> : view === 'kanban'
        ? <Kanban columns={columns} render={renderCard} onMove={move} />
        : <DataTable id="preventivi" rows={quotes} cols={cols} filters={filters} searchText={(q) => `${pName(pat(q.pazienteId))} ${q.titolo}`} onRowClick={(q) => openDrawer({ kind: 'paziente', id: q.pazienteId })}
            views={[{ name: 'In pipeline', filters: { stato: 'presentato' } }, { name: 'Accettati', filters: { stato: 'accettato' } }, { name: 'Rifiutati', filters: { stato: 'rifiutato' } }]}
            toolbar={<span className="px-2 text-xs text-sub">Clic sulla riga: anteprima paziente</span>} />}
      <NewQuoteModal key={String(nuovo) + (sp.get('paziente') ?? '')} open={nuovo} onClose={closeNew} pazienteId={sp.get('paziente') ?? undefined} />
      {rej && <RejectModal quote={rej} open onClose={() => setRej(null)} />}
      {acc && <AcceptModal quote={acc} mode="accettato" open onClose={() => setAcc(null)} />}
      {rec && (
        <Modal open onClose={() => setRec(null)} title="Promemoria di ricontatto" footer={<><Button onClick={() => setRec(null)}>Annulla</Button><Button variant="accent" onClick={() => { upsert({ ...rec.q, ricontatto: parseISO(rec.v).toISOString() }); toast('Ricontatto aggiornato'); setRec(null) }}>Salva</Button></>}>
          <Field label={`Ricontattare ${pName(pat(rec.q.pazienteId))} il`}><DatePicker value={rec.v} onChange={(e) => setRec({ ...rec, v: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  )
}
