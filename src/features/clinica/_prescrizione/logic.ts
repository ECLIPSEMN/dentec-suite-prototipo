import { addDays, parseISO } from 'date-fns'
import { CATALOG } from '@/mocks/base'
import { TECHS } from '@/mocks/base'
import type { LabOrder, LabOrderType } from '@/domain/types'

export const VITA_CLASSIC: Record<string, string> = {
  A1: '#f1e3c9', A2: '#ecd7b2', A3: '#e4c99b', 'A3.5': '#dcbe8d', A4: '#cfae7c', B1: '#f3e7cf', B2: '#ecdcb7', B3: '#e2cd9f', B4: '#d9c08c',
  C1: '#e6d9c0', C2: '#d9c9a8', C3: '#cdbb95', C4: '#bfab82', D2: '#e8d6b8', D3: '#ddc9a6', D4: '#d0ba94',
}
const M3D = ['1M1', '1M2', '2L1.5', '2L2.5', '2M1', '2M2', '2M3', '2R1.5', '2R2.5', '3L1.5', '3L2.5', '3M1', '3M2', '3M3', '3R1.5', '3R2.5', '4L1.5', '4L2.5', '4M1', '4M2', '4M3', '4R1.5', '4R2.5', '5M1', '5M2', '5M3']
export const VITA_3D: Record<string, string> = Object.fromEntries(M3D.map((c) => {
  const g = Number(c[0]); const h = c[1] === 'L' ? 46 : c[1] === 'M' ? 41 : 35
  return [c, `hsl(${h} ${34 + g * 4}% ${92 - g * 5.5}%)`]
}))
export const STUMP_COLORS = ['ND1', 'ND2', 'ND3', 'ND4', 'ND5', 'ND6', 'ND7', 'ND8', 'ND9']
export const MARGINI = ['Chamfer', 'Spalla arrotondata', 'Lama di coltello', 'Preparazione verticale', 'Spalla a 90°']
export const IMPLANT_SYSTEMS = ['Straumann BLT', 'Nobel Active', 'Geass Kontact', 'Sweden & Martina Premium', 'Altro']
export const FILE_SLOTS = [
  { key: 'sup', label: 'Arcata superiore', nome: 'arcata_sup.stl', sample: 'arcata-sup' },
  { key: 'inf', label: 'Arcata inferiore', nome: 'arcata_inf.stl', sample: 'arcata-inf' },
  { key: 'morso', label: 'Registrazione del morso', nome: 'morso.stl', sample: 'morso' },
  { key: 'scan', label: 'Scanbody (implantare)', nome: 'scanbody_inf.stl', sample: 'scanbody-inf' },
] as const
export const FASI_NOMI = ['Progettazione CAD', 'Fresatura / Stampa 3D', 'Sinterizzazione / Cottura', 'Ceramizzazione / Rifinitura', 'Controllo qualità']
const CHECK: Record<string, string[]> = {
  'Progettazione CAD': ['Importa scansioni e registra morso', 'Definisci linea di margine', 'Disegna anatomia', 'Verifica spessori e contatti'],
  'Fresatura / Stampa 3D': ['Nesting del disco', 'Fresatura', 'Pulizia e controllo'],
  'Sinterizzazione / Cottura': ['Caricamento forno', 'Ciclo completato'],
  'Ceramizzazione / Rifinitura': ['Stratificazione', 'Glasura', 'Rifinitura e lucidatura'],
  'Controllo qualità': ['Controllo margini', 'Controllo occlusione e contatti', 'Colore conforme alla prescrizione', 'Pulizia / disinfezione'],
}
export const buildFasi = () => FASI_NOMI.map((fase) => ({ fase, minuti: 0, checklist: CHECK[fase].map((t) => ({ t, ok: false })) }))

export const catalogOf = (tipo: LabOrderType) => CATALOG.find((c) => c.tipo === tipo)!
export const needsDesign = (t: LabOrderType) => ['corona', 'ponte', 'faccetta', 'barra_impianti'].includes(t)
export const perElement = (t: LabOrderType) => ['corona', 'faccetta', 'intarsio', 'ponte'].includes(t)

/** Aggiunge giorni lavorativi saltando le domeniche. */
export function addWorkDays(from: Date, n: number) {
  let d = new Date(from); let left = n
  while (left > 0) { d = addDays(d, 1); if (d.getDay() !== 0) left-- }
  if (d.getDay() === 0) d = addDays(d, 1)
  return d
}
export const skipSunday = (d: Date) => (d.getDay() === 0 ? addDays(d, 1) : d)

export interface Estimate { date: Date; base: number; prove: number; carico: number; ratio: number; attivi: number; capacita: number; urgenzaBonus: number }
export function estimate(tipo: LabOrderType, nProve: number, orders: LabOrder[], urgente: boolean): Estimate {
  const cat = catalogOf(tipo)
  const base = Object.values(cat.giorni).reduce((a, b) => a + b, 0)
  const prove = nProve * 2
  const attivi = orders.filter((o) => !['bozza', 'consegnato', 'completato', 'annullato'].includes(o.stato)).length
  const capacita = TECHS.reduce((a, t) => a + (t.capacita ?? 5), 0)
  const ratio = attivi / capacita
  const carico = ratio >= 1.1 ? 2 : ratio >= 0.8 ? 1 : 0
  const urgenzaBonus = urgente ? Math.min(2, base - 1) : 0
  const tot = Math.max(1, base + prove + carico - urgenzaBonus)
  return { date: addWorkDays(new Date(), tot), base, prove, carico, ratio, attivi, capacita, urgenzaBonus }
}

export const isoDate = (d: Date) => d.toISOString().slice(0, 10)
export const atDay = (day: string, hhmm = '09:00') => new Date(`${day}T${hhmm}:00`)
export const dayOf = (iso: string) => parseISO(iso)

/** Tappe del flusso in base alle prove richieste. */
export function stepsPreview(prove: string[], digitale: boolean) {
  const s = [digitale ? 'Ricezione file digitali' : 'Ritiro impronta', 'Verifica del laboratorio', 'Progettazione CAD', 'Produzione']
  prove.forEach((p) => s.push(p))
  s.push('Rifinitura / ceramizzazione', 'Controllo qualità', 'Consegna in clinica')
  return s
}
