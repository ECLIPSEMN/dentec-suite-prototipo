import { useMemo } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CalendarPlus, CalendarClock, Euro, FilePlus2, FlaskConical, Mail, NotebookPen, Phone, Wallet } from 'lucide-react'
import { useStore } from '@/store'
import { Avatar, Badge, Button, Tabs } from '@/components/ui/base'
import { ClinicalAlerts } from '@/components/domain/badges'
import { age, eur, fmtDateTime } from '@/lib/dates'
import { pName, staffColor, staffName, useCan } from '@/lib/helpers'
import { PazMissing, usePaz, usePazBalance } from '../_paziente/shared'

const TABS: { key: string; label: string; path: string }[] = [
  { key: 'panoramica', label: 'Panoramica', path: '' }, { key: 'anagrafica', label: 'Anagrafica e privacy', path: 'anagrafica' }, { key: 'anamnesi', label: 'Anamnesi', path: 'anamnesi' },
  { key: 'odontogramma', label: 'Odontogramma', path: 'odontogramma' }, { key: 'parodontale', label: 'Cartella parodontale', path: 'parodontale' }, { key: 'diario', label: 'Diario clinico', path: 'diario' },
  { key: 'piani', label: 'Piani e preventivi', path: 'piani' }, { key: 'imaging', label: 'Imaging e scansioni', path: 'imaging' }, { key: 'lavori', label: 'Lavori di laboratorio', path: 'lavori' },
  { key: 'documenti', label: 'Documenti e consensi', path: 'documenti' }, { key: 'pagamenti', label: 'Pagamenti', path: 'pagamenti' }, { key: 'richiami', label: 'Richiami e comunicazioni', path: 'richiami' },
]

export function PazienteLayout() {
  const p = usePaz(); const loc = useLocation(); const nav = useNavigate()
  const appointments = useStore((s) => s.appointments)
  const canAppt = useCan('agenda.edit'), canNote = useCan('clinica.note'), canPiani = useCan('piano.edit'), canPrev = useCan('preventivo.present'), canLab = useCan('lab.prescrivi'), canCassa = useCan('cassa')
  const bal = usePazBalance(p?.id ?? '')
  const next = useMemo(() => appointments.filter((a) => a.pazienteId === p?.id && a.inizio > new Date().toISOString() && !['annullato', 'non_presentato', 'da_riprogrammare'].includes(a.stato)).sort((a, b) => a.inizio.localeCompare(b.inizio))[0], [appointments, p?.id])
  if (!p) return <PazMissing />
  const base = `/clinica/pazienti/${p.id}`
  const rest = loc.pathname.slice(base.length).replace(/^\//, '').split('/')[0]
  const active = TABS.find((t) => t.path === rest)?.key ?? 'panoramica'
  const tabs = TABS.filter((t) => (t.key !== 'piani' || canPiani || canPrev) && (t.key !== 'pagamenti' || canCassa || canPiani))
  const showSaldo = canCassa || canPiani
  return (
    <div>
      <div className="sticky top-0 z-20 -mx-1 mb-4 border-b border-line bg-surface/95 px-1 pb-0 pt-1 backdrop-blur">
        <nav aria-label="Percorso" className="mb-1 text-xs text-sub"><Link to="/clinica/pazienti" className="hover:underline">Pazienti</Link> / <span>{pName(p)}</span></nav>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2 pb-2">
          <div className="flex items-center gap-3">
            <Avatar name={`${p.nome} ${p.cognome}`} color={staffColor(p.medicoId)} size={48} />
            <div>
              <h1 className="text-lg font-semibold leading-tight">{pName(p)} <span className="text-sm font-normal text-sub">· {age(p.nascita)} anni</span></h1>
              <div className="flex flex-wrap items-center gap-x-3 text-xs text-sub"><span className="font-mono">{p.cf}</span><span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{p.telefono}</span><span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" />{p.email}</span></div>
              <div className="text-xs text-sub">Medico referente: <b className="text-ink">{staffName(p.medicoId)}</b></div>
            </div>
          </div>
          <div className="min-w-[200px] flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5"><ClinicalAlerts alerts={p.alerts} /></div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {showSaldo && (bal.saldo > 0 ? <Badge tone="amber"><Wallet className="h-3 w-3" />Saldo aperto {eur(bal.saldo)}</Badge> : <Badge tone="green"><Euro className="h-3 w-3" />Saldo in pari</Badge>)}
              {next ? <Link to={`/clinica/agenda?appt=${next.id}`}><Badge tone="blue"><CalendarClock className="h-3 w-3" />Prossimo: {fmtDateTime(next.inizio)}</Badge></Link> : <Badge>Nessun appuntamento futuro</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {canAppt && <Link to={`/clinica/agenda?nuovo=1&paziente=${p.id}`}><Button size="sm" icon={<CalendarPlus className="h-3.5 w-3.5" />}>Nuovo appuntamento</Button></Link>}
            {canNote && <Button size="sm" icon={<NotebookPen className="h-3.5 w-3.5" />} onClick={() => nav(`${base}/diario?nuova=1`)}>Nuova nota</Button>}
            {canPiani && <Link to={`/clinica/preventivi?nuovo=1&paziente=${p.id}`}><Button size="sm" icon={<FilePlus2 className="h-3.5 w-3.5" />}>Nuovo preventivo</Button></Link>}
            {canLab && <Link to={`/clinica/prescrizione-lab?paziente=${p.id}`}><Button size="sm" icon={<FlaskConical className="h-3.5 w-3.5" />}>Prescrizione lab</Button></Link>}
            {canCassa && <Link to={`/clinica/cassa?incasso=1&paziente=${p.id}`}><Button size="sm" variant="accent" icon={<Euro className="h-3.5 w-3.5" />}>Incassa</Button></Link>}
          </div>
        </div>
        <Tabs value={active} onChange={(k) => nav(`${base}${TABS.find((t) => t.key === k)!.path ? '/' + TABS.find((t) => t.key === k)!.path : ''}`)} tabs={tabs.map((t) => ({ key: t.key, label: t.label }))} />
      </div>
      <Outlet />
    </div>
  )
}
