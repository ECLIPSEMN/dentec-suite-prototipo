import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, Tooltip as RTooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { ArrowLeft, KeyRound, MapPin, Percent, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { LateBadge, OrderStatusPill, OriginBadge } from '@/components/domain/badges'
import { Badge, Button, Card, EmptyState, Field, Input, KV, Select, StatCard, Switch, Tabs, Timeline } from '@/components/ui/base'
import { DataTable, type Col } from '@/components/ui/DataTable'
import { useStore } from '@/store'
import { toast, useUI } from '@/store/ui'
import { useCan, useRole, staffName } from '@/lib/helpers'
import { ago, eur, fmtDate, fmtDateTime } from '@/lib/dates'
import { ORDER_TYPE_LABEL, PRICELISTS } from '@/mocks/base'
import type { LabOrder } from '@/domain/types'
import { AXIS, CHART, ChartCard, EST_NOTE, PALETTE, TOOLTIP_STYLE, accessList, clinicPrice, exposure, isDelivered, isLiveOrder, lastMonths, monthKey, overdueAmount, patchClientLocal, pct, useClientById, withEstimate } from './_gestione/shared'

const PAGAMENTI = ['Bonifico 30 gg d.f.f.m.', 'Bonifico 30 gg', 'Bonifico 60 gg', 'RiBa 60 gg', 'Anticipato']

export function ClienteDetail() {
  const { id } = useParams(); const nav = useNavigate(); const [sp, setSp] = useSearchParams()
  const c = useClientById(id)
  const orders = useStore((s) => s.orders); const docs = useStore((s) => s.docs); const quotes = useStore((s) => s.quotes); const ncs = useStore((s) => s.ncs); const patients = useStore((s) => s.patients); const activity = useStore((s) => s.activity)
  const log = useStore((s) => s.log); const openDrawer = useUI((s) => s.openDrawer); const canEdit = useCan('lab.clienti'); const role = useRole()
  const [group, setGroup] = useState<'paziente' | 'piano'>('paziente')
  const mine = useMemo(() => orders.filter((o) => o.clienteId === id), [orders, id])
  const live = mine.filter(isLiveOrder)
  const showNames = ['titolare', 'resp_lab', 'odontoiatra'].includes(role)
  const tab = sp.get('tab') ?? 'panoramica'
  const months = useMemo(() => lastMonths(6), [])

  const monthly = useMemo(() => {
    const cnt = withEstimate(months.map((m) => live.filter((o) => monthKey(o.creato) === m.key).length), `n${id}`)
    const val = withEstimate(months.map((m) => live.filter((o) => monthKey(o.creato) === m.key).reduce((a, o) => a + o.prezzo, 0)), `v${id}`)
    return months.map((m, i) => ({ mese: m.label, Lavori: cnt[i].v, Fatturato: val[i].v }))
  }, [months, live, id])
  const byType = useMemo(() => Object.entries(live.reduce<Record<string, number>>((a, o) => ({ ...a, [ORDER_TYPE_LABEL[o.tipo]]: (a[ORDER_TYPE_LABEL[o.tipo]] ?? 0) + 1 }), {})).map(([name, value]) => ({ name, value })), [live])
  const margin = useMemo(() => {
    const rows = new Map<string, { id: string; label: string; to?: string; ordini: number; ricavo: number; costo: number; stima: boolean }>()
    live.filter((o) => o.stato !== 'bozza').forEach((o) => {
      const cp = clinicPrice(o, quotes)
      const key = group === 'piano' ? cp.quoteId ?? 'senza' : o.pazienteId ?? 'nd'
      const q = quotes.find((x) => x.id === cp.quoteId); const p = patients.find((x) => x.id === o.pazienteId)
      const label = group === 'piano' ? (q ? `${q.titolo}` : 'Senza piano di cura') : p ? (showNames ? `${p.cognome} ${p.nome}` : o.pazienteCodice) : 'Non assegnato'
      const r = rows.get(key) ?? { id: key, label, to: group === 'piano' && q ? `/clinica/preventivi/${q.id}` : p && showNames ? `/clinica/pazienti/${p.id}/lavori` : undefined, ordini: 0, ricavo: 0, costo: 0, stima: false }
      r.ordini++; r.ricavo += cp.prezzo; r.costo += o.costoInterno; r.stima ||= cp.fonte === 'stima'; rows.set(key, r)
    })
    return [...rows.values()].map((r) => ({ ...r, margine: r.ricavo - r.costo }))
  }, [live, quotes, patients, group, showNames])
  const timeline = useMemo(() => {
    const codes = new Set(mine.map((o) => o.codice))
    const ev = mine.flatMap((o) => o.eventi.map((e) => ({ id: e.id, d: e.data, who: e.autore, text: <><Link className="font-medium text-accent hover:underline" to={`/laboratorio/lavori/${o.id}`}>{o.codice}</Link> — {e.testo}</> })))
    const ac = activity.filter((a) => codes.has(a.entita) || a.entita.includes(c?.nome ?? '§')).map((a) => ({ id: a.id, d: a.data, who: a.utente, text: <>{a.azione} — {a.entita}</> }))
    return [...ev, ...ac].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 25).map((x) => ({ id: x.id, when: fmtDateTime(x.d), who: x.who, text: x.text }))
  }, [mine, activity, c?.nome])

  if (!c) return <EmptyState title="Cliente non trovato" text="Il cliente richiesto non esiste." action={<Button onClick={() => nav('/laboratorio/clienti')} icon={<ArrowLeft className="h-4 w-4" />}>Torna ai clienti</Button>} />
  const upd = (p: Partial<typeof c>, msg: string) => { patchClientLocal(c.id, p); log(`Cliente aggiornato: ${msg}`, c.nome, `/laboratorio/clienti/${c.id}`); toast(`${c.nome}: ${msg}`) }
  const esp = exposure(c.id, docs); const ins = overdueAmount(c, docs); const usage = c.fido ? Math.round((esp / c.fido) * 100) : 0
  const rif = mine.filter((o) => o.rifacimentoDi).length; const ncN = ncs.filter((n) => mine.some((o) => o.id === n.ordineId)).length
  const lst = PRICELISTS.find((l) => l.id === c.listino)

  const ordCols: Col<LabOrder>[] = [
    { key: 'cod', header: 'Lavoro', sort: (o) => o.codice, render: (o) => <span className="font-medium">{o.codice}</span> },
    { key: 'tipo', header: 'Tipo', render: (o) => `${ORDER_TYPE_LABEL[o.tipo]} · ${o.elementi.slice(0, 4).join('-')}` },
    { key: 'med', header: 'Medico', render: (o) => o.medicoNome },
    { key: 'paz', header: 'Paziente', render: (o) => (c.interno && showNames ? patients.find((p) => p.id === o.pazienteId)?.cognome ?? o.pazienteCodice : o.pazienteCodice) },
    { key: 'st', header: 'Stato', render: (o) => <span className="inline-flex items-center gap-1.5"><OrderStatusPill s={o.stato} /><LateBadge o={o} /></span> },
    { key: 'pro', header: 'Promessa', sort: (o) => o.promessa, render: (o) => fmtDate(o.promessa) },
    { key: 'pr', header: 'Importo', align: 'right', sort: (o) => o.prezzo, render: (o) => eur(o.prezzo) },
  ]
  const tabs = [
    { key: 'panoramica', label: 'Panoramica' },
    ...(c.interno ? [{ key: 'margini', label: 'Margini' }] : []),
    { key: 'ordini', label: 'Ordini', count: mine.length },
    { key: 'statistiche', label: 'Statistiche' },
    ...(!c.interno ? [{ key: 'portale', label: 'Accessi portale', count: c.accessi.length }] : []),
    { key: 'cronologia', label: 'Cronologia' },
  ]
  const totM = margin.reduce((a, r) => ({ ricavo: a.ricavo + r.ricavo, costo: a.costo + r.costo }), { ricavo: 0, costo: 0 })

  return (
    <div>
      <PageHeader title={<span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: c.colore }} />{c.nome}</span>}
        crumbs={[{ label: 'Laboratorio' }, { label: 'Clienti', to: '/laboratorio/clienti' }, { label: c.nome }]}
        sub={<span className="inline-flex items-center gap-2"><OriginBadge clienteId={c.id} /><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{c.citta}</span>{c.interno ? 'Cliente interno · addebito mensile' : `Listino ${c.listino}`}</span>}
        actions={<Button icon={<ArrowLeft className="h-4 w-4" />} onClick={() => nav('/laboratorio/clienti')}>Elenco clienti</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Lavori" value={live.length} sub={`${live.filter((o) => !isDelivered(o)).length} in lavorazione`} />
        <StatCard label="Volume" value={eur(live.reduce((a, o) => a + o.prezzo, 0))} sub="valorizzato a listino" icon={<Wallet className="h-4 w-4" />} />
        {c.interno ? <StatCard label="Margine clinica" value={eur(margin.reduce((a, r) => a + r.margine, 0))} tone="green" sub="prezzo clinica − costo interno" /> : <StatCard label="Insoluti" value={eur(ins)} tone={ins > 0 ? 'red' : undefined} sub={`fido ${eur(c.fido)} · ${usage}% usato`} />}
        <StatCard label="Tasso di rifacimento" value={`${pct(rif + ncN, live.length)}%`} sub={`${rif} rifacimenti · ${ncN} non conformità`} icon={<Percent className="h-4 w-4" />} />
      </div>
      <Tabs tabs={tabs} value={tab} onChange={(k) => setSp({ tab: k }, { replace: true })} className="mb-4" />

      {tab === 'panoramica' && (c.interno ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Medici della clinica">
            <ul className="space-y-2">{c.medici.map((m) => <li key={m} className="flex items-center justify-between text-sm"><span>{staffName(m)}</span><Badge>{live.filter((o) => o.medicoId === m).length} lavori</Badge></li>)}</ul>
          </Card>
          <Card title="Listino interno">
            <dl className="divide-y divide-line"><KV k="Listino" v="Interno (costo di trasferimento)" /><KV k="Coefficiente su listino A" v={`× ${lst?.moltiplicatore ?? 0.6}`} /><KV k="Pagamento" v={c.pagamento} /><KV k="Indirizzo" v={c.indirizzi[0]} /><KV k="Consegna" v="Ritiro interno" /></dl>
            <p className="mt-3 text-xs text-sub">Gli ordini della clinica sono collegati al fascicolo paziente, all’agenda e al piano di cura; il laboratorio addebita alla clinica il costo interno a fine mese.</p>
            <Button size="sm" className="mt-3" onClick={() => nav('/laboratorio/listini')}>Vedi listini</Button>
          </Card>
          <Card title="Preferenze di lavoro">
            <div className="space-y-3">
              {canEdit ? <Switch checked={c.approvazioneDesign} onChange={(v) => upd({ approvazioneDesign: v }, `approvazione design ${v ? 'richiesta' : 'non richiesta'}`)} label="Richiedi approvazione del design al medico" /> : <KV k="Approvazione design" v={c.approvazioneDesign ? 'Sì' : 'No'} />}
              <p className="text-xs text-sub">Modifiche salvate come override locale del prototipo.</p>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Anagrafica fiscale">
            <dl className="divide-y divide-line"><KV k="Partita IVA" v={c.piva} /><KV k="Codice SDI" v={<span className="font-mono">{c.sdi}</span>} /><KV k="PEC" v={c.pec} /><KV k="Città" v={c.citta} /></dl>
            <div className="mt-3 text-xs font-semibold text-sub">Indirizzi di consegna</div>
            <ul className="mt-1 space-y-1 text-sm">{c.indirizzi.map((a) => <li key={a} className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-sub" />{a}</li>)}</ul>
            <div className="mt-3 text-xs font-semibold text-sub">Medici collegati</div>
            <ul className="mt-1 space-y-1 text-sm">{c.medici.map((m) => <li key={m} className="flex items-center justify-between"><span>{m}</span><span className="text-xs text-sub">{live.filter((o) => o.medicoNome === m).length} lavori</span></li>)}</ul>
          </Card>
          <Card title="Condizioni commerciali">
            {canEdit ? (
              <div className="space-y-3">
                <Field label="Listino assegnato"><Select value={c.listino} onChange={(e) => upd({ listino: e.target.value as typeof c.listino }, `listino ${e.target.value}`)}>{['A', 'B', 'Personalizzato'].map((l) => <option key={l}>{l}</option>)}</Select></Field>
                <Field label="Sconto % extra"><Input type="number" min={0} max={30} value={c.sconto} onChange={(e) => upd({ sconto: Math.max(0, Math.min(30, Number(e.target.value))) }, `sconto ${e.target.value}%`)} /></Field>
                <Field label="Condizioni di pagamento"><Select value={c.pagamento} onChange={(e) => upd({ pagamento: e.target.value }, `pagamento ${e.target.value}`)}>{(PAGAMENTI.includes(c.pagamento) ? PAGAMENTI : [c.pagamento, ...PAGAMENTI]).map((p) => <option key={p}>{p}</option>)}</Select></Field>
              </div>
            ) : <dl className="divide-y divide-line"><KV k="Listino" v={c.listino} /><KV k="Sconto" v={`${c.sconto}%`} /><KV k="Pagamento" v={c.pagamento} /></dl>}
            <div className="mt-4 rounded-md bg-muted p-3 text-xs"><div className="mb-1 font-semibold">Fido e insoluti</div>
              <div className="flex justify-between"><span>Esposizione</span><b>{eur(esp)}</b></div><div className="flex justify-between"><span>Fido concesso</span><b>{eur(c.fido)}</b></div><div className="flex justify-between"><span>Insoluti</span><b className={ins > 0 ? 'text-red-600' : ''}>{eur(ins)}</b></div>
              <div className="mt-2 h-2 rounded bg-surface"><div className={`h-2 rounded ${esp > c.fido ? 'bg-red-500' : usage > 75 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, usage)}%` }} /></div>
              <div className="mt-1 text-sub">{usage}% del fido utilizzato{esp > c.fido && ' — fido superato'}</div></div>
          </Card>
          <Card title="Preferenze dello studio">
            <div className="space-y-4">
              {canEdit ? <Switch checked={c.approvazioneDesign} onChange={(v) => upd({ approvazioneDesign: v }, `approvazione design ${v ? 'richiesta' : 'non richiesta'}`)} label="Richiede approvazione del design" /> : <KV k="Approvazione design" v={c.approvazioneDesign ? 'Sì' : 'No'} />}
              {canEdit ? <Field label="Modalità di consegna"><Select value={c.consegna} onChange={(e) => upd({ consegna: e.target.value as 'corriere' | 'ritiro' }, `consegna ${e.target.value}`)}><option value="corriere">Corriere</option><option value="ritiro">Ritiro in laboratorio</option></Select></Field> : <KV k="Consegna" v={c.consegna === 'corriere' ? 'Corriere' : 'Ritiro'} />}
              <p className="text-xs text-sub">Le preferenze valgono per i nuovi ordini: il design viene inviato in approvazione solo se richiesto.</p>
            </div>
          </Card>
        </div>
      ))}

      {tab === 'margini' && c.interno && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3"><Field label="Raggruppa per"><Select value={group} onChange={(e) => setGroup(e.target.value as 'paziente' | 'piano')} className="w-48"><option value="paziente">Paziente</option><option value="piano">Piano di cura</option></Select></Field>
            <div className="ml-auto flex gap-4 text-sm"><span>Ricavo clinica <b>{eur(totM.ricavo)}</b></span><span>Costo interno <b>{eur(totM.costo)}</b></span><span>Margine <b className="text-emerald-700 dark:text-emerald-300">{eur(totM.ricavo - totM.costo)} ({pct(totM.ricavo - totM.costo, totM.ricavo)}%)</b></span></div></div>
          <DataTable id={`cli-margini-${group}`} rows={margin} searchText={(r) => r.label} pageSize={10}
            cols={[
              { key: 'l', header: group === 'piano' ? 'Piano di cura' : 'Paziente', sort: (r) => r.label, render: (r) => (r.to ? <Link to={r.to} className="font-medium text-accent hover:underline" onClick={(e) => e.stopPropagation()}>{r.label}</Link> : r.label) },
              { key: 'n', header: 'Lavori', align: 'right', sort: (r) => r.ordini, render: (r) => r.ordini },
              { key: 'r', header: 'Prezzo clinica', align: 'right', sort: (r) => r.ricavo, render: (r) => <>{eur(r.ricavo)}{r.stima && <span className="ml-1 text-xs text-sub" title="Include stime da tariffario clinica">~</span>}</> },
              { key: 'c', header: 'Costo interno', align: 'right', sort: (r) => r.costo, render: (r) => eur(r.costo) },
              { key: 'm', header: 'Margine', align: 'right', sort: (r) => r.margine, render: (r) => <span className={r.margine < 0 ? 'font-medium text-red-600' : 'font-medium text-emerald-700 dark:text-emerald-300'}>{eur(r.margine)}</span> },
              { key: 'p', header: '%', align: 'right', sort: (r) => pct(r.margine, r.ricavo), render: (r) => `${pct(r.margine, r.ricavo)}%` },
            ]} />
          <p className="text-xs text-sub">Il prezzo clinica proviene dalla voce di preventivo collegata al lavoro; dove manca, è una stima dal tariffario della clinica (contrassegnata da ~).</p>
        </div>
      )}

      {tab === 'ordini' && <DataTable id={`cli-ord-${c.id}`} rows={mine} cols={ordCols} searchText={(o) => `${o.codice} ${o.medicoNome} ${o.pazienteCodice} ${ORDER_TYPE_LABEL[o.tipo]}`} onRowClick={(o) => openDrawer({ kind: 'ordine', id: o.id })}
        filters={[{ key: 'st', label: 'Stato', options: [{ value: 'aperti', label: 'In lavorazione' }, { value: 'chiusi', label: 'Consegnati' }, { value: 'late', label: 'In ritardo' }], test: (o, v) => (v === 'aperti' ? !isDelivered(o) && o.stato !== 'annullato' : v === 'chiusi' ? isDelivered(o) : parseISO0(o.stimata) > parseISO0(o.promessa) && !isDelivered(o)) }]} />}

      {tab === 'statistiche' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Volume per mese" note={EST_NOTE}>
            <ResponsiveContainer width="100%" height="100%"><BarChart data={monthly}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="mese" tick={AXIS} /><YAxis tick={AXIS} allowDecimals={false} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Bar dataKey="Lavori" fill={c.interno ? CHART.teal : CHART.blue} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Fatturato per mese" note={EST_NOTE}>
            <ResponsiveContainer width="100%" height="100%"><BarChart data={monthly}><CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" /><XAxis dataKey="mese" tick={AXIS} /><YAxis tick={AXIS} /><RTooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => eur(Number(v))} /><Bar dataKey="Fatturato" fill={CHART.green} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Tipi di lavoro">
            {byType.length ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={byType} dataKey="value" nameKey="name" outerRadius={85} label={(p) => `${p.name} ${p.value}`}>{byType.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}</Pie><RTooltip contentStyle={TOOLTIP_STYLE} /></PieChart></ResponsiveContainer> : <EmptyState title="Nessun lavoro" />}
          </ChartCard>
          <ChartCard title="Qualità e rifacimenti">
            <div className="grid h-full grid-cols-3 content-center gap-3 text-center">
              <div><div className="text-3xl font-semibold">{pct(rif + ncN, live.length)}%</div><div className="text-xs text-sub">tasso di rifacimento</div></div>
              <div><div className="text-3xl font-semibold">{rif}</div><div className="text-xs text-sub">lavori rifatti</div></div>
              <div><div className="text-3xl font-semibold">{ncN}</div><div className="text-xs text-sub">non conformità</div></div>
              <div className="col-span-3"><ResponsiveContainer width="100%" height={110}><BarChart data={[{ n: 'Lavori', v: live.length }, { n: 'Rifacimenti', v: rif }, { n: 'NC', v: ncN }]} layout="vertical"><XAxis type="number" hide /><YAxis type="category" dataKey="n" tick={AXIS} width={80} /><RTooltip contentStyle={TOOLTIP_STYLE} /><Legend /><Bar dataKey="v" name="Totale" fill={CHART.indigo} radius={4} /></BarChart></ResponsiveContainer></div>
            </div>
          </ChartCard>
        </div>
      )}

      {tab === 'portale' && !c.interno && (
        <Card title="Utenti del portale" actions={<Badge tone="blue">Il portale mostra solo gli ordini di questo studio</Badge>} pad={false}>
          <table className="w-full text-sm"><thead><tr className="border-b border-line bg-muted/40 text-left text-xs text-sub"><th className="px-4 py-2">Utente</th><th className="px-4 py-2">Ultimo accesso</th><th className="px-4 py-2">Stato</th><th className="px-4 py-2" /></tr></thead>
            <tbody>{accessList(c).map((a) => (
              <tr key={a.nome} className="h-11 border-b border-line/70 last:border-0"><td className="px-4 font-medium">{a.nome}</td><td className="px-4">{fmtDateTime(a.ultimo)} <span className="text-xs text-sub">({ago(a.ultimo)})</span></td><td className="px-4"><Badge tone="green">Attivo</Badge></td>
                <td className="px-4 text-right">{canEdit && <Button size="sm" icon={<KeyRound className="h-3.5 w-3.5" />} onClick={() => { log('Reinvio credenziali portale', `${a.nome} · ${c.nome}`, `/laboratorio/clienti/${c.id}`); toast(`Link di accesso inviato a ${a.nome}`) }}>Reinvia accesso</Button>}</td></tr>
            ))}</tbody></table>
        </Card>
      )}

      {tab === 'cronologia' && <Card title="Cronologia attività"><Timeline items={timeline} /></Card>}
    </div>
  )
}
const parseISO0 = (s: string) => new Date(s)
