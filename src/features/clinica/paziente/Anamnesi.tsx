import { useMemo, useState } from 'react'
import { differenceInMonths, parseISO } from 'date-fns'
import { AlertTriangle, FilePlus2, GitCompare } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Select, Switch, Textarea } from '@/components/ui/base'
import { SignaturePad } from '@/components/domain/misc'
import { ClinicalAlerts } from '@/components/domain/badges'
import { ALERT_LABEL, type AlertKind, type AnamnesiVersion, type ClinicalAlert, type Patient } from '@/domain/types'
import { fmtDate } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { uid, cn } from '@/lib/utils'
import { ANAM_ALERT, ANAM_GROUPS, ANAM_LABEL, NOW, PazMissing, alertKinds, usePaz } from '../_paziente/shared'

const yes = (v: unknown) => v === true

export function PazAnamnesi() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const canEdit = useCan('paziente.edit') || useCan('clinica.note')
  const versions = useMemo(() => [...p.anamnesi].sort((a, b) => b.data.localeCompare(a.data)), [p.anamnesi])
  const [sel, setSel] = useState(versions[0]?.id ?? '')
  const [open, setOpen] = useState(false)
  const [cmpA, setCmpA] = useState(versions[0]?.id ?? ''); const [cmpB, setCmpB] = useState(versions[1]?.id ?? '')
  const cur = versions.find((v) => v.id === sel) ?? versions[0]
  const latest = versions[0]
  const stale = latest ? differenceInMonths(new Date(), parseISO(latest.data)) > 12 : true
  const A = versions.find((v) => v.id === cmpA), B = versions.find((v) => v.id === cmpB)
  const keys = ANAM_GROUPS.flatMap((g) => g.voci.map((v) => v.key))
  const diffs = A && B ? keys.filter((k) => yes(A.risposte[k]) !== yes(B.risposte[k])) : []
  const noteDiff = A && B && (A.risposte.note ?? '') !== (B.risposte.note ?? '')

  return (
    <div className="space-y-4">
      {stale && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{latest ? `L’ultima anamnesi risale al ${fmtDate(latest.data)} (oltre 12 mesi): va aggiornata e firmata.` : 'Nessuna anamnesi registrata.'}</span>
          {canEdit && <Button size="sm" variant="accent" onClick={() => setOpen(true)}>Aggiorna ora</Button>}
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card title={cur ? `Anamnesi del ${fmtDate(cur.data)}` : 'Anamnesi'} actions={canEdit && <Button size="sm" variant="accent" icon={<FilePlus2 className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>Nuova versione</Button>}>
          {!cur ? <EmptyState title="Nessuna anamnesi" text="Crea la prima versione e fai firmare il paziente." /> : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-sub"><Badge tone={cur.id === latest.id ? 'green' : 'neutral'}>{cur.id === latest.id ? 'Versione corrente' : 'Versione storica'}</Badge>Firmata da {cur.firmataDa}<span>· {fmtDate(cur.data)}</span></div>
              <div className="grid gap-4 md:grid-cols-2">
                {ANAM_GROUPS.map((g) => (
                  <div key={g.titolo}><div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-sub">{g.titolo}</div>
                    <ul className="space-y-1">{g.voci.map((v) => <li key={v.key} className="flex items-center justify-between gap-2 rounded-md border border-line px-2.5 py-1.5 text-sm"><span>{v.label}</span>{yes(cur.risposte[v.key]) ? <Badge tone={ANAM_ALERT[v.key] ? 'red' : 'amber'}>Sì</Badge> : <span className="text-xs text-sub">No</span>}</li>)}</ul>
                  </div>
                ))}
              </div>
              <div><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-sub">Note libere</div><p className="rounded-md bg-muted p-2.5 text-sm">{typeof cur.risposte.note === 'string' && cur.risposte.note ? cur.risposte.note : 'Nessuna nota.'}</p></div>
              <div><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-sub">Alert clinici attivi</div><ClinicalAlerts alerts={p.alerts} /></div>
            </div>
          )}
        </Card>
        <div className="space-y-4">
          <Card title="Versioni">
            <ul className="space-y-1.5">{versions.map((v, i) => (
              <li key={v.id}><button onClick={() => setSel(v.id)} className={cn('flex w-full items-center justify-between rounded-md border px-2.5 py-2 text-left text-sm', sel === v.id ? 'border-accent bg-accent-soft' : 'border-line hover:bg-muted')}><span><b>{fmtDate(v.data)}</b><span className="block text-xs text-sub">Firmata da {v.firmataDa}</span></span>{i === 0 && <Badge tone="green">Corrente</Badge>}</button></li>
            ))}</ul>
          </Card>
        </div>
      </div>
      <Card title={<span className="inline-flex items-center gap-1.5"><GitCompare className="h-4 w-4" />Confronto tra versioni</span>}>
        {versions.length < 2 ? <p className="text-sm text-sub">Servono almeno due versioni per il confronto.</p> : (
          <div className="space-y-3">
            <div className="grid max-w-xl gap-3 sm:grid-cols-2">
              <Field label="Versione A"><Select value={cmpA} onChange={(e) => setCmpA(e.target.value)}>{versions.map((v) => <option key={v.id} value={v.id}>{fmtDate(v.data)}</option>)}</Select></Field>
              <Field label="Versione B"><Select value={cmpB} onChange={(e) => setCmpB(e.target.value)}>{versions.map((v) => <option key={v.id} value={v.id}>{fmtDate(v.data)}</option>)}</Select></Field>
            </div>
            {A && B && (
              <table className="w-full max-w-2xl text-sm"><thead><tr className="border-b border-line text-left text-xs text-sub"><th className="py-1.5 font-medium">Voce</th><th className="w-28 font-medium">A · {fmtDate(A.data)}</th><th className="w-28 font-medium">B · {fmtDate(B.data)}</th></tr></thead>
                <tbody>{keys.map((k) => { const d = diffs.includes(k); return <tr key={k} className={cn('border-b border-line/60', d && 'bg-amber-50 font-medium dark:bg-amber-950/40')}><td className="py-1.5">{ANAM_LABEL[k]}{d && <Badge tone="amber" className="ml-2">cambiata</Badge>}</td><td>{yes(A.risposte[k]) ? 'Sì' : 'No'}</td><td>{yes(B.risposte[k]) ? 'Sì' : 'No'}</td></tr> })}
                  {noteDiff && <tr className="bg-amber-50 dark:bg-amber-950/40"><td className="py-1.5">Note libere <Badge tone="amber" className="ml-2">cambiate</Badge></td><td colSpan={2} className="text-xs">{String(A.risposte.note ?? '—')} → {String(B.risposte.note ?? '—')}</td></tr>}</tbody></table>
            )}
            <p className="text-xs text-sub">{diffs.length === 0 && !noteDiff ? 'Le due versioni coincidono.' : `${diffs.length} risposte differenti${noteDiff ? ' e note modificate' : ''}.`}</p>
          </div>
        )}
      </Card>
      {open && <NewVersion p={p} base={latest} onClose={() => setOpen(false)} onDone={(id) => { setSel(id); setOpen(false) }} />}
    </div>
  )
}

function NewVersion({ p, base, onClose, onDone }: { p: Patient; base?: AnamnesiVersion; onClose: () => void; onDone: (id: string) => void }) {
  const patch = useStore((s) => s.patchPatient)
  const [r, setR] = useState<Record<string, boolean | string>>({ ...(base?.risposte ?? {}) })
  const [sig, setSig] = useState<string | null>(null); const [notes, setNotes] = useState<Partial<Record<AlertKind, string>>>({})
  const kinds = alertKinds(r)
  const nuovi = kinds.filter((k) => !p.alerts.some((a) => a.kind === k))
  const rimossi = p.alerts.filter((a) => !kinds.includes(a.kind))
  const ok = !!sig && nuovi.every((k) => (notes[k] ?? '').trim())
  const save = () => {
    const firmataDa = p.tutore && Date.now() - parseISO(p.nascita).getTime() < 18 * 3.156e10 ? p.tutore : `${p.nome} ${p.cognome}`
    const v: AnamnesiVersion = { id: uid('an'), data: NOW(), firmataDa, risposte: r }
    const alerts: ClinicalAlert[] = kinds.map((k) => p.alerts.find((a) => a.kind === k) ?? { kind: k, nota: notes[k]!.trim() })
    patch(p.id, { anamnesi: [v, ...p.anamnesi], alerts })
    toast(nuovi.length || rimossi.length ? `Anamnesi firmata: alert clinici aggiornati (${nuovi.length} nuovi, ${rimossi.length} rimossi)` : 'Nuova versione di anamnesi firmata', nuovi.length ? 'amber' : 'green')
    onDone(v.id)
  }
  return (
    <Modal wide open onClose={onClose} title="Nuova versione dell’anamnesi" footer={<><Button onClick={onClose}>Annulla</Button><Button variant="accent" disabled={!ok} onClick={save}>Firma e salva</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-sub">La nuova versione parte da una copia dell’ultima ({base ? fmtDate(base.data) : 'vuota'}). Modifica solo ciò che è cambiato, poi fai firmare il paziente.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {ANAM_GROUPS.map((g) => (
            <div key={g.titolo}><div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-sub">{g.titolo}</div>
              <div className="space-y-1.5">{g.voci.map((v) => <div key={v.key} className="flex items-center justify-between rounded-md border border-line px-2.5 py-1.5"><span className={cn('text-sm', base && yes(base.risposte[v.key]) !== yes(r[v.key]) && 'font-semibold text-amber-700')}>{v.label}</span><Switch checked={yes(r[v.key])} onChange={(c) => setR({ ...r, [v.key]: c })} label={v.label} /></div>)}</div>
            </div>
          ))}
        </div>
        <Field label="Note libere"><Textarea value={typeof r.note === 'string' ? r.note : ''} onChange={(e) => setR({ ...r, note: e.target.value })} placeholder="Terapie in corso, interventi recenti, altre informazioni utili…" /></Field>
        {nuovi.length > 0 && (
          <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950">
            <div className="text-sm font-semibold text-red-800 dark:text-red-200">Nuovi alert clinici: indica la nota (obbligatoria)</div>
            {nuovi.map((k) => <Field key={k} label={ALERT_LABEL[k]}><Input value={notes[k] ?? ''} onChange={(e) => setNotes({ ...notes, [k]: e.target.value })} placeholder="es. dettaglio del farmaco o della patologia" /></Field>)}
          </div>
        )}
        {rimossi.length > 0 && <p className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">Verranno rimossi gli alert: {rimossi.map((a) => ALERT_LABEL[a.kind]).join(', ')}.</p>}
        <Field label="Firma del paziente (o del tutore)"><SignaturePad onChange={setSig} /></Field>
      </div>
    </Modal>
  )
}
