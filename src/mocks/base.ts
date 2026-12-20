import type { CatalogItem, LabClient, Machine, PriceList, Staff } from '@/domain/types'

export function rng(seed: number) {
  let a = seed >>> 0
  const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)],
    chance: (p: number) => next() < p,
    shuffle: <T,>(arr: T[]): T[] => { const r = [...arr]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r },
  }
}

export const POLTRONE = ['Poltrona 1', 'Poltrona 2', 'Poltrona 3', 'Sala igiene']

export const STAFF: Staff[] = [
  { id: 'd1', nome: 'Dott. Marco Ferrante', ruolo: 'titolare', sub: 'Titolare · Direttore sanitario', area: 'clinica', colore: '#0d9488' },
  { id: 'd2', nome: 'Dott.ssa Elena Lombardi', ruolo: 'odontoiatra', sub: 'Odontoiatra · Protesi', area: 'clinica', colore: '#2563eb' },
  { id: 'd3', nome: 'Dott. Paolo Greco', ruolo: 'odontoiatra', sub: 'Odontoiatra · Chirurgia e implantologia', area: 'clinica', colore: '#c026d3' },
  { id: 'h1', nome: 'Giulia Marino', ruolo: 'igienista', sub: 'Igienista dentale', area: 'clinica', colore: '#ea580c' },
  { id: 'a1', nome: 'Sara Conte', ruolo: 'aso', sub: 'ASO', area: 'clinica', colore: '#64748b' },
  { id: 'a2', nome: 'Marta Russo', ruolo: 'aso', sub: 'ASO', area: 'clinica', colore: '#64748b' },
  { id: 'r1', nome: 'Anna Colucci', ruolo: 'segreteria', sub: 'Segreteria', area: 'clinica', colore: '#64748b' },
  { id: 'm1', nome: 'Roberto Bruno', ruolo: 'amministrazione', sub: 'Amministrazione', area: 'amministrazione', colore: '#475569' },
  { id: 'l0', nome: 'Antonio Pugliese', ruolo: 'resp_lab', sub: 'Responsabile laboratorio', area: 'laboratorio', colore: '#4f46e5' },
  { id: 'l1', nome: 'Luca Mancini', ruolo: 'tecnico', sub: 'Odontotecnico · CAD', area: 'laboratorio', colore: '#6366f1', capacita: 6 },
  { id: 'l2', nome: 'Davide Cirillo', ruolo: 'tecnico', sub: 'Odontotecnico · Fresatura', area: 'laboratorio', colore: '#0ea5e9', capacita: 7 },
  { id: 'l3', nome: 'Federica Caputo', ruolo: 'tecnico', sub: 'Odontotecnico · Ceramista', area: 'laboratorio', colore: '#d946ef', capacita: 5 },
  { id: 'l4', nome: 'Nicola Basile', ruolo: 'tecnico', sub: 'Odontotecnico · Rifinitura', area: 'laboratorio', colore: '#f59e0b', capacita: 6 },
]
export const DOCTORS = STAFF.filter((s) => ['d1', 'd2', 'd3'].includes(s.id))
export const TECHS = STAFF.filter((s) => s.ruolo === 'tecnico')

export const CLIENTS: LabClient[] = [
  { id: 'dentec', nome: 'Dentec Ginosa (clinica)', interno: true, citta: 'Ginosa', indirizzi: ['Via Bari 12, Ginosa'], medici: ['d1', 'd2', 'd3'], listino: 'Interno', sconto: 0, pagamento: 'Addebito interno mensile', fido: 0, insoluti: 0, approvazioneDesign: true, consegna: 'ritiro', accessi: [], colore: '#0d9488' },
  { id: 'c1', nome: 'Studio Dentistico Lorusso', interno: false, citta: 'Castellaneta', piva: '02847110738', sdi: 'M5UXCR1', pec: 'lorusso@pec.it', indirizzi: ['Via Roma 45, Castellaneta'], medici: ['Dott. Vito Lorusso', 'Dott.ssa Maria Lorusso'], listino: 'A', sconto: 5, pagamento: 'Bonifico 30 gg d.f.f.m.', fido: 6000, insoluti: 0, approvazioneDesign: true, consegna: 'corriere', accessi: [{ nome: 'Vito Lorusso', ultimo: '' }, { nome: 'Segreteria Lorusso', ultimo: '' }], colore: '#2563eb' },
  { id: 'c2', nome: 'Studio Odontoiatrico Santoro', interno: false, citta: 'Laterza', piva: '02193450732', sdi: 'KRRH6B9', pec: 'santoro.odonto@pec.it', indirizzi: ['Corso Italia 8, Laterza'], medici: ['Dott. Nicola Santoro'], listino: 'B', sconto: 0, pagamento: 'RiBa 60 gg', fido: 4000, insoluti: 820, approvazioneDesign: false, consegna: 'corriere', accessi: [{ nome: 'Nicola Santoro', ultimo: '' }], colore: '#c026d3' },
  { id: 'c3', nome: 'Mottola Smile Center', interno: false, citta: 'Mottola', piva: '03011270731', sdi: 'SUBM70N', pec: 'mottolasmile@pec.it', indirizzi: ['Via Taranto 101, Mottola', 'Via Matteotti 3, Mottola'], medici: ['Dott.ssa Anna Putignano', 'Dott. Cosimo Lenoci'], listino: 'Personalizzato', sconto: 8, pagamento: 'Bonifico 30 gg', fido: 9000, insoluti: 0, approvazioneDesign: true, consegna: 'corriere', accessi: [{ nome: 'Anna Putignano', ultimo: '' }], colore: '#ea580c' },
  { id: 'c4', nome: 'Studio Dott.ssa Fanelli', interno: false, citta: 'Palagiano', piva: '02655980733', sdi: '0000000', pec: 'fanelli.dent@pec.it', indirizzi: ['Via Garibaldi 22, Palagiano'], medici: ['Dott.ssa Rosa Fanelli'], listino: 'A', sconto: 0, pagamento: 'Bonifico 30 gg d.f.f.m.', fido: 3000, insoluti: 0, approvazioneDesign: false, consegna: 'ritiro', accessi: [{ nome: 'Rosa Fanelli', ultimo: '' }], colore: '#0891b2' },
  { id: 'c5', nome: 'Odontoiatria Massafra Srl', interno: false, citta: 'Massafra', piva: '03120840730', sdi: 'T9K4ZHO', pec: 'odontomassafra@pec.it', indirizzi: ['Via Appia 77, Massafra'], medici: ['Dott. Giuseppe Sportelli', 'Dott.ssa Lucia Tinelli'], listino: 'B', sconto: 3, pagamento: 'Bonifico 60 gg', fido: 7000, insoluti: 1240, approvazioneDesign: true, consegna: 'corriere', accessi: [{ nome: 'G. Sportelli', ultimo: '' }], colore: '#65a30d' },
  { id: 'c6', nome: 'Studio Dentistico Cavallo', interno: false, citta: 'Taranto', piva: '02771350735', sdi: 'USAL8PV', pec: 'cavallo.studio@pec.it', indirizzi: ['Via D’Aquino 140, Taranto'], medici: ['Dott. Antonio Cavallo'], listino: 'A', sconto: 2, pagamento: 'Bonifico 30 gg d.f.f.m.', fido: 8000, insoluti: 0, approvazioneDesign: false, consegna: 'corriere', accessi: [{ nome: 'Antonio Cavallo', ultimo: '' }], colore: '#e11d48' },
]
export const PRICELISTS: PriceList[] = [
  { id: 'Interno', nome: 'Listino Interno (costo di trasferimento)', moltiplicatore: 0.6 },
  { id: 'A', nome: 'Listino A', moltiplicatore: 1 },
  { id: 'B', nome: 'Listino B', moltiplicatore: 0.9 },
  { id: 'Personalizzato', nome: 'Personalizzato Mottola', moltiplicatore: 0.85 },
]

export const CATALOG: CatalogItem[] = [
  { tipo: 'corona', nome: 'Corona', giorni: { CAD: 1, Produzione: 2, Rifinitura: 2, Qualità: 1 }, prove: ['Prova biscotto'], materiali: ['Zirconia', 'Disilicato di litio', 'Zirconia stratificata', 'Metallo-ceramica'], prezzi: { Interno: 90, A: 150, B: 135 } },
  { tipo: 'ponte', nome: 'Ponte', giorni: { CAD: 2, Produzione: 3, Rifinitura: 3, Qualità: 1 }, prove: ['Prova struttura', 'Prova biscotto'], materiali: ['Zirconia', 'Metallo-ceramica', 'Zirconia stratificata'], prezzi: { Interno: 90, A: 150, B: 135 } },
  { tipo: 'faccetta', nome: 'Faccetta', giorni: { CAD: 1, Produzione: 2, Rifinitura: 2, Qualità: 1 }, prove: ['Prova estetica'], materiali: ['Disilicato di litio', 'Ceramica feldspatica'], prezzi: { Interno: 120, A: 210, B: 190 } },
  { tipo: 'intarsio', nome: 'Intarsio / Onlay', giorni: { CAD: 1, Produzione: 1, Rifinitura: 1, Qualità: 1 }, prove: [], materiali: ['Disilicato di litio', 'Composito ceramizzato'], prezzi: { Interno: 80, A: 140, B: 125 } },
  { tipo: 'barra_impianti', nome: 'Barra su impianti', giorni: { CAD: 3, Produzione: 4, Rifinitura: 3, Qualità: 1 }, prove: ['Prova struttura', 'Prova estetica'], materiali: ['Titanio', 'Zirconia', 'PMMA + titanio'], prezzi: { Interno: 520, A: 880, B: 800 } },
  { tipo: 'protesi_totale', nome: 'Protesi totale', giorni: { CAD: 2, Produzione: 4, Rifinitura: 4, Qualità: 1 }, prove: ['Prova estetica', 'Prova biscotto'], materiali: ['Resina acrilica', 'Denti in resina'], prezzi: { Interno: 280, A: 480, B: 430 } },
  { tipo: 'scheletrata', nome: 'Protesi scheletrata', giorni: { CAD: 2, Produzione: 5, Rifinitura: 3, Qualità: 1 }, prove: ['Prova struttura'], materiali: ['Cromo-cobalto', 'Resina acrilica'], prezzi: { Interno: 240, A: 420, B: 380 } },
  { tipo: 'provvisorio', nome: 'Provvisorio', giorni: { CAD: 1, Produzione: 1, Rifinitura: 1, Qualità: 0 }, prove: [], materiali: ['PMMA', 'Resina stampata'], prezzi: { Interno: 35, A: 60, B: 55 } },
  { tipo: 'bite', nome: 'Bite / Placca', giorni: { CAD: 1, Produzione: 1, Rifinitura: 1, Qualità: 0 }, prove: [], materiali: ['Resina trasparente', 'Termoformato'], prezzi: { Interno: 50, A: 85, B: 75 } },
  { tipo: 'modello', nome: 'Modello di studio / lavoro', giorni: { CAD: 0, Produzione: 1, Rifinitura: 1, Qualità: 0 }, prove: [], materiali: ['Gesso', 'Resina stampata'], prezzi: { Interno: 20, A: 35, B: 30 } },
  { tipo: 'dima', nome: 'Dima chirurgica', giorni: { CAD: 2, Produzione: 1, Rifinitura: 1, Qualità: 1 }, prove: [], materiali: ['Resina biocompatibile'], prezzi: { Interno: 110, A: 190, B: 170 } },
]
export const MACHINES: Machine[] = [
  { id: 'mc1', nome: 'Fresatore Roland DWX-52', tipo: 'Fresatore', stato: 'in_lavoro', coda: [], nesting: [] },
  { id: 'mc2', nome: 'Stampante 3D Asiga Max', tipo: 'Stampante 3D', stato: 'in_lavoro', coda: [], nesting: [] },
  { id: 'mc3', nome: 'Forno sinterizzazione Zirkonofen', tipo: 'Forno', stato: 'libera', coda: [], nesting: [] },
  { id: 'mc4', nome: 'Scanner da laboratorio 3Shape E4', tipo: 'Scanner', stato: 'manutenzione', coda: [], nesting: [] },
]
export const PRESTAZIONI: { codice: string; voce: string; prezzo: number; durata: number; tipo: import('@/domain/types').ApptKind; protesica?: boolean }[] = [
  { codice: 'VIS01', voce: 'Prima visita + diagnosi', prezzo: 60, durata: 30, tipo: 'prima_visita' },
  { codice: 'IGI01', voce: 'Igiene professionale', prezzo: 90, durata: 45, tipo: 'igiene' },
  { codice: 'CON01', voce: 'Otturazione composito 1 sup.', prezzo: 110, durata: 45, tipo: 'conservativa' },
  { codice: 'CON02', voce: 'Otturazione composito 2-3 sup.', prezzo: 150, durata: 60, tipo: 'conservativa' },
  { codice: 'END01', voce: 'Devitalizzazione monoradicolare', prezzo: 220, durata: 60, tipo: 'endodonzia' },
  { codice: 'END02', voce: 'Devitalizzazione molare', prezzo: 340, durata: 90, tipo: 'endodonzia' },
  { codice: 'CHI01', voce: 'Estrazione semplice', prezzo: 90, durata: 30, tipo: 'chirurgia' },
  { codice: 'CHI02', voce: 'Estrazione chirurgica / dente del giudizio', prezzo: 220, durata: 60, tipo: 'chirurgia' },
  { codice: 'IMP01', voce: 'Impianto endosseo', prezzo: 950, durata: 60, tipo: 'implantologia' },
  { codice: 'IMP02', voce: 'Rialzo di seno', prezzo: 1400, durata: 90, tipo: 'implantologia' },
  { codice: 'PRO01', voce: 'Corona in zirconia', prezzo: 520, durata: 45, tipo: 'cementazione', protesica: true },
  { codice: 'PRO02', voce: 'Corona su impianto', prezzo: 650, durata: 45, tipo: 'cementazione', protesica: true },
  { codice: 'PRO03', voce: 'Ponte (per elemento)', prezzo: 480, durata: 45, tipo: 'cementazione', protesica: true },
  { codice: 'PRO04', voce: 'Faccetta in ceramica', prezzo: 600, durata: 45, tipo: 'estetica', protesica: true },
  { codice: 'PRO05', voce: 'Protesi totale', prezzo: 1600, durata: 45, tipo: 'consegna', protesica: true },
  { codice: 'PAR01', voce: 'Terapia parodontale (per quadrante)', prezzo: 180, durata: 45, tipo: 'parodontologia' },
  { codice: 'ORT01', voce: 'Ortodonzia fissa (annuale)', prezzo: 2400, durata: 30, tipo: 'ortodonzia' },
  { codice: 'EST01', voce: 'Sbiancamento professionale', prezzo: 320, durata: 60, tipo: 'estetica' },
]
export const APPT_KIND_LABEL: Record<string, string> = {
  prima_visita: 'Prima visita', igiene: 'Igiene', conservativa: 'Conservativa', endodonzia: 'Endodonzia', chirurgia: 'Chirurgia',
  implantologia: 'Implantologia', protesi_impronta: 'Impronta / scansione', prova: 'Prova lavoro', consegna: 'Consegna lavoro', cementazione: 'Cementazione',
  controllo: 'Controllo', ortodonzia: 'Ortodonzia', estetica: 'Estetica', parodontologia: 'Parodontologia', urgenza: 'Urgenza',
}
export const APPT_KIND_DURATION: Record<string, number> = {
  prima_visita: 30, igiene: 45, conservativa: 45, endodonzia: 60, chirurgia: 60, implantologia: 60, protesi_impronta: 45, prova: 30,
  consegna: 30, cementazione: 45, controllo: 20, ortodonzia: 30, estetica: 60, parodontologia: 45, urgenza: 30,
}
export const ORDER_TYPE_LABEL: Record<string, string> = Object.fromEntries(CATALOG.map((c) => [c.tipo, c.nome]))
