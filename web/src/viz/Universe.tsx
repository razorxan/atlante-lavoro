import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Atlas } from '../data/atlas'
import type { Profession } from '../data/bundle'
import { project } from '../data/projection'
import { useView } from '../state/store'
import type { ColorFn } from './color'
import './universe.css'

/**
 * «Universo»: ogni stella è un'unità professionale. La posizione viene dalle componenti
 * principali dei descrittori INAPP di stile di lavoro: stelle vicine = giornate di lavoro
 * simili. La dimensione è uguale per tutte (gli occupati per unità non sono pubblicati).
 * Il colore è la metrica scelta; senza metrica a livello di unità, tutte neutre.
 */

const SPREAD = 9
const NEUTRAL = new THREE.Color('#cfd8e6')
const MISSING = new THREE.Color('#3a4150')
const BG = new THREE.Color('#0b0d11')
const WHITE = new THREE.Color('#ffffff')

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.18)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function cssToColor(css: string | undefined): THREE.Color | null {
  if (!css || css.includes('gradient')) return null
  try {
    return new THREE.Color(css)
  } catch {
    return null
  }
}

export function Universe({
  atlas,
  color,
  onHover,
  current,
}: {
  atlas: Atlas
  color: ColorFn
  onHover(p: Profession | null, ev?: { clientX: number; clientY: number }): void
  current?: string | null
}) {
  const { focus, select, selected } = useView()
  const host = useRef<HTMLDivElement>(null)
  const labelsHost = useRef<HTMLDivElement>(null)

  const icpIds = useMemo(() => Object.keys(atlas.bundle.metrics).filter((id) => id.startsWith('icp_')), [atlas])
  const units = useMemo(() => atlas.bundle.professions.filter((p) => p.level === 5), [atlas])
  const proj = useMemo(() => project(units, icpIds), [units, icpIds])
  const placed = useMemo(() => units.filter((u) => proj.positions.has(u.code)), [units, proj])
  const index = useMemo(() => new Map(placed.map((u, i) => [u.code, i])), [placed])
  const label = (id: string) => atlas.bundle.metrics[id]?.label ?? id

  // Stato three.js che sopravvive ai render
  const three = useRef<{
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    core: THREE.Points
    glow: THREE.Points
    links: THREE.LineSegments
    ring: THREE.Sprite
    fly?: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t0: number }
    hovered: number | null
  } | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  // Scena: creata una volta per bundle
  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setClearColor(BG)
    el.appendChild(renderer.domElement)
    renderer.domElement.setAttribute('aria-hidden', 'true')

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(BG, 0.018)
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500)
    camera.position.set(0, 6, 46)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.autoRotate = !reduced
    controls.autoRotateSpeed = 0.35
    controls.minDistance = 3
    controls.maxDistance = 120
    const stopAuto = () => (controls.autoRotate = false)
    renderer.domElement.addEventListener('pointerdown', stopAuto)
    renderer.domElement.addEventListener('wheel', stopAuto, { passive: true })

    // Polvere di fondo: decorativa, lontana, non è dato
    const dustGeo = new THREE.BufferGeometry()
    const dust = new Float32Array(1500 * 3)
    for (let i = 0; i < dust.length; i++) {
      const r = Math.sin(i * 12.9898) * 43758.5453
      dust[i] = (r - Math.floor(r)) * 260 - 130
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3))
    scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#2b3342', size: 0.35, sizeAttenuation: true })))

    const pos = new Float32Array(placed.length * 3)
    placed.forEach((u, i) => {
      const [x, y, z] = proj.positions.get(u.code)!
      pos.set([x * SPREAD * 0.6, y * SPREAD * 0.6, z * SPREAD * 0.6], i * 3)
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(placed.length * 3), 3))
    const tex = glowTexture()
    const glow = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 2, map: tex, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    const core = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.95, map: tex, vertexColors: true, transparent: true, depthWrite: false }),
    )
    scene.add(glow, core)

    // Costellazioni: ogni unità legata alle 2 più simili (spazio completo dei descrittori)
    const seg: number[] = []
    const seen = new Set<string>()
    placed.forEach((u, i) => {
      for (const nb of proj.neighbours.get(u.code)!.slice(0, 2)) {
        const j = index.get(nb)
        if (j === undefined) continue
        const key = i < j ? `${i}-${j}` : `${j}-${i}`
        if (seen.has(key)) continue
        seen.add(key)
        seg.push(...pos.slice(i * 3, i * 3 + 3), ...pos.slice(j * 3, j * 3 + 3))
      }
    })
    const linkGeo = new THREE.BufferGeometry()
    linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3))
    const links = new THREE.LineSegments(
      linkGeo,
      new THREE.LineBasicMaterial({ color: '#3d5b86', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    scene.add(links)

    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#f5a524', transparent: true, opacity: 0.9, depthWrite: false }))
    ring.scale.setScalar(2.2)
    ring.visible = false
    scene.add(ring)

    three.current = { renderer, scene, camera, controls, core, glow, links, ring, hovered: null }

    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      renderer.setSize(width, height)
      camera.aspect = width / Math.max(1, height)
      camera.updateProjectionMatrix()
    })
    ro.observe(el)

    let raf = 0
    const v = new THREE.Vector3()
    const tick = (now: number) => {
      const t = three.current!
      if (t.fly) {
        const k = Math.min(1, (now - t.fly.t0) / 900)
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
        camera.position.lerpVectors(t.fly.from, t.fly.to, e)
        controls.target.lerpVectors(t.fly.tFrom, t.fly.tTo, e)
        if (k >= 1) t.fly = undefined
      }
      controls.update()
      renderer.render(scene, camera)
      // Etichette HTML che seguono le stelle
      const lh = labelsHost.current
      if (lh) {
        const { width, height } = renderer.domElement.getBoundingClientRect()
        for (const node of Array.from(lh.children) as HTMLElement[]) {
          const x = Number(node.dataset.x), y = Number(node.dataset.y), z = Number(node.dataset.z)
          v.set(x, y, z).project(camera)
          const behind = v.z > 1
          node.style.transform = `translate(${((v.x + 1) / 2) * width}px, ${((1 - v.y) / 2) * height}px)`
          node.style.opacity = behind ? '0' : ''
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      renderer.dispose()
      geo.dispose()
      linkGeo.dispose()
      dustGeo.dispose()
      tex.dispose()
      el.removeChild(renderer.domElement)
      three.current = null
    }
  }, [placed, proj, index, reduced])

  // Colori: metrica scelta; fuori dal fuoco attenuati
  const inFocus = useMemo(() => {
    if (!focus) return null
    return new Set(atlas.units(focus).map((u) => u.code))
  }, [atlas, focus])
  useEffect(() => {
    const t = three.current
    if (!t) return
    const attr = t.core.geometry.getAttribute('color') as THREE.BufferAttribute
    const anyValue = placed.some((u) => color.value(u) !== undefined)
    placed.forEach((u, i) => {
      let c: THREE.Color
      if (!color.metric && !anyValue) c = NEUTRAL.clone()
      else c = cssToColor(color.style(u).background as string) ?? MISSING.clone()
      // Su fondo scuro i passi scuri delle rampe sparirebbero: si schiarisce in modo uniforme
      // (stesso spostamento per tutte, l'ordine dei colori resta quello della legenda)
      c.lerp(WHITE, 0.22)
      if (inFocus && !inFocus.has(u.code)) c.lerp(BG, 0.82)
      attr.setXYZ(i, c.r, c.g, c.b)
    })
    attr.needsUpdate = true
  }, [placed, color, inFocus])

  // Selezione: anello e volo verso la stella
  useEffect(() => {
    const t = three.current
    if (!t) return
    const i = selected ? index.get(selected) : undefined
    if (i === undefined) {
      t.ring.visible = false
      return
    }
    const p = t.core.geometry.getAttribute('position') as THREE.BufferAttribute
    const target = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i))
    t.ring.position.copy(target)
    t.ring.visible = true
    t.controls.autoRotate = false
    const dir = t.camera.position.clone().sub(t.controls.target).normalize()
    const to = target.clone().add(dir.multiplyScalar(14))
    if (reduced) {
      t.camera.position.copy(to)
      t.controls.target.copy(target)
    } else {
      t.fly = { from: t.camera.position.clone(), to, tFrom: t.controls.target.clone(), tTo: target, t0: performance.now() }
    }
  }, [selected, index, reduced])

  // Puntatore: hover e clic
  useEffect(() => {
    const t = three.current
    if (!t) return
    const ray = new THREE.Raycaster()
    ray.params.Points = { threshold: 0.55 }
    const ndc = new THREE.Vector2()
    let down = { x: 0, y: 0 }
    const pick = (e: PointerEvent) => {
      const r = t.renderer.domElement.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, t.camera)
      const hit = ray.intersectObject(t.core)[0]
      return hit?.index ?? null
    }
    const move = (e: PointerEvent) => {
      const i = pick(e)
      setHoverIdx(i)
      t.renderer.domElement.style.cursor = i === null ? 'grab' : 'pointer'
      onHover(i === null ? null : placed[i], e)
    }
    const pdown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return // era un trascinamento
      const i = pick(e)
      if (i !== null) select(placed[i].code)
    }
    const leave = () => {
      setHoverIdx(null)
      onHover(null)
    }
    const c = t.renderer.domElement
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerdown', pdown)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointerleave', leave)
    return () => {
      c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerdown', pdown)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointerleave', leave)
    }
  }, [placed, onHover, select])

  // Etichette: grandi gruppi (al baricentro), selezione, vicini più simili, professione attuale
  const labels = useMemo(() => {
    const at = (code: string) => {
      const [x, y, z] = proj.positions.get(code)!
      return [x * SPREAD * 0.6, y * SPREAD * 0.6, z * SPREAD * 0.6]
    }
    const out: { key: string; xyz: number[]; text: string; kind: string }[] = []
    for (const gg of atlas.children.get(null) ?? []) {
      const us = placed.filter((u) => u.code.startsWith(gg.code + '.'))
      if (!us.length) continue
      const c = [0, 1, 2].map((k) => us.reduce((s, u) => s + at(u.code)[k], 0) / us.length)
      out.push({ key: 'gg' + gg.code, xyz: c, text: gg.name, kind: 'group' })
    }
    if (selected && index.has(selected)) {
      out.push({ key: 'sel', xyz: at(selected), text: atlas.byCode.get(selected)!.name, kind: 'selected' })
      for (const nb of proj.neighbours.get(selected)!.slice(0, 5))
        out.push({ key: 'nb' + nb, xyz: at(nb), text: atlas.byCode.get(nb)!.name, kind: 'neighbour' })
    }
    if (current && index.has(current) && current !== selected)
      out.push({ key: 'cur', xyz: at(current), text: `Tu: ${atlas.byCode.get(current)!.name}`, kind: 'current' })
    if (hoverIdx !== null && placed[hoverIdx].code !== selected)
      out.push({ key: 'hov', xyz: at(placed[hoverIdx].code), text: placed[hoverIdx].name, kind: 'hover' })
    return out
  }, [atlas, placed, proj, selected, current, index, hoverIdx])

  // Linee verso i vicini della selezione
  useEffect(() => {
    const t = three.current
    if (!t) return
    t.scene.getObjectByName('sel-links')?.removeFromParent()
    if (!selected || !index.has(selected)) {
      ;(t.links.material as THREE.LineBasicMaterial).opacity = 0.22
      return
    }
    ;(t.links.material as THREE.LineBasicMaterial).opacity = 0.08
    const p = t.core.geometry.getAttribute('position') as THREE.BufferAttribute
    const i = index.get(selected)!
    const seg: number[] = []
    for (const nb of proj.neighbours.get(selected)!.slice(0, 5)) {
      const j = index.get(nb)
      if (j === undefined) continue
      seg.push(p.getX(i), p.getY(i), p.getZ(i), p.getX(j), p.getY(j), p.getZ(j))
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3))
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#f5a524', transparent: true, opacity: 0.7 }))
    l.name = 'sel-links'
    t.scene.add(l)
  }, [selected, index, proj])

  const resetView = () => {
    const t = three.current
    if (!t) return
    select(null)
    t.fly = { from: t.camera.position.clone(), to: new THREE.Vector3(0, 6, 46), tFrom: t.controls.target.clone(), tTo: new THREE.Vector3(), t0: performance.now() }
  }

  const pct = (x: number) => `${Math.round(x * 100)}%`
  const axisText = (i: number) => {
    const a = proj.axes[i]
    return `${a.negative.slice(0, 2).map(label).join(', ').toLowerCase()} ↔ ${a.positive.slice(0, 2).map(label).join(', ').toLowerCase()}`
  }
  const explained = proj.axes.reduce((s, a) => s + a.explained, 0)

  return (
    <div className="universe">
      <div ref={host} className="universe-canvas" role="img" aria-label={`Universo di ${placed.length} unità professionali disposte per somiglianza dello stile di lavoro. Per una navigazione da tastiera usa la vista Elenco.`} />
      <div ref={labelsHost} className="universe-labels" aria-hidden="true">
        {labels.map((l) => (
          <span key={l.key} className={`ulabel ulabel-${l.kind}`} data-x={l.xyz[0]} data-y={l.xyz[1]} data-z={l.xyz[2]}>
            {l.text}
          </span>
        ))}
      </div>
      <aside className="universe-guide">
        <h2>Come leggere l'universo</h2>
        <p>
          Ogni stella è una delle {placed.length} professioni. <b>Stelle vicine = giornate di lavoro simili</b>, misurate su{' '}
          {icpIds.length} caratteristiche dell'indagine INAPP. Le linee uniscono ogni professione alle due più simili.
        </p>
        <p className="small">
          Trascina per ruotare, rotella per avvicinarti, clic su una stella per aprirne la scheda e vedere le 5 più simili.
        </p>
        <details>
          <summary>Cosa significano le direzioni</summary>
          <ol className="small">
            <li>{axisText(0)} ({pct(proj.axes[0].explained)})</li>
            <li>{axisText(1)} ({pct(proj.axes[1].explained)})</li>
            <li>{axisText(2)} ({pct(proj.axes[2].explained)})</li>
          </ol>
          <p className="small">
            Le tre direzioni riassumono il {pct(explained)} delle differenze tra professioni: due stelle vicine possono
            differire su aspetti non rappresentati. La grandezza delle stelle è uguale per tutte: ISTAT non pubblica gli
            occupati per singola professione. {proj.excluded.length > 0 && `${proj.excluded.length} professioni senza dati INAPP non compaiono.`}
          </p>
        </details>
        <button className="btn" onClick={resetView}>
          Vista d'insieme
        </button>
      </aside>
    </div>
  )
}
