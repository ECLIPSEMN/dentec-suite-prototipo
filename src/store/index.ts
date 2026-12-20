import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addMinutes, parseISO } from 'date-fns'
import { buildSeed, type DB } from '@/mocks/seed'
import { STAFF } from '@/mocks/base'
import type { Role } from '@/domain/roles'
import { ROLE_HOME } from '@/domain/roles'
import { APPT_STATES, ORDER_STATES, ORDER_TRANSITIONS, type ApptStatus, type OrderStatus } from '@/domain/machines'
import type * as T from '@/domain/types'
import { todayKey } from '@/lib/dates'
import { uid } from '@/lib/utils'
import { isLabAppt } from '@/domain/sync'

export interface Settings { cad: 'exocad' | '3Shape'; compact: boolean; approvaDesignDefault: boolean }
interface Core {
  role: Role; userId: string; theme: 'light' | 'dark'; collapsed: boolean; settings: Settings
  demo: { path: string; step: number } | null
}
interface Actions {
  setRole: (r: Role, userId?: string) => void
  setTheme: (t: 'light' | 'dark') => void; toggleSidebar: () => void; setSettings: (p: Partial<Settings>) => void
  reset: () => void
  setDemo: (d: Core['demo']) => void
  log: (azione: string, entita: string, link?: string) => void
  notify: (n: Omit<T.Notification, 'id' | 'data' | 'letta'>) => void
  markAllRead: () => void
  /* clinica */
  setApptStatus: (id: string, to: ApptStatus, motivo?: string) => void
  addAppt: (a: Omit<T.Appointment, 'id' | 'reminder' | 'stato'> & { stato?: ApptStatus }) => string
  moveAppt: (id: string, patch: Partial<Pick<T.Appointment, 'inizio' | 'durata' | 'poltrona' | 'medicoId'>>) => void
  patchAppt: (id: string, p: Partial<T.Appointment>) => void
  completeCementation: (apptId: string) => void
  addPatient: (p: T.Patient) => void
  patchPatient: (id: string, p: Partial<T.Patient>) => void
  markTooth: (pid: string, m: T.ToothMark) => void
  removeTooth: (pid: string, fdi: number, level: T.ToothLevel) => void
  addNote: (n: Omit<T.SessionNote, 'id'>) => void
  signNote: (id: string) => void
  addToNote: (id: string, testo: string) => void
  upsertQuote: (q: T.Quote) => void
  setQuoteStatus: (id: string, to: T.Quote['stato'], motivo?: string) => void
  addPayment: (p: Omit<T.Payment, 'id'>) => void
  payInstallment: (id: string) => void
  patchRecall: (id: string, p: Partial<T.Recall>) => void
  /* laboratorio */
  addOrder: (o: Omit<T.LabOrder, 'id' | 'codice' | 'eventi'> & { eventi?: T.OrderEvent[] }) => string
  patchOrder: (id: string, p: Partial<T.LabOrder>) => void
  setOrderStatus: (id: string, to: OrderStatus, opts?: { motivo?: string; nota?: string }) => void
  orderEvent: (id: string, testo: string, tipo?: T.OrderEvent['tipo']) => void
  trialOutcome: (id: string, o: Omit<T.TrialOutcome, 'data'>) => void
  useMaterial: (m: { articoloId: string; lotto: string; qta: number; ordineId?: string; pazienteId?: string; dente?: number; causale: string }) => void
  sendMessage: (m: Omit<T.Message, 'id' | 'data' | 'letto'>) => void
  patchDoc: (id: string, p: Partial<T.Doc>) => void
  addDoc: (d: Omit<T.Doc, 'id'>) => string
  patchStock: (id: string, p: Partial<T.StockItem>) => void
  addStockMove: (m: Omit<T.StockMove, 'id' | 'data'>) => void
  patchMachine: (id: string, p: Partial<T.Machine>) => void
  patchClient: (id: string, p: Partial<T.LabClient>) => void
  addNC: (n: Omit<T.Nonconformity, 'id' | 'data'>) => void
  addSter: (c: Omit<T.SterCycle, 'id'>) => void
  patchWaitlist: (id: string, remove: boolean) => void
}
export type Store = DB & Core & Actions
const NOW = () => new Date().toISOString()

const actor = (s: Core) => STAFF.find((x) => x.id === s.userId)?.nome ?? 'Studio esterno'
export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const patch = <K extends keyof DB>(k: K, f: (arr: DB[K]) => DB[K]) => set((s) => ({ [k]: f(s[k]) }) as Partial<Store>)
      const mapById = <X extends { id: string }, P extends Partial<X>>(arr: X[], id: string, p: P) => arr.map((x) => (x.id === id ? { ...x, ...p } : x))
      return {
        ...buildSeed(),
        role: 'titolare', userId: 'd1', theme: 'light', collapsed: false, settings: { cad: 'exocad', compact: false, approvaDesignDefault: true }, demo: null,
        setRole: (role, userId) => set({ role, userId: userId ?? STAFF.find((x) => x.ruolo === role)?.id ?? (role === 'esterno' ? 'ext_c1' : 'd1') }),
        setTheme: (theme) => set({ theme }),
        toggleSidebar: () => set((s) => ({ collapsed: !s.collapsed })),
        setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        reset: () => set({ ...buildSeed() }),
        setDemo: (demo) => set({ demo }),
        log: (azione, entita, link) => patch('activity', (a) => [{ id: uid('lg'), data: NOW(), utente: actor(get()), ruolo: get().role, azione, entita, link }, ...a]),
        notify: (n) => patch('notifications', (a) => [{ ...n, id: uid('nf'), data: NOW(), letta: false }, ...a]),
        markAllRead: () => patch('notifications', (a) => a.map((n) => ({ ...n, letta: true }))),

        setApptStatus: (id, to, motivo) => {
          const a = get().appointments.find((x) => x.id === id); if (!a) return
          patch('appointments', (l) => mapById(l, id, { stato: to, motivo, attesaDal: to === 'sala_attesa' ? NOW() : a.attesaDal }))
          get().log(`Appuntamento → ${APPT_STATES[to].label}`, get().patients.find((p) => p.id === a.pazienteId)?.cognome ?? '', `/clinica/agenda`)
          if (['annullato', 'da_riprogrammare', 'non_presentato'].includes(to) && a.labOrderId) {
            get().orderEvent(a.labOrderId, `Appuntamento collegato: ${APPT_STATES[to].label}`, 'sync')
            get().notify({ titolo: 'Appuntamento collegato modificato', testo: `Il lavoro ha un appuntamento ${APPT_STATES[to].label.toLowerCase()}.`, link: `/laboratorio/lavori/${a.labOrderId}`, destinatari: ['resp_lab'], tono: 'amber' })
          }
          if (to === 'completato' && a.tipo === 'cementazione') get().completeCementation(id)
        },
        addAppt: (a) => {
          const id = uid('ap')
          patch('appointments', (l) => [...l, { ...a, id, stato: a.stato ?? 'prenotato', reminder: { canale: 'SMS', stato: 'inviato' } }])
          get().log('Nuovo appuntamento', get().patients.find((p) => p.id === a.pazienteId)?.cognome ?? '', '/clinica/agenda')
          if (a.labOrderId) { patch('orders', (l) => mapById(l, a.labOrderId!, { apptId: id })); get().orderEvent(a.labOrderId, 'Appuntamento collegato in clinica creato', 'sync') }
          return id
        },
        moveAppt: (id, p) => {
          const a = get().appointments.find((x) => x.id === id); if (!a) return
          patch('appointments', (l) => mapById(l, id, p))
          get().log('Appuntamento spostato', get().patients.find((x) => x.id === a.pazienteId)?.cognome ?? '', '/clinica/agenda')
          // Regola 2: aggiorna scadenza lavoro e notifica il laboratorio
          if (a.labOrderId && p.inizio && isLabAppt(a)) {
            patch('orders', (l) => mapById(l, a.labOrderId!, { promessa: p.inizio! }))
            get().orderEvent(a.labOrderId, `Appuntamento spostato: nuova data ${new Date(p.inizio).toLocaleDateString('it-IT')} — scadenza aggiornata`, 'sync')
            get().notify({ titolo: 'Scadenza lavoro aggiornata', testo: `Appuntamento spostato, nuova scadenza ${new Date(p.inizio).toLocaleDateString('it-IT')}.`, link: `/laboratorio/lavori/${a.labOrderId}`, destinatari: ['resp_lab', 'tecnico'], tono: 'blue' })
          }
        },
        patchAppt: (id, p) => patch('appointments', (l) => mapById(l, id, p)),
        // Regola 5
        completeCementation: (apptId) => {
          const a = get().appointments.find((x) => x.id === apptId); if (!a?.labOrderId) return
          const o = get().orders.find((x) => x.id === a.labOrderId); if (!o) return
          if (o.stato === 'consegnato') get().setOrderStatus(o.id, 'completato', { nota: 'Cementazione registrata in clinica' })
          const q = get().quotes.find((x) => x.pazienteId === a.pazienteId && ['in_corso', 'accettato', 'parziale'].includes(x.stato))
          if (q) {
            const alt = q.alternative.find((x) => x.id === q.scelta) ?? q.alternative[0]
            const v = alt.voci.find((x) => x.codice.startsWith('PRO') && !x.eseguita)
            if (v) {
              get().upsertQuote({ ...q, stato: 'in_corso', alternative: q.alternative.map((x) => (x.id === alt.id ? { ...x, voci: x.voci.map((y) => (y.id === v.id ? { ...y, eseguita: true, labOrderId: o.id } : y)) } : x)) })
              get().addDoc({ tipo: 'FATTURA', numero: 'bozza', data: NOW(), pazienteId: a.pazienteId, ordini: [o.id], importo: v.prezzo, stato: 'bozza' })
              get().notify({ titolo: 'Voce fatturabile', testo: `${v.voce} eseguita: fattura in bozza pronta.`, link: `/clinica/pazienti/${a.pazienteId}/pagamenti`, destinatari: ['segreteria', 'amministrazione'], tono: 'green' })
            }
          }
        },
        addPatient: (p) => { patch('patients', (l) => [p, ...l]); get().log('Nuovo paziente', `${p.cognome} ${p.nome}`, `/clinica/pazienti/${p.id}`) },
        patchPatient: (id, p) => patch('patients', (l) => mapById(l, id, p)),
        markTooth: (pid, m) => patch('patients', (l) => l.map((p) => p.id !== pid ? p : { ...p, denti: [...p.denti.filter((x) => !(x.fdi === m.fdi && x.level === m.level)), m] })),
        removeTooth: (pid, fdi, level) => patch('patients', (l) => l.map((p) => p.id !== pid ? p : { ...p, denti: p.denti.filter((x) => !(x.fdi === fdi && x.level === level)) })),
        addNote: (n) => { patch('notes', (l) => [{ ...n, id: uid('nt') }, ...l]); get().log('Nota clinica', get().patients.find((p) => p.id === n.pazienteId)?.cognome ?? '') },
        signNote: (id) => { patch('notes', (l) => mapById(l, id, { firmata: true })); get().log('Nota clinica firmata', id) },
        addToNote: (id, testo) => patch('notes', (l) => l.map((n) => n.id === id ? { ...n, aggiunte: [...n.aggiunte, { data: NOW(), testo }] } : n)),
        upsertQuote: (q) => patch('quotes', (l) => (l.some((x) => x.id === q.id) ? mapById(l, q.id, q) : [q, ...l])),
        setQuoteStatus: (id, to, motivo) => {
          patch('quotes', (l) => mapById(l, id, { stato: to, motivoRifiuto: to === 'rifiutato' ? motivo : undefined, firmato: ['accettato', 'parziale'].includes(to) ? NOW() : undefined }))
          get().log(`Preventivo → ${to}`, id, '/clinica/preventivi')
        },
        addPayment: (p) => { patch('payments', (l) => [{ ...p, id: uid('pay') }, ...l]); get().log('Incasso registrato', String(p.importo), `/clinica/cassa`) },
        payInstallment: (id) => patch('installments', (l) => mapById(l, id, { pagata: true })),
        patchRecall: (id, p) => patch('recalls', (l) => mapById(l, id, p)),

        addOrder: (o) => {
          const n = get().orders.length + 2601
          const id = uid('o'); const codice = `L-${n}`
          const ev: T.OrderEvent = { id: uid('ev'), data: NOW(), autore: actor(get()), tipo: 'stato', testo: o.stato === 'bozza' ? 'Bozza creata' : 'Ordine inviato al laboratorio' }
          patch('orders', (l) => [{ ...o, id, codice, eventi: [ev, ...(o.eventi ?? [])] } as T.LabOrder, ...l])
          get().log('Prescrizione lab inviata', codice, `/laboratorio/lavori/${id}`)
          if (o.stato !== 'bozza') get().notify({ titolo: 'Nuovo ordine in arrivo', testo: `${codice} da ${o.medicoNome}`, link: `/laboratorio/posta`, destinatari: ['resp_lab', 'titolare'], tono: 'blue' })
          if (o.apptId) patch('appointments', (l) => mapById(l, o.apptId!, { labOrderId: id }))
          return id
        },
        patchOrder: (id, p) => patch('orders', (l) => mapById(l, id, p)),
        orderEvent: (id, testo, tipo = 'nota') => patch('orders', (l) => l.map((o) => o.id === id ? { ...o, eventi: [{ id: uid('ev'), data: NOW(), autore: actor(get()), testo, tipo }, ...o.eventi] } : o)),
        // Regola 3
        setOrderStatus: (id, to, opts) => {
          const o = get().orders.find((x) => x.id === id); if (!o) return
          if (!ORDER_TRANSITIONS[o.stato].some((t) => t.to === to)) return
          patch('orders', (l) => mapById(l, id, { stato: to, statoPrec: o.stato, motivo: opts?.motivo ?? o.motivo, ...(to === 'accettato' && !o.tecnicoId ? { tecnicoId: 'l1' } : {}) }))
          get().orderEvent(id, `Stato: ${ORDER_STATES[to].label}${opts?.motivo ? ` — ${opts.motivo}` : ''}${opts?.nota ? ` (${opts.nota})` : ''}`, 'stato')
          get().log(`Lavoro → ${ORDER_STATES[to].label}`, o.codice, `/laboratorio/lavori/${id}`)
          const dest: Role[] = o.clienteId === 'dentec' ? ['odontoiatra', 'segreteria'] : ['esterno']
          if (['pronto', 'in_consegna', 'design_approvazione', 'sospeso', 'consegnato', 'accettato', 'rientrato', 'in_prova'].includes(to)) get().notify({ titolo: `Lavoro ${o.codice}: ${ORDER_STATES[to].label}`, testo: `${o.medicoNome} — ${o.pazienteCodice}`, link: o.clienteId === 'dentec' ? `/laboratorio/lavori/${id}` : `/portale/ordini/${id}`, destinatari: dest, tono: to === 'sospeso' ? 'amber' : 'blue' })
          if (to === 'rientrato' || to === 'in_prova') get().notify({ titolo: 'Lavoro da/verso la prova', testo: o.codice, link: `/laboratorio/lavori/${id}`, destinatari: ['resp_lab', 'tecnico'], tono: 'amber' })
        },
        trialOutcome: (id, e) => {
          const o = get().orders.find((x) => x.id === id); if (!o) return
          patch('orders', (l) => mapById(l, id, { esiti: [...o.esiti, { ...e, data: NOW() }] }))
          get().setOrderStatus(id, e.esito === 'ok' ? 'consegnato' : 'rientrato', { nota: e.note })
        },
        // Regole 6 e 7
        useMaterial: (m) => {
          patch('stock', (l) => l.map((s) => s.id !== m.articoloId ? s : { ...s, lotti: s.lotti.map((x) => x.lotto === m.lotto ? { ...x, qta: Math.max(0, x.qta - m.qta) } : x) }))
          patch('stockMoves', (l) => [{ id: uid('sm'), data: NOW(), articoloId: m.articoloId, lotto: m.lotto, qta: -m.qta, causale: m.causale, ordineId: m.ordineId, pazienteId: m.pazienteId, dente: m.dente }, ...l])
          const s = get().stock.find((x) => x.id === m.articoloId)
          if (s) { const tot = s.lotti.reduce((a, b) => a + b.qta, 0); if (tot < s.scortaMin) get().notify({ titolo: 'Scorta minima raggiunta', testo: `${s.nome}: ${tot} ${s.unita} (min ${s.scortaMin})`, link: s.area === 'clinica' ? '/clinica/magazzino' : '/laboratorio/magazzino', destinatari: s.area === 'clinica' ? ['aso', 'titolare'] : ['resp_lab', 'titolare'], tono: 'amber' }) }
        },
        sendMessage: (m) => patch('messages', (l) => [...l, { ...m, id: uid('m'), data: NOW(), letto: false }]),
        patchDoc: (id, p) => patch('docs', (l) => mapById(l, id, p)),
        addDoc: (d) => { const id = uid('d'); patch('docs', (l) => [{ ...d, id }, ...l]); return id },
        patchStock: (id, p) => patch('stock', (l) => mapById(l, id, p)),
        addStockMove: (m) => patch('stockMoves', (l) => [{ ...m, id: uid('sm'), data: NOW() }, ...l]),
        patchMachine: (id, p) => patch('machines', (l) => mapById(l, id, p)),
        patchClient: () => undefined,
        addNC: (n) => patch('ncs', (l) => [{ ...n, id: uid('nc'), data: NOW() }, ...l]),
        addSter: (c) => patch('ster', (l) => [{ ...c, id: uid('st') }, ...l]),
        patchWaitlist: (id, remove) => patch('waitlist', (l) => (remove ? l.filter((x) => x.id !== id) : l)),
      }
    },
    {
      name: 'dentec-suite-v1',
      version: 1,
      merge: (persisted, current) => {
        const p = persisted as Partial<Store> | undefined
        if (!p || p.seedDay !== todayKey()) return { ...current, role: p?.role ?? current.role, userId: p?.userId ?? current.userId, theme: p?.theme ?? current.theme }
        return { ...current, ...p }
      },
    },
  ),
)
export const homeFor = (r: Role) => ROLE_HOME[r]
void addMinutes; void parseISO
