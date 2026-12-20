// Genera STL binari procedurali di esempio in public/samples/. Esecuzione: npm run samples
import { mkdirSync, writeFileSync } from 'node:fs'
import { ARCH, LOWER_ORDER, UPPER_ORDER, archPoint, toothPhi, toothSize } from '../src/lib/arch'

type V = [number, number, number]
type Tri = [V, V, V]
const tris: Tri[] = []
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const quad = (a: V, b: V, c: V, d: V) => { tris.push([a, b, c], [a, c, d]) }

function ellipsoid(c: V, r: V, rotZ: number, seg = 14, flatBottom = true) {
  const cs = Math.cos(rotZ), sn = Math.sin(rotZ)
  const P = (i: number, j: number): V => {
    const th = (i / seg) * Math.PI, ph = (j / (seg * 2)) * Math.PI * 2
    let x = r[0] * Math.sin(th) * Math.cos(ph), y = r[1] * Math.sin(th) * Math.sin(ph), z = r[2] * Math.cos(th)
    if (flatBottom && z < -r[2] * 0.2) z = -r[2] * 0.2
    return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs, c[2] + z]
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg * 2; j++) quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1))
}
function cylinder(c: V, r: number, h: number, seg = 18) {
  const P = (a: number, z: number): V => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2] + z]
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2
    quad(P(a0, 0), P(a1, 0), P(a1, h), P(a0, h))
    tris.push([[c[0], c[1], c[2] + h], P(a0, h), P(a1, h)])
  }
}
/** Base gengivale: prisma lungo l'arco */
function gum(scale: number, width: number, height: number, ridge = false) {
  const N = 60
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const phi = -ARCH.PHI * 1.12 + (i / N) * 2 * ARCH.PHI * 1.12
    const p = archPoint(phi, scale)
    const nx = Math.sin(phi) / ARCH.A, ny = Math.cos(phi) / ARCH.B // normale approssimata
    const l = Math.hypot(nx, ny)
    const n: [number, number] = [nx / l, ny / l]
    const w = ridge ? width * (0.7 + 0.3 * Math.cos(phi)) : width
    return { in: [p.x - n[0] * w, p.y - n[1] * w] as [number, number], out: [p.x + n[0] * w, p.y + n[1] * w] as [number, number] }
  })
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1]
    const T = (p: [number, number], z: number): V => [p[0], p[1], z]
    const topZ = ridge ? 1.5 : 0
    quad(T(a.in, topZ), T(b.in, topZ), T(b.out, topZ), T(a.out, topZ))
    quad(T(a.in, -height), T(a.out, -height), T(b.out, -height), T(b.in, -height))
    quad(T(a.out, -height), T(a.out, topZ), T(b.out, topZ), T(b.out, -height))
    quad(T(a.in, topZ), T(a.in, -height), T(b.in, -height), T(b.in, topZ))
  }
}
function teeth(order: number[], scale: number, skip: (f: number) => boolean, zFlip = false) {
  order.forEach((f, idx) => {
    if (skip(f)) return
    const phi = toothPhi(idx), p = archPoint(phi, scale)
    const s = toothSize(f)
    const tangent = Math.atan2(-ARCH.B * Math.sin(phi), ARCH.A * Math.cos(phi)) // dy/dphi, dx/dphi
    ellipsoid([p.x, p.y, zFlip ? -s.h * 0.2 : s.h * 0.45], [s.w / 2, s.d / 2, s.h / 2], tangent)
  })
}
function save(name: string) {
  const buf = Buffer.alloc(84 + tris.length * 50)
  buf.write('Dentec Suite - sample STL (procedural)', 0, 'ascii')
  buf.writeUInt32LE(tris.length, 80)
  tris.forEach((t, i) => {
    const n = cross(sub(t[1], t[0]), sub(t[2], t[0])); const l = Math.hypot(...n) || 1
    const o = 84 + i * 50
    ;[n[0] / l, n[1] / l, n[2] / l, ...t[0], ...t[1], ...t[2]].forEach((v, k) => buf.writeFloatLE(v, o + k * 4))
  })
  mkdirSync('public/samples', { recursive: true })
  writeFileSync(`public/samples/${name}.txt`, buf)
  console.log(name, tris.length, 'triangoli')
  tris.length = 0
}

// 1. arcata superiore completa
gum(1, 6.5, 5); teeth(UPPER_ORDER, 1, () => false); save('arcata-sup')
// 2. arcata inferiore completa
gum(0.92, 6, 5); teeth(LOWER_ORDER, 0.92, () => false); save('arcata-inf')
// 3. arcata edentula superiore (solo cresta)
gum(1, 7, 6, true); save('edentula-sup')
// 4. arcata inferiore con scanbody su 36 e 46 e denti residui
gum(0.92, 6, 5)
teeth(LOWER_ORDER, 0.92, (f) => [36, 46, 37, 47].includes(f))
for (const f of [36, 46]) { const idx = LOWER_ORDER.indexOf(f); const p = archPoint(toothPhi(idx), 0.92); cylinder([p.x, p.y, 0], 2.3, 9); ellipsoid([p.x, p.y, 9], [2.6, 2.6, 1.2], 0, 10, false) }
save('scanbody-inf')
// 5. registrazione del morso (placca)
gum(0.96, 5, 2.2); teeth(UPPER_ORDER, 0.96, () => false, true); save('morso')
