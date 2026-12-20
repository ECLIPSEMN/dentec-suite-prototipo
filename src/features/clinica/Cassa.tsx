import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Banknote, CheckCircle2, FileText, Plus, Printer, ReceiptText, Send } from 'lucide-react'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, StatCard, StatusPill, Tabs, Textarea, Combobox } from '@/components/ui/base'
import { DataTable, type Col, type FilterDef } from '@/components/ui/DataTable'
import { PageHeader, PrintHeader, PrintSheet } from '@/components/domain/misc'
import { InvoiceSheet } from '@/components/domain/docs'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, pName } from '@/lib/helpers'
import { eur, fmtDate, fmtDateTime, sameDay } from '@/lib/dates'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { Doc, Installment, Payment } from '@/domain/types'
import type { Tone } from '@/domain/status'

const METODI: Payment['metodo'][] = ['contanti', 'POS', 'bonifico', 'finanziamento']
const METODO_L: Record<string, string> = { contanti: 'Contanti', POS: 'POS', bonifico: 'Bonifico', finanziamento: 'Finanziamento' }
const DOC_L: Record<string, string> = { FATTURA: 'Fattura', RICEVUTA: 'Ricevuta', NOTA_CREDITO: 'Nota di credito' }
const DOC_STATE: Record<Doc['stato'], { l: string; t: Tone }> = { bozza: { l: 'Bozza', t: 'neutral' }, emessa: { l: 'Emessa', t: 'blue' }, inviata_sdi: { l: 'Inviata SdI', t: 'blue' }, pagata: { l: 'Pagata', t: 'green' }, scaduta: { l: 'Scaduta', t: 'amber' }, insoluta: { l: 'Insoluta', t: 'red' } }
const CLIN_DOCS = ['FATTURA', 'RICEVUTA', 'NOTA_CREDITO']
const isToday = (d: string) => sameDay(d, new Date())

export function Cassa() {
  const allowed = useCan('cassa')
  const s = useStore(); const { openDrawer } = useUI()
  const [sp, setSp] = useSearchParams()
  const [tab, setTab] = useState('incassi')
  const [newPay, setNewPay] = useState(sp.get('incasso') === '1')
  const [print, setPrint] = useState<Doc | null>(null)
  const [payRata, setPayRata] = useState<Installment | null>(null)
  const [closePrint, setClosePrint] = useState(false)

  const patName = (id?: string) => pName(s.patients.find((p) => p.id === id))
  const todays = s.payments.filter((p) => isToday(p.data))
  const todayTot = todays.reduce((a, p) => a + p.importo, 0)
  const clinDocs = useMemo(() => s.docs.filter((d) => CLIN_DOCS.includes(d.tipo)), [s.docs])
  const now = new Date()
  const overdue = s.installments.filter((i) => !i.pagata && parseISO(i.scadenza) < now)
  const insolutiDocs = clinDocs.filter((d) => ['insoluta', 'scaduta'].includes(d.stato))
  const closedToday = s.activity.some((a) => a.azione === 'Chiusura di cassa' && isToday(a.data))
  const sollecitata = (doc: Doc) => s.activity.some((a) => a.azione === 'Sollecito fattura' && a.entita === doc.numero)

  if (!allowed) return <><PageHeader title="Cassa e fatturazione" /><Card><EmptyState title="Area riservata" text="La cassa è accessibile a segreteria, amministrazione e direzione." /></Card></>

  const closeModal = () => { setNewPay(false); if (sp.get('incasso')) { sp.delete('incasso'); sp.delete('paziente'); setSp(sp, { replace: true }) } }

  /* ─── Incassi ─── */
  const payCols: Col<Payment>[] = [
    { key: 'data', header: 'Data', render: (p) => fmtDateTime(p.data), sort: (p) => p.data },
    { key: 'paz', header: 'Paziente', render: (p) => patName(p.pazienteId), sort: (p) => patName(p.pazienteId) },
    { key: 'causale', header: 'Causale', render: (p) => p.causale },
    { key: 'metodo', header: 'Metodo', render: (p) => <Badge>{METODO_L[p.metodo]}</Badge> },
    { key: 'imp', header: 'Importo', render: (p) => <b>{eur(p.importo)}</b>, align: 'right', sort: (p) => p.importo },
  ]
  const payFilters: FilterDef<Payment>[] = [
    { key: 'periodo', label: 'Periodo', options: [{ value: 'oggi', label: 'Solo oggi' }, { value: '30', label: 'Ultimi 30 giorni' }], test: (p, v) => (v === 'oggi' ? isToday(p.data) : differenceInCalendarDays(now, parseISO(p.data)) <= 30) },
    { key: 'metodo', label: 'Metodo', options: METODI.map((m) => ({ value: m, label: METODO_L[m] })), test: (p, v) => p.metodo === v },
  ]

  /* ─── Fatture ─── */
  const docCols: Col<Doc>[] = [
    { key: 'num', header: 'Numero', render: (d) => <b>{d.numero}</b>, sort: (d) => d.numero },
    { key: 'tipo', header: 'Tipo', render: (d) => DOC_L[d.tipo] },
    { key: 'data', header: 'Data', render: (d) => fmtDate(d.data), sort: (d) => d.data },
    { key: 'paz', header: 'Paziente', render: (d) => patName(d.pazienteId) },
    { key: 'imp', header: 'Importo', render: (d) => (d.tipo === 'NOTA_CREDITO' ? `−${eur(d.importo)}` : eur(d.importo)), align: 'right', sort: (d) => d.importo },
    { key: 'stato', header: 'Stato', render: (d) => <StatusPill label={DOC_STATE[d.stato].l} tone={DOC_STATE[d.stato].t} /> },
    { key: 'ts', header: 'Tessera Sanitaria', render: (d) => d.tipo === 'NOTA_CREDITO' || d.stato === 'bozza' ? <span className="text-sub">—</span> : d.tsInviato ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Inviato</Badge> : <Button size="sm" onClick={(e) => { e.stopPropagation(); s.patchDoc(d.id, { tsInviato: true }); s.log('Invio dati al Sistema Tessera Sanitaria (simulato)', d.numero, '/clinica/cassa'); toast(`Dati di ${d.numero} inviati al Sistema TS (simulazione)`, 'blue') }}>Invia a STS</Button> },
    { key: 'az', header: '', render: (d) => (
      <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
        {d.stato === 'bozza' && <Button size="sm" variant="accent" onClick={() => { s.patchDoc(d.id, { stato: 'emessa', numero: d.numero === 'bozza' ? nextNumber(s.docs, d.tipo) : d.numero }); toast('Documento emesso') }}>Emetti</Button>}
        <Button size="sm" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => setPrint(d)}>Stampa</Button>
        {d.tipo === 'FATTURA' && d.stato !== 'bozza' && <Button size="sm" onClick={() => { const id = s.addDoc({ tipo: 'NOTA_CREDITO', numero: `NC ${nextNumber(s.docs, 'NOTA_CREDITO')}`, data: new Date().toISOString(), pazienteId: d.pazienteId, ordini: [], importo: d.importo, stato: 'emessa' }); s.log('Nota di credito emessa', d.numero, '/clinica/cassa'); toast(`Nota di credito emessa su fattura ${d.numero}`); openDrawer({ kind: 'fattura', id }) }}>Nota di credito</Button>}
      </span>) },
  ]
  const docFilters: FilterDef<Doc>[] = [
    { key: 'tipo', label: 'Tipo', options: Object.entries(DOC_L).map(([v, l]) => ({ value: v, label: l })), test: (d, v) => d.tipo === v },
    { key: 'stato', label: 'Stato', options: Object.entries(DOC_STATE).map(([v, x]) => ({ value: v, label: x.l })), test: (d, v) => d.stato === v },
    { key: 'ts', label: 'Tessera Sanitaria', options: [{ value: 'si', label: 'Inviato' }, { value: 'no', label: 'Da inviare' }], test: (d, v) => (v === 'si') === !!d.tsInviato },
  ]

  /* ─── Rate ─── */
  const rataState = (i: Installment) => (i.pagata ? 'pagata' : parseISO(i.scadenza) < now ? 'scaduta' : 'da_pagare')
  const rateCols: Col<Installment>[] = [
    { key: 'scad', header: 'Scadenza', render: (i) => fmtDate(i.scadenza), sort: (i) => i.scadenza },
    { key: 'paz', header: 'Paziente', render: (i) => patName(i.pazienteId), sort: (i) => patName(i.pazienteId) },
    { key: 'imp', header: 'Importo', render: (i) => eur(i.importo), align: 'right', sort: (i) => i.importo },
    { key: 'stato', header: 'Stato', render: (i) => { const st = rataState(i); return <StatusPill label={st === 'pagata' ? 'Pagata' : st === 'scaduta' ? 'Scaduta' : 'Da pagare'} tone={st === 'pagata' ? 'green' : st === 'scaduta' ? 'red' : 'neutral'} /> } },
    { key: 'soll', header: 'Sollecito', render: (i) => (i.sollecitata ? <Badge tone="amber">Sollecitata</Badge> : <span className="text-sub">—</span>) },
    { key: 'az', header: '', render: (i) => (i.pagata ? null : <Button size="sm" variant="accent" onClick={(e) => { e.stopPropagation(); setPayRata(i) }}>Incassa</Button>) },
  ]
  const rateFilters: FilterDef<Installment>[] = [{ key: 'stato', label: 'Stato', options: [{ value: 'da_pagare', label: 'Da pagare' }, { value: 'scaduta', label: 'Scadute' }, { value: 'pagata', label: 'Pagate' }], test: (i, v) => rataState(i) === v }]

  /* ─── Insoluti ─── */
  type Ins = { id: string; kind: 'Rata' | 'Fattura'; pazienteId?: string; importo: number; scadenza?: string; giorni: number; sollecitata: boolean; rata?: Installment; doc?: Doc }
  const insoluti: Ins[] = [
    ...overdue.map((i): Ins => ({ id: i.id, kind: 'Rata', pazienteId: i.pazienteId, importo: i.importo, scadenza: i.scadenza, giorni: differenceInCalendarDays(now, parseISO(i.scadenza)), sollecitata: !!i.sollecitata, rata: i })),
    ...insolutiDocs.map((d): Ins => ({ id: d.id, kind: 'Fattura', pazienteId: d.pazienteId, importo: d.importo, scadenza: d.scadenza ?? d.data, giorni: differenceInCalendarDays(now, parseISO(d.scadenza ?? d.data)), sollecitata: sollecitata(d), doc: d })),
  ]
  const sendReminder = (x: Ins) => {
    if (x.rata) useStore.setState((st) => ({ installments: st.installments.map((i) => (i.id === x.id ? { ...i, sollecitata: true } : i)) }))
    if (x.doc) s.log('Sollecito fattura', x.doc.numero, '/clinica/cassa')
    s.log('Sollecito di pagamento', patName(x.pazienteId), '/clinica/cassa')
    toast(`Sollecito inviato a ${patName(x.pazienteId)} (SMS/email simulati)`)
  }
  const insCols: Col<Ins>[] = [
    { key: 'paz', header: 'Paziente', render: (x) => patName(x.pazienteId), sort: (x) => patName(x.pazienteId) },
    { key: 'kind', header: 'Tipo', render: (x) => x.kind },
    { key: 'imp', header: 'Importo', render: (x) => <b>{eur(x.importo)}</b>, align: 'right', sort: (x) => x.importo },
    { key: 'scad', header: 'Scaduto il', render: (x) => (x.scadenza ? fmtDate(x.scadenza) : '—'), sort: (x) => x.scadenza ?? '' },
    { key: 'gg', header: 'Ritardo', render: (x) => <Badge tone={x.giorni > 30 ? 'red' : 'amber'}>{x.giorni} gg</Badge>, sort: (x) => x.giorni },
    { key: 'soll', header: 'Solleciti', render: (x) => (x.sollecitata ? <Badge tone="amber">Sollecitato</Badge> : <span className="text-sub">Da sollecitare</span>) },
    { key: 'az', header: '', render: (x) => <Button size="sm" onClick={(e) => { e.stopPropagation(); sendReminder(x) }}>{x.sollecitata ? 'Sollecita di nuovo' : 'Invia sollecito'}</Button> },
  ]

  /* ─── Chiusura ─── */
  const perMetodo = METODI.map((m) => ({ m, n: todays.filter((p) => p.metodo === m).length, tot: todays.filter((p) => p.metodo === m).reduce((a, p) => a + p.importo, 0) }))

  return (
    <div>
      <PageHeader title="Cassa e fatturazione" sub="Incassi, fatture, rate, insoluti e chiusura giornaliera."
        actions={<Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setNewPay(true)}>Nuovo incasso</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Incassato oggi" value={eur(todayTot)} sub={`${todays.length} operazioni`} icon={<Banknote className="h-4 w-4" />} tone="green" />
        <StatCard label="Fatture da inviare a STS" value={clinDocs.filter((d) => d.tipo !== 'NOTA_CREDITO' && d.stato !== 'bozza' && !d.tsInviato).length} sub="Sistema Tessera Sanitaria (simulato)" icon={<Send className="h-4 w-4" />} tone="amber" />
        <StatCard label="Rate scadute" value={overdue.length} sub={eur(overdue.reduce((a, i) => a + i.importo, 0))} icon={<ReceiptText className="h-4 w-4" />} tone={overdue.length ? 'red' : undefined} onClick={() => setTab('insoluti')} />
        <StatCard label="Chiusura di cassa" value={closedToday ? 'Chiusa' : 'Aperta'} sub="giornata corrente" tone={closedToday ? 'green' : 'neutral'} onClick={() => setTab('chiusura')} />
      </div>
      <Tabs value={tab} onChange={setTab} className="mb-4" tabs={[{ key: 'incassi', label: 'Incassi', count: todays.length }, { key: 'fatture', label: 'Fatture e ricevute', count: clinDocs.length }, { key: 'rate', label: 'Rate', count: s.installments.filter((i) => !i.pagata).length }, { key: 'insoluti', label: 'Insoluti', count: insoluti.length }, { key: 'chiusura', label: 'Chiusura di cassa' }]} />

      {tab === 'incassi' && <DataTable id="cassa-incassi" rows={s.payments} cols={payCols} filters={payFilters} searchText={(p) => `${patName(p.pazienteId)} ${p.causale}`} views={[{ name: 'Oggi', filters: { periodo: 'oggi' } }]}
        onRowClick={(p) => openDrawer({ kind: 'paziente', id: p.pazienteId })} empty={<EmptyState icon={<Banknote className="h-8 w-8" />} title="Nessun incasso" text="Registra il primo incasso della giornata." action={<Button variant="accent" onClick={() => setNewPay(true)}>Nuovo incasso</Button>} />} />}
      {tab === 'fatture' && <><p className="mb-2 text-xs text-sub">La trasmissione al Sistema Tessera Sanitaria è simulata: in produzione avverrà tramite integrazione con il servizio ufficiale.</p>
        <DataTable id="cassa-fatture" rows={clinDocs} cols={docCols} filters={docFilters} searchText={(d) => `${d.numero} ${patName(d.pazienteId)} ${DOC_L[d.tipo]}`} onRowClick={(d) => openDrawer({ kind: 'fattura', id: d.id })} empty={<EmptyState icon={<FileText className="h-8 w-8" />} title="Nessun documento" />} /></>}
      {tab === 'rate' && <DataTable id="cassa-rate" rows={s.installments} cols={rateCols} filters={rateFilters} searchText={(i) => patName(i.pazienteId)} views={[{ name: 'Scadute', filters: { stato: 'scaduta' } }]} onRowClick={(i) => openDrawer({ kind: 'paziente', id: i.pazienteId })} empty={<EmptyState title="Nessuna rata" text="Le rate dei piani di cura compariranno qui." />} />}
      {tab === 'insoluti' && <DataTable id="cassa-insoluti" rows={insoluti} cols={insCols} searchText={(x) => patName(x.pazienteId)} pageSize={10}
        bulkActions={[{ label: 'Sollecita selezionati', run: (sel) => sel.forEach(sendReminder) }]} onRowClick={(x) => x.pazienteId && openDrawer({ kind: 'paziente', id: x.pazienteId })} empty={<EmptyState icon={<CheckCircle2 className="h-8 w-8" />} title="Nessun insoluto" text="Tutti i pagamenti sono in regola." />} />}
      {tab === 'chiusura' && (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <Card title={`Riepilogo del ${fmtDate(now)}`}>
            <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs text-sub"><th className="py-2">Metodo</th><th>Operazioni</th><th className="text-right">Totale</th></tr></thead>
              <tbody>{perMetodo.map((r) => <tr key={r.m} className="h-10 border-b border-line/60"><td>{METODO_L[r.m]}</td><td>{r.n}</td><td className="text-right tabular-nums">{eur(r.tot)}</td></tr>)}
                <tr className="h-11 font-semibold"><td colSpan={2}>Totale giornata</td><td className="text-right tabular-nums">{eur(todayTot)}</td></tr></tbody></table>
            {todays.length === 0 && <p className="mt-2 text-sm text-sub">Nessun incasso registrato oggi.</p>}
          </Card>
          <CloseCard cash={perMetodo.find((x) => x.m === 'contanti')?.tot ?? 0} closed={closedToday} onClose={(diff) => { s.log('Chiusura di cassa', `${fmtDate(now)} totale ${eur(todayTot)}${diff ? ` (differenza contanti ${eur(diff)})` : ''}`, '/clinica/cassa'); toast('Cassa chiusa per oggi') }} onPrint={() => setClosePrint(true)} />
        </div>
      )}

      <NewPaymentModal open={newPay} onClose={closeModal} initialPaz={sp.get('paziente') ?? ''} onDoc={(d) => setPrint(d)} />

      <Modal wide open={!!print} onClose={() => setPrint(null)} title={print ? `${DOC_L[print.tipo]} ${print.numero}` : ''}>
        {print && <PrintSheet onClose={() => setPrint(null)}><InvoiceSheet doc={print} patient={s.patients.find((p) => p.id === print.pazienteId)} lines={[{ desc: print.tipo === 'NOTA_CREDITO' ? 'Storno prestazioni odontoiatriche' : 'Prestazioni odontoiatriche', qty: 1, price: print.tipo === 'NOTA_CREDITO' ? -print.importo : print.importo }]} /></PrintSheet>}
      </Modal>
      <Modal open={!!payRata} onClose={() => setPayRata(null)} title="Incassa rata" footer={<RataFooter rata={payRata} onClose={() => setPayRata(null)} patName={patName} />}>
        {payRata && <p className="text-sm">Rata di <b>{eur(payRata.importo)}</b> di {patName(payRata.pazienteId)}, scadenza {fmtDate(payRata.scadenza)}.</p>}
      </Modal>
      <Modal wide open={closePrint} onClose={() => setClosePrint(false)} title="Chiusura di cassa">
        <PrintSheet onClose={() => setClosePrint(false)}>
          <PrintHeader title="Chiusura di cassa giornaliera" number={fmtDate(now)} />
          <table className="mb-4 w-full border-collapse text-[10pt]"><thead><tr><th className="border border-slate-400 bg-slate-100 px-2 py-1 text-left">Metodo</th><th className="border border-slate-400 bg-slate-100 px-2 py-1">N.</th><th className="border border-slate-400 bg-slate-100 px-2 py-1 text-right">Totale</th></tr></thead>
            <tbody>{perMetodo.map((r) => <tr key={r.m}><td className="border border-slate-300 px-2 py-1">{METODO_L[r.m]}</td><td className="border border-slate-300 px-2 py-1 text-center">{r.n}</td><td className="border border-slate-300 px-2 py-1 text-right">{eur(r.tot)}</td></tr>)}
              <tr className="font-bold"><td className="border border-slate-300 px-2 py-1" colSpan={2}>Totale</td><td className="border border-slate-300 px-2 py-1 text-right">{eur(todayTot)}</td></tr></tbody></table>
          <div className="mt-16 grid grid-cols-2 gap-10 text-[9.5pt]"><div className="border-t border-slate-500 pt-1">Operatore di cassa</div><div className="border-t border-slate-500 pt-1">Direzione</div></div>
        </PrintSheet>
      </Modal>
    </div>
  )
}

function nextNumber(docs: Doc[], tipo: Doc['tipo']) {
  const n = docs.filter((d) => d.tipo === tipo).length + 1
  return `${n + 150}/${new Date().getFullYear()}`
}

function CloseCard({ cash, closed, onClose, onPrint }: { cash: number; closed: boolean; onClose: (diff: number) => void; onPrint: () => void }) {
  const [counted, setCounted] = useState('')
  const diff = counted === '' ? 0 : Number(counted) - cash
  return (
    <Card title="Conferma chiusura">
      <p className="mb-3 text-sm text-sub">Contanti attesi a sistema: <b>{eur(cash)}</b></p>
      <Field label="Contanti contati in cassetto"><Input type="number" min={0} step="0.01" value={counted} onChange={(e) => setCounted(e.target.value)} /></Field>
      {counted !== '' && <p className={`mt-2 text-sm font-medium ${Math.abs(diff) < 0.01 ? 'text-emerald-600' : 'text-red-600'}`}>{Math.abs(diff) < 0.01 ? 'Quadra perfettamente.' : `Differenza: ${eur(diff)}`}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {closed ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Cassa già chiusa oggi</Badge> : <Button variant="accent" onClick={() => onClose(counted === '' ? 0 : diff)}>Conferma chiusura di cassa</Button>}
        <Button icon={<Printer className="h-4 w-4" />} onClick={onPrint}>Stampa riepilogo</Button>
      </div>
    </Card>
  )
}

function RataFooter({ rata, onClose, patName }: { rata: Installment | null; onClose: () => void; patName: (id?: string) => string }) {
  const s = useStore(); const [m, setM] = useState<Payment['metodo']>('POS')
  if (!rata) return null
  return <><Select className="w-40" aria-label="Metodo di pagamento" value={m} onChange={(e) => setM(e.target.value as Payment['metodo'])}>{METODI.map((x) => <option key={x} value={x}>{METODO_L[x]}</option>)}</Select><Button onClick={onClose}>Annulla</Button>
    <Button variant="accent" onClick={() => { s.payInstallment(rata.id); s.addPayment({ pazienteId: rata.pazienteId, data: new Date().toISOString(), importo: rata.importo, metodo: m, causale: `Rata del ${fmtDate(rata.scadenza)}` }); toast(`Rata di ${patName(rata.pazienteId)} incassata`); onClose() }}>Conferma incasso</Button></>
}

function NewPaymentModal({ open, onClose, initialPaz, onDoc }: { open: boolean; onClose: () => void; initialPaz: string; onDoc: (d: Doc) => void }) {
  const s = useStore()
  const [f, setF] = useState({ paz: initialPaz, importo: '', metodo: 'POS' as Payment['metodo'], causale: '', rate: '12', doc: 'ricevuta' as 'nessuno' | 'ricevuta' | 'fattura' })
  const [err, setErr] = useState('')
  const [lastPaz, setLastPaz] = useState(initialPaz)
  if (initialPaz !== lastPaz) { setLastPaz(initialPaz); setF((x) => ({ ...x, paz: initialPaz })) }
  const quoteOpen = s.quotes.find((q) => q.pazienteId === f.paz && ['in_corso', 'accettato', 'parziale'].includes(q.stato))
  const save = () => {
    const imp = Number(f.importo.replace(',', '.'))
    if (!f.paz) return setErr('Scegli il paziente.')
    if (!imp || imp <= 0) return setErr('Inserisci un importo valido.')
    if (!f.causale.trim()) return setErr('Indica la causale.')
    const causale = f.metodo === 'finanziamento' ? `${f.causale} (finanziamento in ${f.rate} rate)` : f.causale
    s.addPayment({ pazienteId: f.paz, data: new Date().toISOString(), importo: imp, metodo: f.metodo, causale, quoteId: quoteOpen?.id })
    if (f.doc !== 'nessuno') {
      const tipo = f.doc === 'fattura' ? 'FATTURA' : 'RICEVUTA'
      const d: Omit<Doc, 'id'> = { tipo, numero: nextNumber(s.docs, tipo), data: new Date().toISOString(), pazienteId: f.paz, ordini: [], importo: imp, stato: 'pagata', metodo: f.metodo }
      const id = s.addDoc(d); onDoc({ ...d, id })
    }
    toast(`Incasso di ${eur(imp)} registrato`)
    setF({ paz: '', importo: '', metodo: 'POS', causale: '', rate: '12', doc: 'ricevuta' }); setErr(''); onClose()
  }
  return (
    <Modal open={open} onClose={onClose} title="Nuovo incasso" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" onClick={save}>Registra incasso</Button></>}>
      <div className="space-y-3">
        <div><span className="mb-1 block text-xs font-medium text-sub">Paziente</span><Combobox placeholder="Cerca paziente…" value={f.paz} onChange={(v) => setF({ ...f, paz: v })} options={s.patients.map((p) => ({ value: p.id, label: pName(p), sub: p.citta }))} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Importo (€)"><Input type="number" min={0} step="0.01" value={f.importo} invalid={!!err && !Number(f.importo)} onChange={(e) => setF({ ...f, importo: e.target.value })} /></Field>
          <Field label="Metodo"><Select value={f.metodo} onChange={(e) => setF({ ...f, metodo: e.target.value as Payment['metodo'] })}>{METODI.map((m) => <option key={m} value={m}>{METODO_L[m]}</option>)}</Select></Field>
        </div>
        {f.metodo === 'finanziamento' && <Field label="Numero di rate"><Select value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })}>{['6', '12', '18', '24', '36'].map((r) => <option key={r}>{r}</option>)}</Select></Field>}
        <Field label="Causale"><Textarea value={f.causale} onChange={(e) => setF({ ...f, causale: e.target.value })} placeholder={quoteOpen ? `Es. Acconto ${quoteOpen.titolo}` : 'Es. Saldo prestazioni'} /></Field>
        <Field label="Documento fiscale"><Select value={f.doc} onChange={(e) => setF({ ...f, doc: e.target.value as typeof f.doc })}><option value="ricevuta">Emetti ricevuta</option><option value="fattura">Emetti fattura</option><option value="nessuno">Nessun documento ora</option></Select></Field>
        {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      </div>
    </Modal>
  )
}
