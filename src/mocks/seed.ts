import { addDays, startOfDay, getDay } from 'date-fns'
import type * as T from '@/domain/types'
import type { OrderStatus, PlanStatus } from '@/domain/machines'
import { rel, todayKey } from '@/lib/dates'
import { CATALOG, CLIENTS, DOCTORS, MACHINES, POLTRONE, PRESTAZIONI, TECHS, rng } from './base'

export interface DB {
  seedDay: string
  patients: T.Patient[]; quotes: T.Quote[]; appointments: T.Appointment[]; absences: T.Absence[]; waitlist: T.WaitlistEntry[]
  orders: T.LabOrder[]; messages: T.Message[]; notifications: T.Notification[]; activity: T.ActivityLog[]
  docs: T.Doc[]; payments: T.Payment[]; installments: T.Installment[]; recalls: T.Recall[]
  stock: T.StockItem[]; stockMoves: T.StockMove[]; ster: T.SterCycle[]; notes: T.SessionNote[]
  machines: T.Machine[]; ncs: T.Nonconformity[]; attachments: T.Attachment[]; patientDocs: T.PatientDoc[]
}

const MALE = ['Giuseppe', 'Antonio', 'Vito', 'Cosimo', 'Francesco', 'Luigi', 'Michele', 'Pasquale', 'Domenico', 'Nicola', 'Roberto', 'Mario', 'Salvatore', 'Angelo', 'Giovanni', 'Marco', 'Andrea', 'Fabio', 'Lorenzo', 'Simone', 'Davide', 'Raffaele', 'Donato']
const FEMALE = ['Maria', 'Anna', 'Rosa', 'Lucia', 'Angela', 'Giovanna', 'Teresa', 'Francesca', 'Carmela', 'Concetta', 'Giulia', 'Chiara', 'Martina', 'Sofia', 'Valentina', 'Elisa', 'Silvia', 'Rita', 'Grazia', 'Antonella', 'Paola', 'Ilaria', 'Cristina']
const SURN = ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', 'D’Angelo', 'Marchetti', 'Parisi', 'Villa', 'Ferraro', 'Ferri', 'Fabbri', 'Bianco', 'Marini', 'Grasso', 'Valentini', 'Messina', 'Sala', 'De Angelis', 'Gatti', 'Pellegrini', 'Palumbo', 'Sanna', 'Farina', 'Rizzi', 'Monti']
const CITIES = ['Ginosa', 'Ginosa Marina', 'Castellaneta', 'Laterza', 'Mottola', 'Palagiano', 'Massafra', 'Taranto', 'Matera']
const ANAM_KEYS = ['ipertensione', 'diabete', 'cardiopatia', 'asma', 'epatite', 'allergia_farmaci', 'allergia_lattice', 'anticoagulanti', 'bifosfonati', 'pacemaker', 'gravidanza', 'fumo', 'bruxismo']
const PROFILES: T.Patient['profilo'][] = ['sano', 'restaurato', 'restaurato', 'edentulo_sup', 'implantare', 'implantare', 'sano', 'restaurato', 'ortodonzia']
const QUAD = [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38]]
const ALL_TEETH = QUAD.flat()
const ALERT_NAME: Record<T.AlertKind, string> = { allergia: 'Allergia', anticoagulanti: 'Anticoagulanti', bifosfonati: 'Bifosfonati', pacemaker: 'Pacemaker', gravidanza: 'Gravidanza', diabete: 'Diabete', infettive: 'Patologia infettiva' }

type R = ReturnType<typeof rng>

function nextTooth(start: number, k: number) {
  const q = Math.floor(start / 10), n = start % 10
  const nn = n + (q === 1 || q === 4 ? -k : k)
  return q * 10 + Math.min(8, Math.max(1, nn))
}
function checklistFor(f: string) {
  const m: Record<string, string[]> = {
    'Progettazione CAD': ['Importa scansioni e registra morso', 'Definisci linea di margine', 'Disegna anatomia', 'Verifica spessori e contatti'],
    'Fresatura / Stampa 3D': ['Nesting del disco', 'Fresatura', 'Pulizia e controllo'],
    'Sinterizzazione / Cottura': ['Caricamento forno', 'Ciclo completato'],
    'Ceramizzazione / Rifinitura': ['Stratificazione', 'Glasura', 'Rifinitura e lucidatura'],
    'Controllo qualità': ['Controllo margini', 'Controllo occlusione e contatti', 'Colore conforme alla prescrizione', 'Pulizia / disinfezione'],
  }
  return (m[f] ?? ['Eseguito']).map((t) => ({ t, ok: false }))
}
function fakeCF(R: R, n: string, c: string, d: string, s: string) {
  const L = (x: string) => x.replace(/[^A-Za-z]/g, '').toUpperCase().padEnd(3, 'X').slice(0, 3)
  const dt = new Date(d)
  return `${L(c)}${L(n)}${String(dt.getFullYear()).slice(2)}${'ABCDEHLMPRST'[dt.getMonth()]}${String(dt.getDate() + (s === 'F' ? 40 : 0)).padStart(2, '0')}D${R.int(100, 999)}${String.fromCharCode(65 + R.int(0, 25))}`
}
function buildTeeth(R: R, profilo: T.Patient['profilo']): T.ToothMark[] {
  const marks: T.ToothMark[] = []
  const add = (fdi: number, cond: T.Cond, level: T.ToothLevel = 'esistente', surfaces?: T.Surface[]) => { if (!marks.some((m) => m.fdi === fdi && m.level === level)) marks.push({ fdi, cond, level, surfaces }) }
  const S: T.Surface[] = ['M', 'O', 'D', 'V', 'L']
  const some = (k: number, f: (t: number) => void) => R.shuffle(ALL_TEETH).slice(0, k).forEach(f)
  if (profilo === 'sano') some(R.int(0, 2), (t) => add(t, 'otturazione', 'esistente', [R.pick(S)]))
  if (profilo === 'restaurato') { some(5, (t) => add(t, 'otturazione', 'esistente', R.shuffle(S).slice(0, 2))); some(2, (t) => add(t, 'devitalizzato')); some(2, (t) => add(t, 'corona')); add(R.pick([18, 28, 38, 48]), 'mancante'); some(2, (t) => add(t, 'carie', 'piano', [R.pick(S)])) }
  if (profilo === 'edentulo_sup') { QUAD[0].concat(QUAD[1]).forEach((t) => add(t, 'mancante')); add(36, 'corona'); add(46, 'otturazione', 'esistente', ['O']); add(37, 'mancante'); QUAD[0].slice(1, 6).forEach((t) => add(t, 'impianto', 'piano')) }
  if (profilo === 'implantare') { add(36, 'impianto'); add(46, 'impianto'); add(26, 'ponte'); add(24, 'ponte'); add(25, 'ponte'); add(16, 'mancante'); add(15, 'impianto', 'piano'); add(47, 'mancante'); some(2, (t) => add(t, 'otturazione', 'esistente', ['O'])) }
  if (profilo === 'ortodonzia') { some(1, (t) => add(t, 'carie', 'piano', ['O'])); [18, 28, 38, 48].forEach((t) => add(t, 'mancante')) }
  return marks
}

export function buildSeed(seed = 20260101): DB {
  const R = rng(seed)
  let n = 0
  const id = (p: string) => `${p}${++n}`
  const today = startOfDay(new Date())
  const at = (d: number, h: number, m = 0) => rel(d, h, m)

  /* ── Pazienti ── */
  const patients: T.Patient[] = []
  const used = new Set<string>()
  for (let i = 0; i < 60; i++) {
    const sesso = R.chance(0.5) ? 'M' : 'F'
    let nome = '', cognome = ''
    do { nome = R.pick(sesso === 'M' ? MALE : FEMALE); cognome = R.pick(SURN) } while (used.has(nome + cognome))
    used.add(nome + cognome)
    const profilo = i < 3 ? (['restaurato', 'implantare', 'edentulo_sup'] as const)[i] : R.pick(PROFILES)
    const eta = profilo === 'ortodonzia' ? R.int(11, 17) : profilo === 'edentulo_sup' ? R.int(66, 82) : R.int(24, 78)
    const nascita = new Date(today.getFullYear() - eta, R.int(0, 11), R.int(1, 28)).toISOString()
    const risposte: Record<string, boolean | string> = {}
    ANAM_KEYS.forEach((k) => (risposte[k] = false))
    const alerts: T.ClinicalAlert[] = []
    const flag = (k: string, p: number, kind: T.AlertKind, nota: string) => { if (R.chance(p)) { risposte[k] = true; alerts.push({ kind, nota }) } }
    flag('allergia_farmaci', 0.12, 'allergia', R.pick(['Penicillina', 'Anestetici tipo ammide', 'Ibuprofene', 'Lattice']))
    if (eta > 50) { flag('anticoagulanti', 0.14, 'anticoagulanti', R.pick(['Warfarin (INR da controllare)', 'Apixaban', 'Cardioaspirina'])); flag('diabete', 0.14, 'diabete', 'Tipo 2 in terapia orale'); flag('bifosfonati', 0.06, 'bifosfonati', 'Alendronato per osteoporosi'); flag('pacemaker', 0.04, 'pacemaker', 'Pacemaker bicamerale') }
    if (sesso === 'F' && eta < 42) flag('gravidanza', 0.06, 'gravidanza', 'Secondo trimestre')
    flag('epatite', 0.03, 'infettive', 'Epatite C pregressa')
    risposte.fumo = R.chance(0.25); risposte.bruxismo = R.chance(0.2); risposte.ipertensione = R.chance(eta > 55 ? 0.35 : 0.05)
    const medicoId = R.pick(['d1', 'd2', 'd3'])
    const creato = at(-R.int(60, 1800), 10)
    patients.push({
      id: `p${i + 1}`, nome, cognome, nascita, sesso, cf: fakeCF(R, nome, cognome, nascita, sesso), telefono: `3${R.int(20, 99)} ${R.int(1000000, 9999999)}`,
      email: `${nome}.${cognome}`.toLowerCase().replace(/[’' ]/g, '') + '@example.it', citta: R.pick(CITIES), indirizzo: `Via ${R.pick(['Roma', 'Garibaldi', 'Dante', 'Mazzini', 'Verdi', 'Kennedy', 'Matteotti', 'Appia'])} ${R.int(1, 150)}`,
      medicoId, curante: `Dott. ${R.pick(SURN)}`, tutore: eta < 18 ? `${R.pick(FEMALE)} ${cognome} (madre)` : undefined,
      consensoPrivacy: { data: creato, firma: true }, consensoMarketing: R.chance(0.6), contatto: R.pick(['SMS', 'WhatsApp', 'WhatsApp', 'Email', 'Telefono']),
      alerts, anamnesi: [{ id: id('an'), data: at(-R.int(20, 700), 10), firmataDa: nome + ' ' + cognome, risposte }],
      denti: buildTeeth(R, profilo), perio: [], creato, ultimoAccesso: at(-R.int(1, 400), 10), profilo,
    })
  }
  patients.slice(0, 12).forEach((p) => {
    const cur = p.anamnesi[0]
    const old = { ...cur.risposte, anticoagulanti: false, diabete: false }
    p.anamnesi.push({ id: id('an'), data: at(-R.int(500, 1100), 10), firmataDa: p.nome + ' ' + p.cognome, risposte: old })
    p.anamnesi.sort((a, b) => b.data.localeCompare(a.data))
  })
  patients.filter((p) => p.profilo !== 'edentulo_sup').slice(0, 10).forEach((p) => {
    const present = ALL_TEETH.filter((f) => !p.denti.some((m) => m.fdi === f && m.cond === 'mancante' && m.level === 'esistente'))
    const mk = (recent: boolean): T.PerioExam => ({
      id: id('pe'), data: at(recent ? -R.int(5, 20) : -R.int(200, 400), 10),
      denti: present.map((fdi) => ({
        fdi, pd: Array.from({ length: 6 }, () => Math.max(1, Math.min(9, R.int(2, 4) + (R.chance(0.15) ? R.int(1, 4) : 0) - (recent ? 1 : 0)))),
        bop: Array.from({ length: 6 }, () => R.chance(recent ? 0.2 : 0.35)), placca: Array.from({ length: 6 }, () => R.chance(0.3)),
        rec: Array.from({ length: 6 }, () => (R.chance(0.2) ? R.int(1, 3) : 0)), mobilita: (R.chance(0.08) ? R.int(1, 2) : 0) as 0 | 1 | 2,
        forcazione: (/[68]$/.test(String(fdi)) && R.chance(0.2) ? 1 : 0) as 0 | 1,
      })),
    })
    p.perio = [mk(true), mk(false)]
  })

  /* ── Ordini di laboratorio ── */
  const stati: OrderStatus[] = [
    ...Array<OrderStatus>(3).fill('inviato'), ...Array<OrderStatus>(3).fill('in_verifica'), ...Array<OrderStatus>(2).fill('sospeso'), ...Array<OrderStatus>(3).fill('accettato'), ...Array<OrderStatus>(5).fill('cad'),
    ...Array<OrderStatus>(3).fill('design_approvazione'), ...Array<OrderStatus>(5).fill('produzione'), ...Array<OrderStatus>(4).fill('rifinitura'), ...Array<OrderStatus>(2).fill('qualita'), ...Array<OrderStatus>(3).fill('pronto'),
    ...Array<OrderStatus>(2).fill('in_consegna'), ...Array<OrderStatus>(3).fill('in_prova'), ...Array<OrderStatus>(2).fill('rientrato'), ...Array<OrderStatus>(2).fill('consegnato'), ...Array<OrderStatus>(2).fill('completato'), 'annullato',
  ]
  const ageByState: Partial<Record<OrderStatus, [number, number]>> = { inviato: [0, 1], in_verifica: [1, 2], sospeso: [2, 4], accettato: [2, 3], cad: [3, 5], design_approvazione: [4, 6], produzione: [5, 7], rifinitura: [7, 9], qualita: [8, 9], pronto: [9, 10], in_consegna: [9, 10], in_prova: [10, 12], rientrato: [12, 14], consegnato: [14, 22], completato: [22, 34], annullato: [3, 6] }
  const types: T.LabOrderType[] = ['corona', 'corona', 'corona', 'ponte', 'ponte', 'faccetta', 'intarsio', 'barra_impianti', 'protesi_totale', 'scheletrata', 'provvisorio', 'bite', 'modello', 'dima']
  const orders: T.LabOrder[] = []
  const appointments: T.Appointment[] = []
  const occupied: { poltrona: string; medico: string; s: number; e: number }[] = []
  const busy = (poltrona: string, medico: string, s: number, e: number) => occupied.some((o) => (o.poltrona === poltrona || o.medico === medico) && s < o.e && e > o.s)
  const lateIdx = new Set([6, 11, 14, 19, 23, 28, 31, 37])
  const conflictIdx = new Set([13, 17, 21, 26])
  const stRemap = R.shuffle(stati)
  const internalPatients = patients.filter((p) => p.profilo !== 'sano').slice(0, 20)
  const dayAfterWork = (d: Date) => (getDay(d) === 0 ? addDays(d, 1) : d)

  stRemap.forEach((stato, i) => {
    const interno = i % 5 < 2
    const cliente = interno ? CLIENTS[0] : CLIENTS[1 + (i % 6)]
    const wanted = i === 0 ? 'barra_impianti' : i === 1 ? 'ponte' : R.pick(types)
    const cat = CATALOG.find((c) => c.tipo === wanted)!
    const tipo = cat.tipo
    const paz = interno ? internalPatients[i % internalPatients.length] : undefined
    const medico = interno ? DOCTORS.find((d) => d.id === (paz?.medicoId ?? 'd2'))! : undefined
    const nElem = tipo === 'ponte' ? R.int(3, 4) : tipo === 'barra_impianti' ? 4 : tipo === 'dima' ? 3 : R.int(1, 2)
    const start = R.pick([16, 26, 36, 46, 11, 21, 14, 24, 35, 45])
    const elementi = tipo === 'protesi_totale' ? QUAD[0].concat(QUAD[1]) : tipo === 'bite' || tipo === 'modello' || tipo === 'scheletrata' ? QUAD[2].slice(0, 6) : Array.from({ length: nElem }, (_, k) => nextTooth(start, k))
    const impl = tipo === 'barra_impianti' || (tipo === 'corona' && R.chance(0.25))
    const [a0, a1] = ageByState[stato] ?? [2, 4]
    const isLate = lateIdx.has(i) && ['cad', 'produzione', 'rifinitura', 'qualita', 'accettato', 'design_approvazione'].includes(stato)
    const eta = isLate ? 11 : R.int(a0, a1)
    const tot = Object.values(cat.giorni).reduce((a, b) => a + b, 0) + cat.prove.length * 2 + 1
    const creato = at(-eta, R.int(8, 17), R.int(0, 59))
    const promessa = dayAfterWork(isLate ? addDays(today, -R.int(0, 2)) : addDays(today, -eta + tot + 1))
    promessa.setHours(12, 0, 0, 0)
    const stimata = isLate ? addDays(promessa, R.int(2, 3)) : new Date(promessa)
    const urg = R.chance(0.12) ? 'urgente' : 'normale'
    const codice = `L-${2600 + i + 1}`
    const orderId = `o${i + 1}`
    const colori = ['A1', 'A2', 'A3', 'A3.5', 'B1', 'B2', 'C2', '1M1', '2M2', '3M2']
    const pazCodice = paz ? paz.cognome.slice(0, 2).toUpperCase() + paz.nome[0].toUpperCase() : `${cliente.nome.split(' ').pop()!.slice(0, 3).toUpperCase()}-${R.int(100, 999)}`
    const medicoNome = interno ? medico!.nome : R.pick(cliente.medici)
    const lst = cliente.listino === 'Interno' ? 'Interno' : cliente.listino === 'A' ? 'A' : 'B'
    const qtyForPrice = tipo === 'corona' || tipo === 'faccetta' || tipo === 'intarsio' || tipo === 'ponte' ? nElem : 1
    const o: T.LabOrder = {
      id: orderId, codice, clienteId: cliente.id, origine: interno ? 'clinica' : i % 7 === 0 ? 'manuale' : 'portale', pazienteId: paz?.id, pazienteCodice: pazCodice,
      medicoId: medico?.id, medicoNome, tipo, elementi, pilastri: tipo === 'ponte' ? [elementi[0], elementi[elementi.length - 1]] : undefined,
      materiale: R.pick(cat.materiali), colore: R.pick(colori), coloreMoncone: R.chance(0.4) ? R.pick(['ND1', 'ND2', 'ND3']) : undefined,
      margine: R.pick(['Chamfer', 'Spalla arrotondata', 'Lama di coltello', 'Preparazione verticale']), ritenzione: impl && R.chance(0.6) ? 'avvitata' : 'cementata',
      implantare: impl ? { sistema: R.pick(['Straumann BLT', 'Nobel Active', 'Geass Kontact', 'Sweden & Martina Premium']), diametro: R.pick(['3.5', '4.1', '4.8']), piattaforma: R.pick(['RC', 'NP', 'WP']), connessione: R.pick(['Conica interna', 'Esagono interno']), abutment: R.pick(['Ti-base', 'Multi-unit', 'Abutment personalizzato']), scanbody: true } : undefined,
      impronta: R.chance(0.82) ? 'digitale' : 'tradizionale', prove: cat.prove.slice(0, R.chance(0.7) ? cat.prove.length : 0), urgenza: urg,
      stato, creato, promessa: promessa.toISOString(), stimata: stimata.toISOString(),
      note: R.pick(['Attenzione al contatto con il dente antagonista.', 'Paziente molto esigente sull’estetica, riprodurre translucenza incisale.', 'Margine sub-gengivale, verificare chiusura marginale.', 'Occlusione stretta, ridurre spessore occlusale.', 'Nessuna nota particolare.', 'Preferenza per anatomia marcata.']),
      annotazioni: R.chance(0.3) ? 'Disegno su foto: allargare spazio interprossimale tra 11 e 12.' : undefined,
      alertClinici: paz ? paz.alerts.map((a) => `${ALERT_NAME[a.kind]}: ${a.nota}`) : [], files: [], eventi: [], fasi: [], materiali: [], esiti: [],
      designRichiesto: cliente.approvazioneDesign && ['corona', 'ponte', 'faccetta', 'barra_impianti'].includes(tipo),
      prezzo: Math.round(cat.prezzi[lst] * qtyForPrice * (1 - cliente.sconto / 100)), costoInterno: Math.round(cat.prezzi.Interno * 0.7 * qtyForPrice),
    }
    if (o.impronta === 'digitale') {
      o.files.push({ id: id('f'), nome: 'arcata_sup.stl', tipo: 'STL', versione: 1, data: creato, sample: tipo === 'protesi_totale' ? 'edentula-sup' : 'arcata-sup' })
      o.files.push({ id: id('f'), nome: 'arcata_inf.stl', tipo: 'STL', versione: i % 4 === 0 ? 2 : 1, nota: i % 4 === 0 ? 'ricaricata dalla clinica' : undefined, data: creato, sample: impl ? 'scanbody-inf' : 'arcata-inf' })
      o.files.push({ id: id('f'), nome: 'morso.stl', tipo: 'STL', versione: 1, data: creato, sample: 'morso' })
    } else o.ritiroImpronta = at(-eta + 1, 11)
    if (!['inviato', 'bozza'].includes(stato)) o.files.push({ id: id('f'), nome: 'foto_colore.jpg', tipo: 'FOTO', versione: 1, data: creato })
    const techFor = (s: OrderStatus) => (s === 'cad' || s === 'design_approvazione' || s === 'accettato' ? 'l1' : s === 'produzione' ? 'l2' : s === 'rifinitura' || s === 'rientrato' ? 'l3' : s === 'qualita' ? 'l4' : undefined)
    o.tecnicoId = techFor(stato) ?? (['pronto', 'in_consegna', 'in_prova', 'consegnato', 'completato'].includes(stato) ? R.pick(TECHS).id : undefined)
    const fasiNomi = ['Progettazione CAD', 'Fresatura / Stampa 3D', 'Sinterizzazione / Cottura', 'Ceramizzazione / Rifinitura', 'Controllo qualità']
    o.fasi = fasiNomi.map((f, k) => ({ fase: f, tecnicoId: TECHS[Math.min(k, 3)].id, minuti: 0, checklist: checklistFor(f) }))
    const progress: Record<string, number> = { cad: 0, design_approvazione: 1, produzione: 1, rifinitura: 3, qualita: 4, pronto: 5, in_consegna: 5, in_prova: 5, rientrato: 5, consegnato: 5, completato: 5, accettato: 0 }
    const prog = progress[stato] ?? 0
    o.fasi.forEach((f, k) => { if (k < prog) { f.checklist.forEach((c) => (c.ok = true)); f.minuti = R.int(20, 140) } else if (k === prog && stato !== 'accettato') { f.minuti = R.int(5, 30); f.checklist[0].ok = true } })
    const ev = (d: string, autore: string, testo: string, tipo: T.OrderEvent['tipo'] = 'stato') => o.eventi.push({ id: id('ev'), data: d, autore, testo, tipo })
    ev(creato, interno ? medicoNome : medicoNome + ' (portale)', interno ? 'Prescrizione digitale inviata dalla clinica' : o.origine === 'manuale' ? 'Ordine inserito manualmente (cedolino cartaceo allegato)' : 'Ordine ricevuto dal portale studi')
    const chain: { s: OrderStatus; l: string }[] = [{ s: 'in_verifica', l: 'In verifica' }, { s: 'accettato', l: 'Accettato' }, { s: 'cad', l: 'Progettazione CAD' }, { s: 'produzione', l: 'Produzione' }, { s: 'rifinitura', l: 'Rifinitura' }, { s: 'qualita', l: 'Controllo qualità' }, { s: 'pronto', l: 'Pronto' }, { s: 'in_consegna', l: 'In consegna' }, { s: 'in_prova', l: 'In prova in clinica' }, { s: 'consegnato', l: 'Consegnato' }, { s: 'completato', l: 'Completato' }]
    const tgt = stato === 'design_approvazione' ? 'cad' : stato === 'sospeso' ? 'in_verifica' : stato === 'rientrato' ? 'in_prova' : stato
    const idxTarget = chain.findIndex((c) => c.s === tgt)
    for (let k = 0; k <= idxTarget; k++) ev(at(-Math.max(0, Math.floor(eta - k * 0.7)), 9 + (k % 8), 10), k < 2 ? 'Antonio Pugliese' : R.pick(TECHS).nome, `Stato: ${chain[k].l}`)
    if (stato === 'sospeso') { o.chiarimenti = 'Manca lo scanbody nella scansione inferiore e il colore del moncone non è indicato.'; ev(at(-1, 15), 'Antonio Pugliese', 'Richiesti chiarimenti al prescrittore') }
    if (stato === 'design_approvazione') { o.designNote = 'Proposta di progetto caricata (screenshot e STL). Verificare punti di contatto.'; o.files.push({ id: id('f'), nome: 'progetto_cad_v1.stl', tipo: 'CAD', versione: 1, data: at(-1, 14), sample: 'arcata-sup' }) }
    if (stato === 'rientrato') o.esiti.push({ data: at(-1, 17), esito: 'modifiche', note: 'Contatto prossimale troppo stretto, ridurre il punto di contatto mesiale. Colore leggermente più chiaro.', ritorno: 'rifinitura' })
    if (stato === 'annullato') { o.motivo = 'Paziente ha rinunciato al trattamento'; o.statoPrec = 'in_verifica' }
    if (['produzione', 'rifinitura', 'qualita', 'pronto', 'in_consegna', 'in_prova', 'consegnato', 'completato'].includes(stato)) o.materiali.push({ articoloId: o.materiale.includes('Zirconia') ? 'ls1' : 'ls2', nome: o.materiale.includes('Zirconia') ? 'Disco zirconia 98×14 A2' : 'Blocchetto disilicato LT A2', lotto: o.materiale.includes('Zirconia') ? 'ZR-24A117' : 'LS-24C310', qta: 1 })
    if (stato === 'completato' || stato === 'consegnato') o.materiali.push({ articoloId: 'ls5', nome: 'Polvere ceramica stratificazione', lotto: 'PC-24D008', qta: 1 })
    orders.push(o)

    if (interno && paz && !['completato', 'annullato', 'bozza'].includes(stato)) {
      const kind: T.ApptKind = ['in_prova', 'rientrato'].includes(stato) ? 'prova' : stato === 'consegnato' ? 'cementazione' : o.prove.length && R.chance(0.6) ? 'prova' : 'consegna'
      let when = dayAfterWork(addDays(stimata, conflictIdx.has(i) ? -1 : R.int(0, 2)))
      if (stato === 'in_prova') when = addDays(today, R.int(-1, 0))
      if (stato === 'consegnato') when = addDays(today, R.int(0, 2))
      when = dayAfterWork(when)
      let h = R.pick([9, 10, 11, 15, 16, 17]); const m = R.pick([0, 30])
      const chair = POLTRONE[DOCTORS.findIndex((d) => d.id === medico!.id)]
      for (let tries = 0; tries < 20; tries++) {
        const s0 = new Date(when); s0.setHours(h, m, 0, 0)
        if (!busy(chair, medico!.id, +s0, +s0 + 45 * 60000)) break
        h = h >= 17 ? 9 : h + 1
      }
      const s = new Date(when); s.setHours(h, m, 0, 0)
      occupied.push({ poltrona: chair, medico: medico!.id, s: +s, e: +s + 45 * 60000 })
      const aid = id('ap')
      appointments.push({ id: aid, pazienteId: paz.id, medicoId: medico!.id, poltrona: chair, inizio: s.toISOString(), durata: 45, tipo: kind, stato: +s < +today ? 'completato' : R.pick(['confermato', 'prenotato']), labOrderId: orderId, reminder: { canale: 'SMS', stato: 'inviato' } })
      o.apptId = aid
    }
  })
  const rif = orders.find((x) => x.stato === 'cad' && x.clienteId !== 'dentec')
  const orig = orders.find((x) => x.stato === 'completato')
  if (rif && orig) { rif.rifacimentoDi = orig.id; rif.rifacimentoCausa = 'Margine aperto riscontrato alla prova (progettazione)'; rif.eventi.push({ id: id('ev'), data: rif.creato, autore: 'Antonio Pugliese', testo: `Rifacimento del lavoro ${orig.codice}`, tipo: 'sync' }) }

  /* ── Agenda ── */
  const fillKinds: T.ApptKind[] = ['conservativa', 'conservativa', 'endodonzia', 'controllo', 'prima_visita', 'chirurgia', 'implantologia', 'protesi_impronta', 'ortodonzia', 'parodontologia', 'estetica']
  const dur: Record<string, number> = { igiene: 45, conservativa: 45, endodonzia: 60, controllo: 20, prima_visita: 30, chirurgia: 60, implantologia: 60, protesi_impronta: 45, ortodonzia: 30, parodontologia: 45, estetica: 60, urgenza: 30 }
  for (let d = -8; d <= 8; d++) {
    const day = addDays(today, d); if (getDay(day) === 0 && d !== 0) continue // la demo deve avere sempre «oggi» popolato
    const sat = getDay(day) === 6
    const dayPats = new Set<string>()
    POLTRONE.forEach((chair, ci) => {
      const medico = chair === 'Sala igiene' ? 'h1' : DOCTORS[ci].id
      const blocks: [number, number][] = sat ? [[9, 13]] : [[9, 13], [15, 19]]
      blocks.forEach(([h0, h1]) => {
        let cur = h0 * 60 + R.pick([0, 0, 15])
        while (cur + 20 <= h1 * 60) {
          if (R.chance(0.12)) { cur += 30; continue }
          const kind = chair === 'Sala igiene' ? R.pick<T.ApptKind>(['igiene', 'igiene', 'parodontologia']) : R.pick(fillKinds)
          const du = dur[kind]
          if (cur + du > h1 * 60) { cur += 15; continue }
          const s = new Date(day); s.setHours(0, 0, 0, 0); s.setMinutes(cur)
          if (busy(chair, medico, +s, +s + du * 60000)) { cur += 15; continue }
          let p = R.pick(patients); let guard = 0
          while (dayPats.has(p.id) && guard++ < 8) p = R.pick(patients)
          dayPats.add(p.id)
          occupied.push({ poltrona: chair, medico, s: +s, e: +s + du * 60000 })
          appointments.push({ id: id('ap'), pazienteId: p.id, medicoId: medico, poltrona: chair, inizio: s.toISOString(), durata: du, tipo: kind, stato: 'prenotato', reminder: { canale: R.pick(['SMS', 'WhatsApp', 'Email']), stato: 'nessuno' } })
          cur += du + R.pick([0, 0, 15])
        }
      })
    })
  }
  const todayApps = appointments.filter((a) => new Date(a.inizio).toDateString() === today.toDateString()).sort((a, b) => a.inizio.localeCompare(b.inizio))
  todayApps.forEach((a, k) => {
    const tot = todayApps.length, c = Math.floor(tot * 0.3)
    a.stato = k < c ? 'completato' : k < c + 3 ? 'in_poltrona' : k < c + 6 ? 'sala_attesa' : k < c + 8 ? 'arrivato' : k % 5 === 0 ? 'prenotato' : 'confermato'
    if (a.stato === 'sala_attesa') a.attesaDal = new Date(Date.now() - R.int(3, 25) * 60000).toISOString()
    if (a.labOrderId && a.stato === 'prenotato') a.stato = 'confermato'
    a.reminder = { canale: a.reminder.canale, stato: a.stato === 'prenotato' ? 'inviato' : 'confermato' }
  })
  appointments.forEach((a) => {
    const t = new Date(a.inizio)
    if (t < today) { if (a.labOrderId) { a.stato = 'completato'; return } a.stato = R.chance(0.88) ? 'completato' : R.chance(0.5) ? 'non_presentato' : 'annullato'; a.reminder.stato = a.stato === 'completato' ? 'confermato' : 'letto' }
    else if (t > addDays(today, 1) && !a.labOrderId) { a.stato = R.chance(0.6) ? 'confermato' : R.chance(0.9) ? 'prenotato' : 'da_riprogrammare'; a.reminder.stato = a.stato === 'confermato' ? 'confermato' : R.pick(['inviato', 'letto', 'nessuno'] as const) }
  })
  const absences: T.Absence[] = [
    { id: id('ab'), operatoreId: 'd3', inizio: at(5, 15), fine: at(5, 19), tipo: 'pausa', nota: 'Congresso implantologia (pomeriggio)' },
    { id: id('ab'), operatoreId: 'd2', inizio: at(-3, 9), fine: at(-3, 19), tipo: 'ferie', nota: 'Ferie' },
    { id: id('ab'), operatoreId: 'h1', inizio: at(2, 13), fine: at(2, 15), tipo: 'pausa', nota: 'Pausa pranzo prolungata' },
  ]
  const waitlist: T.WaitlistEntry[] = patients.slice(20, 25).map((p, k) => ({ id: id('wl'), pazienteId: p.id, medicoId: R.pick(['d1', 'd2', 'd3']), tipo: R.pick<T.ApptKind>(['conservativa', 'igiene', 'controllo']), durata: [45, 45, 20, 45, 30][k], dal: at(-R.int(2, 12), 10), nota: R.pick(['Vuole anticipare', 'Dolore lieve, disponibile subito', 'Disponibile solo di mattina']) }))

  /* ── Preventivi ── */
  const quotes: T.Quote[] = []
  const qStates: PlanStatus[] = ['bozza', 'bozza', 'presentato', 'presentato', 'presentato', 'presentato', 'accettato', 'accettato', 'parziale', 'in_corso', 'in_corso', 'in_corso', 'in_corso', 'rifiutato', 'rifiutato', 'scaduto', 'completato', 'completato', 'presentato', 'accettato']
  qStates.forEach((st, k) => {
    const p = patients[k]; const doc = p.medicoId
    const open = ['accettato', 'in_corso', 'completato', 'parziale'].includes(st)
    const mkItems = (alt: number): T.PlanItem[] => {
      const picks = alt === 0 ? [PRESTAZIONI[0], PRESTAZIONI[2], PRESTAZIONI[8], PRESTAZIONI[11]] : [PRESTAZIONI[0], PRESTAZIONI[12], PRESTAZIONI[12]]
      return picks.map((pr, x) => ({ id: id('pi'), voce: pr.voce, codice: pr.codice, denti: pr.protesica || pr.codice === 'IMP01' ? [nextTooth(R.pick([16, 26, 36, 46]), x)] : [], prezzo: pr.prezzo, operatoreId: pr.codice.startsWith('IMP') ? 'd3' : doc, sedute: 1, fase: pr.codice.startsWith('PRO') ? 2 : pr.codice.startsWith('IMP') ? 1 : 0, accettata: open ? (st === 'parziale' ? x < 2 : true) : undefined, eseguita: st === 'completato' || (st === 'in_corso' && x < 2) }))
    }
    const alt: T.PlanAlt[] = [{ id: id('alt'), nome: 'Impianto + corona', fasi: ['Preparazione', 'Chirurgia', 'Protesi'], voci: mkItems(0), sconto: R.chance(0.4) ? 5 : 0, scontoMotivo: 'Pacchetto famiglia', acconto: 300, rate: R.pick([0, 6, 12]) }]
    if (k % 2 === 0) alt.push({ id: id('alt'), nome: 'Ponte', fasi: ['Preparazione', 'Protesi'], voci: mkItems(1), sconto: 0, acconto: 200, rate: 6 })
    quotes.push({ id: `q${k + 1}`, pazienteId: p.id, medicoId: doc, titolo: alt[0].nome + (alt[1] ? ' / ' + alt[1].nome : ''), stato: st, versione: R.int(1, 3), alternative: alt, scelta: open ? alt[0].id : undefined, creato: at(-R.int(3, 70), 11), scadenza: at(st === 'scaduto' ? -4 : R.int(5, 40), 11), firmato: open ? at(-R.int(2, 30), 12) : undefined, motivoRifiuto: st === 'rifiutato' ? R.pick(['Costo troppo elevato', 'Vuole un secondo parere', 'Rimandato per motivi personali']) : undefined, ricontatto: st === 'presentato' ? at(R.int(-2, 6), 10) : undefined })
  })

  /* ── Pagamenti, rate, documenti clinici ── */
  const payments: T.Payment[] = [], installments: T.Installment[] = [], docs: T.Doc[] = []
  let invN = 140
  quotes.filter((q) => ['in_corso', 'completato', 'accettato', 'parziale'].includes(q.stato)).forEach((q) => {
    const alt = q.alternative[0]; const tot = alt.voci.reduce((a, v) => a + v.prezzo, 0) * (1 - alt.sconto / 100)
    const metodo = R.pick<T.Payment['metodo']>(['POS', 'contanti', 'bonifico', 'POS'])
    payments.push({ id: id('pay'), pazienteId: q.pazienteId, data: q.firmato!, importo: alt.acconto, metodo, causale: `Acconto ${q.titolo}`, quoteId: q.id })
    if (q.stato === 'completato') payments.push({ id: id('pay'), pazienteId: q.pazienteId, data: at(-3, 12), importo: Math.round(tot - alt.acconto), metodo, causale: 'Saldo piano di cura', quoteId: q.id })
    if (alt.rate && q.stato !== 'completato') for (let r = 0; r < alt.rate; r++) installments.push({ id: id('rt'), pazienteId: q.pazienteId, scadenza: at(-30 + r * 30 + R.int(0, 5), 9), importo: Math.round((tot - alt.acconto) / alt.rate), pagata: r < 1 || (r === 1 && R.chance(0.5)), sollecitata: r === 1 && R.chance(0.5) })
    docs.push({ id: id('d'), tipo: 'FATTURA', numero: `${++invN}/${today.getFullYear()}`, data: at(-R.int(2, 25), 12), pazienteId: q.pazienteId, ordini: [], importo: Math.round(tot * 0.6), stato: R.pick(['pagata', 'emessa', 'pagata'] as const), tsInviato: R.chance(0.8) })
  })

  /* ── Documenti del laboratorio ── */
  let ddtN = 300, flN = 40
  orders.filter((o) => ['in_consegna', 'in_prova', 'consegnato', 'completato'].includes(o.stato)).forEach((o) => {
    const d: T.Doc = { id: id('ddt'), tipo: 'DDT', numero: `DDT ${++ddtN}`, data: at(-R.int(0, 8), 14), clienteId: o.clienteId, ordini: [o.id], importo: o.prezzo, stato: 'emessa' }
    docs.push(d); o.ddtId = d.id
  })
  CLIENTS.filter((c) => !c.interno).forEach((c) => {
    const mine = orders.filter((o) => o.clienteId === c.id && o.ddtId && ['consegnato', 'completato'].includes(o.stato))
    if (!mine.length) return
    const f: T.Doc = { id: id('fl'), tipo: 'FATTURA_LAB', numero: `L${++flN}/${today.getFullYear()}`, data: at(-R.int(1, 10), 10), clienteId: c.id, ordini: mine.map((o) => o.id), importo: mine.reduce((a, o) => a + o.prezzo, 0), stato: R.pick(['inviata_sdi', 'emessa', 'pagata'] as const), scadenza: at(R.int(-5, 40), 10) }
    docs.push(f); mine.forEach((o) => { o.fatturaId = f.id })
  })
  docs.push({ id: id('fl'), tipo: 'FATTURA_LAB', numero: `L${++flN}/${today.getFullYear()}`, data: at(-45, 10), clienteId: 'c2', ordini: [], importo: 820, stato: 'insoluta', scadenza: at(-12, 10) })
  docs.push({ id: id('fl'), tipo: 'FATTURA_LAB', numero: `L${++flN}/${today.getFullYear()}`, data: at(-60, 10), clienteId: 'c5', ordini: [], importo: 1240, stato: 'scaduta', scadenza: at(-8, 10) })

  /* ── Richiami ── */
  const recalls: T.Recall[] = patients.slice(25, 47).map((p, k) => ({ id: id('rc'), pazienteId: p.id, tipo: R.pick(['Igiene', 'Igiene', 'Controllo impianti', 'Ricontrollo devitalizzazione', 'Follow-up'] as const), scadenza: at(R.int(-60, 20), 10), esito: k % 6 === 0 ? 'non_risponde' : k % 9 === 0 ? 'richiamare' : undefined }))

  /* ── Magazzino ── */
  const lot = (c: string, d: number, q: number) => ({ lotto: c, scadenza: at(d, 0), qta: q })
  const stock: T.StockItem[] = [
    { id: 'cs1', area: 'clinica', nome: 'Anestetico articaina 4% (cartucce)', categoria: 'Farmaci', unita: 'pz', scortaMin: 100, fornitore: 'Dental Pharma Puglia', lotti: [lot('AR-2301', 200, 80), lot('AR-2310', 340, 120)] },
    { id: 'cs2', area: 'clinica', nome: 'Composito A2 (siringa)', categoria: 'Conservativa', unita: 'pz', scortaMin: 6, fornitore: 'Odontoforniture Sud', lotti: [lot('CP-881', 25, 4), lot('CP-902', 420, 1)] },
    { id: 'cs3', area: 'clinica', nome: 'Impianto Straumann BLT 4.1×10', categoria: 'Implantologia', unita: 'pz', scortaMin: 4, fornitore: 'Straumann Italia', impianto: true, lotti: [lot('STR-77120', 700, 3), lot('STR-77455', 800, 2)] },
    { id: 'cs4', area: 'clinica', nome: 'Impianto Nobel Active 4.3×11.5', categoria: 'Implantologia', unita: 'pz', scortaMin: 3, fornitore: 'Nobel Biocare', impianto: true, lotti: [lot('NB-45012', 640, 2)] },
    { id: 'cs5', area: 'clinica', nome: 'Guanti nitrile M (scatola)', categoria: 'Consumo', unita: 'scatola', scortaMin: 10, fornitore: 'Odontoforniture Sud', lotti: [lot('GN-2201', 500, 16)] },
    { id: 'cs6', area: 'clinica', nome: 'Limette endodontiche K 25mm', categoria: 'Endodonzia', unita: 'conf', scortaMin: 5, fornitore: 'Dentsply', lotti: [lot('LK-9901', 300, 9)] },
    { id: 'cs7', area: 'clinica', nome: 'Buste per sterilizzazione 90×230', categoria: 'Sterilizzazione', unita: 'conf', scortaMin: 4, fornitore: 'Odontoforniture Sud', lotti: [lot('BS-3320', 600, 12)] },
    { id: 'cs8', area: 'clinica', nome: 'Membrana collagene riassorbibile', categoria: 'Chirurgia', unita: 'pz', scortaMin: 3, fornitore: 'Geistlich', lotti: [lot('GM-1120', 12, 2)] },
    { id: 'ls1', area: 'laboratorio', nome: 'Disco zirconia 98×14 A2', categoria: 'Zirconia', unita: 'pz', scortaMin: 4, fornitore: 'Zirkonzahn', lotti: [lot('ZR-24A117', 500, 2), lot('ZR-24B032', 620, 3)] },
    { id: 'ls2', area: 'laboratorio', nome: 'Blocchetto disilicato LT A2', categoria: 'Disilicato', unita: 'pz', scortaMin: 10, fornitore: 'Ivoclar', lotti: [lot('LS-24C310', 380, 8)] },
    { id: 'ls3', area: 'laboratorio', nome: 'Resina PMMA per provvisori', categoria: 'Resine', unita: 'pz', scortaMin: 3, fornitore: 'Dentalica', lotti: [lot('PM-1190', 22, 4)] },
    { id: 'ls4', area: 'laboratorio', nome: 'Lega cromo-cobalto (disco)', categoria: 'Leghe', unita: 'pz', scortaMin: 2, fornitore: 'Dentaurum', lotti: [lot('CC-0041', 900, 5)] },
    { id: 'ls5', area: 'laboratorio', nome: 'Polvere ceramica stratificazione', categoria: 'Ceramica', unita: 'conf', scortaMin: 6, fornitore: 'VITA', lotti: [lot('PC-24D008', 450, 4)] },
    { id: 'ls6', area: 'laboratorio', nome: 'Resina stampa 3D modelli', categoria: 'Resine', unita: 'lt', scortaMin: 4, fornitore: 'Asiga', lotti: [lot('RS-7712', 180, 6)] },
  ]
  const stockMoves: T.StockMove[] = [
    { id: id('sm'), data: at(-1, 11), articoloId: 'cs3', lotto: 'STR-77120', qta: -1, causale: 'Impianto posizionato', pazienteId: 'p2', dente: 36 },
    { id: id('sm'), data: at(-3, 9), articoloId: 'cs1', lotto: 'AR-2301', qta: -6, causale: 'Consumo giornaliero' },
    { id: id('sm'), data: at(-6, 10), articoloId: 'ls1', lotto: 'ZR-24A117', qta: -1, causale: 'Fresatura', ordineId: 'o20' },
    { id: id('sm'), data: at(-8, 10), articoloId: 'cs5', lotto: 'GN-2201', qta: 10, causale: 'Carico da fornitore' },
  ]

  /* ── Sterilizzazione ── */
  const ster: T.SterCycle[] = Array.from({ length: 14 }, (_, k) => ({ id: id('st'), numero: `AC-${480 + k}`, data: at(-Math.floor(k / 2), k % 2 ? 8 : 13, 15), autoclave: 'Autoclave Classe B (Mocom)', esito: k === 5 ? 'non_conforme' as const : 'conforme' as const, operatore: k % 2 ? 'Sara Conte' : 'Marta Russo', testBD: k % 4 === 0, kit: [{ nome: 'Kit conservativa' }, { nome: 'Kit chirurgia', pazienteId: k < 4 ? patients[k].id : undefined }, { nome: 'Kit igiene' }] }))

  /* ── Diario clinico ── */
  const notes: T.SessionNote[] = []
  patients.slice(0, 15).forEach((p, k) => {
    for (let j = 0; j < 1 + (k % 3); j++) notes.push({ id: id('nt'), pazienteId: p.id, data: at(-R.int(3, 200), 11), medicoId: p.medicoId, poltrona: R.pick(POLTRONE.slice(0, 3)), titolo: R.pick(['Devitalizzazione 46', 'Otturazione 24 MOD', 'Igiene e controllo', 'Posizionamento impianto 36', 'Impronta digitale 16']), testo: R.pick(['Anestesia plessica con articaina 4% 1:100.000. Isolamento con diga. Rimozione carie, ricostruzione in composito stratificato. Controllo occlusale.', 'Lunghezza di lavoro: MB 20.5 · ML 21 · D 20. Strumentazione rotante, irrigazione NaOCl 5%. Otturazione con tecnica a onda continua.', 'Ablazione tartaro, rimozione macchie. Istruzioni di igiene domiciliare. Prossimo richiamo a 6 mesi.', 'Scansione intraorale arcata superiore e inferiore, registrazione del morso. Colore rilevato A3 con guida VITA.']), firmata: j === 0 || k > 3, aggiunte: [], materiali: [] })
  })

  /* ── Macchinari ── */
  const machines = MACHINES.map((m) => ({ ...m, coda: [] as string[], nesting: [] as { disco: string; ordini: string[] }[] }))
  const inProd = orders.filter((o) => ['produzione', 'rifinitura'].includes(o.stato))
  machines[0].coda = inProd.slice(0, 4).map((o) => o.id); machines[0].nesting = [{ disco: 'ZR-24A117 · A2', ordini: inProd.slice(0, 3).map((o) => o.id) }]
  machines[1].coda = orders.filter((o) => ['modello', 'dima', 'bite'].includes(o.tipo) && o.stato !== 'completato').slice(0, 3).map((o) => o.id)
  machines[2].coda = inProd.slice(2, 4).map((o) => o.id)
  orders.forEach((o) => { if (machines[0].coda.includes(o.id)) o.macchinaId = 'mc1' })

  /* ── Qualità ── */
  const ncs: T.Nonconformity[] = [
    { id: id('nc'), data: at(-14, 10), ordineId: orig?.id ?? 'o1', causa: 'progettazione', costo: 140, responsabile: 'Luca Mancini', azione: 'Revisione checklist margini in CAD', stato: 'chiusa' },
    { id: id('nc'), data: at(-9, 10), ordineId: 'o9', causa: 'scansione/impronta', costo: 95, responsabile: 'Studio esterno', azione: 'Richiesta nuova scansione; linee guida inviate allo studio', stato: 'aperta' },
    { id: id('nc'), data: at(-5, 10), ordineId: 'o15', causa: 'produzione', costo: 210, responsabile: 'Davide Cirillo', azione: 'Verifica calibrazione fresatore', stato: 'aperta' },
    { id: id('nc'), data: at(-30, 10), ordineId: 'o30', causa: 'prescrizione', costo: 60, responsabile: 'Clinica', azione: 'Checklist obbligatoria colore su prescrizione digitale', stato: 'chiusa' },
    { id: id('nc'), data: at(-22, 10), ordineId: 'o33', causa: 'clinica', costo: 75, responsabile: 'Dott. Greco', azione: 'Rifare impronta del moncone', stato: 'chiusa' },
  ]

  /* ── Immagini e documenti paziente ── */
  const attachments: T.Attachment[] = []
  patients.slice(0, 30).forEach((p, k) => {
    attachments.push({ id: id('im'), pazienteId: p.id, tipo: 'OPT', data: at(-R.int(5, 300), 10), denti: [], nome: 'OPT panoramica' })
    attachments.push({ id: id('im'), pazienteId: p.id, tipo: 'RX', data: at(-R.int(5, 100), 10), denti: [R.pick(ALL_TEETH)], nome: 'RX endorale' })
    if (k % 3 === 0) attachments.push({ id: id('im'), pazienteId: p.id, tipo: 'Foto intraorale', data: at(-R.int(5, 100), 10), denti: [], nome: 'Foto intraorale frontale' })
    if (k % 4 === 0) attachments.push({ id: id('im'), pazienteId: p.id, tipo: 'CBCT', data: at(-R.int(5, 200), 10), denti: [36], nome: 'CBCT mandibola' })
    if (k % 2 === 0) attachments.push({ id: id('im'), pazienteId: p.id, tipo: 'STL', data: at(-R.int(2, 30), 10), denti: [], nome: 'Scansione arcata superiore', sample: 'arcata-sup' })
  })
  const patientDocs: T.PatientDoc[] = patients.slice(0, 40).map((p) => ({ id: id('pd'), pazienteId: p.id, tipo: 'Consenso informato', nome: R.pick(['Consenso conservativa', 'Consenso endodonzia', 'Consenso chirurgia orale', 'Consenso implantologia']), data: at(-R.int(5, 300), 10), firmato: true }))

  /* ── Messaggi, notifiche, registro ── */
  const messages: T.Message[] = []
  orders.filter((o) => ['sospeso', 'design_approvazione', 'rientrato'].includes(o.stato)).forEach((o) => {
    messages.push({ id: id('m'), contesto: 'ordine', refId: o.id, autore: 'Antonio Pugliese', ruolo: 'lab', testo: o.chiarimenti ?? 'Abbiamo caricato la proposta del design: potete confermare i punti di contatto?', data: at(-1, 15), letto: false })
    messages.push({ id: id('m'), contesto: 'ordine', refId: o.id, autore: o.medicoNome, ruolo: o.clienteId === 'dentec' ? 'clinica' : 'studio', testo: 'Ricevuto, controllo e vi rispondo in giornata.', data: at(0, 8), letto: false })
  })
  messages.push({ id: id('m'), contesto: 'chat', refId: 'generale', autore: 'Anna Colucci', ruolo: 'clinica', testo: 'Il paziente delle 11:00 è arrivato in anticipo, può accomodarsi?', data: at(0, 10, 40), letto: false })
  messages.push({ id: id('m'), contesto: 'chat', refId: 'generale', autore: 'Marta Russo', ruolo: 'clinica', testo: 'Sì, Poltrona 2 è pronta.', data: at(0, 10, 42), letto: false })
  const lateOne = orders.find((o) => new Date(o.stimata) > new Date(o.promessa) && !['pronto', 'completato', 'consegnato', 'annullato'].includes(o.stato))
  const notifications: T.Notification[] = [
    { id: id('nf'), data: at(0, 8, 10), titolo: 'Lavoro in ritardo', testo: `${lateOne?.codice ?? 'L-2610'}: la data stimata supera la promessa.`, link: lateOne ? `/laboratorio/lavori/${lateOne.id}` : '/laboratorio/lavori', letta: false, destinatari: ['resp_lab', 'titolare'], tono: 'red' },
    { id: id('nf'), data: at(0, 9, 2), titolo: 'Scorta minima', testo: 'Composito A2 sotto scorta minima; lotto CP-881 in scadenza.', link: '/clinica/magazzino', letta: false, destinatari: ['aso', 'titolare'], tono: 'amber' },
    { id: id('nf'), data: at(-1, 17, 30), titolo: 'Design da approvare', testo: 'Nuovo progetto CAD in attesa di approvazione.', link: '/laboratorio/lavori', letta: false, destinatari: ['odontoiatra', 'titolare'], tono: 'amber' },
    { id: id('nf'), data: at(-1, 12), titolo: 'Preventivo in scadenza', testo: 'Un preventivo presentato scade tra 3 giorni.', link: '/clinica/preventivi', letta: true, destinatari: ['segreteria', 'odontoiatra', 'titolare'], tono: 'neutral' },
    { id: id('nf'), data: at(0, 9, 30), titolo: 'Nuovo ordine in arrivo', testo: 'Ordine dal portale: Studio Dentistico Lorusso.', link: '/laboratorio/posta', letta: false, destinatari: ['resp_lab', 'titolare'], tono: 'blue' },
    { id: id('nf'), data: at(0, 7, 55), titolo: 'Rata insoluta', testo: 'Rata scaduta da più di 7 giorni.', link: '/clinica/cassa', letta: false, destinatari: ['amministrazione', 'segreteria', 'titolare'], tono: 'red' },
    { id: id('nf'), data: at(0, 8, 40), titolo: 'Nuova coda di lavoro', testo: 'Ti sono stati assegnati 2 lavori in progettazione CAD.', link: '/laboratorio/produzione/tecnici', letta: false, destinatari: ['tecnico'], tono: 'blue' },
  ]
  const activity: T.ActivityLog[] = [
    { id: id('lg'), data: at(0, 9, 5), utente: 'Antonio Pugliese', ruolo: 'resp_lab', azione: 'Ha accettato l’ordine', entita: orders[3].codice, link: `/laboratorio/lavori/${orders[3].id}` },
    { id: id('lg'), data: at(0, 8, 50), utente: 'Anna Colucci', ruolo: 'segreteria', azione: 'Check-in paziente', entita: `${patients[4].cognome} ${patients[4].nome}`, link: `/clinica/pazienti/${patients[4].id}` },
    { id: id('lg'), data: at(-1, 17, 5), utente: 'Dott.ssa Elena Lombardi', ruolo: 'odontoiatra', azione: 'Ha firmato la nota clinica', entita: patients[1].cognome, link: `/clinica/pazienti/${patients[1].id}` },
    { id: id('lg'), data: at(-1, 15, 0), utente: 'Luca Mancini', ruolo: 'tecnico', azione: 'Ha caricato il progetto CAD', entita: orders[8].codice, link: `/laboratorio/lavori/${orders[8].id}` },
  ]

  return { seedDay: todayKey(), patients, quotes, appointments, absences, waitlist, orders, messages, notifications, activity, docs, payments, installments, recalls, stock, stockMoves, ster, notes, machines, ncs, attachments, patientDocs }
}
