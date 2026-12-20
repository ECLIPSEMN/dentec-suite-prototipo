import type { Cond, PlanItem } from '@/domain/types'
import { PRESTAZIONI } from '@/mocks/base'

export interface Item { key: string; codice: string; voce: string; prezzo: number; denti: number[]; plan?: { quoteId: string; altId: string; itemId: string }; extra?: boolean }
export interface MatRow { articoloId: string; nome: string; lotto: string; qta: number; dente?: number; impianto?: boolean; unita: string }
export interface SState {
  step: number; alertOk: boolean; voci: string[]; extra: string[]
  selTeeth: number[]; marked: number[]; cond: Cond
  note: string; anest: string; diga: boolean; esito: string; noteInit: boolean
  mats: MatRow[]; sterId: string; kit: string
  trial: { esito: 'ok' | 'modifiche'; note: string; done: boolean }
  nextAppts: string[]; billed: boolean
}
export const cache = new Map<string, SState>()

export const planKey = (quoteId: string, itemId: string) => `${quoteId}|${itemId}`
export function itemFromPlan(quoteId: string, altId: string, v: PlanItem): Item {
  return { key: planKey(quoteId, v.id), codice: v.codice, voce: v.voce, prezzo: v.prezzo, denti: v.denti, plan: { quoteId, altId, itemId: v.id } }
}
export const itemFromExtra = (codice: string): Item => {
  const p = PRESTAZIONI.find((x) => x.codice === codice)!
  return { key: `x|${codice}`, codice, voce: p.voce, prezzo: p.prezzo, denti: [], extra: true }
}
export function condFor(codice: string): Cond {
  if (codice.startsWith('END')) return 'devitalizzato'
  if (codice.startsWith('CHI')) return 'mancante'
  if (codice.startsWith('IMP')) return 'impianto'
  if (codice === 'PRO03') return 'ponte'
  if (codice === 'PRO04' || codice === 'EST01') return 'faccetta'
  if (codice.startsWith('PRO')) return 'corona'
  return 'otturazione'
}
export const hasTeeth = (codice: string) => /^(CON|END|CHI|IMP|PRO)/.test(codice)

export function composeNote(items: Item[], teeth: number[], f: { anest: string; diga: boolean; esito: string }) {
  const t = teeth.length ? `dente/i ${teeth.join(', ')}` : 'zona interessata'
  const parts: string[] = []
  items.forEach((it) => {
    const c = it.codice
    if (c.startsWith('CON')) parts.push(`${it.voce}: rimozione del tessuto cariato e ricostruzione in composito, ${t}. ${f.diga ? 'Isolamento con diga.' : 'Isolamento con rulli di cotone.'} Controllo dei contatti e dell’occlusione, rifinitura e lucidatura.`)
    else if (c.startsWith('END')) parts.push(`${it.voce}: apertura camerale, sagomatura e detersione dei canali con irrigazione, otturazione canalare, ${t}. ${f.diga ? 'Diga di gomma.' : ''} Rx di controllo eseguita.`)
    else if (c.startsWith('CHI')) parts.push(`${it.voce}: estrazione ${t}, revisione alveolare, emostasi. Istruzioni post-operatorie consegnate e spiegate.`)
    else if (c.startsWith('IMP')) parts.push(`${it.voce}: preparazione del sito implantare, inserimento dell’impianto ${t}, stabilità primaria adeguata. Lotto e posizione registrati nel passaporto implantare.`)
    else if (c.startsWith('IGI')) parts.push(`${it.voce}: ablazione del tartaro sopra e sottogengivale, rimozione delle pigmentazioni, lucidatura. Istruzioni di igiene domiciliare.`)
    else if (c.startsWith('PRO')) parts.push(`${it.voce}: prova / applicazione del manufatto protesico, ${t}. Verifica di margini, contatti ed occlusione.`)
    else if (c.startsWith('VIS')) parts.push(`${it.voce}: esame obiettivo, anamnesi aggiornata, valutazione clinica e radiografica, piano di cura illustrato.`)
    else parts.push(`${it.voce}: trattamento eseguito, ${t}.`)
  })
  if (!parts.length) parts.push('Seduta di controllo: nessun trattamento specifico registrato.')
  return `${parts.join('\n')}\nAnestesia: ${f.anest}.\nEsito: ${f.esito}.`
}
