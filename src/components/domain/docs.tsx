import type { ReactNode } from 'react'
import type { Doc, LabOrder, Patient, Quote } from '@/domain/types'
import { PrintHeader, QrLabel, Qr } from './misc'
import { CLIENTS, ORDER_TYPE_LABEL } from '@/mocks/base'
import { eur, fmtDate } from '@/lib/dates'
import { pName, staffName } from '@/lib/helpers'

const th = 'border border-slate-400 bg-slate-100 px-2 py-1 text-left text-[9pt]'
const td = 'border border-slate-300 px-2 py-1 text-[9.5pt]'
const Box = ({ title, children }: { title: string; children: ReactNode }) => <div className="mb-3 rounded border border-slate-400 p-2"><div className="mb-1 text-[8pt] font-bold uppercase text-slate-500">{title}</div><div className="text-[10pt]">{children}</div></div>

/** DDT (documento di trasporto) — layout A4. Per gli studi esterni il paziente è indicato solo con il codice. */
export function DdtSheet({ doc, orders }: { doc: Doc; orders: LabOrder[] }) {
  const c = CLIENTS.find((x) => x.id === doc.clienteId)
  return (
    <div>
      <PrintHeader title="Documento di trasporto" number={doc.numero.replace('DDT ', '')} />
      <div className="mb-4 grid grid-cols-2 gap-3"><Box title="Destinatario"><b>{c?.nome}</b><br />{c?.indirizzi[0]}<br />P.IVA {c?.piva ?? '—'}</Box><Box title="Dati trasporto">Data: {fmtDate(doc.data)}<br />Causale: Conto lavorazione / dispositivo su misura<br />Trasporto a cura: {c?.consegna === 'corriere' ? 'Corriere' : 'Ritiro del destinatario'}</Box></div>
      <table className="w-full border-collapse"><thead><tr><th className={th}>Codice</th><th className={th}>Descrizione</th><th className={th}>Elementi</th><th className={th}>Paziente (rif.)</th><th className={th}>Q.tà</th></tr></thead>
        <tbody>{orders.map((o) => <tr key={o.id}><td className={td}>{o.codice}</td><td className={td}>{ORDER_TYPE_LABEL[o.tipo]} — {o.materiale}, colore {o.colore}</td><td className={td}>{o.elementi.slice(0, 8).join(', ')}</td><td className={td}>{o.pazienteCodice}</td><td className={td}>1</td></tr>)}</tbody></table>
      <div className="mt-24 grid grid-cols-3 gap-6 text-[9pt]"><div className="border-t border-slate-500 pt-1">Firma mittente</div><div className="border-t border-slate-500 pt-1">Firma vettore</div><div className="border-t border-slate-500 pt-1">Firma per ricevuta</div></div>
    </div>
  )
}

/** Dichiarazione di conformità per dispositivo su misura — Reg. (UE) 2017/745, Allegato XIII. */
export function ConformitaSheet({ order }: { order: LabOrder }) {
  const c = CLIENTS.find((x) => x.id === order.clienteId)
  return (
    <div>
      <PrintHeader title="Dichiarazione di conformità" number={order.codice} />
      <p className="mb-3 text-[9.5pt]">Dichiarazione relativa a un <b>dispositivo su misura</b> ai sensi del Regolamento (UE) 2017/745, Allegato XIII.</p>
      <Box title="Fabbricante">Dentec Ginosa — Laboratorio odontotecnico<br />Via Bari 12, 74013 Ginosa (TA) · Responsabile: Antonio Pugliese</Box>
      <Box title="Prescrittore">{order.medicoNome}<br />{c?.nome} — {c?.indirizzi[0]}</Box>
      <Box title="Identificazione del dispositivo">Tipo: <b>{ORDER_TYPE_LABEL[order.tipo]}</b> · Elementi: {order.elementi.join(', ')}<br />Paziente (identificativo): <b>{order.pazienteCodice}</b> · Codice lavoro: <b>{order.codice}</b> · Data di fabbricazione: {fmtDate(order.stimata)}</Box>
      <div className="mb-3"><div className="mb-1 text-[8pt] font-bold uppercase text-slate-500">Materiali e lotti</div>
        <table className="w-full border-collapse"><thead><tr><th className={th}>Materiale</th><th className={th}>Lotto</th><th className={th}>Q.tà</th></tr></thead>
          <tbody>{(order.materiali.length ? order.materiali : [{ nome: order.materiale, lotto: '—', qta: 1, articoloId: '' }]).map((m, i) => <tr key={i}><td className={td}>{m.nome}</td><td className={td}>{m.lotto}</td><td className={td}>{m.qta}</td></tr>)}</tbody></table></div>
      <p className="mb-8 text-[9.5pt]">Si dichiara che il dispositivo è destinato esclusivamente al paziente identificato, è stato fabbricato secondo la prescrizione scritta del medico odontoiatra sopra indicato e soddisfa i requisiti generali di sicurezza e prestazione dell’Allegato I del Reg. (UE) 2017/745, ove applicabili.</p>
      <div className="flex items-end justify-between"><div className="text-[9.5pt]">Ginosa, {fmtDate(new Date())}<br /><br /><span className="border-t border-slate-500 pt-1">Il responsabile del laboratorio</span></div><Qr value={order.codice} size={70} /></div>
    </div>
  )
}

export function LabelSheet({ order }: { order: LabOrder }) {
  const c = CLIENTS.find((x) => x.id === order.clienteId)
  return (
    <div><div className="mb-2 text-[9pt] text-slate-500">Etichetta scatola — formato 90 × 40 mm (stampa su carta A4 per anteprima)</div>
      <QrLabel code={order.codice} line1={`${ORDER_TYPE_LABEL[order.tipo]} · ${order.elementi.slice(0, 5).join(',')}`} line2={`${c?.nome} — ${order.medicoNome}`} line3={`Paz. ${order.pazienteCodice} · colore ${order.colore} · scad. ${fmtDate(order.promessa)}`} /></div>
  )
}

export function InvoiceSheet({ doc, lines, patient, clientId }: { doc: Doc; lines: { desc: string; qty: number; price: number }[]; patient?: Patient; clientId?: string }) {
  const c = CLIENTS.find((x) => x.id === clientId)
  const imp = lines.reduce((a, l) => a + l.qty * l.price, 0)
  const sanitaria = !!patient
  const iva = sanitaria ? 0 : imp * 0.22
  return (
    <div>
      <PrintHeader title={doc.tipo === 'RICEVUTA' ? 'Ricevuta' : doc.tipo === 'NOTA_CREDITO' ? 'Nota di credito' : 'Fattura'} number={doc.numero} />
      <div className="mb-4 grid grid-cols-2 gap-3"><Box title="Intestatario">{patient ? <><b>{pName(patient)}</b><br />{patient.indirizzo}, {patient.citta}<br />C.F. {patient.cf}</> : <><b>{c?.nome}</b><br />{c?.indirizzi[0]}<br />P.IVA {c?.piva} · SDI {c?.sdi}</>}</Box><Box title="Documento">Data: {fmtDate(doc.data)}<br />Stato: {doc.stato.replace('_', ' ')}{doc.scadenza && <><br />Scadenza: {fmtDate(doc.scadenza)}</>}</Box></div>
      <table className="w-full border-collapse"><thead><tr><th className={th}>Descrizione</th><th className={th}>Q.tà</th><th className={th}>Prezzo</th><th className={th}>Importo</th></tr></thead>
        <tbody>{lines.map((l, i) => <tr key={i}><td className={td}>{l.desc}</td><td className={td}>{l.qty}</td><td className={td}>{eur(l.price)}</td><td className={td}>{eur(l.qty * l.price)}</td></tr>)}</tbody></table>
      <div className="mt-4 ml-auto w-64 text-[10pt]"><div className="flex justify-between"><span>Imponibile</span><span>{eur(imp)}</span></div><div className="flex justify-between"><span>{sanitaria ? 'IVA (esente art. 10 DPR 633/72)' : 'IVA 22%'}</span><span>{eur(iva)}</span></div><div className="flex justify-between border-t border-slate-600 pt-1 text-[12pt] font-bold"><span>Totale</span><span>{eur(imp + iva)}</span></div></div>
      {sanitaria && <p className="mt-6 text-[8.5pt] text-slate-600">Spesa sanitaria: i dati sono trasmessi al Sistema Tessera Sanitaria nel rispetto della normativa vigente (simulazione).</p>}
    </div>
  )
}

export function QuoteSheet({ quote, patient, altId }: { quote: Quote; patient?: Patient; altId?: string }) {
  const alt = quote.alternative.find((a) => a.id === (altId ?? quote.scelta)) ?? quote.alternative[0]
  const sub = alt.voci.reduce((a, v) => a + v.prezzo, 0); const tot = sub * (1 - alt.sconto / 100)
  return (
    <div>
      <PrintHeader title="Preventivo" number={`${quote.id.toUpperCase()}/v${quote.versione}`} />
      <div className="mb-4 grid grid-cols-2 gap-3"><Box title="Paziente">{patient ? <><b>{pName(patient)}</b><br />C.F. {patient.cf}</> : '—'}</Box><Box title="Dati">Data: {fmtDate(quote.creato)} · Valido fino al {fmtDate(quote.scadenza)}<br />Medico: {staffName(quote.medicoId)}<br />Piano: <b>{alt.nome}</b></Box></div>
      <table className="w-full border-collapse"><thead><tr><th className={th}>Fase</th><th className={th}>Prestazione</th><th className={th}>Denti</th><th className={th}>Importo</th></tr></thead>
        <tbody>{alt.voci.map((v) => <tr key={v.id}><td className={td}>{alt.fasi[v.fase] ?? '—'}</td><td className={td}>{v.voce}</td><td className={td}>{v.denti.join(', ') || '—'}</td><td className={td}>{eur(v.prezzo)}</td></tr>)}</tbody></table>
      <div className="mt-4 ml-auto w-72 text-[10pt]"><div className="flex justify-between"><span>Subtotale</span><span>{eur(sub)}</span></div>{alt.sconto > 0 && <div className="flex justify-between"><span>Sconto {alt.sconto}% {alt.scontoMotivo && `(${alt.scontoMotivo})`}</span><span>−{eur(sub - tot)}</span></div>}<div className="flex justify-between border-t border-slate-600 pt-1 text-[12pt] font-bold"><span>Totale</span><span>{eur(tot)}</span></div><div className="flex justify-between text-[9pt] text-slate-600"><span>Acconto</span><span>{eur(alt.acconto)}</span></div>{alt.rate > 0 && <div className="flex justify-between text-[9pt] text-slate-600"><span>{alt.rate} rate da</span><span>{eur(Math.round((tot - alt.acconto) / alt.rate))}</span></div>}</div>
      <div className="mt-20 grid grid-cols-2 gap-10 text-[9.5pt]"><div className="border-t border-slate-500 pt-1">Il medico</div><div className="border-t border-slate-500 pt-1">Per accettazione (firma del paziente){quote.firmato && <span className="ml-2 text-slate-500">firmato il {fmtDate(quote.firmato)}</span>}</div></div>
    </div>
  )
}

export function ConsentSheet({ patient, title, body }: { patient?: Patient; title: string; body?: string }) {
  return (
    <div>
      <PrintHeader title="Consenso informato" />
      <h2 className="mb-2 text-[13pt] font-semibold">{title}</h2>
      <p className="mb-3 text-[10pt]">Il/La sottoscritto/a <b>{patient ? pName(patient) : '________________'}</b>, nato/a il {patient ? fmtDate(patient.nascita) : '__/__/____'}, C.F. {patient?.cf ?? '________________'}, dichiara di essere stato/a informato/a in modo chiaro e comprensibile dal medico curante.</p>
      <p className="mb-3 text-[10pt]">{body ?? 'Sono stati illustrati la natura dell’intervento, le alternative terapeutiche, i benefici attesi, i rischi e le possibili complicanze, la necessità di controlli successivi e i comportamenti da seguire dopo la seduta. Il paziente ha potuto porre domande e ha ricevuto risposte soddisfacenti.'}</p>
      <p className="mb-16 text-[10pt]">Presta pertanto il proprio consenso libero e consapevole al trattamento proposto, e al trattamento dei dati personali ai sensi del Reg. (UE) 2016/679.</p>
      <div className="grid grid-cols-2 gap-10 text-[9.5pt]"><div className="border-t border-slate-500 pt-1">Il medico</div><div className="border-t border-slate-500 pt-1">Il paziente (firma)</div></div>
    </div>
  )
}
