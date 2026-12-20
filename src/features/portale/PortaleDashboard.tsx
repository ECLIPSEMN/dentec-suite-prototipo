import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Bell, Boxes, CheckCircle2, ClipboardList, Eye, FlaskConical, MessageSquare, PackagePlus, PackageCheck, Reply } from 'lucide-react'
import { useStore } from '@/store'
import { EmptyState, StatCard } from '@/components/ui/base'
import { ago } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { OrderCard, PortalSection, READY, isActive, linkBtn, needsAction, useStudio, useStudioOrders } from './_ui/shared'

export function PortaleDashboard() {
  const { client, utente } = useStudio()
  const orders = useStudioOrders()
  const messages = useStore((s) => s.messages)
  const notifications = useStore((s) => s.notifications)

  const active = useMemo(() => orders.filter(isActive), [orders])
  const ids = useMemo(() => new Set(orders.map((o) => o.id)), [orders])
  const prove = active.filter((o) => o.stato === 'in_prova')
  const design = active.filter((o) => o.stato === 'design_approvazione' && o.designRichiesto)
  const sospesi = active.filter((o) => o.stato === 'sospeso')
  const pronti = active.filter((o) => READY.includes(o.stato))
  const inLavorazione = active.filter((o) => !needsAction(o) && !READY.includes(o.stato))
  const unread = useMemo(() => messages.filter((m) => m.contesto === 'ordine' && m.ruolo === 'lab' && !m.letto && ids.has(m.refId)), [messages, ids])
  const unreadByOrder = useMemo(() => {
    const map = new Map<string, number>(); unread.forEach((m) => map.set(m.refId, (map.get(m.refId) ?? 0) + 1)); return [...map.entries()]
  }, [unread])
  const notes = useMemo(() => notifications.filter((n) => {
    if (!n.destinatari.includes('esterno')) return false
    const m = n.link.match(/^\/portale\/ordini\/(.+)$/)
    if (m) return ids.has(m[1])
    return n.link.startsWith('/portale') || !n.link.startsWith('/')
  }).slice(0, 6), [notifications, ids])
  const todo = prove.length + design.length + sospesi.length

  const cta = (to: string, label: string, icon: React.ReactNode) => <Link to={to} className={linkBtn('accent')}>{icon}{label}</Link>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Buongiorno, {utente}</h1>
          <p className="text-sm text-sub">{client.nome} · {client.citta} · listino {client.listino === 'Personalizzato' ? 'personalizzato' : client.listino}</p>
        </div>
        <Link to="/portale/nuovo-ordine" className={cn(linkBtn('accent'), 'w-full sm:w-auto')}><PackagePlus className="h-4 w-4" aria-hidden />Nuovo ordine</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ordini attivi" value={active.length} icon={<ClipboardList className="h-4 w-4" aria-hidden />} />
        <StatCard label="Pronti / in consegna" value={pronti.length} tone={pronti.length ? 'green' : undefined} icon={<PackageCheck className="h-4 w-4" aria-hidden />} />
        <StatCard label="Da fare da te" value={todo} tone={todo ? 'amber' : undefined} sub="prove, design, chiarimenti" icon={<AlertCircle className="h-4 w-4" aria-hidden />} />
        <StatCard label="Messaggi non letti" value={unread.length} tone={unread.length ? 'blue' : undefined} icon={<MessageSquare className="h-4 w-4" aria-hidden />} />
      </div>

      {todo > 0 && (
        <PortalSection title="Richiedono la tua azione" count={todo} tone="amber" icon={<AlertCircle className="h-4 w-4" aria-hidden />}>
          <div className="grid gap-3 md:grid-cols-2">
            {prove.map((o) => <OrderCard key={o.id} o={o} actions={cta(`/portale/ordini/${o.id}`, 'Registra esito prova', <FlaskConical className="h-4 w-4" aria-hidden />)} />)}
            {design.map((o) => <OrderCard key={o.id} o={o} actions={cta(`/portale/ordini/${o.id}`, 'Approva il design', <Eye className="h-4 w-4" aria-hidden />)} />)}
            {sospesi.map((o) => <OrderCard key={o.id} o={o} actions={cta(`/portale/ordini/${o.id}`, 'Rispondi', <Reply className="h-4 w-4" aria-hidden />)} />)}
          </div>
        </PortalSection>
      )}

      {pronti.length > 0 && (
        <PortalSection title="Pronti o in consegna" count={pronti.length} icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />}>
          <div className="grid gap-3 md:grid-cols-2">{pronti.map((o) => <OrderCard key={o.id} o={o} />)}</div>
        </PortalSection>
      )}

      <PortalSection title="Ordini in lavorazione" count={inLavorazione.length} icon={<Boxes className="h-4 w-4" aria-hidden />}>
        {inLavorazione.length === 0
          ? <div className="rounded-lg border border-dashed border-line bg-surface"><EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Nessun ordine in lavorazione" text="Quando invii un lavoro al laboratorio lo vedrai qui con lo stato aggiornato." action={<Link to="/portale/nuovo-ordine" className={linkBtn('accent')}>Crea il primo ordine</Link>} /></div>
          : <div className="grid gap-3 md:grid-cols-2">{inLavorazione.map((o) => <OrderCard key={o.id} o={o} />)}</div>}
      </PortalSection>

      <div className="grid gap-5 md:grid-cols-2">
        <PortalSection title="Messaggi dal laboratorio" count={unread.length} icon={<MessageSquare className="h-4 w-4" aria-hidden />}>
          <div className="rounded-lg border border-line bg-surface shadow-card">
            {unreadByOrder.length === 0
              ? <EmptyState title="Nessun messaggio da leggere" text="Sei in pari con il laboratorio." />
              : <ul className="divide-y divide-line">{unreadByOrder.map(([id, n]) => {
                const o = orders.find((x) => x.id === id)!
                const last = [...unread].reverse().find((m) => m.refId === id)!
                return (
                  <li key={id}><Link to={`/portale/ordini/${id}`} className="flex min-h-14 items-start gap-3 px-3.5 py-3 hover:bg-muted/60">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{o.codice} · Paz. {o.pazienteCodice}{n > 1 && ` · ${n} messaggi`}</span><span className="line-clamp-2 text-sm text-sub">{last.testo}</span><span className="text-xs text-sub">{last.autore} · {ago(last.data)}</span></span>
                  </Link></li>
                )
              })}</ul>}
          </div>
        </PortalSection>

        <PortalSection title="Notifiche" count={notes.length} icon={<Bell className="h-4 w-4" aria-hidden />}>
          <div className="rounded-lg border border-line bg-surface shadow-card">
            {notes.length === 0
              ? <EmptyState title="Nessuna notifica" text="Gli aggiornamenti sui tuoi ordini compariranno qui." />
              : <ul className="divide-y divide-line">{notes.map((n) => (
                <li key={n.id}><Link to={n.link.startsWith('/portale') ? n.link : '/portale'} className="flex min-h-14 items-start gap-3 px-3.5 py-3 hover:bg-muted/60">
                  <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.letta ? 'bg-line' : n.tono === 'amber' ? 'bg-amber-500' : 'bg-accent')} aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{n.titolo}</span><span className="block text-sm text-sub">{n.testo}</span><span className="text-xs text-sub">{ago(n.data)}</span></span>
                </Link></li>))}</ul>}
          </div>
        </PortalSection>
      </div>
    </div>
  )
}
