import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Cable, Monitor, Moon, RotateCcw, ScrollText, Sun } from 'lucide-react'
import { PageHeader } from '@/components/domain/misc'
import { Badge, Button, Card, ConfirmDialog, KV, Radio, Switch } from '@/components/ui/base'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { clearLocal } from '@/features/laboratorio/_gestione/shared'

const INTEGRAZIONI: { nome: string; cosa: string; dove: string }[] = [
  { nome: 'Sistema Tessera Sanitaria (STS)', cosa: 'Trasmissione automatica delle spese sanitarie alla chiusura della fattura.', dove: 'Fatture cliniche · Cassa · Amministrazione > Fatture' },
  { nome: 'Fatturazione elettronica (SDI)', cosa: 'Invio delle fatture del laboratorio, ricezione delle ricevute di consegna o scarto.', dove: 'Laboratorio > Fatturazione · Amministrazione > Fatture' },
  { nome: 'Software CAD (exocad / 3Shape)', cosa: 'Apertura del caso nel CAD con i file STL già caricati e ritorno del progetto in cartella lavoro.', dove: 'Scheda lavoro > Viewer 3D · Coda del tecnico' },
  { nome: 'Software RX / CBCT', cosa: 'Acquisizione automatica di radiografie e CBCT nel fascicolo del paziente.', dove: 'Scheda paziente > Imaging' },
  { nome: 'PEC', cosa: 'Invio e archiviazione di solleciti formali e documenti con valore legale.', dove: 'Incassi e insoluti · Clienti' },
  { nome: 'SMS / WhatsApp provider', cosa: 'Promemoria appuntamenti, richiami e avvisi di consegna con tracciamento di consegna e lettura.', dove: 'Agenda · Richiami · Sala d’attesa' },
  { nome: 'Pagamenti POS', cosa: 'Registrazione automatica dell’incasso dal terminale POS con riconciliazione.', dove: 'Cassa · Incassi' },
  { nome: 'Corrieri', cosa: 'Etichette di spedizione e tracking delle consegne agli studi esterni.', dove: 'Laboratorio > Consegne' },
]

export function Impostazioni() {
  const settings = useStore((s) => s.settings); const theme = useStore((s) => s.theme); const role = useStore((s) => s.role)
  const { setSettings, setTheme, reset, log } = useStore.getState()
  const [ask, setAsk] = useState(false)
  const canReset = role === 'titolare'
  return (
    <div>
      <PageHeader title="Impostazioni" sub="Preferenze dell’applicazione, integrazioni previste e dati demo" crumbs={[{ label: 'Impostazioni' }]}
        actions={<Link to="/impostazioni/registro"><Button icon={<ScrollText className="h-4 w-4" />}>Registro attività</Button></Link>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Software CAD" actions={<Monitor className="h-4 w-4 text-sub" />}>
          <p className="mb-3 text-sm text-sub">Il pulsante «Apri in CAD» delle schede lavoro usa il software selezionato.</p>
          <div className="flex gap-6">{(['exocad', '3Shape'] as const).map((c) => <Radio key={c} name="cad" label={c === 'exocad' ? 'exocad DentalCAD' : '3Shape Dental System'} checked={settings.cad === c} onChange={() => { setSettings({ cad: c }); log('Impostazione CAD', c, '/impostazioni'); toast(`Software CAD: ${c}`) }} />)}</div>
        </Card>
        <Card title="Aspetto">
          <div className="space-y-4">
            <div><div className="mb-2 text-xs font-medium text-sub">Tema</div><div className="flex gap-2">
              <Button variant={theme === 'light' ? 'accent' : 'secondary'} icon={<Sun className="h-4 w-4" />} onClick={() => setTheme('light')}>Chiaro</Button>
              <Button variant={theme === 'dark' ? 'accent' : 'secondary'} icon={<Moon className="h-4 w-4" />} onClick={() => setTheme('dark')}>Scuro</Button></div></div>
            <Switch checked={settings.compact} onChange={(v) => { setSettings({ compact: v }); toast(v ? 'Righe compatte attive' : 'Righe standard') }} label="Righe compatte nelle tabelle" />
          </div>
        </Card>
        <Card title="Laboratorio">
          <Switch checked={settings.approvaDesignDefault} onChange={(v) => { setSettings({ approvaDesignDefault: v }); log('Approvazione design di default', v ? 'sì' : 'no', '/impostazioni'); toast(`Approvazione del design di default: ${v ? 'richiesta' : 'non richiesta'}`) }} label="Richiedi l’approvazione del design per default sui nuovi clienti" />
          <p className="mt-2 text-xs text-sub">Ogni studio può avere una preferenza diversa nella propria scheda cliente.</p>
        </Card>
        <Card title="Informazioni sul prototipo">
          <dl className="divide-y divide-line"><KV k="Prodotto" v="Dentec Suite powered by Pavini SRL" /><KV k="Versione" v="0.9.0 (prototipo front-end)" /><KV k="Build" v={`demo ${new Date().toLocaleDateString('it-IT')}`} /><KV k="Dati" v="Fittizi · salvati nel browser (localStorage)" /><KV k="Back-end" v={<Badge tone="amber">Non presente</Badge>} /></dl>
          {canReset && <div className="mt-4 border-t border-line pt-4"><Button variant="danger" icon={<RotateCcw className="h-4 w-4" />} onClick={() => setAsk(true)}>Ripristina dati demo</Button><p className="mt-1.5 text-xs text-sub">Riporta agenda, lavori, documenti e magazzini ai valori iniziali e annulla le modifiche locali.</p></div>}
        </Card>
      </div>
      <h2 className="mb-2 mt-6 flex items-center gap-2 text-sm font-semibold"><Cable className="h-4 w-4" />Integrazioni previste</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{INTEGRAZIONI.map((i) => (
        <Card key={i.nome}><div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold">{i.nome}</h3><Badge tone="neutral">Integrazione futura</Badge></div><p className="mt-1.5 text-sm text-sub">{i.cosa}</p><p className="mt-2 text-xs"><span className="font-medium">Dove si innesta:</span> <span className="text-sub">{i.dove}</span></p></Card>))}</div>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} danger title="Ripristinare i dati demo?" confirmLabel="Ripristina" text="Tutte le modifiche fatte nel prototipo (appuntamenti, lavori, documenti, listini, preferenze dei clienti) verranno perse e i dati tornano a quelli iniziali." onConfirm={() => { reset(); clearLocal(); toast('Dati demo ripristinati', 'blue') }} />
    </div>
  )
}
