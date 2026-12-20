import { useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { ARCH, LOWER_ORDER, UPPER_ORDER, archPoint, toothPhi, toothSize } from '@/lib/arch'

/** Informazioni sul lavoro da eseguire su un dente (mostrate al passaggio del mouse). */
export interface ToothWork { titolo: string; righe?: string[]; ruolo?: 'lavoro' | 'pilastro' }
export type ArchSel = 'sup' | 'inf' | 'entrambe'

const GAP = 9 // distanza dal piano occlusale a margine gengivale (mm)

function toothGeometry(fdi: number) {
  const { w, d, h } = toothSize(fdi)
  const n = fdi % 10
  const g = new THREE.SphereGeometry(1, 28, 20)
  const pos = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    // z>0 = verso il margine occlusale/incisale: appiattisco e aggiungo cuspidi sui posteriori
    let z = v.z
    if (n <= 3) { z = Math.min(z, 0.82) } else {
      const bump = 0.13 * Math.cos(v.x * 3.2) * Math.cos(v.y * 3.2)
      if (z > 0) z = Math.min(1, z * 0.9 + Math.max(0, bump) * z)
    }
    if (n <= 2) v.y *= 0.85
    pos.setXYZ(i, v.x * (w / 2), v.y * (d / 2), z * (h / 2) + h / 2)
  }
  g.computeVertexNormals()
  return g
}

function Tooth({ fdi, upper, work, hovered, selected, onHover, onSelect }: {
  fdi: number; upper: boolean; work?: ToothWork; hovered: boolean; selected: boolean
  onHover: (f: number | null) => void; onSelect: (f: number) => void
}) {
  const geo = useMemo(() => toothGeometry(fdi), [fdi])
  const order = upper ? UPPER_ORDER : LOWER_ORDER
  const phi = toothPhi(order.indexOf(fdi))
  const p = archPoint(phi, upper ? 1 : 0.92)
  const theta = Math.atan2(-ARCH.B * Math.sin(phi), ARCH.A * Math.cos(phi))
  const z0 = upper ? GAP : -GAP
  const color = work ? (work.ruolo === 'pilastro' ? '#f59e0b' : '#6366f1') : '#f1e9da'
  const emissive = hovered ? '#a5b4fc' : selected ? '#818cf8' : work ? (work.ruolo === 'pilastro' ? '#b45309' : '#3730a3') : '#000000'
  const emissiveIntensity = hovered ? 0.65 : selected ? 0.5 : work ? 0.3 : 0
  const { h } = toothSize(fdi)
  return (
    // il gruppo ruota attorno a Z (tangente all'arcata); per l'arcata superiore la corona è capovolta verso il basso
    <group position={[p.x, p.y, z0]} rotation={[upper ? Math.PI : 0, 0, upper ? -theta : theta]}>
      <mesh geometry={geo} onPointerOver={(e) => { e.stopPropagation(); onHover(fdi); document.body.style.cursor = 'pointer' }} onPointerOut={() => { onHover(null); document.body.style.cursor = '' }} onClick={(e) => { e.stopPropagation(); onSelect(fdi) }}>
        <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={emissiveIntensity} roughness={0.4} metalness={0.05} />
      </mesh>
      {work && (
        <Html position={[0, 0, h + 2]} center distanceFactor={80} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold text-white shadow ${work.ruolo === 'pilastro' ? 'bg-amber-600' : 'bg-indigo-600'}`}>{fdi}</span>
        </Html>
      )}
    </group>
  )
}

function Gum({ upper }: { upper: boolean }) {
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 40; i++) {
      const phi = -ARCH.PHI * 1.06 + (i / 40) * 2 * ARCH.PHI * 1.06
      const p = archPoint(phi, upper ? 1 : 0.92)
      pts.push(new THREE.Vector3(p.x, p.y, 0))
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 4.6, 14, false)
    g.scale(1, 1, 0.9)
    return g
  }, [upper])
  return <mesh geometry={geo} position={[0, 0, upper ? GAP + 1.5 : -GAP - 1.5]}><meshStandardMaterial color="#e08a94" roughness={0.7} /></mesh>
}

/** Arcate dentali 3D costruite dente per dente: ruotabili, con tooltip al passaggio del mouse. */
export function ArchModel({ works, show }: { works: Record<number, ToothWork>; show: ArchSel }) {
  const [hover, setHover] = useState<number | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const arches: { upper: boolean; order: number[] }[] = []
  if (show !== 'inf') arches.push({ upper: true, order: UPPER_ORDER })
  if (show !== 'sup') arches.push({ upper: false, order: LOWER_ORDER })
  const hw = hover != null ? works[hover] : undefined
  const infoFdi = hover ?? sel
  const info = infoFdi != null ? works[infoFdi] : undefined
  const infoPos = useMemo(() => {
    if (infoFdi == null) return null
    const upper = UPPER_ORDER.includes(infoFdi)
    const phi = toothPhi((upper ? UPPER_ORDER : LOWER_ORDER).indexOf(infoFdi))
    const p = archPoint(phi, upper ? 1 : 0.92)
    return [p.x, p.y, upper ? GAP - 12 : -GAP + 12] as [number, number, number]
  }, [infoFdi])
  return (
    <group>
      {arches.map(({ upper, order }) => (
        <group key={upper ? 'u' : 'l'}>
          <Gum upper={upper} />
          {order.map((f) => <Tooth key={f} fdi={f} upper={upper} work={works[f]} hovered={hover === f} selected={sel === f} onHover={setHover} onSelect={(x) => setSel((s) => (s === x ? null : x))} />)}
        </group>
      ))}
      {infoFdi != null && infoPos && (
        <Html position={infoPos} center zIndexRange={[50, 0]} style={{ pointerEvents: 'none' }}>
          <div className="w-52 rounded-lg border border-slate-300 bg-white/95 p-2 text-left text-xs text-slate-800 shadow-lg">
            <div className="flex items-center gap-1.5 font-semibold"><span className={`rounded px-1.5 py-0.5 text-[11px] font-bold text-white ${info ? (info.ruolo === 'pilastro' ? 'bg-amber-600' : 'bg-indigo-600') : 'bg-slate-500'}`}>{infoFdi}</span>Dente {infoFdi}</div>
            {info ? <><div className="mt-1 font-medium">{info.titolo}</div>{info.righe?.map((r, i) => <div key={i} className="text-slate-600">{r}</div>)}</> : <div className="mt-1 text-slate-500">{hw ? '' : 'Nessun lavoro previsto'}</div>}
          </div>
        </Html>
      )}
    </group>
  )
}
