import clsx, { type ClassValue } from 'clsx'
export const cn = (...a: ClassValue[]) => clsx(a)
export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}`
export const initials = (n: string) => n.split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
export const sortBy = <T,>(a: T[], f: (x: T) => string | number) => [...a].sort((x, y) => (f(x) < f(y) ? -1 : f(x) > f(y) ? 1 : 0))
