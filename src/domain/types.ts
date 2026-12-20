import type { ApptStatus, OrderStatus, PlanStatus } from './machines'
import type { Role } from './roles'

export type ISODate = string // ISO completo (data+ora)

export interface Staff { id: string; nome: string; ruolo: Role; sub?: string; area: 'clinica' | 'laboratorio' | 'amministrazione' | 'esterno'; studioId?: string; colore: string; capacita?: number }

export type AlertKind = 'allergia' | 'anticoagulanti' | 'bifosfonati' | 'pacemaker' | 'gravidanza' | 'diabete' | 'infettive'
export interface ClinicalAlert { kind: AlertKind; nota: string }
export const ALERT_LABEL: Record<AlertKind, string> = {
  allergia: 'Allergia', anticoagulanti: 'Anticoagulanti', bifosfonati: 'Bifosfonati', pacemaker: 'Pacemaker',
  gravidanza: 'Gravidanza', diabete: 'Diabete', infettive: 'Patologia infettiva',
}

export interface AnamnesiVersion {
  id: string; data: ISODate; firmataDa: string; risposte: Record<string, boolean | string>
}
export type Cond = 'carie' | 'otturazione' | 'devitalizzato' | 'corona' | 'ponte' | 'impianto' | 'mancante' | 'estrarre' | 'faccetta' | 'frattura' | 'mobilita'
export type Surface = 'M' | 'O' | 'D' | 'V' | 'L'
export type ToothLevel = 'esistente' | 'piano' | 'eseguito'
export interface ToothMark { fdi: number; level: ToothLevel; cond: Cond; surfaces?: Surface[]; data?: ISODate; nota?: string }

export interface PerioSite { pd: number[]; bop: boolean[]; placca: boolean[]; rec: number[] } // 6 siti
export interface PerioTooth extends PerioSite { fdi: number; mobilita: 0 | 1 | 2 | 3; forcazione: 0 | 1 | 2 | 3 }
export interface PerioExam { id: string; data: ISODate; denti: PerioTooth[] }

export interface Patient {
  id: string; nome: string; cognome: string; nascita: string; sesso: 'M' | 'F'; cf: string; telefono: string; email: string
  citta: string; indirizzo: string; medicoId: string; curante: string; tutore?: string
  consensoPrivacy: { data: string; firma: boolean }; consensoMarketing: boolean; contatto: 'SMS' | 'WhatsApp' | 'Email' | 'Telefono'
  alerts: ClinicalAlert[]; anamnesi: AnamnesiVersion[]; denti: ToothMark[]; perio: PerioExam[]
  creato: ISODate; ultimoAccesso?: ISODate; profilo: 'sano' | 'restaurato' | 'edentulo_sup' | 'implantare' | 'ortodonzia'
}

export interface PlanItem { id: string; voce: string; codice: string; denti: number[]; prezzo: number; operatoreId: string; sedute: number; fase: number; eseguita?: boolean; accettata?: boolean; labOrderId?: string }
export interface PlanAlt { id: string; nome: string; fasi: string[]; voci: PlanItem[]; sconto: number; scontoMotivo?: string; acconto: number; rate: number; finanziamento?: boolean }
export interface Quote {
  id: string; pazienteId: string; medicoId: string; titolo: string; stato: PlanStatus; versione: number
  alternative: PlanAlt[]; scelta?: string; creato: ISODate; scadenza: ISODate; firmato?: ISODate; motivoRifiuto?: string; ricontatto?: ISODate
}

export interface ReminderStatus { canale: 'SMS' | 'WhatsApp' | 'Email'; stato: 'inviato' | 'letto' | 'confermato' | 'nessuno' }
export type ApptKind = 'prima_visita' | 'igiene' | 'conservativa' | 'endodonzia' | 'chirurgia' | 'implantologia' | 'protesi_impronta' | 'prova' | 'consegna' | 'cementazione' | 'controllo' | 'ortodonzia' | 'estetica' | 'parodontologia' | 'urgenza'
export interface Appointment {
  id: string; pazienteId: string; medicoId: string; poltrona: string; inizio: ISODate; durata: number; tipo: ApptKind; stato: ApptStatus
  note?: string; labOrderId?: string; reminder: ReminderStatus; attesaDal?: ISODate; motivo?: string
}
export interface Absence { id: string; operatoreId: string; inizio: ISODate; fine: ISODate; tipo: 'pausa' | 'ferie' | 'chiusura'; nota: string }
export interface WaitlistEntry { id: string; pazienteId: string; medicoId: string; tipo: ApptKind; durata: number; dal: string; nota: string }

export interface LabClient {
  id: string; nome: string; interno: boolean; citta: string; piva?: string; sdi?: string; pec?: string; indirizzi: string[]
  medici: string[]; listino: 'Interno' | 'A' | 'B' | 'Personalizzato'; sconto: number; pagamento: string; fido: number; insoluti: number
  approvazioneDesign: boolean; consegna: 'corriere' | 'ritiro'; accessi: { nome: string; ultimo: string }[]; colore: string
}
export type LabOrderType = 'corona' | 'ponte' | 'faccetta' | 'intarsio' | 'barra_impianti' | 'protesi_totale' | 'scheletrata' | 'provvisorio' | 'bite' | 'modello' | 'dima'
export interface CatalogItem { tipo: LabOrderType; nome: string; giorni: Record<string, number>; prove: string[]; materiali: string[]; prezzi: { Interno: number; A: number; B: number } }
export interface OrderFile { id: string; nome: string; tipo: 'STL' | 'PLY' | 'FOTO' | 'CAD' | 'PDF'; versione: number; nota?: string; data: ISODate; sample?: string }
export interface OrderEvent { id: string; data: ISODate; autore: string; testo: string; tipo: 'stato' | 'nota' | 'file' | 'messaggio' | 'sync' }
export interface OrderPhase { fase: string; tecnicoId?: string; minuti: number; checklist: { t: string; ok: boolean }[]; note?: string }
export interface MaterialUse { articoloId: string; nome: string; lotto: string; qta: number }
export interface TrialOutcome { data: ISODate; esito: 'ok' | 'modifiche'; note: string; ritorno?: OrderStatus }
export interface LabOrder {
  id: string; codice: string; clienteId: string; origine: 'clinica' | 'portale' | 'manuale'; pazienteId?: string; pazienteCodice: string
  medicoId?: string; medicoNome: string; tipo: LabOrderType; elementi: number[]; pilastri?: number[]; materiale: string; colore: string; coloreMoncone?: string
  margine: string; ritenzione: 'cementata' | 'avvitata'; implantare?: { sistema: string; diametro: string; piattaforma: string; connessione: string; abutment: string; scanbody: boolean }
  impronta: 'digitale' | 'tradizionale'; ritiroImpronta?: string; prove: string[]; urgenza: 'normale' | 'urgente'
  stato: OrderStatus; statoPrec?: OrderStatus; creato: ISODate; promessa: ISODate; stimata: ISODate; apptId?: string
  note: string; annotazioni?: string; alertClinici: string[]; tecnicoId?: string; files: OrderFile[]; eventi: OrderEvent[]
  fasi: OrderPhase[]; materiali: MaterialUse[]; esiti: TrialOutcome[]; rifacimentoDi?: string; rifacimentoCausa?: string
  designRichiesto: boolean; designNote?: string; motivo?: string; prezzo: number; costoInterno: number; ddtId?: string; fatturaId?: string; macchinaId?: string; chiarimenti?: string
}
export interface Message { id: string; contesto: 'ordine' | 'chat'; refId: string; autore: string; ruolo: 'clinica' | 'lab' | 'studio'; testo: string; data: ISODate; letto: boolean }
export interface Notification { id: string; data: ISODate; titolo: string; testo: string; link: string; letta: boolean; destinatari: Role[]; tono: 'neutral' | 'blue' | 'amber' | 'red' | 'green' }
export interface ActivityLog { id: string; data: ISODate; utente: string; ruolo: Role; azione: string; entita: string; link?: string }

export interface Doc { id: string; tipo: 'DDT' | 'FATTURA' | 'FATTURA_LAB' | 'RICEVUTA' | 'NOTA_CREDITO'; numero: string; data: ISODate; clienteId?: string; pazienteId?: string; ordini: string[]; importo: number; stato: 'bozza' | 'emessa' | 'inviata_sdi' | 'pagata' | 'scaduta' | 'insoluta'; scadenza?: ISODate; metodo?: string; tsInviato?: boolean }
export interface Payment { id: string; pazienteId: string; data: ISODate; importo: number; metodo: 'contanti' | 'POS' | 'bonifico' | 'finanziamento'; causale: string; quoteId?: string }
export interface Installment { id: string; pazienteId: string; scadenza: ISODate; importo: number; pagata: boolean; sollecitata?: boolean }
export interface Recall { id: string; pazienteId: string; tipo: 'Igiene' | 'Controllo impianti' | 'Ricontrollo devitalizzazione' | 'Follow-up'; scadenza: ISODate; esito?: 'prenotato' | 'non_risponde' | 'richiamare' | 'rifiuta'; nota?: string }
export interface StockItem { id: string; area: 'clinica' | 'laboratorio'; nome: string; categoria: string; unita: string; scortaMin: number; fornitore: string; lotti: { lotto: string; scadenza: ISODate; qta: number }[]; impianto?: boolean }
export interface StockMove { id: string; data: ISODate; articoloId: string; lotto: string; qta: number; causale: string; pazienteId?: string; ordineId?: string; dente?: number }
export interface SterCycle { id: string; numero: string; data: ISODate; autoclave: string; esito: 'conforme' | 'non_conforme'; operatore: string; testBD: boolean; kit: { nome: string; pazienteId?: string; apptId?: string }[] }
export interface SessionNote { id: string; pazienteId: string; apptId?: string; data: ISODate; medicoId: string; poltrona: string; titolo: string; testo: string; firmata: boolean; aggiunte: { data: ISODate; testo: string }[]; materiali: MaterialUse[] }
export interface Machine { id: string; nome: string; tipo: 'Fresatore' | 'Stampante 3D' | 'Forno' | 'Scanner'; stato: 'libera' | 'in_lavoro' | 'manutenzione'; coda: string[]; nesting: { disco: string; ordini: string[] }[] }
export interface Nonconformity { id: string; data: ISODate; ordineId: string; causa: 'scansione/impronta' | 'prescrizione' | 'progettazione' | 'produzione' | 'clinica'; costo: number; responsabile: string; azione: string; stato: 'aperta' | 'chiusa' }
export interface PriceList { id: string; nome: string; moltiplicatore: number }
export interface Attachment { id: string; pazienteId: string; tipo: 'RX' | 'OPT' | 'CBCT' | 'Foto intraorale' | 'Foto extraorale' | 'STL'; data: ISODate; denti: number[]; nome: string; sample?: string }
export interface PatientDoc { id: string; pazienteId: string; tipo: string; nome: string; data: ISODate; firmato: boolean }
