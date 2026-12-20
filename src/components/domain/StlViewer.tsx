import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, Line, OrbitControls } from '@react-three/drei'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import * as THREE from 'three'
import { Camera, Eye, Focus, Ruler, RotateCcw, Upload } from 'lucide-react'
import { Button, Checkbox, Spinner } from '@/components/ui/base'
import { toothPosition } from '@/lib/arch'
import { ArchModel, type ArchSel, type ToothWork } from './ArcataInterattiva'
import { cn } from '@/lib/utils'
import { toast } from '@/store/ui'

export interface StlSource { id: string; name: string; url?: string; data?: ArrayBuffer; color?: string; visible?: boolean }
const BASE = import.meta.env.BASE_URL
export const sampleUrl = (s: string) => `${BASE}samples/${s}.txt`.replace('//', '/')
const COLORS = ['#e8dcc8', '#c9d6e8', '#f0c9a8', '#cbd5e1']
const loader = new STLLoader()

function useGeometry(src: StlSource) {
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null)
  useEffect(() => {
    let alive = true
    const done = (g: THREE.BufferGeometry) => { g.computeVertexNormals(); if (alive) setGeo(g) }
    if (src.data) done(loader.parse(src.data))
    else if (src.url) loader.load(src.url, done, undefined, () => toast('Impossibile caricare il file STL', 'red'))
    return () => { alive = false }
  }, [src.data, src.url])
  return geo
}

function Mesh({ src, opacity, color, onPoint, measuring }: { src: StlSource; opacity: number; color: string; onPoint: (p: THREE.Vector3) => void; measuring: boolean }) {
  const geo = useGeometry(src)
  if (!geo) return null
  return (
    <mesh geometry={geo} onClick={(e: ThreeEvent<MouseEvent>) => { if (measuring) { e.stopPropagation(); onPoint(e.point.clone()) } }}>
      <meshStandardMaterial color={color} roughness={0.55} metalness={0.05} transparent={opacity < 1} opacity={opacity} side={THREE.DoubleSide} depthWrite={opacity >= 1} />
    </mesh>
  )
}

type ViewKey = 'occlusale' | 'frontale' | 'laterale' | 'reset'
function CameraSetter({ view, nonce, dist }: { view: ViewKey; nonce: number; dist: number }) {
  const { camera, controls } = useThree()
  useEffect(() => {
    const pos: Record<ViewKey, [number, number, number]> = { occlusale: [0, dist, 0.01], frontale: [0, dist * 0.15, -dist], laterale: [dist, dist * 0.15, 0], reset: [dist * 0.55, dist * 0.7, -dist * 0.8] }
    camera.position.set(...pos[view]); camera.lookAt(0, 0, 0)
    ;(controls as unknown as { target: THREE.Vector3; update: () => void } | null)?.target.set(0, 0, 0)
    ;(controls as unknown as { update: () => void } | null)?.update()
  }, [view, nonce, dist, camera, controls])
  return null
}
function Shot({ trigger }: { trigger: number }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    if (!trigger) return
    gl.render(scene, camera)
    const a = document.createElement('a'); a.href = gl.domElement.toDataURL('image/png'); a.download = `screenshot-3d-${Date.now()}.png`; a.click()
    toast('Screenshot salvato')
  }, [trigger, gl, scene, camera])
  return null
}

/** Viewer STL: rotazione, zoom, pan, viste rapide, sovrapposizione arcate, misura, screenshot, drag&drop di un .stl locale. */
export function StlViewer({ sources, highlight = [], works, height = 420, mini }: { sources: StlSource[]; highlight?: number[]; works?: Record<number, ToothWork>; height?: number; mini?: boolean }) {
  const [local, setLocal] = useState<StlSource[]>([])
  const all = useMemo(() => [...sources, ...local], [sources, local])
  const [vis, setVis] = useState<Record<string, boolean>>({})
  const [opac, setOpac] = useState<Record<string, number>>({})
  const [view, setView] = useState<{ v: ViewKey; n: number }>({ v: 'reset', n: 0 })
  const [measuring, setMeasuring] = useState(false); const [pts, setPts] = useState<THREE.Vector3[]>([])
  const [shot, setShot] = useState(0); const [over, setOver] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const teethWorks = useMemo<Record<number, ToothWork>>(() => works ?? Object.fromEntries(highlight.map((f) => [f, { titolo: 'Elemento evidenziato' }])), [works, highlight])
  const hasTeeth = highlight.length > 0 || Object.keys(teethWorks).length > 0
  const [mode, setMode] = useState<'denti' | 'stl'>(hasTeeth ? 'denti' : 'stl')
  const fdis = Object.keys(teethWorks).map(Number)
  const [archSel, setArchSel] = useState<ArchSel>(() => { const up = fdis.some((f) => f < 30), lo = fdis.some((f) => f > 30); return up && lo ? 'entrambe' : lo ? 'inf' : up ? 'sup' : 'entrambe' })
  const teethMode = hasTeeth && (mode === 'denti' || all.length === 0)
  const isOn = (s: StlSource) => vis[s.id] ?? s.visible ?? true
  const dist = teethMode ? 62 : 95
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setOver(false)
    Array.from(e.dataTransfer.files).filter((f) => /\.stl$/i.test(f.name)).forEach((f) => {
      const r = new FileReader(); r.onload = () => { setLocal((l) => [...l, { id: `local-${f.name}-${Date.now()}`, name: f.name, data: r.result as ArrayBuffer, color: COLORS[l.length % 4] }]); toast(`${f.name} caricato in locale (non viene inviato)`) }; r.readAsArrayBuffer(f)
    })
  }
  const setV = (v: ViewKey) => setView({ v, n: view.n + 1 })
  const distance = pts.length === 2 ? pts[0].distanceTo(pts[1]) : null
  const marks = highlight.map((f) => ({ f, p: toothPosition(f) })).filter((x) => x.p)

  return (
    <div className="space-y-2">
      <div ref={ref} style={{ height }} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}
        className={cn('relative overflow-hidden rounded-lg border bg-gradient-to-b from-slate-100 to-slate-300 dark:from-slate-800 dark:to-slate-900', over ? 'border-accent ring-2 ring-accent/40' : 'border-line')}>
        <Canvas gl={{ preserveDrawingBuffer: true }} camera={{ fov: 35, near: 1, far: 1000, position: [dist * 0.55, dist * 0.7, -dist * 0.8] }}>
          <ambientLight intensity={0.7} /><directionalLight position={[60, 90, 40]} intensity={1.3} /><directionalLight position={[-60, -20, -40]} intensity={0.5} />
          <Suspense fallback={<Html center><Spinner /></Html>}>
            {teethMode && <group rotation={[-Math.PI / 2, 0, 0]}><group position={[0, -12, 0]}><ArchModel works={teethWorks} show={archSel} /></group></group>}
            {!teethMode && <group rotation={[-Math.PI / 2, 0, 0]}>
              {all.filter(isOn).map((s, i) => <Mesh key={s.id} src={s} opacity={opac[s.id] ?? (i > 0 ? 0.6 : 1)} color={s.color ?? COLORS[i % 4]} measuring={measuring} onPoint={(p) => setPts((a) => (a.length >= 2 ? [p] : [...a, p]))} />)}
              {marks.map(({ f, p }) => (
                <group key={f} position={[p!.x, p!.y, p!.z + 3]}>
                  <mesh><sphereGeometry args={[1.8, 12, 12]} /><meshBasicMaterial color="#6366f1" /></mesh>
                  <Html distanceFactor={90} center position={[0, 0, 6]}><span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">{f}</span></Html>
                </group>
              ))}
            </group>}
            {pts.map((p, i) => <mesh key={i} position={p}><sphereGeometry args={[0.9, 10, 10]} /><meshBasicMaterial color="#ef4444" /></mesh>)}
            {pts.length === 2 && <Line points={pts} color="#ef4444" lineWidth={2} />}
          </Suspense>
          <OrbitControls makeDefault enableDamping dampingFactor={0.15} />
          <CameraSetter view={view.v} nonce={view.n} dist={dist} /><Shot trigger={shot} />
        </Canvas>
        {all.length === 0 && !hasTeeth && <div className="absolute inset-0 flex items-center justify-center text-sm text-sub">Nessun file 3D. Trascina qui un file .stl</div>}
        {measuring && <div className="pointer-events-none absolute left-3 top-3 rounded bg-red-600 px-2 py-1 text-xs font-semibold text-white">Misura: clic su due punti{distance !== null && ` — ${distance.toFixed(1)} mm`}</div>}
        {over && <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-accent/20 text-sm font-semibold"><Upload className="mr-2 h-5 w-5" />Rilascia il file .stl</div>}
      </div>
      {!mini && (
        <div className="flex flex-wrap items-center gap-2">
          {hasTeeth && all.length > 0 && <div className="mr-1 inline-flex overflow-hidden rounded-md border border-line text-xs font-medium">{([['denti', 'Modello denti'], ['stl', 'File STL']] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setMode(k)} className={cn('px-2.5 py-1.5', teethMode === (k === 'denti') ? 'bg-accent text-white' : 'bg-surface hover:bg-muted')}>{l}</button>)}</div>}
          {teethMode && <div className="mr-1 inline-flex overflow-hidden rounded-md border border-line text-xs font-medium">{([['sup', 'Superiore'], ['inf', 'Inferiore'], ['entrambe', 'Entrambe']] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setArchSel(k)} className={cn('px-2.5 py-1.5', archSel === k ? 'bg-accent text-white' : 'bg-surface hover:bg-muted')}>{l}</button>)}</div>}
          {(['occlusale', 'frontale', 'laterale'] as const).map((v) => <Button key={v} size="sm" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => setV(v)}>{v[0].toUpperCase() + v.slice(1)}</Button>)}
          <Button size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setV('reset')}>Reset</Button>
          <Button size="sm" variant={measuring ? 'accent' : 'secondary'} icon={<Ruler className="h-3.5 w-3.5" />} disabled={teethMode} onClick={() => { setMeasuring(!measuring); setPts([]) }}>Misura</Button>
          <Button size="sm" icon={<Camera className="h-3.5 w-3.5" />} onClick={() => setShot(shot + 1)}>Screenshot</Button>
          <label className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-accent hover:underline"><Upload className="h-3.5 w-3.5" />Apri .stl dal computer
            <input type="file" accept=".stl" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { setLocal((l) => [...l, { id: `local-${f.name}-${Date.now()}`, name: f.name, data: r.result as ArrayBuffer, color: COLORS[l.length % 4] }]); toast(`${f.name} caricato in locale`) }; r.readAsArrayBuffer(f) }} /></label>
        </div>
      )}
      {!mini && teethMode && fdis.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line p-2.5 text-xs"><span className="font-medium">Lavoro:</span>{fdis.sort((a, b) => a - b).map((f) => <span key={f} className={cn('rounded-full px-2 py-0.5 font-semibold text-white', teethWorks[f].ruolo === 'pilastro' ? 'bg-amber-600' : 'bg-indigo-600')}>{f} · {teethWorks[f].titolo}</span>)}<span className="ml-auto text-sub">Trascina per ruotare · rotellina per zoom · passa sul dente per i dettagli</span></div>
      )}
      {!mini && all.length > 0 && !teethMode && (
        <div className="grid gap-1.5 rounded-lg border border-line p-2.5 sm:grid-cols-2">
          {all.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2 text-sm">
              <Checkbox checked={isOn(s)} onChange={(e) => setVis({ ...vis, [s.id]: e.target.checked })} label={<span className="max-w-[10rem] truncate">{s.name}</span>} />
              <Focus className="h-3 w-3 text-sub" aria-hidden />
              <input type="range" min={0.1} max={1} step={0.05} value={opac[s.id] ?? (i > 0 ? 0.6 : 1)} aria-label={`Opacità ${s.name}`} onChange={(e) => setOpac({ ...opac, [s.id]: +e.target.value })} className="h-1 flex-1 accent-[rgb(var(--accent))]" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
