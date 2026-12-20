import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { addDays, differenceInMonths, parseISO } from 'date-fns'
import { AlertTriangle, ArrowLeft, ArrowRight, Armchair, Check, FlaskConical, Plus, Trash2 } from 'lucide-react'
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, Radio, Select, Textarea } from '@/components/ui/base'
import { ApptStatusPill, ClinicalAlerts } from '@/components/domain/badges'
import { Odontogram } from '@/components/domain/Odontogram'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { useCan, pName, staffName } from '@/lib/helpers'
import { cn } from '@/lib/utils'
import { age, fmtDate, fmtDateTime, fmtTime } from '@/lib/dates'
import { ALERT_LABEL, type Cond } from '@/domain/types'
import { COND_META } from '@/components/domain/Odontogram'
import { APPT_KIND_DURATION, APPT_KIND_LABEL, DOCTORS, POLTRONE, PRESTAZIONI } from '@/mocks/base'
import { cache, composeNote, condFor, hasTeeth, itemFromExtra, itemFromPlan, type Item, type MatRow, type SState } from './_seduta/helpers'

const STEPS = ['Alert e anamnesi', 'Trattamenti', 'Odontogramma', 'Nota clinica', 'Materiali e lotti', 'Sterilizzazione', 'Prossimi passi', 'Chiusura']
const BIG = 'h-12 text-base px-5'
const FIELD_BIG = 'h-12 text-base'

export function Seduta() {
  const { apptId = '' } = useParams(); const nav = useNavigate()
  const canSeduta = useCan('seduta')
  const s = useStore()
  const appt = s.appointments.find((a) => a.id === apptId)
  const paz = s.patients.find((p) => p.id === appt?.pazienteId)

  /* voci del piano ancora da eseguire */
  const planItems: Item[] = useMemo(() => {
    if (!paz) return []
    return s.quotes.filter((q) => q.pazienteId === paz.id && ['in_corso', 'accettato', 'parziale'].includes(q.stato)).flatMap((q) => {
      const alt = q.alternative.find((a) => a.id === q.scelta) ?? q.alternative[0]
      return alt.voci.filter((v) => v.accettata && !v.eseguita).map((v) => itemFromPlan(q.id, alt.id, v))
    })
  }, [s.quotes, paz])

  const [st, setSt] = useState<SState>(() => cache.get(apptId) ?? {
    step: 0, alertOk: false, voci: [], extra: [], selTeeth: [], marked: [], cond: 'otturazione',
    note: '', anest: 'infiltrativa con articaina 4%', diga: false, esito: 'regolare, senza complicanze', noteInit: false,
    mats: [], sterId: '', kit: '', trial: { esito: 'ok', note: '', done: false }, nextAppts: [], billed: false,
  })
  useEffect(() => { cache.set(apptId, st) }, [st, apptId])
  useEffect(() => { // preselezione: voci del piano coerenti con il tipo di appuntamento
    if (!appt || st.voci.length || st.extra.length || st.step > 1) return
    const match = planItems.filter((i) => PRESTAZIONI.find((p) => p.codice === i.codice)?.tipo === appt.tipo).map((i) => i.key)
    if (match.length) setSt((p) => ({ ...p, voci: match }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appt?.id, planItems.length])
  const up = (p: Partial<SState>) => setSt((x) => ({ ...x, ...p }))

  const chosen: Item[] = [...planItems.filter((i) => st.voci.includes(i.key)), ...st.extra.map(itemFromExtra)]
  const proposedTeeth = [...new Set(chosen.flatMap((i) => i.denti))]
  const stockClin = s.stock.filter((x) => x.area === 'clinica')
  const stepReason = (n: number): string | null => {
    if (n === 0 && !st.alertOk) return 'Spunta “Ho verificato alert e anamnesi” per proseguire.'
    if (n === 1 && chosen.length === 0) return 'Scegli almeno un trattamento di oggi (anche solo una visita di controllo tra le prestazioni extra).'
    if (n === 4) { const imp = st.mats.filter((m) => m.impianto && (!m.lotto || !m.dente)); if (imp.length) return 'Per gli impianti servono lotto e dente.' }
    if (n === 5 && (!st.sterId || !st.kit)) return 'Collega il kit usato a un ciclo di sterilizzazione conforme.'
    return null
  }

  if (!canSeduta) return <Card><EmptyState title="Modalità seduta non disponibile" text="Il tuo ruolo non può avviare sedute cliniche." /></Card>
  if (!appt || !paz) return <Card><EmptyState title="Appuntamento non trovato" text="Apri la seduta dall’agenda o dalla sala d’attesa." action={<Link to="/clinica/agenda"><Button variant="accent">Vai all’agenda</Button></Link>} /></Card>

  const order = appt.labOrderId ? s.orders.find((o) => o.id === appt.labOrderId) : undefined
  const closed = appt.stato === 'completato'
  const go = (n: number) => {
    if (n === 3 && !st.noteInit) up({ step: n, note: composeNote(chosen, st.selTeeth.length ? st.selTeeth : proposedTeeth, st), noteInit: true })
    else if (n === 2) up({ step: n, cond: condFor(chosen.find((i) => hasTeeth(i.codice))?.codice ?? 'CON01'), selTeeth: st.selTeeth.length ? st.selTeeth : proposedTeeth })
    else up({ step: n })
    window.scrollTo({ top: 0 })
  }
  const reason = stepReason(st.step)

  /* ───────── chiusura ───────── */
  const closeSession = () => {
    const S = useStore.getState()
    const delegate = appt.tipo === 'cementazione' && !!appt.labOrderId
    const planChosen = chosen.filter((i) => i.plan && !(delegate && i.codice.startsWith('PRO')))
    const quoteIds = [...new Set(planChosen.map((i) => i.plan!.quoteId))]
    quoteIds.forEach((qid) => {
      const q = useStore.getState().quotes.find((x) => x.id === qid); if (!q) return
      const ids = planChosen.filter((i) => i.plan!.quoteId === qid).map((i) => i.plan!.itemId)
      const alternative = q.alternative.map((a) => ({ ...a, voci: a.voci.map((v) => (ids.includes(v.id) ? { ...v, eseguita: true } : v)) }))
      const alt = alternative.find((a) => a.id === q.scelta) ?? alternative[0]
      S.upsertQuote({ ...q, alternative, stato: alt.voci.every((v) => !v.accettata || v.eseguita) && alt.voci.every((v) => v.accettata) ? 'completato' : 'in_corso' })
    })
    st.mats.forEach((m) => S.useMaterial({ articoloId: m.articoloId, lotto: m.lotto, qta: m.qta, pazienteId: paz.id, dente: m.dente, causale: m.impianto ? `Impianto posizionato (${pName(paz)})` : `Seduta ${pName(paz)}` }))
    const implNote = st.mats.filter((m) => m.impianto).map((m) => `Impianto ${m.nome}, lotto ${m.lotto}, dente ${m.dente} (registrato nel passaporto implantare).`).join('\n')
    S.addNote({ pazienteId: paz.id, apptId, data: new Date().toISOString(), medicoId: appt.medicoId, poltrona: appt.poltrona, titolo: chosen.map((i) => i.voce).join(' + ') || APPT_KIND_LABEL[appt.tipo], testo: st.note + (implNote ? `\n${implNote}` : ''), firmata: false, aggiunte: [], materiali: st.mats.map((m) => ({ articoloId: m.articoloId, nome: m.nome, lotto: m.lotto, qta: m.qta })) })
    if (st.sterId) useStore.setState((x) => ({ ster: x.ster.map((c) => (c.id === st.sterId ? { ...c, kit: c.kit.map((k) => (k.nome === st.kit ? { ...k, pazienteId: paz.id, apptId } : k)) } : c)) }))
    const billable = planChosen.concat(chosen.filter((i) => i.extra))
    const total = billable.reduce((a, i) => a + i.prezzo, 0)
    if (total > 0) S.addDoc({ tipo: 'RICEVUTA', numero: 'bozza', data: new Date().toISOString(), pazienteId: paz.id, ordini: [], importo: total, stato: 'bozza' })
    S.setApptStatus(apptId, 'completato')
    S.log('Seduta chiusa e inviata alla cassa', pName(paz), '/clinica/cassa')
    cache.delete(apptId)
    toast(`Seduta conclusa: ${pName(paz)} inviato alla cassa`)
    nav('/clinica/sala-attesa')
  }

  return (
    <div className="mx-auto max-w-5xl">
      {/* Testata sempre visibile */}
      <div className="sticky top-0 z-20 -mx-1 mb-4 rounded-lg border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
          <Armchair className="h-5 w-5 text-accent" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><Link to={`/clinica/pazienti/${paz.id}`} className="text-lg font-semibold hover:underline">{pName(paz)}</Link><span className="text-sm text-sub">{age(paz.nascita)} anni</span><ApptStatusPill s={appt.stato} /></div>
            <div className="text-sm text-sub">{APPT_KIND_LABEL[appt.tipo]} · {fmtTime(appt.inizio)}–{fmtTime(new Date(+parseISO(appt.inizio) + appt.durata * 60000))} · {appt.poltrona} · {staffName(appt.medicoId)}</div>
          </div>
        </div>
        {paz.alerts.length > 0 && <div className="border-t border-red-200 bg-red-50 px-4 py-2 dark:border-red-900 dark:bg-red-950/40"><ClinicalAlerts alerts={paz.alerts} /></div>}
        <div className="px-4 pb-3 pt-2">
          <div className="mb-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={st.step + 1} aria-label="Avanzamento seduta"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((st.step + 1) / STEPS.length) * 100}%` }} /></div>
          <ol className="flex gap-1 overflow-x-auto text-xs">{STEPS.map((l, i) => (
            <li key={l} className="flex-1"><button type="button" disabled={i > st.step} onClick={() => i <= st.step && go(i)} aria-current={i === st.step ? 'step' : undefined} className={cn('flex min-h-[44px] w-full items-center justify-center gap-1 rounded-md px-1 text-center font-medium', i === st.step ? 'bg-accent-soft text-accent-ink' : i < st.step ? 'text-ink hover:bg-muted' : 'text-sub')}>
              <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold', i < st.step ? 'bg-accent text-white' : i === st.step ? 'border-2 border-accent' : 'border border-line')}>{i < st.step ? <Check className="h-3 w-3" /> : i + 1}</span><span className="hidden lg:inline">{l}</span></button></li>
          ))}</ol>
        </div>
      </div>

      {closed && <div role="alert" className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">Questa seduta è già stata conclusa: consulta i dati ma non puoi chiuderla di nuovo.</div>}
      {!closed && appt.stato !== 'in_poltrona' && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <span>Il paziente non risulta ancora in poltrona (stato: {appt.stato.replace('_', ' ')}).</span>
          <Button variant="accent" size="lg" className={BIG} onClick={() => { s.setApptStatus(appt.id, 'in_poltrona'); toast('Paziente accomodato in poltrona') }}>Imposta “In poltrona”</Button>
        </div>
      )}

      <Card className="min-h-[360px]">
        <h2 className="mb-4 text-lg font-semibold">{st.step + 1}. {STEPS[st.step]}</h2>

        {st.step === 0 && <StepAlert paz={paz} ok={st.alertOk} onOk={(v) => up({ alertOk: v })} />}

        {st.step === 1 && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 text-sm font-medium">Dal piano di cura (voci accettate non ancora eseguite)</div>
              {planItems.length === 0 ? <p className="rounded-md bg-muted/50 p-3 text-sm text-sub">Nessuna voce di piano pendente per questo paziente: aggiungi prestazioni extra qui sotto.</p> : (
                <div className="grid gap-2 md:grid-cols-2">{planItems.map((i) => (
                  <label key={i.key} className={cn('flex min-h-[56px] cursor-pointer items-center gap-3 rounded-lg border p-3', st.voci.includes(i.key) ? 'border-accent bg-accent-soft' : 'border-line hover:bg-muted/50')}>
                    <input type="checkbox" className="h-6 w-6 accent-[rgb(var(--accent))]" checked={st.voci.includes(i.key)} onChange={(e) => up({ voci: e.target.checked ? [...st.voci, i.key] : st.voci.filter((x) => x !== i.key) })} />
                    <span className="flex-1"><span className="block font-medium">{i.voce}</span><span className="text-xs text-sub">{i.codice}{i.denti.length > 0 && ` · denti ${i.denti.join(', ')}`}</span></span>
                  </label>))}</div>
              )}
            </div>
            <div>
              <div className="mb-2 text-sm font-medium">Prestazioni extra</div>
              <div className="flex flex-wrap gap-2">{PRESTAZIONI.map((p) => { const on = st.extra.includes(p.codice); return <button key={p.codice} type="button" aria-pressed={on} onClick={() => up({ extra: on ? st.extra.filter((x) => x !== p.codice) : [...st.extra, p.codice] })} className={cn('min-h-[44px] rounded-full border px-3.5 text-sm font-medium', on ? 'border-accent bg-accent text-white' : 'border-line hover:border-accent')}>{on && <Check className="mr-1 inline h-4 w-4" />}{p.voce}</button> })}</div>
            </div>
            <div className="rounded-md bg-muted/50 p-3 text-sm"><b>{chosen.length}</b> trattamento/i scelto/i</div>
          </div>
        )}

        {st.step === 2 && (
          <div className="space-y-3">
            {chosen.some((i) => hasTeeth(i.codice)) ? <>
              <p className="text-sm text-sub">Seleziona i denti trattati oggi e segna l’eseguito. Denti previsti dal piano: {proposedTeeth.length ? proposedTeeth.join(', ') : 'nessuno indicato'}.</p>
              <Odontogram marks={paz.denti} layer="tutti" selected={st.selTeeth} onSelect={(v) => up({ selTeeth: v })} />
              <div className="flex flex-wrap items-end gap-3">
                <Button className={BIG} onClick={() => up({ selTeeth: proposedTeeth })} disabled={!proposedTeeth.length}>Seleziona i denti previsti</Button>
                <Field label="Condizione da registrare" className="w-56"><Select className={FIELD_BIG} value={st.cond} onChange={(e) => up({ cond: e.target.value as Cond })}>{(Object.keys(COND_META) as Cond[]).map((c) => <option key={c} value={c}>{COND_META[c].label}</option>)}</Select></Field>
                <Button variant="accent" className={BIG} disabled={!st.selTeeth.length} onClick={() => { st.selTeeth.forEach((fdi) => s.markTooth(paz.id, { fdi, level: 'eseguito', cond: st.cond, data: new Date().toISOString() })); up({ marked: [...new Set([...st.marked, ...st.selTeeth])], selTeeth: [] }); toast(`Eseguito registrato su ${st.selTeeth.length} dent${st.selTeeth.length === 1 ? 'e' : 'i'}`) }}>Segna eseguito ({st.selTeeth.length})</Button>
              </div>
              {st.marked.length > 0 && <p className="text-sm text-emerald-700 dark:text-emerald-300">Già registrati oggi: {st.marked.join(', ')}</p>}
            </> : <p className="rounded-md bg-muted/50 p-4 text-sm text-sub">I trattamenti scelti non riguardano singoli denti: nessun aggiornamento dell’odontogramma necessario. Puoi proseguire.</p>}
          </div>
        )}

        {st.step === 3 && (
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Anestesia"><Select className={FIELD_BIG} value={st.anest} onChange={(e) => up({ anest: e.target.value })}>{['nessuna', 'topica', 'infiltrativa con articaina 4%', 'plessica', 'tronculare mandibolare'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <Field label="Esito"><Select className={FIELD_BIG} value={st.esito} onChange={(e) => up({ esito: e.target.value })}>{['regolare, senza complicanze', 'regolare, lieve sanguinamento gestito', 'da ricontrollare', 'complicanze (descrivere nel testo)'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <div className="flex items-end pb-2"><Checkbox className="text-base" checked={st.diga} onChange={(e) => up({ diga: e.target.checked })} label="Diga di gomma" /></div>
            </div>
            <Field label="Testo della nota clinica (modificabile)"><Textarea className="min-h-[200px] text-base" value={st.note} onChange={(e) => up({ note: e.target.value })} /></Field>
            <Button className={BIG} onClick={() => { up({ note: composeNote(chosen, st.selTeeth.length ? st.selTeeth : st.marked.length ? st.marked : proposedTeeth, st) }); toast('Testo rigenerato dal modello', 'blue') }}>Rigenera dal modello</Button>
          </div>
        )}

        {st.step === 4 && <StepMateriali st={st} up={up} stock={stockClin} teeth={[...new Set([...st.marked, ...proposedTeeth])]} />}

        {st.step === 5 && <StepSter st={st} up={up} />}

        {st.step === 6 && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 text-sm font-medium">Nuovo appuntamento</div>
              <NewAppt pazienteId={paz.id} medicoId={appt.medicoId} onCreated={(id) => up({ nextAppts: [...st.nextAppts, id] })} />
              {st.nextAppts.length > 0 && <ul className="mt-2 space-y-1 text-sm">{st.nextAppts.map((id) => { const a = s.appointments.find((x) => x.id === id); return a ? <li key={id} className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-600" />{APPT_KIND_LABEL[a.tipo]} il {fmtDateTime(a.inizio)} · {a.poltrona}</li> : null })}</ul>}
            </div>
            <div className="border-t border-line pt-4">
              <div className="mb-2 text-sm font-medium">Prescrizione al laboratorio</div>
              <div className="flex flex-wrap gap-2">
                {(() => { const pro = chosen.find((i) => i.codice.startsWith('PRO') && i.plan) ?? planItems.find((i) => i.codice.startsWith('PRO'))
                  const qs = new URLSearchParams({ paziente: paz.id, appt: appt.id }); if (pro?.plan) { qs.set('quote', pro.plan.quoteId); qs.set('voce', pro.plan.itemId) }
                  return <Link to={`/clinica/prescrizione-lab?${qs}`}><Button className={BIG} icon={<FlaskConical className="h-5 w-5" />}>{pro ? `Prescrivi: ${pro.voce}` : 'Nuova prescrizione al laboratorio'}</Button></Link> })()}
              </div>
              <p className="mt-1 text-xs text-sub">I dati della seduta restano salvati: potrai tornare qui e chiudere.</p>
            </div>
            {appt.tipo === 'prova' && (
              <div className="border-t border-line pt-4">
                <div className="mb-2 text-sm font-medium">Esito della prova{order && <> · lavoro <Link className="text-accent hover:underline" to={`/laboratorio/lavori/${order.id}`}>{order.codice}</Link></>}</div>
                {!order ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"><AlertTriangle className="mr-1 inline h-4 w-4" />Nessun lavoro collegato a questo appuntamento di prova.</p> : st.trial.done ? <Badge tone="green"><Check className="h-3 w-3" />Esito registrato e comunicato al laboratorio</Badge> : (
                  <div className="space-y-2">
                    <div className="flex gap-6"><Radio name="te" className="text-base" checked={st.trial.esito === 'ok'} onChange={() => up({ trial: { ...st.trial, esito: 'ok' } })} label="Prova OK: consegna definitiva" /><Radio name="te" className="text-base" checked={st.trial.esito === 'modifiche'} onChange={() => up({ trial: { ...st.trial, esito: 'modifiche' } })} label="Servono modifiche" /></div>
                    <Textarea placeholder="Note per il laboratorio (contatti, colore, margini…)" className="text-base" value={st.trial.note} onChange={(e) => up({ trial: { ...st.trial, note: e.target.value } })} />
                    <Button variant="accent" className={BIG} disabled={st.trial.esito === 'modifiche' && !st.trial.note.trim()} onClick={() => { s.trialOutcome(order.id, { esito: st.trial.esito, note: st.trial.note || 'Prova ok' }); up({ trial: { ...st.trial, done: true } }); toast(st.trial.esito === 'ok' ? 'Prova OK: lavoro pronto per la consegna definitiva' : 'Lavoro rientrato in laboratorio con le modifiche richieste', st.trial.esito === 'ok' ? 'green' : 'amber') }}>Registra esito</Button>
                  </div>
                )}
              </div>
            )}
            {appt.tipo === 'cementazione' && <div className="rounded-md border border-line bg-muted/40 p-3 text-sm">Questa è una <b>cementazione</b>: alla chiusura l’appuntamento passa a “Completato”, il lavoro risulta completato, la voce di piano diventa eseguita e fatturabile.</div>}
          </div>
        )}

        {st.step === 7 && <Summary paz={paz.id} chosen={chosen} st={st} appt={appt.id} closed={closed} onClose={closeSession} />}
      </Card>

      <div className="mt-4 flex items-center justify-between gap-3">
        <Button className={BIG} disabled={st.step === 0} icon={<ArrowLeft className="h-5 w-5" />} onClick={() => go(st.step - 1)}>Indietro</Button>
        <div className="flex-1 text-center text-sm text-amber-700 dark:text-amber-300" role={reason ? 'status' : undefined}>{reason}</div>
        {st.step < STEPS.length - 1 && <Button variant="accent" className={BIG} disabled={!!reason} onClick={() => go(st.step + 1)}>Avanti<ArrowRight className="h-5 w-5" /></Button>}
      </div>
    </div>
  )
}

/* ───────── Passo 1 ───────── */
function StepAlert({ paz, ok, onOk }: { paz: NonNullable<ReturnType<typeof useStore.getState>['patients'][number]>; ok: boolean; onOk: (v: boolean) => void }) {
  const last = [...paz.anamnesi].sort((a, b) => b.data.localeCompare(a.data))[0]
  const months = last ? differenceInMonths(new Date(), parseISO(last.data)) : null
  const yes = last ? Object.entries(last.risposte).filter(([, v]) => v === true || (typeof v === 'string' && v.trim() && v !== 'no')) : []
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 text-sm font-medium">Alert clinici</div>
        {paz.alerts.length === 0 ? <p className="text-sm text-sub">Nessun alert clinico registrato.</p> : <ul className="space-y-1.5">{paz.alerts.map((a, i) => <li key={i} className="rounded-md bg-red-600 px-3 py-2 text-white"><b>{ALERT_LABEL[a.kind]}</b> — {a.nota}</li>)}</ul>}
      </div>
      <div>
        <div className="mb-2 flex items-center gap-2 text-sm font-medium">Anamnesi {last && <span className="font-normal text-sub">ultimo aggiornamento {fmtDate(last.data)}</span>}</div>
        {!last ? <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"><AlertTriangle className="mr-1 inline h-4 w-4" />Nessuna anamnesi firmata: da compilare prima della seduta.</p> : <>
          {months! > 12 && <p role="alert" className="mb-2 rounded-md bg-amber-50 p-3 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100"><AlertTriangle className="mr-1 inline h-4 w-4" />L’anamnesi ha {months} mesi: chiedi al paziente se è cambiato qualcosa e aggiornala.</p>}
          <div className="flex flex-wrap gap-1.5">{yes.length === 0 ? <span className="text-sm text-sub">Nessuna condizione segnalata.</span> : yes.map(([k, v]) => <Badge key={k} tone="amber">{k.replace(/_/g, ' ')}{typeof v === 'string' ? `: ${v}` : ''}</Badge>)}</div>
          <Link to={`/clinica/pazienti/${paz.id}/anamnesi`} className="mt-2 inline-block text-sm text-accent hover:underline">Apri anamnesi completa</Link></>}
      </div>
      <label className={cn('flex min-h-[64px] cursor-pointer items-center gap-4 rounded-lg border-2 p-4', ok ? 'border-accent bg-accent-soft' : 'border-line')}>
        <input type="checkbox" className="h-7 w-7 accent-[rgb(var(--accent))]" checked={ok} onChange={(e) => onOk(e.target.checked)} />
        <span className="text-base font-semibold">Ho verificato alert e anamnesi</span>
      </label>
    </div>
  )
}

/* ───────── Passo 5 ───────── */
function StepMateriali({ st, up, stock, teeth }: { st: SState; up: (p: Partial<SState>) => void; stock: ReturnType<typeof useStore.getState>['stock']; teeth: number[] }) {
  const [art, setArt] = useState(''); const [lotto, setLotto] = useState(''); const [qta, setQta] = useState(1); const [dente, setDente] = useState('')
  const item = stock.find((x) => x.id === art)
  const now = new Date()
  const lot = item?.lotti.find((l) => l.lotto === lotto)
  const used = st.mats.filter((m) => m.articoloId === art && m.lotto === lotto).reduce((a, m) => a + m.qta, 0)
  const err = !item ? '' : !lotto && item.impianto ? 'Il lotto è obbligatorio per gli impianti.' : lot && parseISO(lot.scadenza) < now ? 'Lotto scaduto: non utilizzabile.' : lot && qta + used > lot.qta ? `Quantità superiore alla giacenza del lotto (${lot.qta}).` : item.impianto && !dente ? 'Indica il dente per il passaporto implantare.' : !lotto ? 'Scegli il lotto.' : ''
  const add = () => {
    if (!item || err) return
    const row: MatRow = { articoloId: item.id, nome: item.nome, lotto, qta, dente: dente ? Number(dente) : undefined, impianto: item.impianto, unita: item.unita }
    up({ mats: [...st.mats, row] }); setArt(''); setLotto(''); setQta(1); setDente('')
    toast(`${item.nome} aggiunto`, 'blue')
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-[2fr_1.5fr_90px_130px_auto] md:items-end">
        <Field label="Articolo"><Select className={FIELD_BIG} value={art} onChange={(e) => { setArt(e.target.value); setLotto('') }}><option value="">Scegli dal magazzino…</option>{stock.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.impianto ? ' (impianto)' : ''}</option>)}</Select></Field>
        <Field label="Lotto (scadenza)"><Select className={FIELD_BIG} value={lotto} disabled={!item} onChange={(e) => setLotto(e.target.value)}><option value="">Scegli lotto…</option>{item?.lotti.map((l) => { const exp = parseISO(l.scadenza) < now; return <option key={l.lotto} value={l.lotto} disabled={exp || l.qta <= 0}>{l.lotto} · scad. {fmtDate(l.scadenza)} · {l.qta} {item.unita}{exp ? ' · SCADUTO' : parseISO(l.scadenza) < addDays(now, 30) ? ' · in scadenza' : ''}</option> })}</Select></Field>
        <Field label="Quantità"><Input className={FIELD_BIG} type="number" min={1} value={qta} onChange={(e) => setQta(Math.max(1, Number(e.target.value)))} /></Field>
        <Field label={item?.impianto ? 'Dente (obbligatorio)' : 'Dente'}>{teeth.length ? <Select className={FIELD_BIG} value={dente} onChange={(e) => setDente(e.target.value)}><option value="">—</option>{teeth.map((t) => <option key={t}>{t}</option>)}</Select> : <Input className={FIELD_BIG} type="number" placeholder="FDI" value={dente} onChange={(e) => setDente(e.target.value)} />}</Field>
        <Button variant="accent" className={BIG} icon={<Plus className="h-5 w-5" />} disabled={!item || !!err} onClick={add}>Aggiungi</Button>
      </div>
      {item && err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      {lot && parseISO(lot.scadenza) >= now && parseISO(lot.scadenza) < addDays(now, 30) && <p className="text-sm text-amber-700 dark:text-amber-300">Attenzione: il lotto scade il {fmtDate(lot.scadenza)}.</p>}
      {st.mats.length === 0 ? <p className="rounded-md bg-muted/50 p-3 text-sm text-sub">Nessun materiale registrato. Se non hai usato articoli a magazzino puoi proseguire.</p> : (
        <ul className="divide-y divide-line rounded-lg border border-line">{st.mats.map((m, i) => (
          <li key={i} className="flex items-center gap-3 px-3 py-2.5 text-sm"><span className="flex-1"><b>{m.nome}</b> {m.impianto && <Badge tone="violet">Impianto · passaporto</Badge>}<br /><span className="text-sub">Lotto {m.lotto} · {m.qta} {m.unita}{m.dente ? ` · dente ${m.dente}` : ''}</span></span>
            <Button variant="ghost" aria-label={`Rimuovi ${m.nome}`} className="h-11 w-11 px-0" onClick={() => up({ mats: st.mats.filter((_, k) => k !== i) })}><Trash2 className="h-5 w-5" /></Button></li>))}</ul>
      )}
    </div>
  )
}

/* ───────── Passo 6 ───────── */
function StepSter({ st, up }: { st: SState; up: (p: Partial<SState>) => void }) {
  const ster = useStore((s) => s.ster)
  const limit = addDays(new Date(), -3)
  const recent = [...ster].filter((c) => parseISO(c.data) >= limit).sort((a, b) => b.data.localeCompare(a.data))
  const cyc = ster.find((c) => c.id === st.sterId)
  return (
    <div className="space-y-4">
      <p className="text-sm text-sub">Collega il kit usato a un ciclo di autoclave degli ultimi 3 giorni. I cicli non conformi non sono selezionabili.</p>
      <div className="grid gap-2 md:grid-cols-2">{recent.map((c) => {
        const bad = c.esito !== 'conforme'
        return <label key={c.id} className={cn('flex min-h-[56px] items-center gap-3 rounded-lg border p-3', bad ? 'cursor-not-allowed border-red-300 bg-red-50 opacity-80 dark:border-red-900 dark:bg-red-950/40' : 'cursor-pointer', st.sterId === c.id ? 'border-accent bg-accent-soft' : !bad && 'border-line hover:bg-muted/50')}>
          <input type="radio" name="ciclo" className="h-5 w-5 accent-[rgb(var(--accent))]" disabled={bad} checked={st.sterId === c.id} onChange={() => up({ sterId: c.id, kit: '' })} />
          <span className="flex-1 text-sm"><b>{c.numero}</b> · {fmtDateTime(c.data)}<br /><span className="text-sub">{c.operatore}{c.testBD && ' · test BD ok'}</span></span>
          {bad && <Badge tone="red">Non conforme</Badge>}</label> })}</div>
      {recent.length === 0 && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Nessun ciclo recente: registra un nuovo ciclo in Sterilizzazione.</p>}
      {cyc && <Field label="Kit usato nella seduta" className="max-w-sm"><Select className={FIELD_BIG} value={st.kit} onChange={(e) => up({ kit: e.target.value })}><option value="">Scegli il kit…</option>{cyc.kit.map((k) => <option key={k.nome} value={k.nome}>{k.nome}{k.pazienteId ? ' (già assegnato)' : ''}</option>)}</Select></Field>}
    </div>
  )
}

/* ───────── Nuovo appuntamento ───────── */
function NewAppt({ pazienteId, medicoId, onCreated }: { pazienteId: string; medicoId: string; onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false); const addAppt = useStore((x) => x.addAppt)
  const [f, setF] = useState({ tipo: 'controllo', data: addDays(new Date(), 14).toISOString().slice(0, 10), ora: '09:00', poltrona: POLTRONE[0], medico: medicoId })
  return (
    <>
      <Button className={BIG} icon={<Plus className="h-5 w-5" />} onClick={() => setOpen(true)}>Fissa un nuovo appuntamento</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Nuovo appuntamento" footer={<><Button onClick={() => setOpen(false)}>Annulla</Button><Button variant="accent" onClick={() => { const id = addAppt({ pazienteId, medicoId: f.medico, poltrona: f.poltrona, inizio: new Date(`${f.data}T${f.ora}:00`).toISOString(), durata: APPT_KIND_DURATION[f.tipo] ?? 30, tipo: f.tipo as never }); onCreated(id); setOpen(false); toast('Appuntamento fissato') }}>Conferma</Button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo"><Select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>{Object.entries(APPT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Medico"><Select value={f.medico} onChange={(e) => setF({ ...f, medico: e.target.value })}>{DOCTORS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select></Field>
          <Field label="Data"><Input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Field>
          <Field label="Ora"><Input type="time" step={900} value={f.ora} onChange={(e) => setF({ ...f, ora: e.target.value })} /></Field>
          <Field label="Poltrona"><Select value={f.poltrona} onChange={(e) => setF({ ...f, poltrona: e.target.value })}>{POLTRONE.map((p) => <option key={p}>{p}</option>)}</Select></Field>
        </div>
      </Modal>
    </>
  )
}

/* ───────── Passo 8 ───────── */
function Summary({ paz, chosen, st, appt, closed, onClose }: { paz: string; chosen: Item[]; st: SState; appt: string; closed: boolean; onClose: () => void }) {
  const s = useStore()
  const p = s.patients.find((x) => x.id === paz)!; const a = s.appointments.find((x) => x.id === appt)!
  const cyc = s.ster.find((c) => c.id === st.sterId)
  const tot = chosen.reduce((x, i) => x + i.prezzo, 0)
  const row = (t: string, body: React.ReactNode) => <div className="grid gap-1 border-b border-line py-3 last:border-0 md:grid-cols-[180px_1fr]"><div className="text-sm font-medium text-sub">{t}</div><div className="text-sm">{body}</div></div>
  return (
    <div>
      {row('Paziente', <>{pName(p)} · {APPT_KIND_LABEL[a.tipo]}</>)}
      {row('Trattamenti', chosen.length ? <ul>{chosen.map((i) => <li key={i.key}>{i.voce}{i.denti.length > 0 && ` (${i.denti.join(', ')})`} · {i.prezzo} €</li>)}</ul> : '—')}
      {row('Denti marcati', st.marked.length ? st.marked.join(', ') : 'Nessuno')}
      {row('Materiali', st.mats.length ? <ul>{st.mats.map((m, i) => <li key={i}>{m.nome} · lotto {m.lotto} × {m.qta}{m.dente ? ` · dente ${m.dente}` : ''}</li>)}</ul> : 'Nessuno')}
      {row('Nota clinica', <pre className="whitespace-pre-wrap font-sans">{st.note || '—'}</pre>)}
      {row('Sterilizzazione', cyc ? `Ciclo ${cyc.numero} · ${st.kit}` : '—')}
      {row('Prossimi passi', st.nextAppts.length ? `${st.nextAppts.length} nuovo/i appuntamento/i fissato/i` : 'Nessun nuovo appuntamento fissato')}
      {a.tipo === 'prova' && row('Esito prova', st.trial.done ? (st.trial.esito === 'ok' ? 'Prova OK' : 'Modifiche richieste') : <span className="text-amber-700">Non ancora registrato</span>)}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/50 p-4">
        <div><div className="text-xs text-sub">Importo da inviare alla cassa</div><div className="text-2xl font-semibold tabular-nums">{new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(tot)}</div></div>
        <Button variant="accent" size="lg" className="h-14 px-8 text-lg" disabled={closed} onClick={onClose}>Chiudi seduta e invia alla cassa</Button>
      </div>
    </div>
  )
}
