// Macchine a stati: UNICA fonte di verità. La UI legge da qui (badge, pulsanti, stepper).
import type { Role } from './roles'
import type { Tone } from './status'

export interface StateDef { label: string; tone: Tone }
export interface Transition<S extends string> { to: S; label: string; roles: Role[]; needsReason?: boolean }

const LAB_STAFF: Role[] = ['titolare', 'resp_lab']
const TECH: Role[] = ['titolare', 'resp_lab', 'tecnico']
const DOCS: Role[] = ['titolare', 'odontoiatra']

/* ───────── Ordine di laboratorio ───────── */
export type OrderStatus =
  | 'bozza' | 'inviato' | 'in_verifica' | 'sospeso' | 'accettato' | 'cad' | 'design_approvazione'
  | 'produzione' | 'rifinitura' | 'qualita' | 'pronto' | 'in_consegna' | 'in_prova' | 'rientrato'
  | 'consegnato' | 'completato' | 'annullato'

export const ORDER_STATES: Record<OrderStatus, StateDef> = {
  bozza: { label: 'Bozza', tone: 'neutral' },
  inviato: { label: 'Inviato', tone: 'blue' },
  in_verifica: { label: 'In verifica', tone: 'amber' },
  sospeso: { label: 'Sospeso per chiarimenti', tone: 'amber' },
  accettato: { label: 'Accettato', tone: 'blue' },
  cad: { label: 'Progettazione CAD', tone: 'blue' },
  design_approvazione: { label: 'Design in approvazione', tone: 'amber' },
  produzione: { label: 'Produzione', tone: 'blue' },
  rifinitura: { label: 'Rifinitura', tone: 'blue' },
  qualita: { label: 'Controllo qualità', tone: 'blue' },
  pronto: { label: 'Pronto', tone: 'green' },
  in_consegna: { label: 'In consegna', tone: 'blue' },
  in_prova: { label: 'In prova in clinica', tone: 'violet' },
  rientrato: { label: 'Rientrato con modifiche', tone: 'amber' },
  consegnato: { label: 'Consegnato', tone: 'green' },
  completato: { label: 'Completato', tone: 'green' },
  annullato: { label: 'Annullato', tone: 'red' },
}
/** Percorso principale mostrato dallo stepper. */
export const ORDER_FLOW: OrderStatus[] = [
  'inviato', 'in_verifica', 'accettato', 'cad', 'produzione', 'rifinitura', 'qualita', 'pronto', 'in_consegna', 'consegnato', 'completato',
]
export const ORDER_TRANSITIONS: Record<OrderStatus, Transition<OrderStatus>[]> = {
  bozza: [{ to: 'inviato', label: 'Invia al laboratorio', roles: [...DOCS, 'segreteria', 'esterno'] }, { to: 'annullato', label: 'Elimina bozza', roles: [...DOCS, 'esterno'], needsReason: true }],
  inviato: [{ to: 'in_verifica', label: 'Prendi in verifica', roles: LAB_STAFF }, { to: 'annullato', label: 'Annulla', roles: [...LAB_STAFF, ...DOCS, 'esterno'], needsReason: true }],
  in_verifica: [
    { to: 'accettato', label: 'Accetta', roles: LAB_STAFF },
    { to: 'sospeso', label: 'Richiedi chiarimenti', roles: LAB_STAFF },
    { to: 'annullato', label: 'Rifiuta', roles: LAB_STAFF, needsReason: true },
  ],
  sospeso: [{ to: 'in_verifica', label: 'Chiarimenti ricevuti', roles: [...LAB_STAFF, ...DOCS, 'esterno'] }, { to: 'annullato', label: 'Annulla', roles: [...LAB_STAFF, ...DOCS], needsReason: true }],
  accettato: [{ to: 'cad', label: 'Avvia progettazione CAD', roles: TECH }, { to: 'produzione', label: 'Vai in produzione (senza CAD)', roles: TECH }, { to: 'annullato', label: 'Annulla', roles: LAB_STAFF, needsReason: true }],
  cad: [
    { to: 'design_approvazione', label: 'Invia design in approvazione', roles: TECH },
    { to: 'produzione', label: 'Design completato → produzione', roles: TECH },
  ],
  design_approvazione: [
    { to: 'produzione', label: 'Approva design', roles: [...DOCS, 'esterno', 'resp_lab'] },
    { to: 'cad', label: 'Richiedi modifiche al design', roles: [...DOCS, 'esterno', 'resp_lab'] },
  ],
  produzione: [{ to: 'rifinitura', label: 'Produzione ultimata', roles: TECH }],
  rifinitura: [{ to: 'qualita', label: 'Invia al controllo qualità', roles: TECH }],
  qualita: [{ to: 'pronto', label: 'Qualità OK → Pronto', roles: LAB_STAFF }, { to: 'rifinitura', label: 'Respingi (rilavorazione)', roles: LAB_STAFF }],
  pronto: [{ to: 'in_consegna', label: 'Metti in consegna', roles: LAB_STAFF }],
  in_consegna: [
    { to: 'in_prova', label: 'Consegnato per prova', roles: LAB_STAFF },
    { to: 'consegnato', label: 'Consegna definitiva', roles: LAB_STAFF },
  ],
  in_prova: [
    { to: 'consegnato', label: 'Prova OK → consegna definitiva', roles: [...DOCS, 'esterno', 'resp_lab'] },
    { to: 'rientrato', label: 'Prova con modifiche', roles: [...DOCS, 'esterno', 'resp_lab'] },
  ],
  rientrato: [
    { to: 'cad', label: 'Torna a CAD', roles: TECH },
    { to: 'produzione', label: 'Torna a produzione', roles: TECH },
    { to: 'rifinitura', label: 'Torna a rifinitura', roles: TECH },
  ],
  consegnato: [{ to: 'completato', label: 'Cementato / applicato', roles: [...DOCS, 'esterno', 'segreteria'] }],
  completato: [],
  annullato: [],
}
export const allowedOrderTransitions = (s: OrderStatus, role: Role) =>
  ORDER_TRANSITIONS[s].filter((t) => t.roles.includes(role))
/** Fase "operativa" (kanban) di uno stato. */
export const KANBAN_COLUMNS: { key: string; label: string; wip?: number; states: OrderStatus[]; enter: OrderStatus }[] = [
  { key: 'da_progettare', label: 'Da progettare', states: ['accettato'], enter: 'accettato' },
  { key: 'cad', label: 'Progettazione CAD', wip: 5, states: ['cad'], enter: 'cad' },
  { key: 'design', label: 'Design in approvazione', states: ['design_approvazione'], enter: 'design_approvazione' },
  { key: 'fresatura', label: 'Fresatura / Stampa 3D', wip: 6, states: ['produzione'], enter: 'produzione' },
  { key: 'rifinitura', label: 'Ceramizzazione / Rifinitura', wip: 5, states: ['rifinitura', 'rientrato'], enter: 'rifinitura' },
  { key: 'qualita', label: 'Controllo qualità', wip: 4, states: ['qualita'], enter: 'qualita' },
  { key: 'pronto', label: 'Pronto', states: ['pronto', 'in_consegna'], enter: 'pronto' },
  { key: 'prova', label: 'In prova in clinica', states: ['in_prova'], enter: 'in_prova' },
]

/* ───────── Appuntamento ───────── */
export type ApptStatus =
  | 'prenotato' | 'confermato' | 'arrivato' | 'sala_attesa' | 'in_poltrona' | 'completato'
  | 'non_presentato' | 'annullato' | 'da_riprogrammare'
export const APPT_STATES: Record<ApptStatus, StateDef> = {
  prenotato: { label: 'Prenotato', tone: 'neutral' },
  confermato: { label: 'Confermato', tone: 'blue' },
  arrivato: { label: 'Arrivato', tone: 'blue' },
  sala_attesa: { label: 'In sala d’attesa', tone: 'amber' },
  in_poltrona: { label: 'In poltrona', tone: 'violet' },
  completato: { label: 'Completato', tone: 'green' },
  non_presentato: { label: 'Non presentato', tone: 'red' },
  annullato: { label: 'Annullato', tone: 'red' },
  da_riprogrammare: { label: 'Da riprogrammare', tone: 'amber' },
}
export const APPT_FLOW: ApptStatus[] = ['prenotato', 'confermato', 'arrivato', 'sala_attesa', 'in_poltrona', 'completato']
const FRONT: Role[] = ['titolare', 'segreteria', 'odontoiatra', 'igienista', 'aso']
export const APPT_TRANSITIONS: Record<ApptStatus, Transition<ApptStatus>[]> = {
  prenotato: [{ to: 'confermato', label: 'Conferma', roles: FRONT }, { to: 'annullato', label: 'Annulla', roles: FRONT, needsReason: true }, { to: 'da_riprogrammare', label: 'Da riprogrammare', roles: FRONT }],
  confermato: [{ to: 'arrivato', label: 'Check-in', roles: FRONT }, { to: 'non_presentato', label: 'Non presentato', roles: FRONT }, { to: 'annullato', label: 'Annulla', roles: FRONT, needsReason: true }, { to: 'da_riprogrammare', label: 'Da riprogrammare', roles: FRONT }],
  arrivato: [{ to: 'sala_attesa', label: 'In sala d’attesa', roles: FRONT }],
  sala_attesa: [{ to: 'in_poltrona', label: 'Accomoda in poltrona', roles: FRONT }],
  in_poltrona: [{ to: 'completato', label: 'Termina seduta', roles: FRONT }],
  completato: [],
  non_presentato: [{ to: 'da_riprogrammare', label: 'Da riprogrammare', roles: FRONT }],
  annullato: [{ to: 'da_riprogrammare', label: 'Da riprogrammare', roles: FRONT }],
  da_riprogrammare: [{ to: 'prenotato', label: 'Riprenota', roles: FRONT }],
}

/* ───────── Piano di cura / preventivo ───────── */
export type PlanStatus = 'bozza' | 'presentato' | 'accettato' | 'parziale' | 'rifiutato' | 'scaduto' | 'in_corso' | 'completato'
export const PLAN_STATES: Record<PlanStatus, StateDef> = {
  bozza: { label: 'Bozza', tone: 'neutral' },
  presentato: { label: 'Presentato', tone: 'amber' },
  accettato: { label: 'Accettato', tone: 'green' },
  parziale: { label: 'Accettato parzialmente', tone: 'green' },
  rifiutato: { label: 'Rifiutato', tone: 'red' },
  scaduto: { label: 'Scaduto', tone: 'red' },
  in_corso: { label: 'In corso', tone: 'blue' },
  completato: { label: 'Completato', tone: 'green' },
}
const PREV: Role[] = ['titolare', 'odontoiatra', 'segreteria']
export const PLAN_TRANSITIONS: Record<PlanStatus, Transition<PlanStatus>[]> = {
  bozza: [{ to: 'presentato', label: 'Presenta al paziente', roles: PREV }],
  presentato: [
    { to: 'accettato', label: 'Accettato (firma)', roles: PREV }, { to: 'parziale', label: 'Accettato per fasi', roles: PREV },
    { to: 'rifiutato', label: 'Rifiutato', roles: PREV, needsReason: true }, { to: 'scaduto', label: 'Segna scaduto', roles: PREV },
  ],
  accettato: [{ to: 'in_corso', label: 'Avvia cure', roles: PREV }],
  parziale: [{ to: 'in_corso', label: 'Avvia cure', roles: PREV }],
  rifiutato: [{ to: 'bozza', label: 'Riapri come bozza', roles: PREV }],
  scaduto: [{ to: 'bozza', label: 'Rinnova', roles: PREV }],
  in_corso: [{ to: 'completato', label: 'Completa piano', roles: PREV }],
  completato: [],
}

