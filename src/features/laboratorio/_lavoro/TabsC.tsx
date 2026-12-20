import { useRef, useState } from 'react'
import { FileText, MessageSquare, Paperclip, Printer, Send, Tag, X } from 'lucide-react'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { Button, Card, EmptyState, IconButton, Modal, Textarea, Timeline } from '@/components/ui/base'
import { PrintSheet } from '@/components/domain/misc'
import { ConformitaSheet, DdtSheet, LabelSheet } from '@/components/domain/docs'
import type { Tone } from '@/domain/status'
import type { LabOrder } from '@/domain/types'
import { STAFF } from '@/mocks/base'
import { ago, fmtDate, fmtDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'

/* ───────── Messaggi ───────── */
export function TabMessaggi({ o }: { o: LabOrder }) {
  const role = useStore((s) => s.role); const userId = useStore((s) => s.userId); const sendMessage = useStore((s) => s.sendMessage)
  const msgs = useStore((s) => s.messages).filter((m) => m.contesto === 'ordine' && m.refId === o.id)
  const [text, setText] = useState(''); const [att, setAtt] = useState<string[]>([]); const inp = useRef<HTMLInputElement>(null)
  const mine = role === 'esterno' ? 'studio' : ['odontoiatra', 'segreteria', 'aso', 'igienista'].includes(role) ? 'clinica' : 'lab'
  const who = STAFF.find((s) => s.id === userId)?.nome ?? o.medicoNome
  const dest = mine === 'lab' ? `${o.medicoNome} (${o.clienteId === 'dentec' ? 'clinica Dentec' : 'studio'})` : 'il laboratorio Dentec'
  const send = () => {
    if (!text.trim() && !att.length) return
    sendMessage({ contesto: 'ordine', refId: o.id, autore: who, ruolo: mine, testo: `${text.trim()}${att.length ? `\n[Allegati: ${att.join(', ')}]` : ''}`.trim() })
    useStore.getState().orderEvent(o.id, `Messaggio inviato a ${dest}`, 'messaggio'); setText(''); setAtt([]); toast('Messaggio inviato', 'blue')
  }
  return (
    <Card title={<span className="inline-flex items-center gap-2"><MessageSquare className="h-4 w-4" />Conversazione sul lavoro {o.codice}</span>}>
      <div className="max-h-[420px] space-y-2 overflow-auto pr-1" aria-live="polite">
        {msgs.length === 0 && <EmptyState title="Nessun messaggio" text={`Scrivi a ${dest}: la conversazione resta legata a questo lavoro.`} />}
        {msgs.map((m) => (
          <div key={m.id} className={cn('flex', m.ruolo === mine ? 'justify-end' : 'justify-start')}>
            <div className={cn('max-w-[75%] whitespace-pre-line rounded-lg px-3 py-2 text-sm', m.ruolo === mine ? 'bg-accent text-white' : 'bg-muted')}>
              <div className={cn('mb-0.5 text-[11px]', m.ruolo === mine ? 'text-white/80' : 'text-sub')}>{m.autore} · {ago(m.data)}</div>{m.testo}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-2 border-t border-line pt-3">
        <Textarea aria-label="Scrivi un messaggio" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Scrivi a ${dest}…`} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }} />
        {att.length > 0 && <div className="flex flex-wrap gap-1.5">{att.map((a) => <span key={a} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"><Paperclip className="h-3 w-3" />{a}<IconButton label={`Rimuovi ${a}`} className="h-4 w-4" onClick={() => setAtt(att.filter((x) => x !== a))}><X className="h-3 w-3" /></IconButton></span>)}</div>}
        <div className="flex items-center justify-between">
          <span><input ref={inp} type="file" multiple className="sr-only" onChange={(e) => { setAtt([...att, ...Array.from(e.target.files ?? []).map((f) => f.name)]); if (inp.current) inp.current.value = '' }} /><Button size="sm" icon={<Paperclip className="h-3.5 w-3.5" />} onClick={() => inp.current?.click()}>Allega</Button></span>
          <Button variant="accent" icon={<Send className="h-4 w-4" />} onClick={send}>Invia</Button>
        </div>
      </div>
    </Card>
  )
}

/* ───────── Documenti generati ───────── */
export function TabDocumenti({ o }: { o: LabOrder }) {
  const docs = useStore((s) => s.docs); const addDoc = useStore((s) => s.addDoc); const patchOrder = useStore((s) => s.patchOrder); const orderEvent = useStore((s) => s.orderEvent)
  const [view, setView] = useState<null | 'ddt' | 'conf' | 'label'>(null)
  const ddt = docs.find((d) => d.id === o.ddtId) ?? docs.find((d) => d.tipo === 'DDT' && d.ordini.includes(o.id))
  const gen = () => {
    const n = docs.filter((d) => d.tipo === 'DDT').length + 1
    const id = addDoc({ tipo: 'DDT', numero: `DDT ${n}`, data: new Date().toISOString(), clienteId: o.clienteId, ordini: [o.id], importo: o.prezzo, stato: 'emessa' })
    patchOrder(o.id, { ddtId: id }); orderEvent(o.id, `DDT DDT ${n} generato`, 'nota'); toast(`DDT ${n} generato`)
  }
  const conformita = o.materiali.length > 0
  const items = [
    { key: 'ddt' as const, icon: <FileText className="h-5 w-5" />, title: 'Documento di trasporto (DDT)', text: ddt ? `${ddt.numero} del ${fmtDate(ddt.data)}` : 'Non ancora generato' },
    { key: 'conf' as const, icon: <FileText className="h-5 w-5" />, title: 'Dichiarazione di conformità', text: conformita ? `Reg. UE 2017/745 · ${o.materiali.length} materiali con lotto` : 'Registra prima i materiali e i lotti' },
    { key: 'label' as const, icon: <Tag className="h-5 w-5" />, title: 'Etichetta scatola con QR', text: `${o.codice} · 90 × 40 mm` },
  ]
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {items.map((i) => (
        <Card key={i.key}>
          <div className="flex items-start gap-3"><span className="rounded-md bg-accent-soft p-2 text-accent">{i.icon}</span><div className="min-w-0 flex-1"><div className="text-sm font-semibold">{i.title}</div><div className="text-xs text-sub">{i.text}</div></div></div>
          <div className="mt-3 flex gap-2">
            {i.key === 'ddt' && !ddt ? <Button size="sm" variant="accent" onClick={gen}>Genera DDT</Button> : <Button size="sm" variant="accent" icon={<Printer className="h-3.5 w-3.5" />} onClick={() => setView(i.key)}>Anteprima A4</Button>}
          </div>
        </Card>
      ))}
      <Modal wide open={view !== null} onClose={() => setView(null)} title={view === 'ddt' ? 'DDT' : view === 'conf' ? 'Dichiarazione di conformità' : 'Etichetta scatola'}>
        <PrintSheet onClose={() => setView(null)}>
          {view === 'ddt' && ddt && <DdtSheet doc={ddt} orders={[o]} />}
          {view === 'conf' && <ConformitaSheet order={o} />}
          {view === 'label' && <LabelSheet order={o} />}
        </PrintSheet>
      </Modal>
    </div>
  )
}

/* ───────── Cronologia ───────── */
const TIPO_TONE: Record<string, Tone> = { stato: 'blue', sync: 'amber', file: 'neutral', messaggio: 'violet', nota: 'neutral' }
export function TabCronologia({ o }: { o: LabOrder }) {
  const ev = [...o.eventi].sort((a, b) => b.data.localeCompare(a.data))
  return (
    <Card title="Cronologia completa">
      <Timeline items={ev.map((e) => ({ id: e.id, when: fmtDateTime(e.data), who: e.autore, text: <span>{e.testo}{e.tipo === 'sync' && <span className="ml-2 rounded bg-amber-100 px-1.5 text-[11px] font-medium text-amber-800">Sincronizzazione clinica</span>}</span>, tone: TIPO_TONE[e.tipo] ?? 'neutral' }))} />
    </Card>
  )
}
