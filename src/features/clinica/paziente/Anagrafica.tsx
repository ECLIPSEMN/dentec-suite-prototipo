import { useState } from 'react'
import { CheckCircle2, PenLine, ShieldCheck } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, Field, Input, KV, Modal, Select, Switch } from '@/components/ui/base'
import { SignaturePad } from '@/components/domain/misc'
import type { Patient } from '@/domain/types'
import { DOCTORS } from '@/mocks/base'
import { age, fmtDate } from '@/lib/dates'
import { useCan } from '@/lib/helpers'
import { NOW, PazMissing, usePaz } from '../_paziente/shared'

export function PazAnagrafica() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Form key={p.id} p={p} />
}

function Form({ p }: { p: Patient }) {
  const patch = useStore((s) => s.patchPatient); const canEdit = useCan('paziente.edit')
  const [f, setF] = useState({ nome: p.nome, cognome: p.cognome, nascita: p.nascita.slice(0, 10), sesso: p.sesso, cf: p.cf, telefono: p.telefono, email: p.email, citta: p.citta, indirizzo: p.indirizzo, medicoId: p.medicoId, curante: p.curante, tutore: p.tutore ?? '', contatto: p.contatto })
  const [sign, setSign] = useState<'privacy' | null>(null); const [sig, setSig] = useState<string | null>(null)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const minorenne = age(p.nascita) < 18
  const dirty = JSON.stringify(f) !== JSON.stringify({ nome: p.nome, cognome: p.cognome, nascita: p.nascita.slice(0, 10), sesso: p.sesso, cf: p.cf, telefono: p.telefono, email: p.email, citta: p.citta, indirizzo: p.indirizzo, medicoId: p.medicoId, curante: p.curante, tutore: p.tutore ?? '', contatto: p.contatto })
  const valid = f.nome.trim() && f.cognome.trim() && f.nascita
  const save = () => { patch(p.id, { ...f, nascita: new Date(f.nascita).toISOString(), tutore: f.tutore.trim() || undefined }); toast('Anagrafica aggiornata') }
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card title="Dati personali" actions={canEdit && <Button variant="accent" size="sm" disabled={!dirty || !valid} onClick={save}>Salva modifiche</Button>}>
          <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-3">
            <Field label="Cognome"><Input value={f.cognome} onChange={(e) => set('cognome', e.target.value)} /></Field>
            <Field label="Nome"><Input value={f.nome} onChange={(e) => set('nome', e.target.value)} /></Field>
            <Field label="Data di nascita"><Input type="date" value={f.nascita} onChange={(e) => set('nascita', e.target.value)} /></Field>
            <Field label="Sesso"><Select value={f.sesso} onChange={(e) => set('sesso', e.target.value as 'M' | 'F')}><option value="F">Femmina</option><option value="M">Maschio</option></Select></Field>
            <Field label="Codice fiscale (fittizio)" className="sm:col-span-2"><Input className="font-mono uppercase" value={f.cf} onChange={(e) => set('cf', e.target.value)} /></Field>
            <Field label="Telefono"><Input value={f.telefono} onChange={(e) => set('telefono', e.target.value)} /></Field>
            <Field label="Email" className="sm:col-span-2"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Città"><Input value={f.citta} onChange={(e) => set('citta', e.target.value)} /></Field>
            <Field label="Indirizzo" className="sm:col-span-2"><Input value={f.indirizzo} onChange={(e) => set('indirizzo', e.target.value)} /></Field>
            <Field label="Medico referente"><Select value={f.medicoId} onChange={(e) => set('medicoId', e.target.value)}>{DOCTORS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</Select></Field>
            <Field label="Medico curante (MMG)" className="sm:col-span-2"><Input value={f.curante} onChange={(e) => set('curante', e.target.value)} /></Field>
          </fieldset>
        </Card>
        <Card title={minorenne ? 'Familiare / tutore (paziente minorenne)' : 'Familiare / tutore'}>
          <fieldset disabled={!canEdit}>
            <Field label="Nome e relazione" hint={minorenne ? 'Obbligatorio per i minori: firma consensi e anamnesi.' : 'Facoltativo per i maggiorenni (es. persona di riferimento).'} error={minorenne && !f.tutore.trim() ? 'Indica il tutore legale' : undefined}><Input value={f.tutore} onChange={(e) => set('tutore', e.target.value)} placeholder="es. Maria Rossi (madre)" /></Field>
          </fieldset>
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="Privacy e consensi">
          <div className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-2 rounded-md bg-muted p-3">
              <div><div className="flex items-center gap-1.5 font-medium"><ShieldCheck className="h-4 w-4 text-accent" />Informativa privacy (GDPR)</div><div className="mt-0.5 text-xs text-sub">{p.consensoPrivacy.firma ? <>Firmata il {fmtDate(p.consensoPrivacy.data)}</> : <>Consegnata il {fmtDate(p.consensoPrivacy.data)} · firma mancante</>}</div></div>
              {p.consensoPrivacy.firma ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" />Firmata</Badge> : <Badge tone="amber">Da firmare</Badge>}
            </div>
            {canEdit && <Button size="sm" icon={<PenLine className="h-3.5 w-3.5" />} onClick={() => { setSig(null); setSign('privacy') }}>{p.consensoPrivacy.firma ? 'Ripeti la firma' : 'Acquisisci firma'}</Button>}
            <div className="border-t border-line pt-3">
              <Switch checked={p.consensoMarketing} onChange={(v) => { if (!canEdit) return; patch(p.id, { consensoMarketing: v }); toast(v ? 'Consenso marketing registrato' : 'Consenso marketing revocato', v ? 'green' : 'amber') }} label="Consenso a comunicazioni promozionali" />
              <p className="mt-1 text-xs text-sub">Se disattivo, il paziente riceve solo promemoria e richiami di cura.</p>
              {!canEdit && <p className="mt-1 text-xs text-sub">Il tuo ruolo non può modificare i consensi.</p>}
            </div>
          </div>
        </Card>
        <Card title="Preferenze di contatto">
          <fieldset disabled={!canEdit}>
            <Field label="Canale preferito per promemoria e richiami"><Select value={p.contatto} onChange={(e) => { patch(p.id, { contatto: e.target.value as Patient['contatto'] }); toast('Preferenza di contatto aggiornata') }}>{['SMS', 'WhatsApp', 'Email', 'Telefono'].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          </fieldset>
          <dl className="mt-3 border-t border-line pt-2"><KV k="Paziente dal" v={fmtDate(p.creato)} /><KV k="Ultimo accesso" v={p.ultimoAccesso ? fmtDate(p.ultimoAccesso) : '—'} /></dl>
        </Card>
      </div>
      <Modal open={sign === 'privacy'} onClose={() => setSign(null)} title="Firma informativa privacy" footer={<><Button onClick={() => setSign(null)}>Annulla</Button><Button variant="accent" disabled={!sig} onClick={() => { patch(p.id, { consensoPrivacy: { data: NOW(), firma: true } }); toast('Informativa privacy firmata'); setSign(null) }}>Conferma firma</Button></>}>
        <p className="mb-3 text-sm text-sub">{minorenne && p.tutore ? `Firma del tutore: ${p.tutore}.` : `Firma di ${p.nome} ${p.cognome}.`} Dichiaro di aver preso visione dell’informativa sul trattamento dei dati personali (Reg. UE 2016/679).</p>
        <SignaturePad onChange={setSig} />
      </Modal>
    </div>
  )
}
