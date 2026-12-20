import { useStore } from '@/store'
import { STAFF, CLIENTS, DOCTORS } from '@/mocks/base'
import { can, type Perm } from '@/domain/roles'
import type { Patient } from '@/domain/types'

export const pName = (p?: Pick<Patient, 'nome' | 'cognome'>) => (p ? `${p.cognome} ${p.nome}` : '—')
export const staffName = (id?: string) => STAFF.find((s) => s.id === id)?.nome ?? '—'
export const staffColor = (id?: string) => STAFF.find((s) => s.id === id)?.colore ?? '#64748b'
export const clientName = (id?: string) => CLIENTS.find((c) => c.id === id)?.nome ?? '—'
export const doctorOptions = DOCTORS.map((d) => ({ value: d.id, label: d.nome }))
export const usePatient = (id?: string) => useStore((s) => s.patients.find((p) => p.id === id))
export const useOrder = (id?: string) => useStore((s) => s.orders.find((o) => o.id === id))
export const useCan = (p: Perm) => can(useStore((s) => s.role), p)
export const useRole = () => useStore((s) => s.role)
/** Il portale esterno: studio dell'utente corrente (utente demo `ext_<clienteId>`) */
export const useStudioId = () => useStore((s) => (s.userId.startsWith('ext_') ? s.userId.slice(4) : 'c1'))
