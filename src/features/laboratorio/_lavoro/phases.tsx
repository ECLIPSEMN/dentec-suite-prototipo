import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { useStore } from '@/store'
import { toast } from '@/store/ui'
import { allowedOrderTransitions, ORDER_STATES, type OrderStatus } from '@/domain/machines'
import type { Role } from '@/domain/roles'
import type { LabOrder, OrderPhase } from '@/domain/types'

/** Stato dell'ordine in cui si svolge ciascuna delle 5 fasi di `order.fasi`. */
export const PHASE_STATUS: OrderStatus[] = ['cad', 'produzione', 'produzione', 'rifinitura', 'qualita']
/** Transizione che chiude la fase (null = nessun cambio di stato, solo completamento interno). */
export const PHASE_NEXT: (OrderStatus | null)[] = ['produzione', null, 'rifinitura', 'qualita', 'pronto']

export const DEFAULT_CHECKLISTS: Record<number, string[]> = {
  0: ['Scansioni importate e allineate', 'Margine tracciato', 'Anatomia e punti di contatto', 'Esportazione file di fresatura'],
  1: ['Disco/materiale caricato e lotto registrato', 'Nesting verificato', 'Fresatura / stampa completata', 'Sprue rimossi'],
  2: ['Programma di sinterizzazione impostato', 'Ciclo completato', 'Controllo dimensionale'],
  3: ['Adattamento sul modello', 'Stratificazione / glasura', 'Finitura e lucidatura', 'Controllo occlusione'],
  4: ['Verifica margini', 'Verifica contatti e occlusione', 'Controllo estetico e colore', 'Pulizia e disinfezione'],
}
export const PHASE_NAMES = ['Progettazione CAD', 'Fresatura / Stampa 3D', 'Sinterizzazione / Cottura', 'Ceramizzazione / Rifinitura', 'Controllo qualità']
export const defaultFasi = (tecnicoId?: string): OrderPhase[] =>
  PHASE_NAMES.map((fase, k) => ({ fase, tecnicoId, minuti: 0, checklist: DEFAULT_CHECKLISTS[k].map((t) => ({ t, ok: false })) }))

/** Indice della fase corrente a partire dallo stato (null se fuori produzione). */
export function currentPhase(o: LabOrder): number | null {
  switch (o.stato) {
    case 'accettato': case 'cad': case 'design_approvazione': return 0
    case 'produzione': {
      const f = o.fasi[1]
      return f && f.checklist.length > 0 && f.checklist.every((c) => c.ok) ? 2 : 1
    }
    case 'rifinitura': case 'rientrato': return 3
    case 'qualita': return 4
    default: return null
  }
}

/** Avanza la fase corrente: spunta la checklist e applica la transizione di macchina corrispondente (se consentita al ruolo). */
export function advancePhase(o: LabOrder, k: number, role: Role): boolean {
  const st = useStore.getState()
  const cur = st.orders.find((x) => x.id === o.id) ?? o
  const fasi = cur.fasi.map((f, i) => (i === k ? { ...f, checklist: f.checklist.map((c) => ({ ...c, ok: true })) } : f))
  const next = PHASE_NEXT[k]
  if (next === null) {
    st.patchOrder(o.id, { fasi }); st.orderEvent(o.id, `Fase completata: ${cur.fasi[k]?.fase}`)
    toast(`Fase "${cur.fasi[k]?.fase}" completata`); return true
  }
  let target: OrderStatus = next
  if (cur.stato === 'accettato') target = 'cad'
  else if (cur.stato === 'rientrato') target = 'rifinitura'
  else if (cur.stato === 'cad' && cur.designRichiesto) target = 'design_approvazione'
  if (!allowedOrderTransitions(cur.stato, role).some((t) => t.to === target)) { toast(`Il tuo ruolo non può portare il lavoro in "${ORDER_STATES[target].label}" da "${ORDER_STATES[cur.stato].label}"`, 'red'); return false }
  if (target !== 'cad' || cur.stato !== 'accettato') st.patchOrder(o.id, { fasi })
  st.setOrderStatus(o.id, target)
  toast(`${o.codice} → ${ORDER_STATES[target].label}`)
  return true
}

/* ───────── Cronometro (stato locale, condiviso fra scheda lavoro e coda tecnico) ───────── */
interface TimerState {
  running: Record<string, { phase: number; since: number }>
  start: (orderId: string, phase: number) => void
  stop: (orderId: string) => void
}
export const useTimers = create<TimerState>((set, get) => ({
  running: {},
  start: (orderId, phase) => {
    set((s) => ({ running: { ...s.running, [orderId]: { phase, since: Date.now() } } }))
    toast('Timer avviato')
  },
  stop: (orderId) => {
    const r = get().running[orderId]; if (!r) return
    const sec = (Date.now() - r.since) / 1000
    const add = Math.max(1, Math.round(sec / 60)) // demo: minimo 1 minuto
    const o = useStore.getState().orders.find((x) => x.id === orderId)
    if (o) {
      useStore.getState().patchOrder(orderId, { fasi: o.fasi.map((f, i) => (i === r.phase ? { ...f, minuti: f.minuti + add } : f)) })
      useStore.getState().orderEvent(orderId, `Tempo registrato: +${add} min su "${o.fasi[r.phase]?.fase}"`)
    }
    set((s) => { const n = { ...s.running }; delete n[orderId]; return { running: n } })
    toast(`Timer fermato: +${add} min registrati`)
  },
}))

export function Elapsed({ since }: { since: number }) {
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t) }, [])
  const s = Math.floor((Date.now() - since) / 1000)
  return <span className="tabular-nums">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>
}
export const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`)
