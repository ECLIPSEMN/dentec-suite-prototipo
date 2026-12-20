import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Banknote, CheckCircle2, FileText, Receipt } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, StatCard } from '@/components/ui/base'
import { PrintSheet } from '@/components/domain/misc'
import { InvoiceSheet } from '@/components/domain/docs'
import type { Doc, Patient, Payment } from '@/domain/types'
import { eur, fmtDate } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { NOW, PazMissing, usePaz, ACTIVE_QUOTE, altEseguito, altOf, altTotal, pazBalance } from '../_paziente/shared'

const lines = (d: Doc) => [{ desc: d.tipo === 'RICEVUTA' ? 'Prestazioni odontoiatriche (ricevuta)' : 'Prestazioni odontoiatriche', qty: 1, price: d.importo }]

export function PazPagamenti() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const quotes = useStore((s) => s.quotes); const payments = useStore((s) => s.payments); const inst = useStore((s) => s.installments); const allDocs = useStore((s) => s.docs)
  const pay = useStore((s) => s.payInstallment); const addPay = useStore((s) => s.addPayment); const addDoc = useStore((s) => s.addDoc); const patchDoc = useStore((s) => s.patchDoc)
  const canCassa = useCan('cassa')
  const [inc, setInc] = useState(false); const [fat, setFat] = useState(false); const [prev, setPrev] = useState<Doc | null>(null)
  const [f, setF] = useState({ importo: 0, metodo: 'POS' as Payment['metodo'], causale: '', quoteId: '' })
  const [nf, setNf] = useState({ tipo: 'FATTURA' as 'FATTURA' | 'RICEVUTA', importo: 0 })
  const bal = useMemo(() => pazBalance(quotes, payments, inst, p.id), [quotes, payments, inst, p.id])
  const docs = useMemo(() => allDocs.filter((d) => d.pazienteId === p.id && d.tipo !== 'DDT').sort((a, b) => b.data.localeCompare(a.data)), [allDocs, p.id])
  const fatturato = docs.filter((d) => d.stato !== 'bozza').reduce((t, d) => t + d.importo, 0)
  const plans = quotes.filter((q) => q.pazienteId === p.id && ACTIVE_QUOTE.includes(q.stato))
  const rate = inst.filter((i) => i.pazienteId === p.id).sort((a, b) => a.scadenza.localeCompare(b.scadenza))
  const mine = payments.filter((x) => x.pazienteId === p.id)
  const movs = [...mine.map((x) => ({ id: x.id, data: x.data, importo: x.importo, desc: x.causale, metodo: x.metodo })), ...rate.filter((r) => r.pagata).map((r) => ({ id: r.id, data: r.scadenza, importo: r.importo, desc: 'Rata pagata', metodo: '—' as string }))].sort((a, b) => b.data.localeCompare(a.data))
  const daFatturare = Math.max(0, bal.eseguito - fatturato)
  const now = new Date().toISOString()

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Preventivato (accettato)" value={eur(bal.preventivato)} />
        <StatCard label="Eseguito" value={eur(bal.eseguito)} />
        <StatCard label="Fatturato" value={eur(fatturato)} sub={daFatturare > 0 ? `${eur(daFatturare)} da fatturare` : undefined} tone={daFatturare > 0 ? 'amber' : undefined} />
        <StatCard label="Incassato" value={eur(bal.incassato)} tone="green" />
        <StatCard label="Saldo aperto" value={eur(bal.saldo)} tone={bal.saldo > 0 ? 'amber' : 'green'} sub={bal.rateAperte > 0 ? `${eur(bal.rateAperte)} in rate` : undefined} />
      </div>
      {canCassa && <div className="flex flex-wrap gap-2"><Button variant="accent" icon={<Banknote className="h-4 w-4" />} onClick={() => { setF({ importo: Math.round(bal.saldo), metodo: 'POS', causale: '', quoteId: plans[0]?.id ?? '' }); setInc(true) }}>Nuovo incasso</Button><Button icon={<Receipt className="h-4 w-4" />} onClick={() => { setNf({ tipo: 'FATTURA', importo: Math.round(daFatturare) }); setFat(true) }}>Emetti fattura o ricevuta</Button></div>}

      <Card title="Estratto conto per piano di cura" pad={false}>
        {plans.length === 0 ? <EmptyState icon={<FileText className="h-9 w-9" />} title="Nessun piano accettato" text="L’estratto conto compare dopo l’accettazione di un preventivo." /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-line bg-muted/40 text-left text-xs text-sub"><th className="px-4 py-2 font-medium">Piano</th><th className="text-right font-medium">Preventivato</th><th className="text-right font-medium">Eseguito</th><th className="text-right font-medium">Incassato (acconti/saldi)</th><th className="px-4 text-right font-medium">Residuo</th></tr></thead>
            <tbody>{plans.map((q) => { const a = altOf(q); const inc = payments.filter((x) => x.quoteId === q.id).reduce((t, x) => t + x.importo, 0); return <tr key={q.id} className="border-b border-line/60 last:border-0"><td className="px-4 py-2"><Link className="font-medium text-accent hover:underline" to={`/clinica/preventivi/${q.id}`}>{q.titolo}</Link><div className="text-xs text-sub">{a.nome} · acconto previsto {eur(a.acconto)}</div></td><td className="text-right tabular-nums">{eur(altTotal(a))}</td><td className="text-right tabular-nums">{eur(altEseguito(a))}</td><td className="text-right tabular-nums">{eur(inc)}</td><td className="px-4 text-right font-medium tabular-nums">{eur(Math.max(0, altTotal(a) - inc))}</td></tr> })}</tbody></table></div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Scadenziario rate" pad={false}>
          {rate.length === 0 ? <EmptyState title="Nessuna rata" text="Il paziente non ha un piano rateale." /> : (
            <ul className="divide-y divide-line">{rate.map((r) => { const late = !r.pagata && r.scadenza < now; return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm"><div className="flex-1"><div className="font-medium tabular-nums">{eur(r.importo)}</div><div className="text-xs text-sub">scadenza {fmtDate(r.scadenza)}</div></div>
                {r.pagata ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Pagata</Badge> : <>{late && <Badge tone="red">Scaduta{r.sollecitata ? ' · sollecitata' : ''}</Badge>}{canCassa && <Button size="sm" variant="accent" onClick={() => { pay(r.id); toast(`Rata di ${eur(r.importo)} incassata`) }}>Incassa</Button>}</>}</li>) })}</ul>
          )}
        </Card>
        <Card title="Incassi e acconti" pad={false}>
          {movs.length === 0 ? <EmptyState title="Nessun incasso" text="I pagamenti registrati compariranno qui." /> : <ul className="divide-y divide-line">{movs.map((m) => <li key={m.id} className="flex items-center justify-between px-4 py-2 text-sm"><div><div className="font-medium">{m.desc}</div><div className="text-xs text-sub">{fmtDate(m.data)} · {m.metodo}</div></div><span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{eur(m.importo)}</span></li>)}</ul>}
        </Card>
      </div>

      <Card title="Fatture e ricevute" pad={false}>
        {docs.length === 0 ? <EmptyState title="Nessun documento fiscale" text="Fatture e ricevute emesse al paziente compariranno qui." /> : (
          <ul className="divide-y divide-line">{docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm"><div className="flex-1"><div className="font-medium">{d.tipo === 'RICEVUTA' ? 'Ricevuta' : 'Fattura'} {d.numero}</div><div className="text-xs text-sub">{fmtDate(d.data)}</div></div>
              <span className="tabular-nums">{eur(d.importo)}</span><Badge tone={d.stato === 'bozza' ? 'amber' : d.stato === 'pagata' ? 'green' : 'blue'}>{d.stato === 'bozza' ? 'Bozza da emettere' : d.stato.replace('_', ' ')}</Badge>
              {d.stato === 'bozza' && canCassa && <Button size="sm" variant="accent" onClick={() => { patchDoc(d.id, { stato: 'emessa', numero: `FT ${docs.length + 150}/${new Date().getFullYear()}`, data: NOW() }); toast('Fattura emessa') }}>Emetti</Button>}
              <Button size="sm" onClick={() => setPrev(d)}>Anteprima</Button></li>))}</ul>
        )}
      </Card>

      <Modal open={inc} onClose={() => setInc(false)} title="Nuovo incasso" footer={<><Button onClick={() => setInc(false)}>Annulla</Button><Button variant="accent" disabled={f.importo <= 0} onClick={() => { addPay({ pazienteId: p.id, data: NOW(), importo: f.importo, metodo: f.metodo, causale: f.causale.trim() || 'Incasso', quoteId: f.quoteId || undefined }); toast(`Incasso di ${eur(f.importo)} registrato`); setInc(false) }}>Registra incasso</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Importo (€)"><Input type="number" min={0} value={f.importo} onChange={(e) => setF({ ...f, importo: Number(e.target.value) })} /></Field>
          <Field label="Metodo"><Select value={f.metodo} onChange={(e) => setF({ ...f, metodo: e.target.value as Payment['metodo'] })}>{['contanti', 'POS', 'bonifico', 'finanziamento'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
          <Field label="Piano di cura" className="sm:col-span-2"><Select value={f.quoteId} onChange={(e) => setF({ ...f, quoteId: e.target.value })}><option value="">Nessun piano (generico)</option>{plans.map((q) => <option key={q.id} value={q.id}>{q.titolo}</option>)}</Select></Field>
          <Field label="Causale" className="sm:col-span-2"><Input value={f.causale} placeholder="es. Acconto, Saldo seduta" onChange={(e) => setF({ ...f, causale: e.target.value })} /></Field>
        </div>
      </Modal>
      <Modal open={fat} onClose={() => setFat(false)} title="Emetti fattura o ricevuta" footer={<><Button onClick={() => setFat(false)}>Annulla</Button><Button variant="accent" disabled={nf.importo <= 0} onClick={() => {
        const doc: Omit<Doc, 'id'> = { tipo: nf.tipo, numero: `${nf.tipo === 'FATTURA' ? 'FT' : 'RC'} ${docs.length + 150}/${new Date().getFullYear()}`, data: NOW(), pazienteId: p.id, ordini: [], importo: nf.importo, stato: 'emessa' }
        const id = addDoc(doc); toast(`${nf.tipo === 'FATTURA' ? 'Fattura' : 'Ricevuta'} ${doc.numero} emessa`); setFat(false); setPrev({ ...doc, id })
      }}>Emetti e mostra anteprima</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Documento"><Select value={nf.tipo} onChange={(e) => setNf({ ...nf, tipo: e.target.value as 'FATTURA' | 'RICEVUTA' })}><option value="FATTURA">Fattura</option><option value="RICEVUTA">Ricevuta</option></Select></Field>
          <Field label="Importo (€)" hint={daFatturare > 0 ? `Eseguito non ancora fatturato: ${eur(daFatturare)}` : 'Nessun eseguito da fatturare'}><Input type="number" min={0} value={nf.importo} onChange={(e) => setNf({ ...nf, importo: Number(e.target.value) })} /></Field>
        </div>
      </Modal>
      {prev && <Modal wide open onClose={() => setPrev(null)} title={`${prev.tipo === 'RICEVUTA' ? 'Ricevuta' : 'Fattura'} ${prev.numero}`}><PrintSheet onClose={() => setPrev(null)}><InvoiceSheet doc={prev} lines={lines(prev)} patient={p} /></PrintSheet></Modal>}
    </div>
  )
}
