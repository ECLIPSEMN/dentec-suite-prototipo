import { useEffect, useState } from 'react'
/** Stato locale persistito su localStorage (per elenchi di prototipo non presenti nello store). */
export function useLocal<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => { try { const r = localStorage.getItem(`dentec-${key}`); return r ? (JSON.parse(r) as T) : init } catch { return init } })
  useEffect(() => { localStorage.setItem(`dentec-${key}`, JSON.stringify(v)) }, [key, v])
  return [v, setV] as const
}
