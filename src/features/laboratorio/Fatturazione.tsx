import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { CheckCircle2, FilePlus2, Landmark, Receipt, Send, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Card, EmptyState, Field, Select, StatCard, StatusPill, Tabs } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, useRole } from '@/lib/helpers'
import { eur, fmtDate } from '@/lib/dates'
import { ORDER_TYPE_LABEL } from '@/mocks/base'
import type { Doc, LabOrder } from '@/domain/types'
import { DocDrawer, DocPreview, DocStatusPill, nextNumber } from '@/features/amministrazione/_shared'
import { AXIS, CHART, ChartCard, TOOLTIP_STYLE, clinicPrice, deliveryDate, isDelivered, isDocOverdue, lastMonths, lk, monthKey, payDays, pct, useClients, useLocal } from './_gestione/shared'
import { addDays, parseISO } from 'date-fns'

const NO_S: Record<string, string> = {}

export function FatturazioneLab() {
  const orders = useStore((s) => s.orders); const docs = useStore((s) => s.docs); const quotes = useStore((s) => s.quotes); const patients = useStore((s) => s.patients)
  const { addDoc, patchDoc, patchOrder, log } = useStore.getState()
  const role = useRole(); const canInv = useCan('lab.fatture'); const openDrawer = useUI((s) => s.openDrawer); const clients = useClients()
  const [tab, setTab] = useState('esterni'); const esterni = clients.filter((c) => !c.interno)
  const [studio, setStudio] = useState('c1'); const months = useMemo(() => lastMonths(6), []); const [month, setMonth] = useState('tutti')
  const [period, setPeriod] = useState('90'); const [docId, setDocId] = useState<string | null>(null); const [prev, setPrev] = useState<Doc | null>(null)
  const [rcv, setRcv] = useLocal<Record<string, string>>(lk('sdi-ricevute'), NO_S); const [sFilter, setSFilter] = useState('')
  const ddtDate = (o: LabOrder) => docs.find((d) => d.id === o.ddtId)?.data ?? o.creato
  const showNames = ['titolare', 'resp_lab'].includes(role)
  const nameOf = (o: LabOrder) => (showNames ? patients.find((p) => p.id === o.pazienteId)?.cognome ?? o.pazienteCodice : o.pazienteCodice)

  const fatturabili = (cid: string) => orders.filter((o) => o.clienteId === cid && isDelivered(o) && o.ddtId && !o.fatturaId)
  const eligible = fatturabili(studio).filter((o) => month === 'tutti' || monthKey(ddtDate(o)) === month)
  const imponibile = eligible.reduce((a, o) => a + o.prezzo, 0)
  const inCorso = orders.filter((o) => o.clienteId === studio && ['in_consegna', 'in_prova'].includes(o.stato)).length
  const c = clients.find((x) => x.id === studio)

  const createInvoice = () => {
    if (!c || !eligible.length) return
    const d = new Date(); const numero = nextNumber(docs.filter((x) => x.tipo === 'FATTURA_LAB'), 'L')
    const id = addDoc({ tipo: 'FATTURA_LAB', numero, data: d.toISOString(), clienteId: c.id, ordini: eligible.map((o) => o.id), importo: imponibile, stato: 'emessa', scadenza: addDays(d, payDays(c.pagamento)).toISOString() })
    eligible.forEach((o) => patchOrder(o.id, { fatturaId: id }))
    log('Fattura riepilogativa lab emessa', `${numero} · ${c.nome}`, '/laboratorio/fatturazione'); toast(`Fattura ${numero} emessa a ${c.nome}: ${eur(imponibile)} su ${eligible.length} lavori`)
    setPrev({ id, tipo: 'FATTURA_LAB', numero, data: d.toISOString(), clienteId: c.id, ordini: eligible.map((o) => o.id), importo: imponibile, stato: 'emessa', scadenza: addDays(d, payDays(c.pagamento)).toISOString() })
  }
  const sendSdi = (d: Doc) => { patchDoc(d.id, { stato: 'inviata_sdi' }); setRcv((p) => ({ ...p, [d.id]: 'attesa' })); log('Fattura inviata a SDI (simulato)', d.numero, '/laboratorio/fatturazione'); toast(`Fattura ${d.numero} inviata a SDI (simulato)`, 'blue') }
  const receipt = (d: Doc) => { setRcv((p) => ({ ...p, [d.id]: 'consegnata' })); toast(`Ricevuta di consegna SDI per ${d.numero} (simulata)`) }
  const pay = (d: Doc) => { patchDoc(d.id, { stato: 'pagata' }); log('Fattura incassata', d.numero, '/laboratorio/fatturazione'); toast(`Fattura ${d.numero} segnata come incassata`) }

  const fl = docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId !== 'dentec')
  const sdiLabel = (d: Doc) => d.stato === 'bozza' ? { l: 'Non emessa', t: 'neutral' as const } : d.stato === 'emessa' ? { l: 'Da inviare', t: 'amber' as const } : d.stato === 'inviata_sdi' && rcv[d.id] !== 'consegnata' ? (rcv[d.id] ? { l: 'In attesa di ricevuta', t: 'blue' as const } : { l: 'Inviata a SDI', t: 'blue' as const }) : { l: 'Consegnata (ricevuta)', t: 'green' as const }
  const cStud = (id?: string) => clients.find((x) => x.id === id)?.nome ?? '—'
  const invCols: Col<Doc>[] = [
    { key: 'n', header: 'Fattura', sort: (d) => d.numero, render: (d) => <span className="font-medium">{d.numero}</span> },
    { key: 's', header: 'Studio', sort: (d) => cStud(d.clienteId), render: (d) => cStud(d.clienteId) },
    { key: 'd', header: 'Data', sort: (d) => d.data, render: (d) => fmtDate(d.data) },
    { key: 'l', header: 'Lavori', align: 'right', render: (d) => d.ordini.length || '—' },
    { key: 'i', header: 'Importo', align: 'right', sort: (d) => d.importo, render: (d) => eur(d.importo) },
    { key: 'sdi', header: 'Invio elettronico', render: (d) => { const x = sdiLabel(d); return <StatusPill label={x.l} tone={x.t} /> } },
    { key: 'st', header: 'Stato', render: (d) => <DocStatusPill doc={d} /> },
    { key: 'a', header: '', render: (d) => canInv ? (
      <span className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        {d.stato === 'emessa' && <Button size="sm" icon={<Send className="h-3.5 w-3.5" />} onClick={() => sendSdi(d)}>Invia a SDI</Button>}
        {d.stato === 'inviata_sdi' && rcv[d.id] !== 'consegnata' && <Button size="sm" onClick={() => receipt(d)}>Simula ricevuta</Button>}
      </span>) : null },
  ]
  const scadCols: Col<Doc>[] = [
    { key: 'n', header: 'Fattura', sort: (d) => d.numero, render: (d) => <span className="font-medium">{d.numero}</span> },
    { key: 's', header: 'Studio', sort: (d) => cStud(d.clienteId), render: (d) => cStud(d.clienteId) },
    { key: 'sc', header: 'Scadenza', sort: (d) => d.scadenza ?? '', render: (d) => (d.scadenza ? fmtDate(d.scadenza) : '—') },
    { key: 'g', header: 'Giorni', align: 'right', sort: (d) => (d.scadenza ? parseISO(d.scadenza).getTime() : 0), render: (d) => { if (!d.scadenza || d.stato === 'pagata') return '—'; const g = Math.round((parseISO(d.scadenza).getTime() - Date.now()) / 86400000); return <span className={g < 0 ? 'font-medium text-red-600' : ''}>{g < 0 ? `scaduta da ${-g} gg` : `tra ${g} gg`}</span> } },
    { key: 'i', header: 'Importo', align: 'right', sort: (d) => d.importo, render: (d) => eur(d.importo) },
    { key: 'st', header: 'Stato', render: (d) => <DocStatusPill doc={d} /> },
    { key: 'a', header: '', render: (d) => canInv && d.stato !== 'pagata' && d.stato !== 'bozza' ? <span className="flex justify-end" onClick={(e) => e.stopPropagation()}><Button size="sm" variant="accent" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => pay(d)}>Segna incassata</Button></span> : null },
  ]
  const grp = (d: Doc) => (d.stato === 'pagata' ? 'pagate' : isDocOverdue(d) ? 'scadute' : 'aperte')
  const sum = (f: (d: Doc) => boolean) => fl.filter(f).reduce((a, d) => a + d.importo, 0)

  /* interni */
  const since = period === 'all' ? 0 : Date.now() - Number(period) * 86400000
  const intOrders = orders.filter((o) => o.clienteId === 'dentec' && isDelivered(o) && !o.fatturaId && parseISO(deliveryDate(o)).getTime() >= since)
  const intRows = intOrders.map((o) => { const cp = clinicPrice(o, quotes); return { id: o.id, o, ricavo: cp.prezzo, costo: o.costoInterno, margine: cp.prezzo - o.costoInterno, stima: cp.fonte === 'stima' } })
  const tot = intRows.reduce((a, r) => ({ ricavo: a.ricavo + r.ricavo, costo: a.costo + r.costo }), { ricavo: 0, costo: 0 })
  const byType = Object.values(intRows.reduce<Record<string, { tipo: string; Ricavo: number; Costo: number }>>((a, r) => { const k = ORDER_TYPE_LABEL[r.o.tipo]; a[k] = a[k] ?? { tipo: k, Ricavo: 0, Costo: 0 }; a[k].Ricavo += r.ricavo; a[k].Costo += r.costo; return a }, {}))
  const addebiti = docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId === 'dentec')
  const emitAddebito = () => {
    if (!intRows.length) return
    const numero = nextNumber(addebiti, 'AI-')
    const id = addDoc({ tipo: 'FATTURA_LAB', numero, data: new Date().toISOString(), clienteId: 'dentec', ordini: intRows.map((r) => r.o.id), importo: tot.costo, stato: 'emessa' })
    intRows.forEach((r) => patchOrder(r.o.id, { fatturaId: id }))
    log('Addebito interno emesso', `${numero} · ${eur(tot.costo)}`, '/laboratorio/fatturazione'); toast(`Addebito interno ${numero}: ${eur(tot.costo)} verso la clinica Dentec`)
  }
  const intCols: Col<(typeof intRows)[number]>[] = [
    { key: 'c', header: 'Lavoro', sort: (r) => r.o.codice, render: (r) => <span className="font-medium">{r.o.codice}</span> },
    { key: 't', header: 'Tipo', render: (r) => `${ORDER_TYPE_LABEL[r.o.tipo]} · ${r.o.elementi.slice(0, 3).join('-')}` },
    { key: 'p', header: 'Paziente', render: (r) => nameOf(r.o) },
    { key: 'dt', header: 'Consegna', sort: (r) => deliveryDate(r.o), render: (r) => fmtDate(deliveryDate(r.o)) },
    { key: 'ric', header: 'Prezzo clinica', align: 'right', sort: (r) => r.ricavo, render: (r) => <>{eur(r.ricavo)}{r.stima && <span className="ml-1 text-xs text-sub">~</span>}</> },
    { key: 'co', header: 'Costo lab (addebito)', align: 'right', sort: (r) => r.costo, render: (r) => <b>{eur(r.costo)}</b> },
    { key: 'm', header: 'Margine', align: 'right', sort: (r) => r.margine, render: (r) => <span className={r.margine < 0 ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}>{eur(r.margine)}</span> },
  ]
  const selDoc = docs.find((d) => d.id === docId)

  return (
    <div>
      <PageHeader title="Fatturazione laboratorio" crumbs={[{ label: 'Laboratorio' }, { label: 'Fatturazione' }]} sub="Fatture riepilogative mensili agli studi, addebito interno alla clinica e scadenziario" />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Da fatturare (esterni)" value={eur(esterni.reduce((a, s) => a + fatturabili(s.id).reduce((x, o) => x + o.prezzo, 0), 0))} sub={`${esterni.reduce((a, s) => a + fatturabili(s.id).length, 0)} lavori con DDT`} icon={<FilePlus2 className="h-4 w-4" />} />
        <StatCard label="Da incassare" value={eur(sum((d) => grp(d) === 'aperte'))} sub="entro scadenza" icon={<Wallet className="h-4 w-4" />} />
        <StatCard label="Scadute" value={eur(sum((d) => grp(d) === 'scadute'))} tone={sum((d) => grp(d) === 'scadute') ? 'red' : undefined} sub={`${fl.filter((d) => grp(d) === 'scadute').length} fatture`} icon={<Receipt className="h-4 w-4" />} />
        <StatCard label="Addebito interno da emettere" value={eur(tot.costo)} sub={`${intRows.length} lavori della clinica`} icon={<Landmark className="h-4 w-4" />} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ key: 'esterni', label: 'Studi esterni' }, { key: 'interni', label: 'Clinica interna' }, { key: 'scad', label: 'Scadenziario incassi', count: fl.filter((d) => d.stato !== 'pagata').length }]} />

      {tab === 'esterni' && (
        <div className="space-y-4">
          <Card title="Nuova fattura riepilogativa" actions={<Badge tone="blue">dai DDT consegnati e non ancora fatturati</Badge>}>
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <Field label="Studio" className="w-72"><Select value={studio} onChange={(e) => setStudio(e.target.value)}>{esterni.map((s) => <option key={s.id} value={s.id}>{s.nome} ({fatturabili(s.id).length})</option>)}</Select></Field>
              <Field label="Mese (data DDT)" className="w-48"><Select value={month} onChange={(e) => setMonth(e.target.value)}><option value="tutti">Tutti i mesi</option>{months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</Select></Field>
              {canInv && <Button variant="accent" icon={<FilePlus2 className="h-4 w-4" />} disabled={!eligible.length} onClick={createInvoice}>Emetti fattura ({eur(imponibile)})</Button>}
            </div>
            {eligible.length === 0 ? <EmptyState title="Nessun lavoro da fatturare" text={inCorso ? `${inCorso} lavori di questo studio sono in consegna o in prova: saranno fatturabili dopo la consegna definitiva.` : 'Tutti i lavori consegnati di questo studio risultano già fatturati nel periodo scelto.'} /> : (
              <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs text-sub"><th className="py-2">DDT</th><th>Lavoro</th><th>Descrizione</th><th>Rif. paziente</th><th className="text-right">Importo</th></tr></thead>
                <tbody>{eligible.map((o) => <tr key={o.id} className="h-10 border-b border-line/70"><td>{docs.find((d) => d.id === o.ddtId)?.numero}</td><td className="font-medium">{o.codice}</td><td>{ORDER_TYPE_LABEL[o.tipo]} · {o.elementi.slice(0, 4).join('-')}</td><td>{o.pazienteCodice}</td><td className="text-right tabular-nums">{eur(o.prezzo)}</td></tr>)}
                  <tr className="h-10 font-semibold"><td colSpan={4} className="text-right">Imponibile · IVA 22% {eur(imponibile * 0.22)} · Totale</td><td className="text-right tabular-nums">{eur(imponibile * 1.22)}</td></tr></tbody></table>)}
          </Card>
          <div><h2 className="mb-2 text-sm font-semibold">Fatture emesse e invio elettronico</h2>
            <DataTable id="lab-fatt-emesse" rows={fl} cols={invCols} searchText={(d) => `${d.numero} ${cStud(d.clienteId)}`} onRowClick={(d) => setDocId(d.id)} pageSize={8}
              filters={[{ key: 'studio', label: 'Studio', options: esterni.map((s) => ({ value: s.id, label: s.nome })), test: (d, v) => d.clienteId === v }, { key: 'sdi', label: 'Invio', options: [{ value: 'emessa', label: 'Da inviare' }, { value: 'inviata_sdi', label: 'Inviata' }, { value: 'pagata', label: 'Consegnata/pagata' }], test: (d, v) => (v === 'pagata' ? d.stato === 'pagata' : d.stato === v) }]} /></div>
        </div>
      )}

      {tab === 'interni' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Periodo di consegna" className="w-56"><Select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="30">Ultimi 30 giorni</option><option value="60">Ultimi 60 giorni</option><option value="90">Ultimi 90 giorni</option><option value="all">Tutto</option></Select></Field>
            {canInv && <Button variant="accent" icon={<Landmark className="h-4 w-4" />} disabled={!intRows.length} onClick={emitAddebito}>Emetti addebito interno ({eur(tot.costo)})</Button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard label="Addebito alla clinica" value={eur(tot.costo)} sub="somma costo interno" /><StatCard label="Prezzo ricavato in clinica" value={eur(tot.ricavo)} sub="da preventivi / tariffario" />
            <StatCard label="Margine complessivo" value={eur(tot.ricavo - tot.costo)} tone="green" sub={`${pct(tot.ricavo - tot.costo, tot.ricavo)}% sul prezzo clinica`} /><StatCard label="Lavori" value={intRows.length} sub="consegnati e non addebitati" />
          </div>
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <DataTable id="lab-fatt-interni" rows={intRows} cols={intCols} searchText={(r) => `${r.o.codice} ${ORDER_TYPE_LABEL[r.o.tipo]}`} onRowClick={(r) => openDrawer({ kind: 'ordine', id: r.o.id })} pageSize={8} empty={<EmptyState title="Nessun lavoro da addebitare" text="Gli ordini della clinica consegnati compaiono qui fino all’emissione dell’addebito." />} />
            <ChartCard title="Costi e margini per tipo" height={290}>
              <ResponsiveContainer width="100%" height="100%"><BarChart data={byType}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="tipo" tick={AXIS} /><YAxis tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Legend /><Bar dataKey="Ricavo" fill={CHART.green} radius={[4, 4, 0, 0]} /><Bar dataKey="Costo" fill={CHART.indigo} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
            </ChartCard>
          </div>
          <Card title="Addebiti interni emessi" pad={false}>
            {addebiti.length === 0 ? <EmptyState title="Nessun addebito emesso" /> : <ul>{addebiti.map((d) => <li key={d.id} className="flex items-center gap-3 border-b border-line/70 px-4 py-2.5 text-sm last:border-0"><button className="font-medium hover:underline" onClick={() => setDocId(d.id)}>{d.numero}</button><span className="text-sub">{fmtDate(d.data)} · {d.ordini.length} lavori</span><b className="ml-auto">{eur(d.importo)}</b><DocStatusPill doc={d} />{canInv && d.stato !== 'pagata' && <Button size="sm" onClick={() => pay(d)}>Segna regolato</Button>}</li>)}</ul>}
          </Card>
        </div>
      )}

      {tab === 'scad' && (
        <div className="space-y-3">
          <div className="flex gap-3 text-sm"><Badge tone="red">Scadute {eur(sum((d) => grp(d) === 'scadute'))}</Badge><Badge tone="amber">Da incassare {eur(sum((d) => grp(d) === 'aperte'))}</Badge><Badge tone="green">Pagate {eur(sum((d) => grp(d) === 'pagate'))}</Badge></div>
          <DataTable id="lab-scadenziario" rows={fl.filter((d) => !sFilter || grp(d) === sFilter)} cols={scadCols} searchText={(d) => `${d.numero} ${cStud(d.clienteId)}`} onRowClick={(d) => setDocId(d.id)} pageSize={10}
            toolbar={<Select aria-label="Gruppo" value={sFilter} onChange={(e) => setSFilter(e.target.value)} className="w-auto"><option value="">Tutte</option><option value="scadute">Scadute</option><option value="aperte">Da incassare</option><option value="pagate">Pagate</option></Select>} />
        </div>
      )}
      <DocDrawer doc={selDoc} onClose={() => setDocId(null)} />
      {prev && <DocPreview doc={prev} onClose={() => setPrev(null)} />}
    </div>
  )
}
