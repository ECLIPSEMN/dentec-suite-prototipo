// UNICA fonte della palette degli stati. Ogni badge/pill/stepper/kanban usa queste classi.
export type Tone = 'neutral' | 'blue' | 'amber' | 'red' | 'green' | 'violet'

export const TONE: Record<Tone, { pill: string; dot: string; text: string; bar: string; label: string }> = {
  neutral: { pill: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700', dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300', bar: 'bg-slate-400', label: 'Bozza / da fare' },
  blue: { pill: 'bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:ring-blue-800', dot: 'bg-blue-500', text: 'text-blue-700 dark:text-blue-300', bar: 'bg-blue-500', label: 'In corso' },
  amber: { pill: 'bg-amber-50 text-amber-900 ring-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-800', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', bar: 'bg-amber-500', label: 'In attesa / attenzione' },
  red: { pill: 'bg-red-50 text-red-800 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-800', dot: 'bg-red-500', text: 'text-red-700 dark:text-red-300', bar: 'bg-red-500', label: 'Bloccato / in ritardo' },
  green: { pill: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-800', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300', bar: 'bg-emerald-500', label: 'Completato' },
  violet: { pill: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950 dark:text-violet-200 dark:ring-violet-800', dot: 'bg-violet-500', text: 'text-violet-700 dark:text-violet-300', bar: 'bg-violet-500', label: 'In prova in clinica' },
}
