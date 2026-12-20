import { useMemo, useState } from 'react'
import { Boxes, CheckCircle2, FileText, PackageCheck, PenLine, Printer, Tag, Truck, Undo2 } from 'lucide-react'
import { PageHeader, PrintSheet, SignaturePad } from '@/components/domain/misc'
import { DdtSheet, LabelSheet } from '@/components/domain/docs'
import { LateBadge } from '@/components/domain/badges'
import { Badge, Button, Card, EmptyState, Field, Modal, Select, StatCard, StatusPill, Tabs } from '@/components/ui/base'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, useRole } from '@/lib/helpers'
import { eur, fmtDate, sameDay } from '@/lib/dates'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import { allowedOrderTransitions, type OrderStatus } from '@/domain/machines'
import type { Doc, LabOrder } from '@/domain/types'
import { nextNumber } from '@/features/amministrazione/_shared'
import { lk, useClients, useLocal } from './_gestione/shared'

const NO_F: Record<string, string> = {}
const NO_R: Record<string, string> = {}

export function Consegne() {
  const orders = useStore((s) => s.orders); const docs = useStore((s) => s.docs)
  const { addDoc, patchOrder, setOrderStatus, orderEvent, log } = useStore.getState()
  const role = useRole(); const canDo = useCan('lab.consegne'); const openDrawer = useUI((s) => s.openDrawer); const clients = useClients()
  const [tab, setTab] = useState('giro'); const [studio, setStudio] = useState('')
  const [firme, setFirme] = useLocal<Record<string, string>>(lk('firme'), NO_F); const [ritiri, setRitiri] = useLocal<Record<string, string>>(lk('ritiri'), NO_R)
  const [ddtView, setDdtView] = useState<Doc | null>(null); const [labels, setLabels] = useState<LabOrder[] | null>(null); const [sign, setSign] = useState<{ doc: Doc; order?: LabOrder } | null>(null)
  const [sig, setSig] = useState<string | null>(null)
  const today = new Date()
  const ddtOf = (o: LabOrder) => docs.find((d) => d.id === o.ddtId)
  const can = (o: LabOrder, to: OrderStatus) => canDo && allowedOrderTransitions(o.stato, role).some((t) => t.to === to)

  const giro = useMemo(() => orders.filter((o) => ['pronto', 'in_consegna'].includes(o.stato) || (['consegnato', 'in_prova'].includes(o.stato) && sameDay(docs.find((d) => d.id === o.ddtId)?.data ?? '2000-01-01', today))), [orders, docs]) // eslint-disable-line react-hooks/exhaustive-deps
  const ritiriList = useMemo(() => orders.filter((o) => o.impronta === 'tradizionale' && ['inviato', 'in_verifica', 'sospeso', 'accettato'].includes(o.stato) && o.ritiroImpronta), [orders])
  const stateOf = (o: LabOrder): { label: string; tone: 'amber' | 'green' | 'blue' | 'violet' } => o.stato === 'pronto' ? (o.ddtId ? { label: 'Pronto', tone: 'green' } : { label: 'Da preparare', tone: 'amber' }) : o.stato === 'in_consegna' ? { label: 'In consegna', tone: 'blue' } : o.stato === 'in_prova' ? { label: 'Consegnato per prova', tone: 'violet' } : { label: 'Consegnato', tone: 'green' }
  const groups = clients.map((c) => ({ c, list: giro.filter((o) => o.clienteId === c.id) })).filter((g) => g.list.length)
  const needDdt = orders.filter((o) => ['pronto', 'in_consegna', 'consegnato', 'in_prova'].includes(o.stato) && !o.ddtId)

  const genDdt = (clienteId: string, list: LabOrder[]) => {
    const todo = list.filter((o) => !o.ddtId); if (!todo.length) return
    const numero = nextNumber(docs.filter((d) => d.tipo === 'DDT'), 'DDT ')
    const id = addDoc({ tipo: 'DDT', numero, data: new Date().toISOString(), clienteId, ordini: todo.map((o) => o.id), importo: todo.reduce((a, o) => a + o.prezzo, 0), stato: 'emessa' })
    todo.forEach((o) => { patchOrder(o.id, { ddtId: id }); orderEvent(o.id, `Emesso ${numero}`, 'nota') })
    log('DDT generato', numero, '/laboratorio/consegne'); toast(`${numero} generato per ${todo.length} lavor${todo.length === 1 ? 'o' : 'i'}`)
  }
  const deliver = (o: LabOrder, to: 'in_consegna' | 'in_prova' | 'consegnato') => { setOrderStatus(o.id, to, { nota: to === 'in_consegna' ? (clients.find((c) => c.id === o.clienteId)?.consegna === 'corriere' ? 'Affidato al corriere' : 'Ritiro in sede') : undefined }); toast(`${o.codice}: ${to === 'in_consegna' ? 'in consegna' : to === 'in_prova' ? 'consegnato per prova' : 'consegna definitiva registrata'}`, 'blue') }
  const saveSign = () => { if (!sign) return; setFirme((p) => ({ ...p, [sign.doc.id]: new Date().toISOString() })); sign.doc.ordini.forEach((id) => orderEvent(id, 'Firma di ricevuta acquisita (simulata)', 'nota')); log('Firma di ricevuta DDT', sign.doc.numero, '/laboratorio/consegne'); toast(`Firma di ricevuta registrata su ${sign.doc.numero}`); setSign(null); setSig(null) }

  const ddtDocs = docs.filter((d) => d.tipo === 'DDT' && (!studio || d.clienteId === studio)).sort((a, b) => b.data.localeCompare(a.data))
  const ddtGroups = clients.map((c) => ({ c, list: ddtDocs.filter((d) => d.clienteId === c.id) })).filter((g) => g.list.length)
  const nPrep = giro.filter((o) => o.stato === 'pronto' && !o.ddtId).length

  const OrderRow = ({ o }: { o: LabOrder }) => {
    const st = stateOf(o); const d = ddtOf(o); const needsTrial = o.prove.length > 0 && o.esiti.length === 0
    return (
      <li className="flex flex-wrap items-center gap-3 border-b border-line/70 px-4 py-2.5 last:border-0">
        <button className="min-w-[10rem] text-left" onClick={() => openDrawer({ kind: 'ordine', id: o.id })}><div className="text-sm font-medium">{o.codice} <LateBadge o={o} /></div><div className="text-xs text-sub">{ORDER_TYPE_LABEL[o.tipo]} · {o.elementi.slice(0, 4).join('-')} · rif. {o.pazienteCodice}</div></button>
        <StatusPill label={st.label} tone={st.tone} />
        <div className="text-xs text-sub">Promessa {fmtDate(o.promessa)}{d && <> · {d.numero}</>}{d && firme[d.id] && <Badge tone="green" className="ml-1">Firmato</Badge>}</div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Button size="sm" icon={<Tag className="h-3.5 w-3.5" />} onClick={() => setLabels([o])}>Etichetta</Button>
          {d && <Button size="sm" icon={<FileText className="h-3.5 w-3.5" />} onClick={() => setDdtView(d)}>DDT</Button>}
          {canDo && !o.ddtId && ['pronto', 'in_consegna'].includes(o.stato) && <Button size="sm" variant="accent" onClick={() => genDdt(o.clienteId, [o])}>Genera DDT</Button>}
          {can(o, 'in_consegna') && o.ddtId && <Button size="sm" variant="accent" icon={<Truck className="h-3.5 w-3.5" />} onClick={() => deliver(o, 'in_consegna')}>Metti in consegna</Button>}
          {can(o, 'in_prova') && (needsTrial || o.clienteId === 'dentec') && <Button size="sm" variant="accent" icon={<PackageCheck className="h-3.5 w-3.5" />} onClick={() => deliver(o, 'in_prova')}>Consegnato per prova</Button>}
          {can(o, 'consegnato') && o.stato === 'in_consegna' && <Button size="sm" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => deliver(o, 'consegnato')}>Consegna definitiva</Button>}
          {canDo && d && ['in_consegna', 'in_prova', 'consegnato'].includes(o.stato) && !firme[d.id] && <Button size="sm" icon={<PenLine className="h-3.5 w-3.5" />} onClick={() => setSign({ doc: d, order: o })}>Firma ricevuta</Button>}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader title="Consegne e logistica" crumbs={[{ label: 'Laboratorio' }, { label: 'Consegne' }]} sub="Giro del giorno, DDT, firme di ricevuta ed etichette" />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Da preparare" value={nPrep} tone={nPrep ? 'amber' : undefined} sub="pronti senza DDT" icon={<Boxes className="h-4 w-4" />} />
        <StatCard label="Pronti" value={giro.filter((o) => o.stato === 'pronto' && o.ddtId).length} tone="green" sub="con DDT, da spedire" />
        <StatCard label="In consegna" value={giro.filter((o) => o.stato === 'in_consegna').length} tone="blue" sub="in viaggio" icon={<Truck className="h-4 w-4" />} />
        <StatCard label="Ritiri impronte" value={ritiriList.filter((o) => !ritiri[o.id]).length} sub="impronte tradizionali da ritirare" icon={<Undo2 className="h-4 w-4" />} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'giro', label: 'Giro del giorno', count: giro.length }, { key: 'ddt', label: 'DDT per studio', count: docs.filter((d) => d.tipo === 'DDT').length }, { key: 'ritiri', label: 'Ritiri impronte', count: ritiriList.length }]} />

      {tab === 'giro' && (groups.length === 0 ? <Card><EmptyState icon={<Truck className="h-8 w-8" />} title="Nessuna consegna in programma" text="I lavori pronti compariranno qui, raggruppati per studio." /></Card> : (
        <div className="space-y-4">{groups.map(({ c, list }) => (
          <Card key={c.id} pad={false} title={<span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c.colore }} />{c.nome} <span className="text-xs font-normal text-sub">· {c.indirizzi[0]}</span></span>}
            actions={<><Badge tone={c.consegna === 'corriere' ? 'blue' : 'neutral'}>{c.consegna === 'corriere' ? 'Corriere' : 'Ritiro in sede'}</Badge>
              <Button size="sm" icon={<Tag className="h-3.5 w-3.5" />} onClick={() => setLabels(list)}>Etichette ({list.length})</Button>
              {canDo && list.some((o) => !o.ddtId) && <Button size="sm" variant="accent" onClick={() => genDdt(c.id, list)}>Genera DDT</Button>}</>}>
            <ul>{list.map((o) => <OrderRow key={o.id} o={o} />)}</ul>
          </Card>))}</div>))}

      {tab === 'ddt' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3"><Field className="w-64"><Select aria-label="Studio" value={studio} onChange={(e) => setStudio(e.target.value)}><option value="">Tutti gli studi</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Select></Field></div>
          {needDdt.length > 0 && canDo && (
            <Card title="Lavori senza DDT" actions={<Badge tone="amber">{needDdt.length}</Badge>}>
              <div className="flex flex-wrap gap-2">{clients.map((c) => ({ c, l: needDdt.filter((o) => o.clienteId === c.id) })).filter((x) => x.l.length).map(({ c, l }) => <Button key={c.id} size="sm" variant="accent" onClick={() => genDdt(c.id, l)}>Genera DDT · {c.nome} ({l.length})</Button>)}</div>
            </Card>)}
          {ddtGroups.length === 0 ? <Card><EmptyState title="Nessun DDT" text="Genera un DDT dal giro del giorno." /></Card> : ddtGroups.map(({ c, list }) => (
            <Card key={c.id} pad={false} title={c.nome} actions={<span className="text-xs text-sub">{list.length} DDT · {eur(list.reduce((a, d) => a + d.importo, 0))}</span>}>
              <table className="w-full text-sm"><thead><tr className="border-b border-line bg-muted/40 text-left text-xs text-sub"><th className="px-4 py-2">DDT</th><th className="px-4 py-2">Data</th><th className="px-4 py-2">Lavori</th><th className="px-4 py-2 text-right">Valore</th><th className="px-4 py-2">Ricevuta</th><th className="px-4 py-2" /></tr></thead>
                <tbody>{list.map((d) => (
                  <tr key={d.id} className="h-11 border-b border-line/70 last:border-0">
                    <td className="px-4 font-medium">{d.numero}</td><td className="px-4">{fmtDate(d.data)}</td>
                    <td className="px-4 text-xs text-sub">{d.ordini.map((id) => orders.find((o) => o.id === id)?.codice).filter(Boolean).join(', ')}</td>
                    <td className="px-4 text-right tabular-nums">{eur(d.importo)}</td>
                    <td className="px-4">{firme[d.id] ? <Badge tone="green">Firmata {fmtDate(firme[d.id])}</Badge> : <Badge tone="amber">In attesa</Badge>}</td>
                    <td className="px-4 text-right"><div className="flex justify-end gap-1.5"><Button size="sm" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => setDdtView(d)}>Anteprima</Button>{canDo && !firme[d.id] && <Button size="sm" icon={<PenLine className="h-3.5 w-3.5" />} onClick={() => setSign({ doc: d })}>Firma</Button>}</div></td>
                  </tr>))}</tbody></table>
            </Card>))}
        </div>
      )}

      {tab === 'ritiri' && (ritiriList.length === 0 ? <Card><EmptyState title="Nessun ritiro previsto" text="Le impronte tradizionali da ritirare presso gli studi compariranno qui." /></Card> : (
        <Card pad={false}><ul>{ritiriList.map((o) => { const c = clients.find((x) => x.id === o.clienteId); const done = ritiri[o.id]
          return (
            <li key={o.id} className="flex flex-wrap items-center gap-3 border-b border-line/70 px-4 py-3 last:border-0">
              <button className="min-w-[12rem] text-left" onClick={() => openDrawer({ kind: 'ordine', id: o.id })}><div className="text-sm font-medium">{o.codice} · {ORDER_TYPE_LABEL[o.tipo]}</div><div className="text-xs text-sub">{c?.nome} — {c?.indirizzi[0]}</div></button>
              <Badge tone="amber">Impronta tradizionale</Badge><span className="text-xs text-sub">Ritiro previsto {fmtDate(o.ritiroImpronta!)}</span>
              {done ? <Badge tone="green" className="ml-auto">Ritirata {fmtDate(done)}</Badge> : canDo && <Button size="sm" variant="accent" className="ml-auto" icon={<Undo2 className="h-3.5 w-3.5" />} onClick={() => { setRitiri((p) => ({ ...p, [o.id]: new Date().toISOString() })); orderEvent(o.id, 'Impronta tradizionale ritirata presso lo studio', 'nota'); log('Impronta ritirata', o.codice, `/laboratorio/lavori/${o.id}`); toast(`Impronta di ${o.codice} ritirata`) }}>Segna ritirata</Button>}
            </li>) })}</ul></Card>))}

      <Modal wide open={!!ddtView} onClose={() => setDdtView(null)} title={ddtView ? `Documento di trasporto ${ddtView.numero}` : ''}>
        {ddtView && <PrintSheet onClose={() => setDdtView(null)}><DdtSheet doc={ddtView} orders={orders.filter((o) => ddtView.ordini.includes(o.id))} />{firme[ddtView.id] && <p className="mt-4 text-[9pt] text-slate-600">Firma di ricevuta acquisita il {fmtDate(firme[ddtView.id])} (simulata).</p>}</PrintSheet>}
      </Modal>
      <Modal wide open={!!labels} onClose={() => setLabels(null)} title="Etichette scatola">
        {labels && <PrintSheet title={`Anteprima etichette (${labels.length})`} onClose={() => setLabels(null)}><div className="space-y-6">{labels.map((o) => <LabelSheet key={o.id} order={o} />)}</div></PrintSheet>}
      </Modal>
      <Modal open={!!sign} onClose={() => { setSign(null); setSig(null) }} title={sign ? `Firma di ricevuta · ${sign.doc.numero}` : ''} footer={<><Button onClick={() => { setSign(null); setSig(null) }}>Annulla</Button><Button variant="accent" disabled={!sig} onClick={saveSign}>Conferma firma</Button></>}>
        <p className="mb-3 text-sm text-sub">Il ricevente firma sul dispositivo. Nel prototipo la firma non viene archiviata: viene registrato solo l’esito e l’orario.</p>
        <SignaturePad onChange={setSig} />
      </Modal>
    </div>
  )
}
