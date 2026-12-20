// Smoke test: apre ogni rotta con il ruolo adatto in Chrome headless e segnala errori di runtime.
import puppeteer from 'puppeteer-core'
const BASE = process.argv[2] ?? 'http://localhost:4173/'
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 900 })
const errors = []
let current = ''
page.on('pageerror', (e) => errors.push(`${current} :: PAGEERROR ${e.message.split('\n')[0]}`))
page.on('console', (m) => { if (m.type() === 'error') errors.push(`${current} :: console ${m.text().slice(0, 200)}`) })

const routes = {
  d1: ['/clinica', '/clinica/agenda', '/clinica/sala-attesa', '/clinica/pazienti', '/clinica/pazienti/p1', '/clinica/pazienti/p1/anagrafica', '/clinica/pazienti/p1/anamnesi', '/clinica/pazienti/p1/odontogramma', '/clinica/pazienti/p1/parodontale', '/clinica/pazienti/p1/diario', '/clinica/pazienti/p1/piani', '/clinica/pazienti/p1/imaging', '/clinica/pazienti/p1/lavori', '/clinica/pazienti/p1/documenti', '/clinica/pazienti/p1/pagamenti', '/clinica/pazienti/p1/richiami', '/clinica/prescrizione-lab?paziente=p2', '/clinica/preventivi', '/clinica/preventivi/q3', '/clinica/lavori-lab', '/clinica/cassa', '/clinica/richiami', '/clinica/magazzino', '/clinica/sterilizzazione', '/clinica/report',
    '/laboratorio', '/laboratorio/posta', '/laboratorio/lavori', '/laboratorio/lavori/o3', '/laboratorio/lavori/o3?tab=viewer', '/laboratorio/lavori/o3?tab=fasi', '/laboratorio/lavori/o3?tab=documenti', '/laboratorio/lavori/o3?tab=prove', '/laboratorio/lavori/o3?tab=design', '/laboratorio/lavori/o3?tab=materiali', '/laboratorio/lavori/o3?tab=file', '/laboratorio/lavori/o3?tab=messaggi', '/laboratorio/lavori/o3?tab=cronologia', '/laboratorio/produzione', '/laboratorio/produzione/tecnici', '/laboratorio/produzione/calendario', '/laboratorio/produzione/macchinari', '/laboratorio/clienti', '/laboratorio/clienti/c1', '/laboratorio/clienti/dentec', '/laboratorio/listini', '/laboratorio/consegne', '/laboratorio/fatturazione', '/laboratorio/magazzino', '/laboratorio/qualita', '/laboratorio/report',
    '/amministrazione', '/amministrazione/fatture', '/amministrazione/incassi', '/amministrazione/report', '/impostazioni', '/impostazioni/registro', '/design-system', '/demo'],
  d2: ['/clinica', '/clinica/agenda'], h1: ['/clinica'], a1: ['/clinica', '/clinica/sala-attesa'], r1: ['/clinica', '/clinica/cassa'],
  l0: ['/laboratorio'], l1: ['/laboratorio/produzione/tecnici', '/laboratorio/lavori/o3'], m1: ['/amministrazione'],
  ext_c1: ['/portale', '/portale/nuovo-ordine', '/portale/ordini', '/portale/documenti'],
}
await page.goto(BASE, { waitUntil: 'load' })
let n = 0
for (const [user, list] of Object.entries(routes)) {
  const role = { d1: 'titolare', d2: 'odontoiatra', h1: 'igienista', a1: 'aso', r1: 'segreteria', l0: 'resp_lab', l1: 'tecnico', m1: 'amministrazione', ext_c1: 'esterno' }[user]
  await page.evaluate((u, r) => { const raw = localStorage.getItem('dentec-suite-v1'); const j = raw ? JSON.parse(raw) : { state: {}, version: 1 }; j.state = { ...j.state, role: r, userId: u }; localStorage.setItem('dentec-suite-v1', JSON.stringify(j)) }, user, role)
  for (const r of list) {
    current = `[${user}] ${r}`
    await page.goto(`${BASE}#${r}`, { waitUntil: 'load' }); await page.reload({ waitUntil: 'load' })
    await new Promise((res) => setTimeout(res, r.includes('viewer') || r.includes('design-system') ? 1800 : 350))
    const blank = await page.evaluate(() => (document.querySelector('#root')?.innerText ?? '').trim().length < 20)
    const stub = await page.evaluate(() => document.body.innerText.includes('Modulo in costruzione'))
    if (blank) errors.push(`${current} :: PAGINA VUOTA`)
    if (stub) errors.push(`${current} :: STUB`)
    n++
  }
}
console.log(`Rotte visitate: ${n}`)
console.log(errors.length ? errors.join('\n') : 'Nessun errore')
await browser.close()
