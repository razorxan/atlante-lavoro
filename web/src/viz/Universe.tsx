import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Atlas } from '../data/atlas'
import type { Profession } from '../data/bundle'
import { galaxyLayout } from '../data/galaxy'
import { project } from '../data/projection'
import { useView } from '../state/store'
import type { ColorFn } from './color'
import { starMaterial } from './starMaterial'
import './universe.css'

/**
 * «Universo»: ogni stella è un'unità professionale, in due disposizioni.
 *  - Galassie: un grande gruppo = una galassia (area ∝ occupati ISTAT), un gruppo = un ammasso;
 *    dentro l'ammasso le stelle restano disposte per somiglianza.
 *  - Somiglianza: componenti principali dei descrittori INAPP; vicine = giornate simili.
 * Le stelle hanno tutte la stessa grandezza: gli occupati per unità non sono pubblicati.
 */

type Layout = 'galassie' | 'somiglianza'
type XYZ = [number, number, number]

const SPREAD = 5.4
/** Una stella mostra il nome quando a schermo supera questi pixel (al massimo MAX_NEAR_LABELS). */
const NAME_PX = 8
const MAX_NEAR_LABELS = 24
/** Priorità delle etichette quando si sovrappongono: vince il numero più basso. */
const PRIORITY: Record<string, number> = { selected: 0, hover: 1, neighbour: 2, current: 3, group: 4, cluster: 5, near: 6 }
const NEUTRAL = new THREE.Color('#cfd8e6')
const MISSING = new THREE.Color('#3a4150')
const BG = new THREE.Color('#0b0d11')
const WHITE = new THREE.Color('#ffffff')
const HOME: Record<Layout, { cam: XYZ; target: XYZ }> = {
  galassie: { cam: [0, 56, 98], target: [0, 0, 0] },
  somiglianza: { cam: [0, 6, 46], target: [0, 0, 0] },
}

function nebulaTexture(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(120,150,200,0.55)')
  grad.addColorStop(0.55, 'rgba(70,95,140,0.22)')
  grad.addColorStop(1, 'rgba(40,50,70,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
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

/** Comprime dolcemente gli estremi: le coordinate di somiglianza restano dentro l'ammasso. */
const soft = (x: number) => (x * 2.5) / (2.5 + Math.abs(x))

function formatMillions(k: number) {
  return `${(k / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 })} mln occupati`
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
  const { focus, setFocus, select, selected } = useView()
  const host = useRef<HTMLDivElement>(null)
  const labelsHost = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<Layout>('galassie')
  const layoutRef = useRef(layout)

  const icpIds = useMemo(() => Object.keys(atlas.bundle.metrics).filter((id) => id.startsWith('icp_')), [atlas])
  const units = useMemo(() => atlas.bundle.professions.filter((p) => p.level === 5), [atlas])
  const proj = useMemo(() => project(units, icpIds), [units, icpIds])
  const placed = useMemo(() => units.filter((u) => proj.positions.has(u.code)), [units, proj])
  const index = useMemo(() => new Map(placed.map((u, i) => [u.code, i])), [placed])
  const majors = useMemo(() => atlas.children.get(null) ?? [], [atlas])
  const label = (id: string) => atlas.bundle.metrics[id]?.label ?? id

  const gal = useMemo(
    () =>
      galaxyLayout({
        groups: majors.map((g) => ({
          code: g.code,
          occupati: g.metrics.occupati?.v,
          subgroups: (atlas.children.get(g.code) ?? []).map((s) => s.code),
        })),
        units: placed.map((u) => {
          const [x, y, z] = proj.positions.get(u.code)!
          const sub = atlas.ancestors(u.code).find((a) => a.level === 2)!.code
          return { code: u.code, group: sub.split('.')[0], subgroup: sub, local: [soft(x), soft(y), soft(z)] as XYZ }
        }),
      }),
    [atlas, majors, placed, proj],
  )

  const targets = useMemo(() => {
    const sim = new Float32Array(placed.length * 3)
    const galaxy = new Float32Array(placed.length * 3)
    placed.forEach((u, i) => {
      const [x, y, z] = proj.positions.get(u.code)!
      sim.set([x * SPREAD, y * SPREAD, z * SPREAD], i * 3)
      galaxy.set(gal.positions.get(u.code)!, i * 3)
    })
    return { somiglianza: sim, galassie: galaxy } satisfies Record<Layout, Float32Array>
  }, [placed, proj, gal])
  const at = (code: string, l: Layout = layout): XYZ => {
    const i = index.get(code)!
    const a = targets[l]
    return [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]
  }

  const three = useRef<{
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    core: THREE.Points
    links: THREE.LineSegments
    nebulae: THREE.Group
    fly?: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t0: number }
    morph?: { from: Float32Array; to: Float32Array; t0: number }
  } | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const [near, setNear] = useState<number[]>([])
  const nearRef = useRef<number[]>([])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  const flyTo = (cam: XYZ, target: XYZ) => {
    const t = three.current
    if (!t) return
    const to = new THREE.Vector3(...cam)
    const tTo = new THREE.Vector3(...target)
    if (reduced) {
      t.camera.position.copy(to)
      t.controls.target.copy(tTo)
      return
    }
    t.fly = { from: t.camera.position.clone(), to, tFrom: t.controls.target.clone(), tTo, t0: performance.now() }
  }
  /** Inquadra un punto da una distanza data, mantenendo la direzione di vista attuale. */
  const frame = (target: XYZ, distance: number) => {
    const t = three.current
    if (!t) return
    const dir = t.camera.position.clone().sub(t.controls.target).normalize()
    const cam = new THREE.Vector3(...target).add(dir.multiplyScalar(distance))
    flyTo([cam.x, cam.y, cam.z], target)
  }

  // Scena: creata una volta per bundle
  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setClearColor(BG)
    el.appendChild(renderer.domElement)
    renderer.domElement.setAttribute('aria-hidden', 'true')

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(BG, 0.009)
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600)
    const home = HOME[layoutRef.current]
    camera.position.set(...home.cam)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.autoRotate = !reduced
    controls.autoRotateSpeed = 0.3
    controls.minDistance = 3
    controls.maxDistance = 220
    const stopAuto = () => (controls.autoRotate = false)
    renderer.domElement.addEventListener('pointerdown', stopAuto)
    renderer.domElement.addEventListener('wheel', stopAuto, { passive: true })

    // Polvere di fondo: decorativa, lontana, non è dato
    const dustGeo = new THREE.BufferGeometry()
    const dust = new Float32Array(2000 * 3)
    for (let i = 0; i < dust.length; i++) {
      const r = Math.sin(i * 12.9898) * 43758.5453
      dust[i] = (r - Math.floor(r)) * 400 - 200
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3))
    const dustMat = starMaterial()
    dustMat.uniforms.uWorldSize.value = 0.12
    dustMat.uniforms.uMinPx.value = 1
    dustMat.uniforms.uMaxPx.value = 2.5
    dustGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(dust.length).fill(0.2), 3))
    dustGeo.setAttribute('state', new THREE.BufferAttribute(new Float32Array(dust.length / 3), 1))
    scene.add(new THREE.Points(dustGeo, dustMat))

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(targets[layoutRef.current].slice(), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(placed.length * 3), 3))
    geo.setAttribute('state', new THREE.BufferAttribute(new Float32Array(placed.length), 1))
    const stars = starMaterial()
    stars.uniforms.uPixelRatio.value = renderer.getPixelRatio()
    dustMat.uniforms.uPixelRatio.value = renderer.getPixelRatio()
    const core = new THREE.Points(geo, stars)
    scene.add(core)

    // Nebulose: estensione delle galassie (area ∝ occupati), visibili solo nella disposizione a galassie
    const nebTex = nebulaTexture()
    const nebulae = new THREE.Group()
    for (const [, g] of gal.galaxies) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }))
      s.position.set(...g.center)
      s.scale.setScalar(g.radius * 3)
      s.userData.radius = g.radius
      nebulae.add(s)
    }
    nebulae.visible = layoutRef.current === 'galassie'
    scene.add(nebulae)

    // Costellazioni: ogni unità legata alle 2 più simili (spazio completo dei descrittori)
    const pairs: [number, number][] = []
    const seen = new Set<string>()
    placed.forEach((u, i) => {
      for (const nb of proj.neighbours.get(u.code)!.slice(0, 2)) {
        const j = index.get(nb)
        if (j === undefined) continue
        const key = i < j ? `${i}-${j}` : `${j}-${i}`
        if (!seen.has(key)) {
          seen.add(key)
          pairs.push([i, j])
        }
      }
    })
    const linkGeo = new THREE.BufferGeometry()
    linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pairs.length * 6), 3))
    linkGeo.userData.pairs = pairs
    const links = new THREE.LineSegments(
      linkGeo,
      new THREE.LineBasicMaterial({ color: '#3d5b86', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    links.visible = layoutRef.current === 'somiglianza'
    scene.add(links)

    three.current = { renderer, scene, camera, controls, core, links, nebulae }

    const syncLinks = () => {
      const p = geo.getAttribute('position') as THREE.BufferAttribute
      const l = linkGeo.getAttribute('position') as THREE.BufferAttribute
      pairs.forEach(([i, j], k) => {
        l.setXYZ(k * 2, p.getX(i), p.getY(i), p.getZ(i))
        l.setXYZ(k * 2 + 1, p.getX(j), p.getY(j), p.getZ(j))
      })
      l.needsUpdate = true
    }
    syncLinks()

    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      renderer.setSize(width, height)
      camera.aspect = width / Math.max(1, height)
      camera.updateProjectionMatrix()
      stars.uniforms.uScale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
      dustMat.uniforms.uScale.value = stars.uniforms.uScale.value
    })
    ro.observe(el)

    let raf = 0
    let lastNear = 0
    const v = new THREE.Vector3()
    const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)
    const tick = (now: number) => {
      const t = three.current!
      if (t.fly) {
        const k = Math.min(1, (now - t.fly.t0) / 1000)
        camera.position.lerpVectors(t.fly.from, t.fly.to, ease(k))
        controls.target.lerpVectors(t.fly.tFrom, t.fly.tTo, ease(k))
        if (k >= 1) t.fly = undefined
      }
      if (t.morph) {
        const k = ease(Math.min(1, (now - t.morph.t0) / 1400))
        const p = geo.getAttribute('position') as THREE.BufferAttribute
        const a = p.array as Float32Array
        for (let i = 0; i < a.length; i++) a[i] = t.morph.from[i] + (t.morph.to[i] - t.morph.from[i]) * k
        p.needsUpdate = true
        geo.computeBoundingSphere()
        syncLinks()
        if (k >= 1) t.morph = undefined
      }
      controls.update()
      // Le nebulose svaniscono quando ci si entra: dentro conta il dettaglio delle stelle
      for (const n of nebulae.children as THREE.Sprite[]) {
        const r = n.userData.radius as number
        const d = camera.position.distanceTo(n.position)
        n.material.opacity = 0.9 * THREE.MathUtils.clamp((d - r * 1.3) / (r * 2.5), 0, 1)
      }
      // Più vicino = più nomi: ogni 300 ms, le stelle vicine alla camera e al centro della vista
      if (now - lastNear > 300) {
        lastNear = now
        const p = geo.getAttribute('position') as THREE.BufferAttribute
        const cand: { i: number; score: number }[] = []
        for (let i = 0; i < p.count; i++) {
          v.set(p.getX(i), p.getY(i), p.getZ(i))
          const dist = camera.position.distanceTo(v)
          if ((stars.uniforms.uWorldSize.value * stars.uniforms.uScale.value) / dist < NAME_PX) continue
          v.project(camera)
          if (v.z > 1 || Math.abs(v.x) > 0.92 || Math.abs(v.y) > 0.9) continue
          cand.push({ i, score: dist * (1 + Math.hypot(v.x, v.y)) })
        }
        cand.sort((a, b) => a.score - b.score)
        const next = cand.slice(0, MAX_NEAR_LABELS).map((c) => c.i).sort((a, b) => a - b)
        if (next.join() !== nearRef.current.join()) {
          nearRef.current = next
          setNear(next)
        }
      }
      renderer.render(scene, camera)
      const lh = labelsHost.current
      if (lh) {
        const { width, height } = renderer.domElement.getBoundingClientRect()
        // Posiziona, poi nasconde le etichette meno importanti che ne coprono altre
        const nodes = (Array.from(lh.children) as HTMLElement[]).sort((a, b) => Number(a.dataset.p) - Number(b.dataset.p))
        const placedBoxes: DOMRect[] = []
        for (const node of nodes) {
          v.set(Number(node.dataset.x), Number(node.dataset.y), Number(node.dataset.z)).project(camera)
          node.style.transform = `translate(${((v.x + 1) / 2) * width}px, ${((1 - v.y) / 2) * height}px)`
          if (v.z > 1) {
            node.style.visibility = 'hidden'
            continue
          }
          node.style.visibility = ''
          const b = node.getBoundingClientRect()
          const hit = placedBoxes.some((o) => b.left < o.right && b.right > o.left && b.top < o.bottom && b.bottom > o.top)
          if (hit && Number(node.dataset.p) >= PRIORITY.group) node.style.visibility = 'hidden'
          else placedBoxes.push(b)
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
      stars.dispose()
      dustMat.dispose()
      nebTex.dispose()
      el.removeChild(renderer.domElement)
      three.current = null
    }
  }, [placed, proj, index, targets, gal, reduced])

  // Cambio di disposizione: le stelle migrano, la camera torna alla vista d'insieme
  useEffect(() => {
    const t = three.current
    if (!t || layoutRef.current === layout) return
    layoutRef.current = layout
    const p = t.core.geometry.getAttribute('position') as THREE.BufferAttribute
    const from = (p.array as Float32Array).slice()
    const to = targets[layout]
    if (reduced) {
      ;(p.array as Float32Array).set(to)
      p.needsUpdate = true
    } else t.morph = { from, to, t0: performance.now() }
    t.nebulae.visible = layout === 'galassie'
    t.links.visible = layout === 'somiglianza'
    flyTo(HOME[layout].cam, HOME[layout].target)
  }, [layout, targets, reduced])

  // Colori: metrica scelta; fuori dal fuoco attenuati
  const inFocus = useMemo(() => (focus ? new Set(atlas.units(focus).map((u) => u.code)) : null), [atlas, focus])
  useEffect(() => {
    const t = three.current
    if (!t) return
    const attr = t.core.geometry.getAttribute('color') as THREE.BufferAttribute
    const anyValue = placed.some((u) => color.value(u) !== undefined)
    placed.forEach((u, i) => {
      const c = !color.metric && !anyValue ? NEUTRAL.clone() : cssToColor(color.style(u).background as string) ?? MISSING.clone()
      // Su fondo scuro i passi scuri delle rampe sparirebbero: schiarimento uniforme per tutte
      c.lerp(WHITE, 0.22)
      if (inFocus && !inFocus.has(u.code)) c.lerp(BG, 0.82)
      attr.setXYZ(i, c.r, c.g, c.b)
    })
    attr.needsUpdate = true
  }, [placed, color, inFocus])

  // Fuoco (dal percorso o dalle etichette): nelle galassie la camera va sul gruppo
  useEffect(() => {
    if (layout !== 'galassie' || selected) return
    if (!focus) return flyTo(HOME.galassie.cam, HOME.galassie.target)
    const top = focus.split('.')[0]
    const sub = focus.split('.').slice(0, 2).join('.')
    const cl = focus.includes('.') ? gal.clusters.get(sub) : undefined
    if (cl) frame(cl.center, cl.radius * 3 + 5)
    else {
      const g = gal.galaxies.get(top)
      if (g) frame(g.center, g.radius * 2.3 + 8)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, layout, gal])

  // Selezione: anello, volo verso la stella, linee verso le 5 più simili
  useEffect(() => {
    const t = three.current
    if (!t) return
    t.scene.getObjectByName('sel-links')?.removeFromParent()
    const state = t.core.geometry.getAttribute('state') as THREE.BufferAttribute
    ;(state.array as Float32Array).fill(0)
    if (current && index.has(current)) state.setX(index.get(current)!, 3)
    if (selected && index.has(selected)) {
      for (const nb of proj.neighbours.get(selected)!.slice(0, 5)) if (index.has(nb)) state.setX(index.get(nb)!, 2)
      state.setX(index.get(selected)!, 1)
    }
    state.needsUpdate = true
    if (!selected || !index.has(selected)) return
    const target = at(selected)
    t.controls.autoRotate = false
    frame(target, layout === 'galassie' ? 18 : 14)
    const seg: number[] = []
    for (const nb of proj.neighbours.get(selected)!.slice(0, 5)) if (index.has(nb)) seg.push(...target, ...at(nb))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3))
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#f5a524', transparent: true, opacity: 0.75 }))
    l.name = 'sel-links'
    t.scene.add(l)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, current, index, proj, layout, targets])

  // Puntatore: hover e clic (un trascinamento non è un clic)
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
      return ray.intersectObject(t.core)[0]?.index ?? null
    }
    const move = (e: PointerEvent) => {
      const i = pick(e)
      setHoverIdx(i)
      t.renderer.domElement.style.cursor = i === null ? 'grab' : 'pointer'
      onHover(i === null ? null : placed[i], e)
    }
    const pdown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return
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

  // Etichette
  const focusGalaxy = focus?.split('.')[0] ?? null
  const labels = useMemo(() => {
    const out: { key: string; xyz: XYZ; text: string; sub?: string; kind: string; code?: string }[] = []
    for (const gg of majors) {
      if (layout === 'galassie') {
        const g = gal.galaxies.get(gg.code)!
        const occ = gg.metrics.occupati?.v
        if (focusGalaxy === gg.code) continue // dentro la galassia parlano i suoi ammassi (il nome è nel percorso)
        out.push({
          key: 'gg' + gg.code,
          xyz: [g.center[0], g.center[1] + g.radius * 0.45, g.center[2]],
          text: gg.name,
          sub: occ !== undefined ? formatMillions(occ) : 'occupati non disponibili',
          kind: focusGalaxy && focusGalaxy !== gg.code ? 'group dim' : 'group',
          code: gg.code,
        })
      } else {
        const us = placed.filter((u) => u.code.startsWith(gg.code + '.'))
        if (!us.length) continue
        const c = [0, 1, 2].map((k) => us.reduce((s, u) => s + at(u.code)[k], 0) / us.length) as XYZ
        out.push({ key: 'gg' + gg.code, xyz: c, text: gg.name, kind: 'group', code: gg.code })
      }
    }
    if (layout === 'galassie' && focusGalaxy) {
      for (const s of atlas.children.get(focusGalaxy) ?? []) {
        const cl = gal.clusters.get(s.code)
        if (cl) out.push({ key: 'cl' + s.code, xyz: [cl.center[0], cl.center[1] + cl.radius + 0.6, cl.center[2]], text: s.name, kind: 'cluster', code: s.code })
      }
    }
    if (selected && index.has(selected)) {
      out.push({ key: 'sel', xyz: at(selected), text: atlas.byCode.get(selected)!.name, kind: 'selected' })
      for (const nb of proj.neighbours.get(selected)!.slice(0, 5))
        if (index.has(nb)) out.push({ key: 'nb' + nb, xyz: at(nb), text: atlas.byCode.get(nb)!.name, kind: 'neighbour' })
    }
    if (current && index.has(current) && current !== selected)
      out.push({ key: 'cur', xyz: at(current), text: `Tu: ${atlas.byCode.get(current)!.name}`, kind: 'current' })
    const shown = new Set(out.map((l) => l.key.replace(/^(nb|cur|sel)/, '')))
    if (selected) shown.add(selected)
    if (current) shown.add(current)
    for (const i of near) {
      const code = placed[i].code
      if (shown.has(code) || i === hoverIdx) continue
      out.push({ key: 'near' + code, xyz: at(code), text: placed[i].name, kind: 'near' })
    }
    if (hoverIdx !== null && placed[hoverIdx].code !== selected)
      out.push({ key: 'hov', xyz: at(placed[hoverIdx].code), text: placed[hoverIdx].name, kind: 'hover' })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlas, majors, placed, proj, gal, layout, focusGalaxy, selected, current, index, hoverIdx, targets, near])

  const overview = () => {
    select(null)
    setFocus(null)
    flyTo(HOME[layout].cam, HOME[layout].target)
  }

  const pct = (x: number) => `${Math.round(x * 100)}%`
  const axisText = (i: number) => {
    const a = proj.axes[i]
    return `${a.negative.slice(0, 2).map(label).join(', ').toLowerCase()} ↔ ${a.positive.slice(0, 2).map(label).join(', ').toLowerCase()}`
  }
  const explained = proj.axes.reduce((s, a) => s + a.explained, 0)
  const unsized = [...gal.galaxies.values()].some((g) => !g.sized)

  return (
    <div className="universe">
      <div
        ref={host}
        className="universe-canvas"
        role="img"
        aria-label={`Universo di ${placed.length} unità professionali. Per una navigazione da tastiera usa la vista Elenco.`}
      />
      <div ref={labelsHost} className="universe-labels">
        {labels.map((l) =>
          l.code && (l.kind.startsWith('group') || l.kind === 'cluster') ? (
            <button
              key={l.key}
              className={`ulabel ulabel-${l.kind.replace(' ', ' ulabel-')}`}
              data-x={l.xyz[0]}
              data-y={l.xyz[1]}
              data-z={l.xyz[2]}
              data-p={PRIORITY[l.kind.split(' ')[0]]}
              onClick={() => {
                select(null)
                setFocus(l.code!)
              }}
            >
              {l.text}
              {l.sub && <small>{l.sub}</small>}
            </button>
          ) : (
            <span key={l.key} aria-hidden="true" className={`ulabel ulabel-${l.kind}`} data-x={l.xyz[0]} data-y={l.xyz[1]} data-z={l.xyz[2]} data-p={PRIORITY[l.kind]}>
              {l.text}
            </span>
          ),
        )}
      </div>
      <aside className="universe-guide">
        <div className="seg ctl" role="radiogroup" aria-label="Disposizione delle stelle">
          <button role="radio" aria-checked={layout === 'galassie'} onClick={() => setLayout('galassie')}>
            Per gruppo
          </button>
          <button role="radio" aria-checked={layout === 'somiglianza'} onClick={() => setLayout('somiglianza')}>
            Per somiglianza
          </button>
        </div>
        {layout === 'galassie' ? (
          <>
            <p>
              Ogni <b>galassia è un grande gruppo</b> di professioni: più è grande, più persone ci lavorano (ISTAT{' '}
              {atlas.bundle.referenceYear}). Ogni ammasso è un gruppo, ogni stella una professione.
            </p>
            <p className="small">
              Clicca il nome di una galassia per entrarci, poi una stella per aprirne la scheda e vedere le 5 professioni
              più simili, anche in altre galassie.
            </p>
            <details>
              <summary>Come è costruita</summary>
              <p className="small">
                Area apparente della galassia proporzionale agli occupati del grande gruppo
                {unsized && ' (dove non pubblicati, dimensione di riferimento)'}. Le distanze tra galassie e tra ammassi
                seguono la classificazione, non la somiglianza; dentro ogni ammasso le stelle vicine hanno stili di lavoro
                simili. Tutte le stelle hanno la stessa grandezza: ISTAT non pubblica gli occupati per singola
                professione.
              </p>
            </details>
          </>
        ) : (
          <>
            <p>
              <b>Stelle vicine = giornate di lavoro simili</b>, misurate su {icpIds.length} caratteristiche dell'indagine
              INAPP, qualunque sia il gruppo. Le linee uniscono ogni professione alle due più simili.
            </p>
            <details>
              <summary>Cosa significano le direzioni</summary>
              <ol className="small">
                {[0, 1, 2].map((i) => (
                  <li key={i}>
                    {axisText(i)} ({pct(proj.axes[i].explained)})
                  </li>
                ))}
              </ol>
              <p className="small">
                Le tre direzioni riassumono il {pct(explained)} delle differenze: due stelle vicine possono differire su
                aspetti non rappresentati.
              </p>
            </details>
          </>
        )}
        {proj.excluded.length > 0 && (
          <p className="small">{proj.excluded.length} professioni senza dati INAPP non compaiono.</p>
        )}
        <button className="btn" onClick={overview}>
          Vista d'insieme
        </button>
      </aside>
    </div>
  )
}
