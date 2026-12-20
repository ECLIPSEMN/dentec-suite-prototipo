import { useMemo, useState } from 'react'
import { Activity, GitCompare, Plus } from 'lucide-react'
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, Select, StatCard } from '@/components/ui/base'
import type { Patient, PerioExam, PerioTooth } from '@/domain/types'
import { LOWER_ORDER, UPPER_ORDER } from '@/lib/arch'
import { fmtDate } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { cn, uid } from '@/lib/utils'
import { NOW, PazMissing, usePaz } from '../_paziente/shared'

const colorFor = (pd: number) => (pd >= 6 ? '#dc2626' : pd >= 4 ? '#f59e0b' : '#0d9488')
const cellCls = (pd: number) => (pd >= 6 ? 'bg-red-100 text-red-800 font-semibold dark:bg-red-950 dark:text-red-200' : pd >= 4 ? 'bg-amber-100 text-amber-900 font-semibold dark:bg-amber-950 dark:text-amber-200' : '')
const maxPd = (t: PerioTooth) => Math.max(...t.pd)
const meanPd = (t: PerioTooth) => t.pd.reduce((a, b) => a + b, 0) / t.pd.length
const idx = (e: PerioExam) => {
  const sites = e.denti.length * 6 || 1
  return { bop: Math.round((e.denti.reduce((a, t) => a + t.bop.filter(Boolean).length, 0) / sites) * 100), placca: Math.round((e.denti.reduce((a, t) => a + t.placca.filter(Boolean).length, 0) / sites) * 100), pdMedio: e.denti.reduce((a, t) => a + meanPd(t), 0) / (e.denti.length || 1), tasche4: e.denti.reduce((a, t) => a + t.pd.filter((x) => x >= 4).length, 0) }
}
const order = (e: PerioExam, arch: 'sup' | 'inf') => (arch === 'sup' ? UPPER_ORDER : LOWER_ORDER).map((f) => e.denti.find((t) => t.fdi === f)).filter((t): t is PerioTooth => !!t)

export function PazParodontale() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const canEdit = useCan('clinica.note') || useCan('paziente.edit')
  const exams = useMemo(() => [...p.perio].sort((a, b) => b.data.localeCompare(a.data)), [p.perio])
  const [aId, setAId] = useState(exams[0]?.id ?? ''); const [bId, setBId] = useState(exams[1]?.id ?? ''); const [arch, setArch] = useState<'sup' | 'inf'>('sup'); const [open, setOpen] = useState(false)
  const A = exams.find((e) => e.id === aId) ?? exams[0]; const B = exams.find((e) => e.id === bId)

  if (!exams.length) {
    return (
      <Card><EmptyState icon={<Activity className="h-10 w-10" />} title="Nessuna rilevazione parodontale" text="Non è ancora stata registrata una cartella parodontale per questo paziente." action={canEdit ? <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Prima rilevazione</Button> : undefined} />
        {open && <NewExam p={p} base={undefined} onClose={() => setOpen(false)} />}</Card>
    )
  }
  const ia = idx(A); const ib = B ? idx(B) : undefined
  const chart = (a: 'sup' | 'inf') => order(A, a).map((t) => ({ fdi: String(t.fdi), max: maxPd(t), media: Math.round(meanPd(t) * 10) / 10 }))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Rilevazione visualizzata" className="w-60"><Select value={A.id} onChange={(e) => setAId(e.target.value)}>{exams.map((e) => <option key={e.id} value={e.id}>{fmtDate(e.data)}</option>)}</Select></Field>
        {canEdit && <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Nuova rilevazione</Button>}
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <StatCard label="Sanguinamento (BOP)" value={`${ia.bop}%`} tone={ia.bop > 25 ? 'red' : ia.bop > 10 ? 'amber' : 'green'} sub={ib ? `prima: ${ib.bop}%` : undefined} />
        <StatCard label="Indice di placca" value={`${ia.placca}%`} tone={ia.placca > 30 ? 'red' : ia.placca > 15 ? 'amber' : 'green'} sub={ib ? `prima: ${ib.placca}%` : undefined} />
        <StatCard label="Sondaggio medio" value={`${ia.pdMedio.toFixed(1)} mm`} sub={ib ? `prima: ${ib.pdMedio.toFixed(1)} mm` : undefined} />
        <StatCard label="Siti ≥ 4 mm" value={ia.tasche4} tone={ia.tasche4 > 10 ? 'red' : ia.tasche4 ? 'amber' : 'green'} sub={ib ? `prima: ${ib.tasche4}` : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {(['sup', 'inf'] as const).map((a) => (
          <Card key={a} title={`Profondità di sondaggio · arcata ${a === 'sup' ? 'superiore' : 'inferiore'}`}>
            <div className="h-56" role="img" aria-label={`Grafico profondità di sondaggio arcata ${a === 'sup' ? 'superiore' : 'inferiore'}`}>
              <ResponsiveContainer width="100%" height="100%"><ComposedChart data={chart(a)} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><CartesianGrid vertical={false} strokeOpacity={0.15} /><XAxis dataKey="fdi" tick={{ fontSize: 10 }} /><YAxis domain={[0, 10]} tick={{ fontSize: 10 }} unit="" />
                <RTooltip formatter={(v, n) => [`${v} mm`, n === 'max' ? 'Massimo' : 'Medio']} />
                <ReferenceLine y={4} stroke="#f59e0b" strokeDasharray="4 3" /><ReferenceLine y={6} stroke="#dc2626" strokeDasharray="4 3" />
                <Bar dataKey="max" name="max" radius={[3, 3, 0, 0]}>{chart(a).map((d, i) => <Cell key={i} fill={colorFor(d.max)} />)}</Bar>
                <Line dataKey="media" name="media" stroke="#334155" strokeWidth={1.5} dot={{ r: 2 }} /></ComposedChart></ResponsiveContainer>
            </div>
            <div className="mt-1 flex flex-wrap gap-3 text-xs text-sub"><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#0d9488]" />&lt; 4 mm</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" />4–5 mm</span><span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" />≥ 6 mm</span><span>Barre = massimo del dente · linea = media</span></div>
          </Card>
        ))}
      </div>
      <Card title="Cartella di sondaggio" actions={<div className="inline-flex rounded-md border border-line p-0.5"><button aria-pressed={arch === 'sup'} onClick={() => setArch('sup')} className={cn('h-7 rounded px-2.5 text-xs', arch === 'sup' ? 'bg-accent text-white' : 'text-sub')}>Superiore</button><button aria-pressed={arch === 'inf'} onClick={() => setArch('inf')} className={cn('h-7 rounded px-2.5 text-xs', arch === 'inf' ? 'bg-accent text-white' : 'text-sub')}>Inferiore</button></div>} pad={false}>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-line bg-muted/40 text-left text-xs text-sub"><th className="px-3 py-2 font-medium">Dente</th><th className="px-2 font-medium">Sondaggio (6 siti, mm)</th><th className="px-2 font-medium">Recessione</th><th className="px-2 font-medium">BOP</th><th className="px-2 font-medium">Placca</th><th className="px-2 font-medium">Mobilità</th><th className="px-2 font-medium">Forcazione</th></tr></thead>
          <tbody>{order(A, arch).map((t) => (
            <tr key={t.fdi} className="border-b border-line/60 last:border-0">
              <td className="px-3 py-1 font-semibold tabular-nums">{t.fdi}</td>
              <td className="px-2"><div className="flex gap-0.5">{t.pd.map((v, i) => <span key={i} className={cn('inline-flex h-6 w-7 items-center justify-center rounded text-xs tabular-nums', cellCls(v) || 'bg-muted/60')}>{v}</span>)}</div></td>
              <td className="px-2 text-xs tabular-nums text-sub">{t.rec.join(' · ')}</td>
              <td className="px-2"><div className="flex gap-0.5">{t.bop.map((b, i) => <i key={i} className={cn('h-2.5 w-2.5 rounded-full', b ? 'bg-red-500' : 'bg-line')} />)}</div></td>
              <td className="px-2"><div className="flex gap-0.5">{t.placca.map((b, i) => <i key={i} className={cn('h-2.5 w-2.5 rounded-full', b ? 'bg-amber-500' : 'bg-line')} />)}</div></td>
              <td className="px-2">{t.mobilita ? <Badge tone="amber">{t.mobilita}</Badge> : <span className="text-sub">0</span>}</td>
              <td className="px-2">{t.forcazione ? <Badge tone="amber">{t.forcazione}</Badge> : <span className="text-sub">0</span>}</td>
            </tr>))}</tbody>
        </table></div>
      </Card>
      <Card title={<span className="inline-flex items-center gap-1.5"><GitCompare className="h-4 w-4" />Confronto tra rilevazioni</span>}>
        {exams.length < 2 ? <p className="text-sm text-sub">Servono almeno due rilevazioni per confrontare l’evoluzione.</p> : (
          <div className="space-y-3">
            <div className="grid max-w-xl gap-3 sm:grid-cols-2">
              <Field label="Rilevazione A (recente)"><Select value={A.id} onChange={(e) => setAId(e.target.value)}>{exams.map((e) => <option key={e.id} value={e.id}>{fmtDate(e.data)}</option>)}</Select></Field>
              <Field label="Rilevazione B (precedente)"><Select value={B?.id ?? ''} onChange={(e) => setBId(e.target.value)}>{exams.map((e) => <option key={e.id} value={e.id}>{fmtDate(e.data)}</option>)}</Select></Field>
            </div>
            {B && ib && <Compare A={A} B={B} ia={ia} ib={ib} arch={arch} />}
          </div>
        )}
      </Card>
      {open && <NewExam p={p} base={exams[0]} onClose={() => setOpen(false)} />}
    </div>
  )
}

function Compare({ A, B, ia, ib, arch }: { A: PerioExam; B: PerioExam; ia: ReturnType<typeof idx>; ib: ReturnType<typeof idx>; arch: 'sup' | 'inf' }) {
  const rows = order(A, arch).map((t) => ({ a: t, b: B.denti.find((x) => x.fdi === t.fdi) })).filter((r) => r.b)
  const dl = (n: number, unit = '') => <span className={cn('font-semibold tabular-nums', n < 0 ? 'text-emerald-600' : n > 0 ? 'text-red-600' : 'text-sub')}>{n > 0 ? '+' : ''}{Math.round(n * 10) / 10}{unit}</span>
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-muted p-3 text-sm">BOP: {ib.bop}% → <b>{ia.bop}%</b> {dl(ia.bop - ib.bop, ' pt')}</div>
        <div className="rounded-md bg-muted p-3 text-sm">Placca: {ib.placca}% → <b>{ia.placca}%</b> {dl(ia.placca - ib.placca, ' pt')}</div>
        <div className="rounded-md bg-muted p-3 text-sm">Siti ≥ 4 mm: {ib.tasche4} → <b>{ia.tasche4}</b> {dl(ia.tasche4 - ib.tasche4)}</div>
      </div>
      <div className="overflow-x-auto"><table className="w-full max-w-2xl text-sm">
        <thead><tr className="border-b border-line text-left text-xs text-sub"><th className="py-1.5 font-medium">Dente ({arch === 'sup' ? 'sup.' : 'inf.'})</th><th className="font-medium">PD max B · {fmtDate(B.data)}</th><th className="font-medium">PD max A · {fmtDate(A.data)}</th><th className="font-medium">Δ max</th><th className="font-medium">Δ medio</th></tr></thead>
        <tbody>{rows.map(({ a, b }) => <tr key={a.fdi} className="border-b border-line/60"><td className="py-1 font-semibold tabular-nums">{a.fdi}</td><td className="tabular-nums">{maxPd(b!)} mm</td><td className="tabular-nums">{maxPd(a)} mm</td><td>{dl(maxPd(a) - maxPd(b!))}</td><td>{dl(meanPd(a) - meanPd(b!))}</td></tr>)}</tbody></table></div>
      <p className="text-xs text-sub">Verde = miglioramento (profondità ridotta), rosso = peggioramento.</p>
    </div>
  )
}

function NewExam({ p, base, onClose }: { p: Patient; base?: PerioExam; onClose: () => void }) {
  const patch = useStore((s) => s.patchPatient)
  const [denti, setDenti] = useState<PerioTooth[]>(() => {
    if (base) return JSON.parse(JSON.stringify(base.denti)) as PerioTooth[]
    const missing = new Set(p.denti.filter((m) => m.level === 'esistente' && m.cond === 'mancante').map((m) => m.fdi))
    return [...UPPER_ORDER, ...LOWER_ORDER].filter((f) => !missing.has(f)).map((fdi) => ({ fdi, pd: [2, 2, 2, 2, 2, 2], bop: Array(6).fill(false), placca: Array(6).fill(false), rec: [0, 0, 0, 0, 0, 0], mobilita: 0 as const, forcazione: 0 as const }))
  })
  const [cur, setCur] = useState(denti[0]?.fdi ?? 0)
  const t = denti.find((d) => d.fdi === cur)
  const upd = (f: (t: PerioTooth) => PerioTooth) => setDenti((l) => l.map((x) => (x.fdi === cur ? f(x) : x)))
  const arr = <T,>(a: T[], i: number, v: T) => a.map((x, k) => (k === i ? v : x))
  const SITES = ['DV', 'V', 'MV', 'DL', 'L', 'ML']
  return (
    <Modal wide open onClose={onClose} title={base ? 'Nuova rilevazione (copia della precedente)' : 'Prima rilevazione parodontale'} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!denti.length} onClick={() => { patch(p.id, { perio: [{ id: uid('pe'), data: NOW(), denti }, ...p.perio] }); toast('Rilevazione parodontale salvata'); onClose() }}>Salva rilevazione</Button></>}>
      {!t ? <EmptyState title="Nessun dente rilevabile" text="Tutti i denti risultano mancanti nell’odontogramma." /> : (
        <div className="space-y-4">
          <p className="text-sm text-sub">Scegli il dente e modifica i valori: i denti non toccati restano uguali alla rilevazione di partenza.</p>
          <div className="flex flex-wrap gap-1">{denti.map((d) => <button key={d.fdi} onClick={() => setCur(d.fdi)} className={cn('h-8 w-9 rounded border text-xs font-semibold tabular-nums', cur === d.fdi ? 'border-accent bg-accent text-white' : maxPd(d) >= 6 ? 'border-red-300 bg-red-50 text-red-800' : maxPd(d) >= 4 ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-line')}>{d.fdi}</button>)}</div>
          <div className="rounded-lg border border-line p-3">
            <div className="mb-2 font-semibold">Dente {t.fdi}</div>
            <div className="grid grid-cols-6 gap-2 text-center text-xs text-sub">{SITES.map((s) => <div key={s}>{s}</div>)}</div>
            <div className="grid grid-cols-6 gap-2">{t.pd.map((v, i) => <Input key={i} aria-label={`Sondaggio ${SITES[i]}`} type="number" min={0} max={12} value={v} onChange={(e) => upd((x) => ({ ...x, pd: arr(x.pd, i, Math.max(0, Number(e.target.value))) }))} className="px-1 text-center" />)}</div>
            <div className="mt-1 grid grid-cols-6 gap-2 text-center text-[11px] text-sub">{SITES.map((s) => <div key={s}>rec. {s}</div>)}</div>
            <div className="grid grid-cols-6 gap-2">{t.rec.map((v, i) => <Input key={i} aria-label={`Recessione ${SITES[i]}`} type="number" min={0} max={12} value={v} onChange={(e) => upd((x) => ({ ...x, rec: arr(x.rec, i, Math.max(0, Number(e.target.value))) }))} className="px-1 text-center" />)}</div>
            <div className="mt-2 grid grid-cols-6 gap-2">{t.bop.map((v, i) => <Checkbox key={i} className="justify-center text-xs" checked={v} onChange={(e) => upd((x) => ({ ...x, bop: arr(x.bop, i, e.target.checked) }))} label="BOP" />)}</div>
            <div className="mt-1 grid grid-cols-6 gap-2">{t.placca.map((v, i) => <Checkbox key={i} className="justify-center text-xs" checked={v} onChange={(e) => upd((x) => ({ ...x, placca: arr(x.placca, i, e.target.checked) }))} label="Placca" />)}</div>
            <div className="mt-3 grid max-w-sm grid-cols-2 gap-3">
              <Field label="Mobilità (0-3)"><Select value={t.mobilita} onChange={(e) => upd((x) => ({ ...x, mobilita: Number(e.target.value) as 0 | 1 | 2 | 3 }))}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
              <Field label="Forcazione (0-3)"><Select value={t.forcazione} onChange={(e) => upd((x) => ({ ...x, forcazione: Number(e.target.value) as 0 | 1 | 2 | 3 }))}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}
