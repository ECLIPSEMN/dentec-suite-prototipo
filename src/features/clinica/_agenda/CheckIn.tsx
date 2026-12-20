import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, AlertTriangle, CircleAlert, UserCheck } from 'lucide-react'
import { differenceInMonths, parseISO } from 'date-fns'
import { Button, Checkbox, Modal } from '@/components/ui/base'
import { SignaturePad } from '@/components/domain/misc'
import { ClinicalAlerts } from '@/components/domain/badges'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { pName } from '@/lib/helpers'
import { eur, fmtDate, fmtTime } from '@/lib/dates'
import { APPT_KIND_LABEL } from '@/mocks/base'
import { cn } from '@/lib/utils'

type Esito = 'ok' | 'warn'
function Check({ n, title, esito, children }: { n: number; title: string; esito: Esito; children?: React.ReactNode }) {
  return (
    <li className={cn('rounded-lg border p-3', esito === 'ok' ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30' : 'border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30')}>
      <div className="flex items-start gap-2.5">
        {esito === 'ok' ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-label="Verificato" /> : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-label="Attenzione" />}
        <div className="min-w-0 flex-1 text-sm"><div className="font-semibold">{n}. {title}</div><div className="mt-0.5 text-sub">{children}</div></div>
      </div>
    </li>
  )
}

/** Check-in alla reception: 4 controlli con esito visivo. Si può procedere anche con avvisi. */
export function CheckInModal({ apptId, onClose }: { apptId: string | null; onClose: () => void }) {
  const appt = useStore((s) => s.appointments.find((a) => a.id === apptId))
  const patient = useStore((s) => s.patients.find((p) => p.id === appt?.pazienteId))
  const installments = useStore((s) => s.installments)
  const [sign, setSign] = useState<string | null>(null)
  if (!apptId || !appt || !patient) return null

  const missing = [!patient.telefono && 'telefono', !patient.email && 'email', !patient.indirizzo && 'indirizzo', !patient.cf && 'codice fiscale'].filter(Boolean) as string[]
  const lastAnam = [...patient.anamnesi].sort((a, b) => b.data.localeCompare(a.data))[0]
  const months = lastAnam ? differenceInMonths(new Date(), parseISO(lastAnam.data)) : null
  const anamOk = months !== null && months <= 12
  const privacyOk = patient.consensoPrivacy.firma
  const scaduteRate = installments.filter((i) => i.pazienteId === patient.id && !i.pagata && parseISO(i.scadenza) < new Date())
  const saldo = scaduteRate.reduce((a, b) => a + b.importo, 0)
  const warns = [missing.length > 0, !anamOk, !privacyOk, saldo > 0].filter(Boolean).length

  const signNow = () => {
    if (!sign) return
    useStore.getState().patchPatient(patient.id, { consensoPrivacy: { data: new Date().toISOString(), firma: true } })
    toast('Consenso privacy firmato e registrato', 'green'); setSign(null)
  }
  const go = (toWaiting: boolean) => {
    const st = useStore.getState()
    if (appt.stato === 'prenotato') st.setApptStatus(appt.id, 'confermato')
    st.setApptStatus(appt.id, 'arrivato')
    st.patchAppt(appt.id, { attesaDal: new Date().toISOString() })
    if (toWaiting) st.setApptStatus(appt.id, 'sala_attesa')
    toast(`${pName(patient)}: check-in completato${warns ? ` (${warns} avvis${warns === 1 ? 'o' : 'i'} da gestire)` : ''}`, warns ? 'amber' : 'green')
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={<span className="inline-flex items-center gap-2"><UserCheck className="h-5 w-5 text-accent" />Check-in · {pName(patient)}</span>}
      footer={<><Button onClick={onClose}>Annulla</Button><Button onClick={() => go(false)}>Solo arrivato</Button><Button variant="accent" onClick={() => go(true)}>{warns ? 'Procedi comunque → sala d’attesa' : 'Conferma → sala d’attesa'}</Button></>}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{fmtTime(appt.inizio)} · {APPT_KIND_LABEL[appt.tipo]}</span><span className="text-sub">{fmtDate(appt.inizio)}</span>
        <ClinicalAlerts alerts={patient.alerts} compact />
      </div>
      <ul className="space-y-2.5">
        <Check n={1} title="Anagrafica completa" esito={missing.length ? 'warn' : 'ok'}>
          {missing.length ? <>Mancano: <b className="text-ink">{missing.join(', ')}</b>. <Link className="font-medium text-accent hover:underline" to={`/clinica/pazienti/${patient.id}/anagrafica`} onClick={onClose}>Completa anagrafica</Link></> : 'Telefono, email, indirizzo e codice fiscale presenti.'}
        </Check>
        <Check n={2} title="Anamnesi aggiornata" esito={anamOk ? 'ok' : 'warn'}>
          {lastAnam ? <>Ultima versione del {fmtDate(lastAnam.data)} ({months} mesi fa){!anamOk && <> — oltre 12 mesi. </>}</> : 'Nessuna anamnesi registrata. '}
          {!anamOk && <Link className="font-medium text-accent hover:underline" to={`/clinica/pazienti/${patient.id}/anamnesi`} onClick={onClose}>Aggiorna anamnesi</Link>}
        </Check>
        <Check n={3} title="Consensi" esito={privacyOk ? 'ok' : 'warn'}>
          {privacyOk ? <>Privacy firmata il {fmtDate(patient.consensoPrivacy.data)}.</> : (
            <div className="mt-1 space-y-2">
              <div>Consenso al trattamento dei dati da firmare.</div>
              <SignaturePad height={110} onChange={setSign} />
              <Button size="sm" variant="accent" disabled={!sign} onClick={signNow}>Registra firma</Button>
            </div>
          )}
          <div className="mt-2"><Checkbox checked={patient.consensoMarketing} onChange={(e) => useStore.getState().patchPatient(patient.id, { consensoMarketing: e.target.checked })} label={<span className="text-ink">Consenso marketing / promemoria promozionali (facoltativo)</span>} /></div>
        </Check>
        <Check n={4} title="Saldo aperto" esito={saldo > 0 ? 'warn' : 'ok'}>
          {saldo > 0 ? <><b className="text-ink">{eur(saldo)}</b> da saldare ({scaduteRate.length} rat{scaduteRate.length === 1 ? 'a scaduta' : 'e scadute'}). <Link className="font-medium text-accent hover:underline" to={`/clinica/cassa?incasso=1&paziente=${patient.id}`} onClick={onClose}>Incassa ora</Link></> : 'Nessuna rata scaduta.'}
        </Check>
      </ul>
      {warns > 0 && <div className="mt-3 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300"><CircleAlert className="h-4 w-4" />Gli avvisi non bloccano il check-in: vengono segnalati in cartella.</div>}
    </Modal>
  )
}
