import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { sampleUrl } from './StlViewer'
import { Box } from 'lucide-react'

// Un solo renderer condiviso: evita di esaurire i contesti WebGL nelle liste.
let renderer: THREE.WebGLRenderer | null = null
const cache = new Map<string, string>()
const pending = new Map<string, Promise<string>>()
const loader = new STLLoader()

function render(sample: string): Promise<string> {
  if (cache.has(sample)) return Promise.resolve(cache.get(sample)!)
  if (pending.has(sample)) return pending.get(sample)!
  const p = new Promise<string>((resolve, reject) => {
    loader.load(sampleUrl(sample), (geo) => {
      try {
        renderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
        renderer.setSize(160, 120)
        geo.computeVertexNormals(); geo.center()
        const scene = new THREE.Scene()
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#e8dcc8', roughness: 0.6 }))
        mesh.rotation.x = -Math.PI / 2
        scene.add(mesh, new THREE.AmbientLight(0xffffff, 0.8))
        const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(40, 90, 30); scene.add(dl)
        const cam = new THREE.PerspectiveCamera(35, 160 / 120, 1, 500); cam.position.set(25, 80, -28); cam.lookAt(0, 0, 0)
        renderer.render(scene, cam)
        const url = renderer.domElement.toDataURL('image/png')
        cache.set(sample, url); geo.dispose(); resolve(url)
      } catch (e) { reject(e) }
    }, undefined, reject)
  })
  pending.set(sample, p); return p
}
export function StlThumb({ sample, size = 56 }: { sample?: string; size?: number }) {
  const [url, setUrl] = useState<string | undefined>(sample ? cache.get(sample) : undefined)
  useEffect(() => { if (sample && !url) render(sample).then(setUrl).catch(() => undefined) }, [sample, url])
  return (
    <span style={{ width: size, height: size * 0.75 }} className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900">
      {url ? <img src={url} alt="Anteprima 3D" className="h-full w-full object-cover" /> : <Box className="h-4 w-4 text-sub/60" aria-hidden />}
    </span>
  )
}
