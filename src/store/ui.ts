import { create } from 'zustand'
import { uid } from '@/lib/utils'

export interface Toast { id: string; text: string; tone?: 'green' | 'red' | 'amber' | 'blue'; }
export type DrawerTarget = { kind: 'paziente' | 'ordine' | 'appuntamento' | 'studio' | 'fattura'; id: string } | null
interface UI {
  toasts: Toast[]; toast: (text: string, tone?: Toast['tone']) => void; dismiss: (id: string) => void
  drawer: DrawerTarget; openDrawer: (d: DrawerTarget) => void
  palette: boolean; setPalette: (v: boolean) => void
  help: boolean; setHelp: (v: boolean) => void
  chat: boolean; setChat: (v: boolean) => void
  notif: boolean; setNotif: (v: boolean) => void
}
export const useUI = create<UI>((set) => ({
  toasts: [],
  toast: (text, tone = 'green') => { const id = uid('t'); set((s) => ({ toasts: [...s.toasts, { id, text, tone }] })); setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200) },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  drawer: null, openDrawer: (drawer) => set({ drawer }),
  palette: false, setPalette: (palette) => set({ palette }),
  help: false, setHelp: (help) => set({ help }),
  chat: false, setChat: (chat) => set({ chat }),
  notif: false, setNotif: (notif) => set({ notif }),
}))
export const toast = (t: string, tone?: Toast['tone']) => useUI.getState().toast(t, tone)
