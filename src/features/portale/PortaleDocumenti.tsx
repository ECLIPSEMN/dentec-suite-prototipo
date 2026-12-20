import { useMemo, useState, type ReactNode } from 'react'
import { Download, FileCheck2, FileText, Printer, Receipt, Truck } from 'lucide-react'
import { parseISO } from 'date-fns'
import { useStore } from '@/store'
import { Badge, Button, Card, EmptyState, FutureButton, Modal, StatCard, Tabs } from '@/components/ui/base'
import { PrintHeader, PrintSheet } from '@/components/domain/misc'
import { ConformitaSheet, DdtSheet, InvoiceSheet } from '@/components/domain/docs'
import type { Doc } from '@/domain/types'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import { eur, fmtDate } from '@/lib/dates'
import type { Tone } from '@/domain/status'
import { useStudio, useStudioOrders } from './_ui/shared'

const DOC_STATE: Record<Doc['stato'], { label: string; tone: Tone }> = {
  bozza: { label: 'Bozza', tone: 'neutral' }, emessa: { label: 'Emessa', tone: 'blue' }, inviata_sdi: { label: 'Inviata', tone: 'blue' },
  pagata: { label: 'Pagata', tone: 'green' }, scaduta: { label: 'Scaduta', tone: 'red' }, insoluta: { label: 'Insoluta', tone: 'red' },
}
type View = { kind: 'ddt'; doc: Doc } | { kind: 'conf'; orderId: string } | { kind: 'fattura'; doc: Doc } | { kind: 'estratto' } | null

export function PortaleDocumenti() {
  const { id: studio, client } = useStudio()
  const orders = useStudioOrders()
  const allDocs = useStore((s) => s.docs)
  const [tab, setTab] = useState('estratto')
  const [view, setView] = useState<View>(null)

  const docs = useMemo(() => allDocs.filter((d) => d.clienteId === studio), [allDocs, studio])
  const ddts = docs.filter((d) => d.tipo === 'DDT').sort((a, b) => (a.data < b.data ? 1 : -1))
  const fatture = docs.filter((d) => d.tipo === 'FATTURA_LAB').sort((a, b) => (a.data < b.data ? 1 : -1))
  const conformi = orders.filter((o) => ['consegnato', 'completato'].includes(o.stato))

  const overdue = (d: Doc) => ['scaduta', 'insoluta'].includes(d.stato) || (['emessa', 'inviata_sdi'].includes(d.stato) && !!d.scadenza && parseISO(d.scadenza) < new Date())
  const fatturato = fatture.reduce((a, d) => a + d.importo, 0)
  const incassato = fatture.filter((d) => d.stato === 'pagata').reduce((a, d) => a + d.importo, 0)
  const scaduto = fatture.filter(overdue).reduce((a, d) => a + d.importo, 0)
  const aperto = fatture.filter((d) => d.stato !== 'pagata' && d.stato !== 'bozza').reduce((a, d) => a + d.importo, 0)
  const fido = Math.max(0, client.fido - aperto)

  const linesOf = (d: Doc) => {
    const list = d.ordini.map((id) => orders.find((o) => o.id === id)).filter((o): o is NonNullable<typeof o> => !!o)
    return list.length
      ? list.map((o) => ({ desc: `${o.codice} — ${ORDER_TYPE_LABEL[o.tipo]} ${o.materiale} (el. ${o.elementi.slice(0, 6).join(', ')}) · paz. ${o.pazienteCodice}`, qty: 1, price: o.prezzo }))
      : [{ desc: 'Lavorazioni odontotecniche del periodo (dettaglio nell’estratto conto)', qty: 1, price: d.importo }]
  }
  const pill = (d: Doc) => <Badge tone={overdue(d) && d.stato !== 'pagata' ? 'red' : DOC_STATE[d.stato].tone}>{overdue(d) && !['scaduta', 'insoluta'].includes(d.stato) ? 'Scaduta' : DOC_STATE[d.stato].label}</Badge>

  const row = (key: string, icon: ReactNode, title: string, sub: string, right: ReactNode, open: () => void) => (
    <li key={key} className="flex flex-wrap items-center gap-3 p-3.5 sm:px-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{title}</span><span className="block truncate text-xs text-sub">{sub}</span></span>
      <span className="flex items-center gap-2">{right}<Button size="lg" icon={<Printer className="h-4 w-4" />} aria-label={`Apri anteprima: ${title}`} onClick={open}>Apri</Button></span>
    </li>
  )

  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Documenti</h1><p className="text-sm text-sub">DDT, dichiarazioni di conformità, fatture ed estratto conto di {client.nome}.</p></div>

      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'estratto', label: 'Estratto conto' }, { key: 'ddt', label: 'DDT', count: ddts.length }, { key: 'conf', label: 'Conformità', count: conformi.length }, { key: 'fatture', label: 'Fatture', count: fatture.length }]} />

      {tab === 'estratto' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Fatturato" value={eur(fatturato)} icon={<Receipt className="h-4 w-4" aria-hidden />} />
            <StatCard label="Incassato" value={eur(incassato)} tone="green" />
            <StatCard label="Scaduto" value={eur(scaduto)} tone={scaduto ? 'red' : undefined} sub={scaduto ? 'da regolarizzare' : 'nessun insoluto'} />
            <StatCard label="Fido residuo" value={eur(fido)} sub={`su ${eur(client.fido)} · ${client.pagamento}`} />
          </div>
          <Card title="Movimenti" actions={<><Button icon={<Printer className="h-4 w-4" />} onClick={() => setView({ kind: 'estratto' })}>Stampa estratto</Button><FutureButton tip="pagamento online con carta o bonifico istantaneo" icon={<Download className="h-4 w-4" />}>Paga online</FutureButton></>} pad={false}>
            {fatture.length === 0 ? <EmptyState title="Nessuna fattura" text="Le fatture emesse dal laboratorio compariranno qui." /> : (
              <ul className="divide-y divide-line">{fatture.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"><span><b>{d.numero}</b> <span className="text-sub">· {fmtDate(d.data)}{d.scadenza ? ` · scad. ${fmtDate(d.scadenza)}` : ''}</span></span><span className="flex items-center gap-2">{pill(d)}<b className="tabular-nums">{eur(d.importo)}</b></span></li>))}</ul>
            )}
          </Card>
        </div>
      )}

      {tab === 'ddt' && <Card pad={false}>{ddts.length === 0 ? <EmptyState icon={<Truck className="h-8 w-8" />} title="Nessun DDT" text="I documenti di trasporto compariranno alla spedizione dei lavori." /> :
        <ul className="divide-y divide-line">{ddts.map((d) => row(d.id, <Truck className="h-5 w-5" />, d.numero, `${fmtDate(d.data)} · ${d.ordini.length} lavor${d.ordini.length === 1 ? 'o' : 'i'}`, null, () => setView({ kind: 'ddt', doc: d })))}</ul>}</Card>}

      {tab === 'conf' && <Card pad={false}>{conformi.length === 0 ? <EmptyState icon={<FileCheck2 className="h-8 w-8" />} title="Nessuna dichiarazione" text="La dichiarazione di conformità è disponibile per gli ordini consegnati." /> :
        <ul className="divide-y divide-line">{conformi.map((o) => row(o.id, <FileCheck2 className="h-5 w-5" />, `Conformità ${o.codice}`, `${ORDER_TYPE_LABEL[o.tipo]} · paz. ${o.pazienteCodice} · ${o.medicoNome}`, null, () => setView({ kind: 'conf', orderId: o.id })))}</ul>}</Card>}

      {tab === 'fatture' && <Card pad={false}>{fatture.length === 0 ? <EmptyState icon={<FileText className="h-8 w-8" />} title="Nessuna fattura" text="Le fatture emesse dal laboratorio compariranno qui." /> :
        <ul className="divide-y divide-line">{fatture.map((d) => row(d.id, <Receipt className="h-5 w-5" />, `Fattura ${d.numero}`, `${fmtDate(d.data)}${d.scadenza ? ` · scadenza ${fmtDate(d.scadenza)}` : ''}`, <span className="flex items-center gap-2">{pill(d)}<b className="text-sm tabular-nums">{eur(d.importo)}</b></span>, () => setView({ kind: 'fattura', doc: d })))}</ul>}</Card>}

      <Modal wide open={!!view} onClose={() => setView(null)} title={view?.kind === 'ddt' ? `DDT ${view.doc.numero}` : view?.kind === 'conf' ? 'Dichiarazione di conformità' : view?.kind === 'fattura' ? `Fattura ${view.doc.numero}` : 'Estratto conto'}>
        {view?.kind === 'ddt' && <PrintSheet onClose={() => setView(null)}><DdtSheet doc={view.doc} orders={view.doc.ordini.map((id) => orders.find((o) => o.id === id)).filter((o): o is NonNullable<typeof o> => !!o)} /></PrintSheet>}
        {view?.kind === 'conf' && (() => { const o = orders.find((x) => x.id === view.orderId); return o ? <PrintSheet onClose={() => setView(null)}><ConformitaSheet order={o} /></PrintSheet> : null })()}
        {view?.kind === 'fattura' && <PrintSheet onClose={() => setView(null)}><InvoiceSheet doc={view.doc} lines={linesOf(view.doc)} clientId={studio} /></PrintSheet>}
        {view?.kind === 'estratto' && (
          <PrintSheet title="Estratto conto — anteprima A4" onClose={() => setView(null)}>
            <PrintHeader title="Estratto conto" />
            <div className="mb-4 text-[10pt]"><b>{client.nome}</b><br />{client.indirizzi[0]} · P.IVA {client.piva ?? '—'}<br />Pagamento: {client.pagamento} · Data: {fmtDate(new Date())}</div>
            <table className="w-full border-collapse text-[9.5pt]"><thead><tr>{['Documento', 'Data', 'Scadenza', 'Stato', 'Importo'].map((h) => <th key={h} className="border border-slate-400 bg-slate-100 px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{fatture.map((d) => <tr key={d.id}><td className="border border-slate-300 px-2 py-1">{d.numero}</td><td className="border border-slate-300 px-2 py-1">{fmtDate(d.data)}</td><td className="border border-slate-300 px-2 py-1">{d.scadenza ? fmtDate(d.scadenza) : '—'}</td><td className="border border-slate-300 px-2 py-1">{overdue(d) && d.stato !== 'pagata' ? 'Scaduta' : DOC_STATE[d.stato].label}</td><td className="border border-slate-300 px-2 py-1 text-right">{eur(d.importo)}</td></tr>)}</tbody></table>
            <div className="mt-4 ml-auto w-64 text-[10pt]">{([['Totale fatturato', fatturato], ['Incassato', incassato], ['Scaduto', scaduto], ['Fido residuo', fido]] as [string, number][]).map(([k, v]) => <div key={k} className="flex justify-between border-b border-slate-300 py-1"><span>{k}</span><b>{eur(v)}</b></div>)}</div>
          </PrintSheet>
        )}
      </Modal>
    </div>
  )
}
