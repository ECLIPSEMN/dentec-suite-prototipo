import { useMemo, useState } from 'react'
import { BellRing, Mail, MessageCircle, MessageSquare, Plus, Send } from 'lucide-react'
import { addMonths } from 'date-fns'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, EmptyState, Field, Modal, Select, Textarea } from '@/components/ui/base'
import type { Patient, Recall } from '@/domain/types'
import { fmtDate, fmtDateTime } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { uid } from '@/lib/utils'
import { PazMissing, useComm, useComms, usePaz, type Comm } from '../_paziente/shared'

const ESITI: { value: NonNullable<Recall['esito']>; label: string }[] = [{ value: 'prenotato', label: 'Appuntamento prenotato' }, { value: 'non_risponde', label: 'Non risponde' }, { value: 'richiamare', label: 'Da richiamare' }, { value: 'rifiuta', label: 'Rifiuta' }]
const MODELLI: Record<string, { oggetto: string; testo: (p: Patient) => string }> = {
  promemoria: { oggetto: 'Promemoria appuntamento', testo: (p) => `Gentile ${p.nome}, le ricordiamo il suo prossimo appuntamento presso Dentec Ginosa. Per modifiche contatti la segreteria.` },
  richiamo: { oggetto: 'Richiamo periodico', testo: (p) => `Gentile ${p.nome}, è il momento del suo controllo periodico. Prenoti il suo appuntamento chiamando la segreteria o rispondendo a questo messaggio.` },
  post: { oggetto: 'Indicazioni post-trattamento', testo: (p) => `Gentile ${p.nome}, come da indicazioni: eviti cibi molto caldi per 2 ore e, in caso di dolore persistente, ci contatti.` },
  libero: { oggetto: 'Comunicazione dallo studio', testo: () => '' },
}
const ICON = { SMS: <MessageSquare className="h-4 w-4" />, WhatsApp: <MessageCircle className="h-4 w-4" />, Email: <Mail className="h-4 w-4" /> }

export function PazRichiami() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const recalls = useStore((s) => s.recalls); const patchRecall = useStore((s) => s.patchRecall)
  const canRichiami = useCan('richiami') || useCan('paziente.edit'); const comms = useComm(p); const addComm = useComms((s) => s.add)
  const mine = useMemo(() => recalls.filter((r) => r.pazienteId === p.id).sort((a, b) => a.scadenza.localeCompare(b.scadenza)), [recalls, p.id])
  const [msg, setMsg] = useState(false); const [canale, setCanale] = useState<Comm['canale']>(p.contatto === 'Email' ? 'Email' : p.contatto === 'WhatsApp' ? 'WhatsApp' : 'SMS')
  const [mod, setMod] = useState('richiamo'); const [testo, setTesto] = useState('')
  const now = new Date().toISOString()
  const open = () => { setMod('richiamo'); setTesto(MODELLI.richiamo.testo(p)); setMsg(true) }
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Richiami attivi" actions={canRichiami && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { useStore.setState((s) => ({ recalls: [...s.recalls, { id: uid('rc'), pazienteId: p.id, tipo: 'Igiene', scadenza: addMonths(new Date(), 6).toISOString() }] })); toast('Richiamo di igiene programmato tra 6 mesi') }}>Richiamo igiene</Button>} pad={false}>
        {mine.length === 0 ? <EmptyState icon={<BellRing className="h-9 w-9" />} title="Nessun richiamo attivo" text="Programma un richiamo di igiene o di controllo per mantenere il paziente in cura." /> : (
          <ul className="divide-y divide-line">{mine.map((r) => { const late = r.scadenza < now && r.esito !== 'prenotato' && r.esito !== 'rifiuta'; return (
            <li key={r.id} className="space-y-2 px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-2"><div><div className="font-medium">{r.tipo}</div><div className="text-xs text-sub">scadenza {fmtDate(r.scadenza)}</div></div>{late ? <Badge tone="red">Scaduto</Badge> : r.esito === 'prenotato' ? <Badge tone="green">Prenotato</Badge> : <Badge tone="blue">In programma</Badge>}</div>
              {canRichiami ? <Select aria-label="Esito del richiamo" value={r.esito ?? ''} onChange={(e) => { patchRecall(r.id, { esito: (e.target.value || undefined) as Recall['esito'] }); toast('Esito del richiamo aggiornato') }}><option value="">Esito: da contattare</option>{ESITI.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Select> : r.esito && <div className="text-xs text-sub">Esito: {ESITI.find((x) => x.value === r.esito)?.label}</div>}
            </li>) })}</ul>
        )}
      </Card>
      <Card title="Storico comunicazioni" actions={canRichiami && <Button size="sm" variant="accent" icon={<Send className="h-3.5 w-3.5" />} onClick={open}>Invia messaggio</Button>} pad={false}>
        {comms.length === 0 ? <EmptyState icon={<MessageSquare className="h-9 w-9" />} title="Nessuna comunicazione" text="I messaggi inviati al paziente (SMS, WhatsApp, email) compariranno qui." /> : (
          <ul className="max-h-[560px] divide-y divide-line overflow-auto">{comms.map((c) => (
            <li key={c.id} className="flex gap-3 px-4 py-3 text-sm"><span className="mt-0.5 text-sub">{ICON[c.canale]}</span>
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{c.oggetto}</span><Badge>{c.canale}</Badge>{c.locale && <Badge tone="blue">Inviato ora</Badge>}</div><p className="text-xs text-sub">{c.testo}</p><div className="mt-0.5 text-[11px] text-sub">{fmtDateTime(c.data)} · {c.stato}</div></div></li>))}</ul>
        )}
        <p className="border-t border-line px-4 py-2 text-[11px] text-sub">Invio simulato: in produzione i messaggi partiranno dal gateway SMS/WhatsApp/email dello studio.</p>
      </Card>
      <Modal open={msg} onClose={() => setMsg(false)} title={`Invia messaggio a ${p.nome} ${p.cognome}`} footer={<><Button onClick={() => setMsg(false)}>Annulla</Button><Button variant="accent" disabled={!testo.trim()} icon={<Send className="h-4 w-4" />} onClick={() => { addComm({ pazienteId: p.id, canale, oggetto: MODELLI[mod].oggetto, testo: testo.trim() }); toast(`${canale} inviato a ${p.nome} ${p.cognome} (simulato)`, 'blue'); setMsg(false) }}>Invia</Button></>}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Canale"><Select value={canale} onChange={(e) => setCanale(e.target.value as Comm['canale'])}>{(['SMS', 'WhatsApp', 'Email'] as const).map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Modello"><Select value={mod} onChange={(e) => { setMod(e.target.value); setTesto(MODELLI[e.target.value].testo(p)) }}><option value="promemoria">Promemoria appuntamento</option><option value="richiamo">Richiamo periodico</option><option value="post">Indicazioni post-trattamento</option><option value="libero">Messaggio libero</option></Select></Field>
          </div>
          <Field label="Testo" hint={`Preferenza del paziente: ${p.contatto}${p.consensoMarketing ? '' : ' · consenso marketing assente: solo comunicazioni di cura'}`}><Textarea className="min-h-[110px]" value={testo} onChange={(e) => setTesto(e.target.value)} /></Field>
        </div>
      </Modal>
    </div>
  )
}
