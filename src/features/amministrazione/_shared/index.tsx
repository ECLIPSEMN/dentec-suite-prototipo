import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, CheckCircle2, Eye, FileMinus2, Send } from 'lucide-react'
import { Badge, Button, Drawer, KV, Modal, StatusPill, Timeline } from '@/components/ui/base'
import { DdtSheet, InvoiceSheet } from '@/components/domain/docs'
import { PrintSheet } from '@/components/domain/misc'
import type { Tone } from '@/domain/status'
import type { Doc, Patient } from '@/domain/types'
import { can } from '@/domain/roles'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { CLIENTS, ORDER_TYPE_LABEL } from '@/mocks/base'
import { eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { pName } from '@/lib/helpers'
import { useLocal, lk, isDocOverdue } from '@/features/laboratorio/_gestione/shared'

export const DOC_LABEL: Record<Doc['tipo'], string> = { DDT: 'DDT', FATTURA: 'Fattura clinica', FATTURA_LAB: 'Fattura laboratorio', RICEVUTA: 'Ricevuta', NOTA_CREDITO: 'Nota di credito' }
export const docArea = (d: Doc): 'clinica' | 'laboratorio' => (d.tipo === 'DDT' || d.tipo === 'FATTURA_LAB' ? 'laboratorio' : d.pazienteId ? 'clinica' : d.clienteId ? 'laboratorio' : 'clinica')
const STATE_LABEL: Record<Doc['stato'], string> = { bozza: 'Bozza', emessa: 'Emessa', inviata_sdi: 'Inviata a SDI', pagata: 'Pagata', scaduta: 'Scaduta', insoluta: 'Insoluta' }
const STATE_TONE: Record<Doc['stato'], Tone> = { bozza: 'neutral', emessa: 'amber', inviata_sdi: 'blue', pagata: 'green', scaduta: 'red', insoluta: 'red' }
export function DocStatusPill({ doc }: { doc: Doc }) {
  if (doc.tipo === 'DDT') return <StatusPill label="Emesso" tone="blue" />
  if (doc.tipo === 'NOTA_CREDITO') return <StatusPill label="Emessa" tone="neutral" />
  const over = doc.stato !== 'scaduta' && doc.stato !== 'insoluta' && isDocOverdue(doc)
  return <StatusPill label={over ? 'Scaduta' : STATE_LABEL[doc.stato]} tone={over ? 'red' : STATE_TONE[doc.stato]} />
}
export const AreaBadge = ({ doc }: { doc: Doc }) => (docArea(doc) === 'clinica' ? <Badge tone="green">Clinica</Badge> : <Badge tone="violet">Laboratorio</Badge>)

export function usePartyName() {
  const patients = useStore((s) => s.patients); const role = useStore((s) => s.role)
  const names = can(role, 'cassa') || can(role, 'paziente.view')
  return (d: Doc) => {
    if (d.clienteId) return CLIENTS.find((c) => c.id === d.clienteId)?.nome ?? '—'
    const p = patients.find((x) => x.id === d.pazienteId)
    return names ? pName(p) : p ? `Paziente ${p.id.toUpperCase()}` : '—'
  }
}
export const nextNumber = (docs: Doc[], prefix: string, year = new Date().getFullYear()) => {
  const n = docs.filter((d) => d.numero.startsWith(prefix)).map((d) => parseInt(d.numero.replace(/\D*(\d+).*/, '$1'), 10)).filter(Number.isFinite)
  return `${prefix}${(n.length ? Math.max(...n) : 0) + 1}${prefix === 'DDT ' ? '' : `/${year}`}`
}

export function useDocActions() {
  const patchDoc = useStore((s) => s.patchDoc); const addDoc = useStore((s) => s.addDoc); const log = useStore((s) => s.log); const docs = useStore((s) => s.docs)
  const [ncOf, setNcOf] = useLocal<Record<string, string>>(lk('nc-of'), {})
  return {
    ncOf,
    markPaid: (d: Doc) => { patchDoc(d.id, { stato: 'pagata' }); log('Documento segnato come pagato', d.numero, '/amministrazione/fatture'); toast(`${DOC_LABEL[d.tipo]} ${d.numero} segnata come pagata`) },
    sendSdi: (d: Doc) => { patchDoc(d.id, { stato: 'inviata_sdi' }); log('Fattura inviata a SDI (simulato)', d.numero, '/amministrazione/fatture'); toast(`Fattura ${d.numero} inviata a SDI (simulato)`, 'blue') },
    sendSts: (d: Doc) => { patchDoc(d.id, { tsInviato: true }); log('Spesa sanitaria inviata a STS (simulato)', d.numero, '/amministrazione/fatture'); toast(`Fattura ${d.numero} trasmessa al Sistema Tessera Sanitaria (simulato)`, 'blue') },
    creditNote: (d: Doc) => {
      const numero = nextNumber(docs.filter((x) => x.tipo === 'NOTA_CREDITO'), 'NC ')
      addDoc({ tipo: 'NOTA_CREDITO', numero, data: new Date().toISOString(), clienteId: d.clienteId, pazienteId: d.pazienteId, ordini: d.ordini, importo: d.importo, stato: 'emessa' })
      setNcOf((p) => ({ ...p, [d.id]: numero })); log('Nota di credito emessa', `${numero} su ${d.numero}`, '/amministrazione/fatture'); toast(`Nota di credito ${numero} emessa su ${d.numero}`, 'amber')
    },
  }
}

export function DocPreview({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const orders = useStore((s) => s.orders); const patients = useStore((s) => s.patients)
  const mine = orders.filter((o) => doc.ordini.includes(o.id))
  const patient: Patient | undefined = doc.pazienteId ? patients.find((p) => p.id === doc.pazienteId) : undefined
  const lines = mine.length && doc.tipo !== 'FATTURA'
    ? mine.map((o) => ({ desc: `${o.codice} · ${ORDER_TYPE_LABEL[o.tipo]} ${o.elementi.slice(0, 4).join('-')} (rif. ${o.pazienteCodice})`, qty: 1, price: o.prezzo }))
    : [{ desc: doc.tipo === 'FATTURA' || doc.pazienteId ? 'Prestazioni odontoiatriche e protesiche (piano di cura)' : 'Lavorazioni odontotecniche del periodo (riepilogo DDT)', qty: 1, price: doc.importo }]
  return (
    <Modal wide open onClose={onClose} title={`${DOC_LABEL[doc.tipo]} ${doc.numero}`}>
      <PrintSheet onClose={onClose}>
        {doc.tipo === 'DDT' ? <DdtSheet doc={doc} orders={mine} /> : <InvoiceSheet doc={doc} lines={lines} patient={patient} clientId={doc.clienteId} />}
      </PrintSheet>
    </Modal>
  )
}

/** Drawer completo di un documento: dati, azioni coerenti col ruolo, cronologia. */
export function DocDrawer({ doc, onClose, extra }: { doc: Doc | undefined; onClose: () => void; extra?: ReactNode }) {
  const role = useStore((s) => s.role); const activity = useStore((s) => s.activity)
  const party = usePartyName(); const act = useDocActions(); const nav = useNavigate()
  const [prev, setPrev] = useState(false)
  const timeline = useMemo(() => {
    if (!doc) return []
    const items: { id: string; when: string; who?: string; text: ReactNode; tone?: Tone }[] = [{ id: 'c', when: fmtDateTime(doc.data), text: `${DOC_LABEL[doc.tipo]} ${doc.numero} emesso`, tone: 'blue' }]
    if (doc.tipo === 'FATTURA_LAB' && ['inviata_sdi', 'pagata'].includes(doc.stato)) items.push({ id: 's', when: fmtDate(doc.data), text: 'Inviata a SDI — ricevuta di consegna (simulata)', tone: 'blue' })
    if (doc.tipo === 'FATTURA' && doc.tsInviato) items.push({ id: 't', when: fmtDate(doc.data), text: 'Spesa sanitaria trasmessa a STS (simulato)', tone: 'blue' })
    if (doc.scadenza) items.push({ id: 'sc', when: fmtDate(doc.scadenza), text: 'Scadenza di pagamento', tone: isDocOverdue(doc) ? 'red' : 'neutral' })
    if (doc.stato === 'pagata') items.push({ id: 'p', when: 'Registrato', text: 'Pagamento incassato', tone: 'green' })
    activity.filter((a) => a.entita.includes(doc.numero)).slice(0, 6).forEach((a) => items.push({ id: a.id, when: fmtDateTime(a.data), who: a.utente, text: a.azione, tone: 'neutral' }))
    return items
  }, [doc, activity])
  if (!doc) return null
  const canAct = can(role, 'amm.fatture') || can(role, 'lab.fatture')
  const fattura = doc.tipo === 'FATTURA' || doc.tipo === 'FATTURA_LAB'
  const open = ['emessa', 'inviata_sdi', 'scaduta', 'insoluta'].includes(doc.stato)
  return (
    <>
      <Drawer open onClose={onClose} width={500} title={<div className="flex items-center gap-2">{DOC_LABEL[doc.tipo]} {doc.numero}<DocStatusPill doc={doc} /></div>}
        footer={<>
          <Button icon={<Eye className="h-4 w-4" />} onClick={() => setPrev(true)}>Anteprima A4</Button>
          {canAct && fattura && open && <Button variant="accent" icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => act.markPaid(doc)}>Segna pagata</Button>}
          {canAct && doc.tipo === 'FATTURA_LAB' && doc.stato === 'emessa' && <Button icon={<Send className="h-4 w-4" />} onClick={() => act.sendSdi(doc)}>Invia a SDI</Button>}
          {canAct && doc.tipo === 'FATTURA' && !doc.tsInviato && doc.stato !== 'bozza' && <Button icon={<Send className="h-4 w-4" />} onClick={() => act.sendSts(doc)}>Invia a STS</Button>}
          {canAct && fattura && doc.stato !== 'bozza' && !act.ncOf[doc.id] && <Button icon={<FileMinus2 className="h-4 w-4" />} onClick={() => act.creditNote(doc)}>Nota di credito</Button>}
          {doc.pazienteId && can(role, 'paziente.view') && <Button variant="ghost" onClick={() => { onClose(); nav(`/clinica/pazienti/${doc.pazienteId}/pagamenti`) }}>Apri paziente</Button>}
        </>}>
        <div className="space-y-5">
          <dl className="divide-y divide-line">
            <KV k="Intestatario" v={party(doc)} /><KV k="Area" v={<AreaBadge doc={doc} />} /><KV k="Data" v={fmtDate(doc.data)} /><KV k="Importo" v={<b>{eur(doc.importo)}</b>} />
            {doc.scadenza && <KV k="Scadenza" v={fmtDate(doc.scadenza)} />}
            {doc.tipo === 'FATTURA' && <KV k="Sistema Tessera Sanitaria" v={doc.tsInviato ? <Badge tone="green">Trasmessa</Badge> : <Badge tone="amber">Da trasmettere</Badge>} />}
            {doc.tipo === 'FATTURA_LAB' && <KV k="Fatturazione elettronica" v={doc.stato === 'emessa' ? <Badge tone="amber">Da inviare</Badge> : <Badge tone="green">Inviata a SDI</Badge>} />}
            {doc.ordini.length > 0 && <KV k="Lavori collegati" v={`${doc.ordini.length}`} />}
            {act.ncOf[doc.id] && <KV k="Nota di credito" v={<Badge tone="amber"><Ban className="h-3 w-3" />{act.ncOf[doc.id]}</Badge>} />}
          </dl>
          {extra}
          <div><div className="mb-2 text-xs font-semibold text-sub">Cronologia</div><Timeline items={timeline} /></div>
        </div>
      </Drawer>
      {prev && <DocPreview doc={doc} onClose={() => setPrev(false)} />}
    </>
  )
}
