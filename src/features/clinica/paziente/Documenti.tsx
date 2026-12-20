import { useState } from 'react'
import { FileText, FileSignature, Pill, Stethoscope } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Badge, Button, Card, EmptyState, Field, FutureButton, Input, Modal, Textarea } from '@/components/ui/base'
import { FileDropzone, PrintHeader, PrintSheet, SignaturePad } from '@/components/domain/misc'
import { ConsentSheet } from '@/components/domain/docs'
import type { Patient } from '@/domain/types'
import { fmtDate } from '@/lib/dates'
import { pName, staffName, useCan } from '@/lib/helpers'
import { uid } from '@/lib/utils'
import { NOW, PazMissing, usePaz } from '../_paziente/shared'

const CONSENSI: { nome: string; per: string; body?: string }[] = [
  { nome: 'Consenso conservativa', per: 'Otturazioni e ricostruzioni' }, { nome: 'Consenso endodonzia', per: 'Devitalizzazioni e ritrattamenti', body: 'Sono stati illustrati lo scopo del trattamento canalare, la possibilità di strumenti fratturati, di dolore post-operatorio e di insuccesso, nonché l’alternativa dell’estrazione.' },
  { nome: 'Consenso chirurgia orale', per: 'Estrazioni e chirurgia', body: 'Sono stati illustrati i rischi di dolore, gonfiore, sanguinamento, infezione, lesione di strutture nervose e comunicazione oro-antrale, e le istruzioni post-operatorie.' },
  { nome: 'Consenso implantologia', per: 'Inserimento di impianti', body: 'Sono stati illustrati le fasi chirurgiche e protesiche, i tempi di guarigione, il rischio di mancata osteointegrazione e di perimplantite, e l’importanza dell’igiene e dei controlli periodici.' },
  { nome: 'Consenso protesi', per: 'Corone, ponti e protesi rimovibili' }, { nome: 'Consenso sbiancamento', per: 'Trattamenti estetici' }, { nome: 'Consenso ortodonzia', per: 'Apparecchi fissi e mobili' },
]

type Kind = 'certificato' | 'prescrizione'
function DocSheet({ p, kind, medico, campi }: { p: Patient; kind: Kind; medico: string; campi: Record<string, string> }) {
  return (
    <div>
      <PrintHeader title={kind === 'certificato' ? 'Certificato' : 'Prescrizione farmacologica'} />
      <p className="mb-3 text-[10pt]">Si dichiara che il/la paziente <b>{pName(p)}</b>, nato/a il {fmtDate(p.nascita)}, C.F. {p.cf}</p>
      {kind === 'certificato'
        ? <p className="mb-16 text-[10.5pt] leading-relaxed">{campi.testo || 'è stato/a sottoposto/a a prestazione odontoiatrica presso questo studio in data odierna.'}</p>
        : <div className="mb-16 text-[10.5pt]"><p className="mb-2">si prescrive:</p><div className="rounded border border-slate-400 p-3"><div className="text-[12pt] font-semibold">{campi.farmaco || '________________'}</div><div>Posologia: {campi.posologia || '________________'}</div><div>Durata: {campi.durata || '________________'}</div>{campi.note && <div className="mt-1 text-slate-600">Note: {campi.note}</div>}</div></div>}
      <div className="flex justify-between text-[9.5pt]"><span>Ginosa, {fmtDate(new Date())}</span><span className="w-60 border-t border-slate-500 pt-1 text-center">{staffName(medico)}<br />Timbro e firma</span></div>
    </div>
  )
}

export function PazDocumenti() {
  const p = usePaz()
  if (!p) return <PazMissing />
  return <Body key={p.id} p={p} />
}

function Body({ p }: { p: Patient }) {
  const docs = useStore((s) => s.patientDocs).filter((d) => d.pazienteId === p.id).sort((a, b) => b.data.localeCompare(a.data))
  const canEdit = useCan('paziente.edit') || useCan('clinica.note')
  const [cons, setCons] = useState<(typeof CONSENSI)[number] | null>(null); const [sig, setSig] = useState<string | null>(null)
  const [view, setView] = useState<string | null>(null)
  const [gen, setGen] = useState<Kind | null>(null); const [campi, setCampi] = useState<Record<string, string>>({})
  const add = (tipo: string, nome: string, firmato: boolean) => useStore.setState((s) => ({ patientDocs: [{ id: uid('pd'), pazienteId: p.id, tipo, nome, data: NOW(), firmato }, ...s.patientDocs] }))
  const viewDoc = docs.find((d) => d.id === view)
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card title="Documenti in cartella" pad={false}>
          {docs.length === 0 ? <EmptyState icon={<FileText className="h-9 w-9" />} title="Nessun documento" text="Consensi firmati, certificati e documenti caricati compariranno qui." /> : (
            <ul className="divide-y divide-line">{docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <FileSignature className="h-5 w-5 shrink-0 text-sub" aria-hidden />
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{d.nome}</div><div className="text-xs text-sub">{d.tipo} · {fmtDate(d.data)}</div></div>
                {d.firmato ? <Badge tone="green">Firmato</Badge> : <Badge>Non firmato</Badge>}
                {['Consenso informato', 'Certificato', 'Prescrizione farmacologica'].includes(d.tipo) ? <Button size="sm" onClick={() => setView(d.id)}>Anteprima</Button> : <FutureButton size="sm" tip="aprirà il file dall’archivio documentale">Apri</FutureButton>}
              </li>))}</ul>
          )}
        </Card>
        {canEdit && <Card title="Carica un documento"><FileDropzone onFiles={(f) => { f.forEach((x) => add('Documento caricato', x.name, false)); toast(`${f.length} documento/i aggiunto/i alla cartella`) }} hint="PDF, immagini o scansioni (es. esami del sangue, referti)" /></Card>}
      </div>
      <div className="space-y-4">
        <Card title="Consensi informati per prestazione">
          <ul className="space-y-2">{CONSENSI.map((c) => <li key={c.nome} className="flex items-center justify-between gap-2 rounded-md border border-line p-2.5"><div><div className="text-sm font-medium">{c.nome}</div><div className="text-xs text-sub">{c.per}</div></div>{canEdit ? <Button size="sm" variant="accent" icon={<FileSignature className="h-3.5 w-3.5" />} onClick={() => { setSig(null); setCons(c) }}>Firma</Button> : <Button size="sm" onClick={() => setView('tpl:' + c.nome)}>Anteprima</Button>}</li>)}</ul>
        </Card>
        {canEdit && (
          <Card title="Certificati e prescrizioni">
            <div className="flex flex-wrap gap-2"><Button icon={<Stethoscope className="h-4 w-4" />} onClick={() => { setCampi({}); setGen('certificato') }}>Certificato</Button><Button icon={<Pill className="h-4 w-4" />} onClick={() => { setCampi({}); setGen('prescrizione') }}>Prescrizione farmacologica</Button></div>
            <p className="mt-2 text-xs text-sub">Modelli precompilati con i dati del paziente, pronti per la stampa A4.</p>
          </Card>
        )}
      </div>

      {cons && (
        <Modal wide open onClose={() => setCons(null)} title={cons.nome}>
          <PrintSheet title="Consenso — anteprima A4"><ConsentSheet patient={p} title={cons.nome} body={cons.body} /></PrintSheet>
          <div className="no-print mt-4 max-w-md space-y-3"><Field label="Firma del paziente (tablet)"><SignaturePad onChange={setSig} /></Field>
            <Button variant="accent" disabled={!sig} onClick={() => { add('Consenso informato', cons.nome, true); toast(`${cons.nome} firmato e archiviato`); setCons(null) }}>Firma e archivia</Button></div>
        </Modal>
      )}
      {view && (
        <Modal wide open onClose={() => setView(null)} title="Anteprima documento">
          <PrintSheet onClose={() => setView(null)}>{view.startsWith('tpl:') || viewDoc?.tipo === 'Consenso informato'
            ? <ConsentSheet patient={p} title={viewDoc?.nome ?? view.slice(4)} body={CONSENSI.find((c) => c.nome === (viewDoc?.nome ?? view.slice(4)))?.body} />
            : <DocSheet p={p} kind={viewDoc?.tipo === 'Certificato' ? 'certificato' : 'prescrizione'} medico={p.medicoId} campi={{ testo: viewDoc?.nome ?? '', farmaco: viewDoc?.nome ?? '' }} />}</PrintSheet>
        </Modal>
      )}
      {gen && (
        <Modal wide open onClose={() => setGen(null)} title={gen === 'certificato' ? 'Nuovo certificato' : 'Nuova prescrizione farmacologica'}
          footer={<><Button onClick={() => setGen(null)}>Annulla</Button><Button variant="accent" onClick={() => { add(gen === 'certificato' ? 'Certificato' : 'Prescrizione farmacologica', gen === 'certificato' ? (campi.testo || 'Certificato di presenza').slice(0, 60) : (campi.farmaco || 'Prescrizione'), true); toast('Documento salvato in cartella'); setGen(null) }}>Salva in cartella</Button></>}>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            {gen === 'certificato'
              ? <Field label="Testo del certificato" className="sm:col-span-2"><Textarea value={campi.testo ?? ''} placeholder="è stato/a sottoposto/a a prestazione odontoiatrica presso questo studio in data odierna." onChange={(e) => setCampi({ ...campi, testo: e.target.value })} /></Field>
              : <><Field label="Farmaco"><Input value={campi.farmaco ?? ''} placeholder="es. Amoxicillina 1 g cpr" onChange={(e) => setCampi({ ...campi, farmaco: e.target.value })} /></Field><Field label="Posologia"><Input value={campi.posologia ?? ''} placeholder="1 cpr ogni 12 ore" onChange={(e) => setCampi({ ...campi, posologia: e.target.value })} /></Field><Field label="Durata"><Input value={campi.durata ?? ''} placeholder="6 giorni" onChange={(e) => setCampi({ ...campi, durata: e.target.value })} /></Field><Field label="Note"><Input value={campi.note ?? ''} onChange={(e) => setCampi({ ...campi, note: e.target.value })} /></Field></>}
          </div>
          {p.alerts.some((a) => a.kind === 'allergia') && gen === 'prescrizione' && <p className="mb-3 rounded-md bg-red-50 p-2.5 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">Attenzione allergia: {p.alerts.filter((a) => a.kind === 'allergia').map((a) => a.nota).join('; ')}</p>}
          <PrintSheet title="Anteprima A4"><DocSheet p={p} kind={gen} medico={p.medicoId} campi={campi} /></PrintSheet>
        </Modal>
      )}
    </div>
  )
}
