import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { addMonths, endOfDay, format, parseISO, startOfMonth } from 'date-fns'
import { it } from 'date-fns/locale'
import { CATALOG, CLIENTS } from '@/mocks/base'
import type { CatalogItem, Doc, LabClient, LabOrder, Quote } from '@/domain/types'

/* ───────── Piccolo store locale persistito (override di prototipo) ───────── */
let ver = 0
const subs = new Set<() => void>()
const cache: Record<string, unknown> = {}
const PREFIX = 'dentec-g-'
const CLIENT_KEY = 'dentec-client-overrides'
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const bump = () => { ver++; subs.forEach((f) => f()) }
export function getLocal<T>(key: string, init: T): T {
  if (!(key in cache)) { try { const r = localStorage.getItem(key); cache[key] = r ? JSON.parse(r) : init } catch { cache[key] = init } }
  return cache[key] as T
}
export function setLocal<T>(key: string, v: T) { cache[key] = v; try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* quota */ } bump() }
export function useLocal<T>(key: string, init: T): [T, (v: T | ((p: T) => T)) => void] {
  useSyncExternalStore(sub, () => ver)
  const val = getLocal(key, init)
  const set = useCallback((v: T | ((p: T) => T)) => setLocal(key, typeof v === 'function' ? (v as (p: T) => T)(getLocal(key, init)) : v), [key, init])
  return [val, set]
}
/** Cancella tutti gli override locali del prototipo (usato da «Ripristina dati demo»). */
export function clearLocal() {
  Object.keys(localStorage).filter((k) => k.startsWith(PREFIX) || k === CLIENT_KEY).forEach((k) => localStorage.removeItem(k))
  Object.keys(cache).forEach((k) => { delete cache[k] })
  bump()
}
export const lk = (name: string) => PREFIX + name

/* ───────── Override cliente (poiché store.patchClient non è implementato) ───────── */
const NO_OV: Record<string, Partial<LabClient>> = {}
export function useClients(): LabClient[] {
  const [ov] = useLocal<Record<string, Partial<LabClient>>>(CLIENT_KEY, NO_OV)
  return useMemo(() => CLIENTS.map((c) => ({ ...c, ...ov[c.id] })), [ov])
}
export const useClientById = (id?: string) => useClients().find((c) => c.id === id)
export function patchClientLocal(id: string, p: Partial<LabClient>) {
  const cur = getLocal<Record<string, Partial<LabClient>>>(CLIENT_KEY, NO_OV)
  setLocal(CLIENT_KEY, { ...cur, [id]: { ...cur[id], ...p } })
}
export function accessList(c: LabClient) {
  return c.accessi.map((a, i) => ({ ...a, ultimo: a.ultimo || new Date(Date.now() - (1 + Math.floor(hash(c.id + a.nome) * 9)) * 86400000 - i * 3600000 * 5).toISOString() }))
}

/* ───────── Calcoli condivisi ───────── */
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }
export const isDelivered = (o: LabOrder) => o.stato === 'consegnato' || o.stato === 'completato'
export const isLiveOrder = (o: LabOrder) => !['bozza', 'annullato'].includes(o.stato)
export const UNPAID: Doc['stato'][] = ['emessa', 'inviata_sdi', 'scaduta', 'insoluta']
export const isDocOverdue = (d: Doc) => d.stato === 'scaduta' || d.stato === 'insoluta' || (UNPAID.includes(d.stato) && !!d.scadenza && parseISO(d.scadenza) < new Date())
/** Esposizione verso lo studio: fatture lab non pagate. */
export const exposure = (clientId: string, docs: Doc[]) => docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId === clientId && UNPAID.includes(d.stato)).reduce((a, d) => a + d.importo, 0)
export const overdueAmount = (c: LabClient, docs: Doc[]) => Math.max(c.insoluti, docs.filter((d) => d.tipo === 'FATTURA_LAB' && d.clienteId === c.id && isDocOverdue(d)).reduce((a, d) => a + d.importo, 0))
export const payDays = (pagamento: string) => { const m = pagamento.match(/(\d+)\s*gg/); return m ? Number(m[1]) : 30 }

const PER_ELEM: Record<string, number> = { corona: 520, ponte: 480, faccetta: 600, intarsio: 400 }
const FIXED: Record<string, number> = { barra_impianti: 3200, protesi_totale: 1600, scheletrata: 900, provvisorio: 120, bite: 250, modello: 0, dima: 350 }
/** Prezzo praticato dalla clinica al paziente: da preventivo se la voce è collegata all'ordine, altrimenti stima da tariffario. */
export function clinicPrice(o: LabOrder, quotes: Quote[]): { prezzo: number; fonte: 'preventivo' | 'stima'; quoteId?: string } {
  for (const q of quotes) {
    const alt = q.alternative.find((a) => a.id === q.scelta) ?? q.alternative[0]
    const v = alt?.voci.find((x) => x.labOrderId === o.id)
    if (v) return { prezzo: v.prezzo, fonte: 'preventivo', quoteId: q.id }
  }
  const n = o.elementi.length || 1
  const base = PER_ELEM[o.tipo] ? PER_ELEM[o.tipo] * (o.tipo === 'corona' && o.implantare ? 1.25 : 1) * n : FIXED[o.tipo] ?? 0
  const q = quotes.find((x) => x.pazienteId === o.pazienteId)
  return { prezzo: Math.round(base), fonte: 'stima', quoteId: q?.id }
}
/** Data di consegna/pronto: dagli eventi di stato, altrimenti la stimata. */
export function readyDate(o: LabOrder): string {
  const ev = [...o.eventi].reverse()
  const e = ev.find((x) => x.testo.startsWith('Stato: Pronto')) ?? ev.find((x) => x.testo.startsWith('Stato: Consegnato')) ?? ev.find((x) => x.testo.startsWith('Stato: In consegna'))
  return e?.data ?? o.stimata
}
export const deliveryDate = (o: LabOrder): string => { const e = [...o.eventi].find((x) => x.testo.startsWith('Stato: Consegnato')); return e?.data ?? readyDate(o) }
export const onTime = (o: LabOrder) => parseISO(readyDate(o)) <= endOfDay(parseISO(o.promessa))
export const lastStateChange = (o: LabOrder): string => o.eventi.find((x) => x.tipo === 'stato')?.data ?? o.creato

/* ───────── Mesi e stime deterministiche ───────── */
export interface Month { key: string; label: string; date: Date }
export function lastMonths(n: number): Month[] {
  const base = startOfMonth(new Date())
  return Array.from({ length: n }, (_, i) => { const d = addMonths(base, i - (n - 1)); return { key: format(d, 'yyyy-MM'), label: format(d, 'MMM yy', { locale: it }), date: d } })
}
export const monthKey = (iso: string) => format(parseISO(iso), 'yyyy-MM')
/** Sostituisce i mesi senza dati reali con una stima deterministica (marcata): i dati demo coprono solo ~5 settimane. */
export function withEstimate(actual: number[], seed: string) {
  const nz = actual.filter((x) => x > 0); const avg = nz.length ? nz.reduce((a, b) => a + b, 0) / nz.length : 0
  return actual.map((v, i) => (v > 0 ? { v, est: false } : { v: Math.round(avg * (0.7 + 0.55 * hash(seed + i))), est: avg > 0 }))
}

/* ───────── Catalogo e listini (override locali) ───────── */
export const PHASES = ['CAD', 'Produzione', 'Rifinitura', 'Qualità'] as const
export type TimeOv = Record<string, Record<string, number>>
export type PriceOv = Record<string, Record<string, number>>
const NO_T: TimeOv = {}; const NO_P: PriceOv = {}
export const useCatalogTimes = () => useLocal<TimeOv>(lk('catalog-times'), NO_T)
export const usePriceOv = () => useLocal<PriceOv>(lk('price-ov'), NO_P)
export const phaseDays = (c: CatalogItem, ov: TimeOv, ph: string) => ov[c.tipo]?.[ph] ?? c.giorni[ph] ?? 0
export const totalDays = (c: CatalogItem, ov: TimeOv) => PHASES.reduce((a, p) => a + phaseDays(c, ov, p), 0)
export function basePrice(c: CatalogItem, listino: string): number {
  if (listino === 'Interno' || listino === 'A' || listino === 'B') return c.prezzi[listino]
  return Math.round(c.prezzi.A * 0.85)
}
export const priceOf = (c: CatalogItem, listino: string, ov: PriceOv) => ov[listino]?.[c.tipo] ?? basePrice(c, listino)
export const catalogById = (tipo: string) => CATALOG.find((c) => c.tipo === tipo)

/* ───────── UI condivisa ───────── */
export const CHART = { blue: '#3b82f6', green: '#10b981', amber: '#f59e0b', red: '#ef4444', violet: '#8b5cf6', slate: '#94a3b8', teal: '#0d9488', indigo: '#6366f1' }
export const PALETTE = [CHART.blue, CHART.teal, CHART.amber, CHART.violet, CHART.red, CHART.indigo, CHART.green, CHART.slate]
export const TOOLTIP_STYLE = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 8, fontSize: 12 }
export const AXIS = { fontSize: 11, fill: 'rgb(var(--sub))' }
export function ChartCard({ title, note, children, height = 240, actions }: { title: string; note?: string; children: ReactNode; height?: number; actions?: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface shadow-card">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5"><h3 className="text-sm font-semibold">{title}</h3>{actions}</header>
      <div className="p-3" style={{ height }}>{children}</div>
      {note && <p className="border-t border-line px-4 py-1.5 text-[11px] text-sub">{note}</p>}
    </section>
  )
}
export const EST_NOTE = 'I dati demo coprono circa 5 settimane: i mesi precedenti sono stime deterministiche a scopo dimostrativo.'
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
