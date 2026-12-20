import { addDays, parseISO } from 'date-fns'
import type { Doc, Installment, LabOrder, Payment, Quote } from '@/domain/types'
import { clinicPrice, isDelivered, isDocOverdue, lastMonths, monthKey, UNPAID, withEstimate } from '@/features/laboratorio/_gestione/shared'

/** Documenti che generano ricavo reale (esclusi DDT, addebiti interni e bozze). */
export const isRevenueDoc = (d: Doc) => (d.tipo === 'FATTURA' || (d.tipo === 'FATTURA_LAB' && d.clienteId !== 'dentec')) && d.stato !== 'bozza'
export const isOverdueRata = (i: Installment) => !i.pagata && parseISO(i.scadenza) < new Date()
const within = (iso: string, days: number) => Date.now() - parseISO(iso).getTime() <= days * 86400000

export function kpis(docs: Doc[], payments: Payment[], installments: Installment[], orders: LabOrder[], quotes: Quote[]) {
  const rev = docs.filter(isRevenueDoc)
  const fattClin = rev.filter((d) => d.tipo === 'FATTURA' && within(d.data, 30)).reduce((a, d) => a + d.importo, 0)
  const fattLab = rev.filter((d) => d.tipo === 'FATTURA_LAB' && within(d.data, 30)).reduce((a, d) => a + d.importo, 0)
  const incPay = payments.filter((p) => within(p.data, 30)).reduce((a, p) => a + p.importo, 0)
  const incLab = rev.filter((d) => d.tipo === 'FATTURA_LAB' && d.stato === 'pagata' && within(d.data, 60)).reduce((a, d) => a + d.importo, 0)
  const labOpen = rev.filter((d) => d.tipo === 'FATTURA_LAB' && UNPAID.includes(d.stato))
  const rateOpen = installments.filter((i) => !i.pagata)
  const insLab = labOpen.filter(isDocOverdue).reduce((a, d) => a + d.importo, 0)
  const insRate = rateOpen.filter(isOverdueRata).reduce((a, i) => a + i.importo, 0)
  const margine = orders.filter((o) => o.clienteId === 'dentec' && isDelivered(o)).reduce((a, o) => a + clinicPrice(o, quotes).prezzo - o.costoInterno, 0)
  return { fattClin, fattLab, fatt: fattClin + fattLab, inc: incPay + incLab, daIncassare: labOpen.reduce((a, d) => a + d.importo, 0) + rateOpen.reduce((a, i) => a + i.importo, 0), insLab, insRate, insoluti: insLab + insRate, margine, labOpen, rateOpen }
}

/** Serie mensili: dati reali dove presenti, stime deterministiche altrove (i dati demo coprono ~2 mesi). */
export function monthlySeries(docs: Doc[], payments: Payment[], n = 6) {
  const months = lastMonths(n); const rev = docs.filter(isRevenueDoc)
  const sum = (f: (m: string) => number, seed: string) => withEstimate(months.map((m) => f(m.key)), seed)
  const fc = sum((k) => rev.filter((d) => d.tipo === 'FATTURA' && monthKey(d.data) === k).reduce((a, d) => a + d.importo, 0), 'fc')
  const fl = sum((k) => rev.filter((d) => d.tipo === 'FATTURA_LAB' && monthKey(d.data) === k).reduce((a, d) => a + d.importo, 0), 'fl')
  const inc = sum((k) => payments.filter((p) => monthKey(p.data) === k).reduce((a, p) => a + p.importo, 0) + rev.filter((d) => d.tipo === 'FATTURA_LAB' && d.stato === 'pagata' && monthKey(d.data) === k).reduce((a, d) => a + d.importo, 0), 'inc')
  return months.map((m, i) => ({ key: m.key, mese: m.label, clinica: fc[i].v, lab: fl[i].v, fatturato: fc[i].v + fl[i].v, incassato: inc[i].v, stima: fc[i].est || fl[i].est || inc[i].est }))
}

export const AGING = ['Non scaduti', '0-30 gg', '31-60 gg', '61-90 gg', 'Oltre 90 gg'] as const
export function aging(docs: Doc[], installments: Installment[]) {
  const buckets = AGING.map((b) => ({ fascia: b as string, Lab: 0, Rate: 0 }))
  const put = (due: string, amount: number, k: 'Lab' | 'Rate') => { const d = Math.floor((Date.now() - parseISO(due).getTime()) / 86400000); const i = d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4; buckets[i][k] += amount }
  docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId !== 'dentec' && UNPAID.includes(d.stato)).forEach((d) => put(d.scadenza ?? addDays(parseISO(d.data), 30).toISOString(), d.importo, 'Lab'))
  installments.filter((i) => !i.pagata).forEach((i) => put(i.scadenza, i.importo, 'Rate'))
  return buckets
}
