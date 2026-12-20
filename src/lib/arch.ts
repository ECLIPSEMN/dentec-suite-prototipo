// Geometria condivisa dell'arcata (mm). Usata dal generatore STL e dal viewer per posizionare gli elementi evidenziati.
export const ARCH = { A: 27, B: 23, PHI: (82 * Math.PI) / 180 }
/** Ordine dei denti da distale destra a distale sinistra (16 posizioni) */
export const UPPER_ORDER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
export const LOWER_ORDER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
export const archPoint = (phi: number, scale = 1) => ({ x: ARCH.A * scale * Math.sin(phi), y: ARCH.B * scale * Math.cos(phi) })
export const toothPhi = (idx: number) => -ARCH.PHI + ((idx + 0.5) / 16) * 2 * ARCH.PHI
export function toothPosition(fdi: number) {
  const q = Math.floor(fdi / 10)
  const upper = q === 1 || q === 2
  const order = upper ? UPPER_ORDER : LOWER_ORDER
  const idx = order.indexOf(fdi)
  if (idx < 0) return null
  const phi = toothPhi(idx)
  const p = archPoint(phi, upper ? 1 : 0.92)
  return { x: p.x, y: p.y, z: 7, upper, phi }
}
/** Dimensioni del dente per posizione (larghezza lungo l'arco, profondità, altezza) */
export function toothSize(fdi: number) {
  const n = fdi % 10
  if (n === 1) return { w: 4.2, d: 3.4, h: 8 }
  if (n === 2) return { w: 3.6, d: 3.3, h: 7.6 }
  if (n === 3) return { w: 3.9, d: 4.2, h: 8.6 }
  if (n === 4 || n === 5) return { w: 3.6, d: 5.6, h: 6.8 }
  if (n === 6) return { w: 5.2, d: 6.2, h: 6.2 }
  if (n === 7) return { w: 4.8, d: 5.8, h: 5.8 }
  return { w: 4.2, d: 5.2, h: 5.2 }
}
