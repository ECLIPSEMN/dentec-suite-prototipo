import { format, addDays, startOfDay, differenceInMinutes, formatDistanceToNowStrict, isSameDay, parseISO } from 'date-fns'
import { it } from 'date-fns/locale'

export const WEEK = { weekStartsOn: 1 as const, locale: it }
export const fmtDate = (d: string | Date) => format(typeof d === 'string' ? parseISO(d) : d, 'dd/MM/yyyy', { locale: it })
export const fmtTime = (d: string | Date) => format(typeof d === 'string' ? parseISO(d) : d, 'HH:mm', { locale: it })
export const fmtDateTime = (d: string | Date) => `${fmtDate(d)} ${fmtTime(d)}`
export const fmtLong = (d: string | Date) => format(typeof d === 'string' ? parseISO(d) : d, 'EEEE d MMMM', { locale: it })
export const fmtShort = (d: string | Date) => format(typeof d === 'string' ? parseISO(d) : d, 'EEE dd/MM', { locale: it })
export const ago = (d: string) => formatDistanceToNowStrict(parseISO(d), { locale: it, addSuffix: true })
export const eur = (n: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n)
export const age = (iso: string) => Math.floor(differenceInMinutes(new Date(), parseISO(iso)) / 525600)
export const sameDay = (a: string | Date, b: string | Date) => isSameDay(typeof a === 'string' ? parseISO(a) : a, typeof b === 'string' ? parseISO(b) : b)
export const rel = (days: number, h = 9, m = 0) => {
  const d = addDays(startOfDay(new Date()), days); d.setHours(h, m, 0, 0); return d.toISOString()
}
export const isoDay = (d: Date) => format(d, 'yyyy-MM-dd')
export const todayKey = () => isoDay(new Date())
export { parseISO, addDays, startOfDay }
