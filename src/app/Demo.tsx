import { useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronLeft, Play, X } from 'lucide-react'
import { useStore, type Store } from '@/store'
import { PageHeader } from '@/components/domain/misc'
import { Button, Card } from '@/components/ui/base'
import { STAFF } from '@/mocks/base'
import { apptLabWarning } from '@/domain/sync'

export interface DemoStep { title: string; text: string; to: string; as?: string }
export interface DemoPath { id: string; title: string; desc: string; steps: DemoStep[] }

export function buildPaths(s: Store): DemoPath[] {
  const dentec = s.orders.filter((o) => o.clienteId === 'dentec')
  const ord = (st: string) => (s.orders.find((o) => o.clienteId === 'dentec' && o.stato === st) ?? dentec[0]).id
  const quote = s.quotes.find((q) => q.stato === 'presentato') ?? s.quotes[0]
  const pid = quote.pazienteId
  const sospeso = s.orders.find((o) => o.stato === 'sospeso' && o.clienteId !== 'dentec') ?? s.orders.find((o) => o.clienteId !== 'dentec')!
  const conflict = s.appointments.find((a) => { const o = s.orders.find((x) => x.id === a.labOrderId); return o && apptLabWarning(a, o).level === 'red' && new Date(a.inizio) > new Date() })
  const myOrder = s.orders.find((o) => o.tecnicoId === 'l1' && ['cad', 'accettato'].includes(o.stato)) ?? dentec[0]
  const todayAppt = s.appointments.find((a) => ['sala_attesa', 'arrivato'].includes(a.stato))
  return [
    { id: 'lavoro', title: 'Dal paziente al lavoro finito', desc: 'Prima visita, due piani alternativi, preventivo firmato, prescrizione al lab, CAD, produzione, prova con modifiche, consegna, cementazione e fattura.', steps: [
      { title: 'Scheda del paziente', text: 'Il fascicolo con alert clinici sempre visibili e cronologia unificata.', to: `/clinica/pazienti/${pid}`, as: 'd2' },
      { title: 'Odontogramma', text: 'Stato esistente, piano ed eseguito; da una selezione di denti si aggiunge una voce al piano.', to: `/clinica/pazienti/${pid}/odontogramma` },
      { title: 'Due piani alternativi a confronto', text: 'Es. «Impianto + corona» contro «Ponte», fianco a fianco.', to: `/clinica/pazienti/${pid}/piani` },
      { title: 'Preventivo firmato su tablet', text: 'Versioni, sconto motivato, acconto, rate, firma e stampa A4.', to: `/clinica/preventivi/${quote.id}` },
      { title: 'Prescrizione digitale al laboratorio', text: 'Sostituisce il cedolino: verifica di fattibilità e checklist che blocca l’invio se manca qualcosa.', to: `/clinica/prescrizione-lab?paziente=${pid}&quote=${quote.id}` },
      { title: 'Accettazione in laboratorio', text: 'L’ordine è già nella posta in arrivo: checklist di verifica e accettazione con tecnico e data promessa.', to: '/laboratorio/posta', as: 'l0' },
      { title: 'Progettazione CAD', text: 'Scheda lavoro con viewer 3D, file versionati e «Apri in CAD».', to: `/laboratorio/lavori/${ord('cad')}?tab=viewer`, as: 'l1' },
      { title: 'Design approvato dal medico', text: 'Il medico approva o chiede modifiche al progetto.', to: `/laboratorio/lavori/${ord('design_approvazione')}?tab=design`, as: 'd2' },
      { title: 'Produzione', text: 'Kanban per fase con limiti WIP e drag & drop.', to: '/laboratorio/produzione', as: 'l0' },
      { title: 'Prova in clinica con modifiche', text: 'Il medico registra l’esito della prova; il lavoro torna alla fase giusta.', to: `/laboratorio/lavori/${ord('in_prova')}?tab=prove`, as: 'd2' },
      { title: 'Rientro dal laboratorio', text: 'Lavoro rientrato con modifiche: torna in rifinitura.', to: `/laboratorio/lavori/${ord('rientrato')}`, as: 'l3' },
      { title: 'Consegna e cementazione', text: 'Appuntamento di cementazione collegato al lavoro: a seduta registrata la voce di piano risulta eseguita.', to: `/clinica/agenda`, as: 'd2' },
      { title: 'Fattura', text: 'La voce eseguita diventa fatturabile: pagamenti e fatture del paziente.', to: `/clinica/pazienti/${pid}/pagamenti`, as: 'r1' },
    ] },
    { id: 'esterno', title: 'Ordine da studio esterno', desc: 'Nuovo ordine dal portale, richiesta di chiarimenti, accettazione, consegna con DDT e fattura mensile.', steps: [
      { title: 'Portale dello studio', text: 'Layout dedicato, responsive; lo studio vede solo i propri ordini.', to: '/portale', as: 'ext_c1' },
      { title: 'Nuovo ordine guidato', text: 'Tipo, elementi, materiale e colore, STL con anteprima 3D, data e prezzo indicativo.', to: '/portale/nuovo-ordine', as: 'ext_c1' },
      { title: 'Richiesta di chiarimenti', text: 'Il laboratorio sospende l’ordine e la richiesta arriva allo studio.', to: `/laboratorio/posta`, as: 'l0' },
      { title: 'Lo studio risponde', text: 'Tracciamento con stepper, messaggi e chiarimenti.', to: `/portale/ordini/${sospeso.id}`, as: `ext_${sospeso.clienteId}` },
      { title: 'Accettazione', text: 'Assegnazione tecnico e data promessa.', to: '/laboratorio/posta', as: 'l0' },
      { title: 'Consegna con DDT', text: 'Giro consegne, DDT per studio e firma di ricevuta.', to: '/laboratorio/consegne', as: 'l0' },
      { title: 'Fattura mensile', text: 'Fattura riepilogativa dai DDT, invio elettronico simulato e scadenziario.', to: '/laboratorio/fatturazione', as: 'l0' },
    ] },
    { id: 'conflitto', title: 'Conflitto agenda-laboratorio', desc: 'Un lavoro in ritardo genera l’avviso; l’appuntamento viene riprogrammato e il laboratorio riceve la notifica.', steps: [
      { title: 'Agenda con avviso', text: 'Lo slot di prova/consegna mostra lo stato del lavoro e un avviso ambra/rosso.', to: conflict ? `/clinica/agenda?appt=${conflict.id}&data=${conflict.inizio.slice(0, 10)}` : '/clinica/agenda', as: 'd2' },
      { title: 'Stesso avviso nel fascicolo', text: 'Tab «Lavori di laboratorio» del paziente.', to: conflict ? `/clinica/pazienti/${conflict.pazienteId}/lavori` : '/clinica', as: 'd2' },
      { title: 'E nella scheda lavoro', text: 'Con il pulsante «Riprogramma appuntamento».', to: conflict?.labOrderId ? `/laboratorio/lavori/${conflict.labOrderId}` : '/laboratorio/lavori', as: 'l0' },
      { title: 'Riprogramma e notifica', text: 'Spostando l’appuntamento si aggiorna la scadenza del lavoro e il laboratorio viene notificato (campanella).', to: conflict ? `/clinica/agenda?appt=${conflict.id}&data=${conflict.inizio.slice(0, 10)}` : '/clinica/agenda', as: 'd2' },
      { title: 'Il laboratorio vede la notifica', text: 'Cronologia del lavoro con la riga di sincronizzazione.', to: conflict?.labOrderId ? `/laboratorio/lavori/${conflict.labOrderId}?tab=cronologia` : '/laboratorio/lavori', as: 'l0' },
    ] },
    { id: 'segreteria', title: 'Giornata della segreteria', desc: 'Arrivi, check-in, board della sala d’attesa, cassa e richiami da chiamare.', steps: [
      { title: 'Dashboard della segreteria', text: 'Arrivi, appuntamenti da confermare, buchi in agenda, richiami e incassi.', to: '/clinica', as: 'r1' },
      { title: 'Agenda del giorno', text: 'Promemoria SMS/WhatsApp, lista d’attesa, stato di ogni appuntamento.', to: '/clinica/agenda', as: 'r1' },
      { title: 'Check-in', text: 'Verifica anagrafica, anamnesi (> 12 mesi), consensi e saldo.', to: '/clinica/sala-attesa', as: 'r1' },
      { title: 'Board della sala d’attesa', text: 'Tempi di attesa e passaggio in poltrona.', to: '/clinica/sala-attesa', as: 'r1' },
      { title: 'Cassa', text: 'Incasso rapido, chiusura di cassa e invio STS simulato.', to: todayAppt ? `/clinica/cassa?incasso=1&paziente=${todayAppt.pazienteId}` : '/clinica/cassa', as: 'r1' },
      { title: 'Richiami da chiamare', text: 'Esito della chiamata e prenotazione diretta.', to: '/clinica/richiami', as: 'r1' },
    ] },
    { id: 'tecnico', title: 'Giornata del tecnico', desc: 'La mia coda, scheda lavoro, viewer 3D, apri in CAD, tempi e lotti, avanzamento di fase.', steps: [
      { title: 'La mia coda', text: 'Lavori assegnati ordinati per priorità e scadenza.', to: '/laboratorio/produzione/tecnici', as: 'l1' },
      { title: 'Apro il lavoro', text: 'Prescrizione completa con annotazioni del medico.', to: `/laboratorio/lavori/${myOrder.id}?tab=prescrizione`, as: 'l1' },
      { title: 'Viewer 3D', text: 'Rotazione, viste rapide, sovrapposizione arcate, misura, screenshot. Trascina un .stl reale per provarlo.', to: `/laboratorio/lavori/${myOrder.id}?tab=viewer`, as: 'l1' },
      { title: 'Apri in CAD', text: 'Simulazione dell’apertura in exocad/3Shape (integrazione futura).', to: `/laboratorio/lavori/${myOrder.id}?tab=file`, as: 'l1' },
      { title: 'Tempi e lotti', text: 'Cronometro di fase e materiali con lotto che scaricano il magazzino.', to: `/laboratorio/lavori/${myOrder.id}?tab=materiali`, as: 'l1' },
      { title: 'Avanzo la fase', text: 'Checklist della fase e passaggio alla successiva (con notifica al medico).', to: `/laboratorio/lavori/${myOrder.id}?tab=fasi`, as: 'l1' },
    ] },
  ]
}

function useGoto() {
  const nav = useNavigate(); const setRole = useStore((s) => s.setRole)
  return (st: DemoStep) => {
    if (st.as) { if (st.as.startsWith('ext_')) setRole('esterno', st.as); else { const m = STAFF.find((x) => x.id === st.as); if (m) setRole(m.ruolo, m.id) } }
    nav(st.to)
  }
}

export function DemoPage() {
  const s = useStore(); const goto = useGoto(); const paths = buildPaths(s)
  return (
    <div>
      <PageHeader title="Percorsi guidati" sub="Cinque scenari per mostrare ogni processo. Ogni passo porta alla schermata giusta; un banner discreto indica «Passo X di Y»." crumbs={[{ label: 'Dentec Suite' }, { label: 'Demo' }]} />
      <div className="grid gap-4 lg:grid-cols-2">
        {paths.map((p, i) => (
          <Card key={p.id} title={<span><span className="mr-2 text-sub">{i + 1}.</span>{p.title}</span>} actions={<Button variant="accent" size="sm" icon={<Play className="h-3.5 w-3.5" />} onClick={() => { s.setDemo({ path: p.id, step: 0 }); goto(p.steps[0]) }}>Avvia</Button>}>
            <p className="mb-3 text-sm text-sub">{p.desc}</p>
            <ol className="space-y-1.5">{p.steps.map((st, k) => <li key={k}><button onClick={() => { s.setDemo({ path: p.id, step: k }); goto(st) }} className="flex w-full items-start gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-muted"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">{k + 1}</span><span><span className="font-medium">{st.title}</span><span className="block text-xs text-sub">{st.text}</span></span></button></li>)}</ol>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function DemoBanner() {
  const s = useStore(); const goto = useGoto()
  if (!s.demo) return null
  const path = buildPaths(s).find((p) => p.id === s.demo!.path); if (!path) return null
  const k = s.demo.step; const st = path.steps[k]
  const go = (n: number) => { s.setDemo({ path: path.id, step: n }); goto(path.steps[n]) }
  return (
    <div role="region" aria-label="Percorso guidato" className="no-print fixed bottom-4 left-1/2 z-[75] flex w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-line bg-ink px-4 py-2.5 text-surface shadow-pop">
      <div className="min-w-0 flex-1"><div className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{path.title} · Passo {k + 1} di {path.steps.length}</div><div className="truncate text-sm font-medium">{st.title}</div><div className="hidden truncate text-xs opacity-70 sm:block">{st.text}</div></div>
      <button aria-label="Passo precedente" disabled={k === 0} onClick={() => go(k - 1)} className="rounded-md p-1.5 hover:bg-white/10 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
      {k < path.steps.length - 1 ? <button onClick={() => go(k + 1)} className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-white">Avanti<ArrowRight className="h-4 w-4" /></button> : <button onClick={() => s.setDemo(null)} className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white">Fine</button>}
      <button aria-label="Esci dal percorso" onClick={() => s.setDemo(null)} className="rounded-md p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
    </div>
  )
}
