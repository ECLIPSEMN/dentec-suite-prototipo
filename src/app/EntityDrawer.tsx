import { useNavigate } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { useUI } from '@/store/ui'
import { useStore } from '@/store'
import { Button, Drawer, KV } from '@/components/ui/base'
import { ApptStatusPill, ClinicalAlerts, LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { StlThumb } from '@/components/domain/StlThumb'
import { age, eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { clientName, pName, staffName } from '@/lib/helpers'
import { ORDER_TYPE_LABEL, APPT_KIND_LABEL, CLIENTS } from '@/mocks/base'
import { apptLabWarning } from '@/domain/sync'
import { can } from '@/domain/roles'

/** Drawer di anteprima globale: un clic su un paziente/ordine/appuntamento/studio/fattura in una lista apre questo pannello. */
export function EntityDrawer() {
  const { drawer, openDrawer } = useUI(); const nav = useNavigate()
  const s = useStore()
  const close = () => openDrawer(null)
  const go = (to: string) => { close(); nav(to) }
  if (!drawer) return null

  if (drawer.kind === 'paziente') {
    const p = s.patients.find((x) => x.id === drawer.id); if (!p) return null
    const next = s.appointments.filter((a) => a.pazienteId === p.id && new Date(a.inizio) > new Date() && !['annullato', 'non_presentato'].includes(a.stato)).sort((a, b) => a.inizio.localeCompare(b.inizio))[0]
    const saldo = s.installments.filter((i) => i.pazienteId === p.id && !i.pagata).reduce((a, i) => a + i.importo, 0)
    const orders = s.orders.filter((o) => o.pazienteId === p.id)
    return (
      <Drawer open onClose={close} title={<div><div>{pName(p)}</div><div className="text-xs font-normal text-sub">{age(p.nascita)} anni · {p.citta}</div></div>}
        footer={can(s.role, 'paziente.view') ? <Button variant="accent" icon={<ExternalLink className="h-4 w-4" />} onClick={() => go(`/clinica/pazienti/${p.id}`)}>Apri scheda</Button> : undefined}>
        <div className="space-y-4">
          <ClinicalAlerts alerts={p.alerts} />
          <dl className="divide-y divide-line"><KV k="Codice fiscale" v={<span className="font-mono text-xs">{p.cf}</span>} /><KV k="Telefono" v={p.telefono} /><KV k="Email" v={p.email} /><KV k="Medico referente" v={staffName(p.medicoId)} />
            <KV k="Prossimo appuntamento" v={next ? fmtDateTime(next.inizio) : '—'} /><KV k="Saldo aperto (rate)" v={eur(saldo)} /><KV k="Ultimo accesso" v={p.ultimoAccesso ? fmtDate(p.ultimoAccesso) : '—'} /></dl>
          {orders.length > 0 && <div><div className="mb-1 text-xs font-semibold text-sub">Lavori di laboratorio</div><ul className="space-y-1.5">{orders.slice(0, 4).map((o) => <li key={o.id}><button onClick={() => go(`/laboratorio/lavori/${o.id}`)} className="flex w-full items-center justify-between rounded-md border border-line px-2.5 py-1.5 text-sm hover:bg-muted"><span>{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</span><OrderStatusPill s={o.stato} /></button></li>)}</ul></div>}
        </div>
      </Drawer>
    )
  }
  if (drawer.kind === 'ordine') {
    const o = s.orders.find((x) => x.id === drawer.id); if (!o) return null
    const ext = s.role === 'esterno'
    return (
      <Drawer open onClose={close} title={<div className="flex items-center gap-2">{o.codice}<OrderStatusPill s={o.stato} /></div>}
        footer={<Button variant="accent" icon={<ExternalLink className="h-4 w-4" />} onClick={() => go(ext ? `/portale/ordini/${o.id}` : `/laboratorio/lavori/${o.id}`)}>Apri scheda</Button>}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2"><OriginBadge clienteId={o.clienteId} /><LateBadge o={o} />{o.urgenza === 'urgente' && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">URGENTE</span>}</div>
          <div className="flex items-center gap-3"><StlThumb sample={o.files.find((f) => f.sample)?.sample} size={96} /><div className="text-sm"><div className="font-semibold">{ORDER_TYPE_LABEL[o.tipo]} · {o.elementi.slice(0, 6).join(', ')}</div><div className="text-sub">{o.materiale} · colore {o.colore}</div></div></div>
          <dl className="divide-y divide-line"><KV k="Studio / medico" v={`${clientName(o.clienteId)} — ${o.medicoNome}`} /><KV k="Paziente" v={o.pazienteId && !ext ? pName(s.patients.find((p) => p.id === o.pazienteId)) : o.pazienteCodice} /><KV k="Promessa" v={fmtDate(o.promessa)} /><KV k="Stimata" v={fmtDate(o.stimata)} /><KV k="Tecnico" v={staffName(o.tecnicoId)} /></dl>
          {o.alertClinici.length > 0 && <div className="rounded-md bg-red-50 p-2 text-xs font-medium text-red-800 dark:bg-red-950 dark:text-red-200">⚠ {o.alertClinici.join(' · ')}</div>}
        </div>
      </Drawer>
    )
  }
  if (drawer.kind === 'appuntamento') {
    const a = s.appointments.find((x) => x.id === drawer.id); if (!a) return null
    const p = s.patients.find((x) => x.id === a.pazienteId); const w = apptLabWarning(a, s.orders.find((o) => o.id === a.labOrderId))
    return (
      <Drawer open onClose={close} title={`${APPT_KIND_LABEL[a.tipo]} · ${p ? pName(p) : ''}`} footer={<Button variant="accent" onClick={() => go('/clinica/agenda')}>Apri in agenda</Button>}>
        <div className="space-y-3"><ApptStatusPill s={a.stato} />{p && <ClinicalAlerts alerts={p.alerts} />}
          <dl className="divide-y divide-line"><KV k="Quando" v={fmtDateTime(a.inizio)} /><KV k="Durata" v={`${a.durata} min`} /><KV k="Medico" v={staffName(a.medicoId)} /><KV k="Poltrona" v={a.poltrona} /></dl>
          {w.level !== 'ok' && <div className={`rounded-md p-2 text-sm ${w.level === 'red' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>{w.msg}</div>}</div>
      </Drawer>
    )
  }
  if (drawer.kind === 'studio') {
    const c = CLIENTS.find((x) => x.id === drawer.id); if (!c) return null
    return <Drawer open onClose={close} title={c.nome} footer={<Button variant="accent" onClick={() => go(`/laboratorio/clienti/${c.id}`)}>Apri scheda</Button>}>
      <dl className="divide-y divide-line"><KV k="Città" v={c.citta} /><KV k="P.IVA" v={c.piva ?? '—'} /><KV k="Listino" v={c.listino} /><KV k="Pagamento" v={c.pagamento} /><KV k="Fido" v={eur(c.fido)} /><KV k="Insoluti" v={eur(c.insoluti)} /><KV k="Approvazione design" v={c.approvazioneDesign ? 'Sì' : 'No'} /></dl></Drawer>
  }
  const d = s.docs.find((x) => x.id === drawer.id); if (!d) return null
  return <Drawer open onClose={close} title={`${d.tipo.replace('_', ' ')} ${d.numero}`} footer={<Button variant="accent" onClick={() => go(d.tipo === 'FATTURA' ? '/clinica/cassa' : '/laboratorio/fatturazione')}>Apri</Button>}>
    <dl className="divide-y divide-line"><KV k="Data" v={fmtDate(d.data)} /><KV k="Importo" v={eur(d.importo)} /><KV k="Stato" v={d.stato} /></dl></Drawer>
}
