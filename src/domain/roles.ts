export type Role =
  | 'titolare' | 'odontoiatra' | 'igienista' | 'aso' | 'segreteria'
  | 'resp_lab' | 'tecnico' | 'amministrazione' | 'esterno'
export type Area = 'clinica' | 'laboratorio' | 'amministrazione'

export const ROLE_LABEL: Record<Role, string> = {
  titolare: 'Titolare / Direttore sanitario', odontoiatra: 'Odontoiatra', igienista: 'Igienista',
  aso: 'ASO (assistente)', segreteria: 'Segreteria / Reception', resp_lab: 'Responsabile laboratorio',
  tecnico: 'Odontotecnico', amministrazione: 'Amministrazione', esterno: 'Studio esterno',
}
export const ROLE_AREAS: Record<Role, Area[]> = {
  titolare: ['clinica', 'laboratorio', 'amministrazione'],
  odontoiatra: ['clinica', 'laboratorio'],
  igienista: ['clinica'],
  aso: ['clinica'],
  segreteria: ['clinica'],
  resp_lab: ['laboratorio'],
  tecnico: ['laboratorio'],
  amministrazione: ['amministrazione'],
  esterno: [],
}
export const ROLE_HOME: Record<Role, string> = {
  titolare: '/clinica', odontoiatra: '/clinica', igienista: '/clinica/agenda', aso: '/clinica/sala-attesa',
  segreteria: '/clinica', resp_lab: '/laboratorio', tecnico: '/laboratorio/produzione/tecnici',
  amministrazione: '/amministrazione', esterno: '/portale',
}
/** Permessi granulari (azioni). `can(role, 'xxx')` nasconde la UI non permessa. */
export type Perm =
  | 'agenda.edit' | 'paziente.view' | 'paziente.edit' | 'clinica.note' | 'piano.edit' | 'preventivo.present'
  | 'preventivo.sign' | 'lab.prescrivi' | 'lab.design.approva' | 'lab.prova.esito' | 'cassa' | 'richiami'
  | 'seduta' | 'sterilizzazione' | 'magazzino.clinica' | 'report.clinica'
  | 'lab.accetta' | 'lab.pianifica' | 'lab.fase' | 'lab.clienti' | 'lab.listini' | 'lab.consegne'
  | 'lab.fatture' | 'lab.magazzino' | 'lab.qualita' | 'lab.report' | 'lab.manuale' | 'lab.prova.invia'
  | 'amm.fatture' | 'amm.report'

const ALL: Perm[] = [
  'agenda.edit','paziente.view','paziente.edit','clinica.note','piano.edit','preventivo.present','preventivo.sign',
  'lab.prescrivi','lab.design.approva','lab.prova.esito','cassa','richiami','seduta','sterilizzazione','magazzino.clinica',
  'report.clinica','lab.accetta','lab.pianifica','lab.fase','lab.clienti','lab.listini','lab.consegne','lab.fatture',
  'lab.magazzino','lab.qualita','lab.report','lab.manuale','lab.prova.invia','amm.fatture','amm.report',
]
export const PERMS: Record<Role, Perm[]> = {
  titolare: ALL,
  odontoiatra: ['agenda.edit','paziente.view','paziente.edit','clinica.note','piano.edit','preventivo.present','lab.prescrivi','lab.design.approva','lab.prova.esito','seduta','report.clinica'],
  igienista: ['agenda.edit','paziente.view','clinica.note','richiami','seduta'],
  aso: ['paziente.view','seduta','sterilizzazione','magazzino.clinica'],
  segreteria: ['agenda.edit','paziente.view','paziente.edit','preventivo.present','preventivo.sign','cassa','richiami'],
  resp_lab: ['lab.accetta','lab.pianifica','lab.fase','lab.clienti','lab.listini','lab.consegne','lab.fatture','lab.magazzino','lab.qualita','lab.report','lab.manuale','lab.prova.invia'],
  tecnico: ['lab.fase'],
  amministrazione: ['cassa','lab.fatture','amm.fatture','amm.report','report.clinica','lab.report'],
  esterno: [],
}
export const can = (role: Role, p: Perm) => PERMS[role].includes(p)
