import { useCallback, useEffect, useMemo, useState } from 'react'
import { buildAtlas, isAreaProportional, type Atlas } from './data/atlas'
import type { Bundle, Profession } from './data/bundle'
import { COMPAT, focusFromHash, useView } from './state/store'
import { Breadcrumb } from './ui/Breadcrumb'
import { Detail } from './ui/Detail'
import { Legend } from './ui/Legend'
import { Toolbar } from './ui/Toolbar'
import { Tooltip } from './ui/Tooltip'
import { evaluate } from './match/evaluate'
import { toCriteria, useProfile } from './state/profile'
import { ProfilePanel } from './ui/ProfilePanel'
import { makeColor, makeCompatColor } from './viz/color'
import { Treemap } from './viz/Treemap'
import { Methodology } from './ui/Methodology'
import { TreeView } from './ui/TreeView'
import { Scatter } from './viz/Scatter'
import { Universe } from './viz/Universe'
import { INTRO_SEEN_KEY, Intro } from './ui/Intro'
import './App.css'

function useBundle() {
  const [atlas, setAtlas] = useState<Atlas | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/bundle.json`, { cache: 'no-cache' }) // rivalida: un bundle rigenerato non resta in cache
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b: Bundle) => setAtlas(buildAtlas(b)))
      .catch((e) => setError(String(e)))
  }, [])
  return { atlas, error }
}

/** Il fuoco della mappa vive nell'URL (#/2.1.1): il tasto indietro risale la gerarchia. */
function useFocusInUrl() {
  const focus = useView((s) => s.focus)
  const setFocus = useView((s) => s.setFocus)
  useEffect(() => {
    const read = () => {
      if (location.hash === '#/metodologia') return
      const code = focusFromHash(location.hash)
      if (code !== useView.getState().focus) setFocus(code)
    }
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [setFocus])
  useEffect(() => {
    const want = focus ? `#/${focus}` : '#/'
    if (location.hash === '#/metodologia') return
    if (location.hash !== want && !(location.hash === '' && want === '#/')) history.pushState(null, '', want)
  }, [focus])
}

function useHashPage(name: string): [boolean, () => void] {
  const [on, setOn] = useState(() => location.hash === `#/${name}`)
  useEffect(() => {
    const f = () => setOn(location.hash === `#/${name}`)
    window.addEventListener('hashchange', f)
    window.addEventListener('popstate', f)
    return () => {
      window.removeEventListener('hashchange', f)
      window.removeEventListener('popstate', f)
    }
  }, [name])
  return [
    on,
    () => {
      const f = useView.getState().focus
      history.pushState(null, '', f ? `#/${f}` : '#/')
      setOn(false)
    },
  ]
}

export default function App() {
  const [showMethod, closeMethod] = useHashPage('metodologia')
  const { atlas, error } = useBundle()
  useFocusInUrl()
  const { focus, colorMetric, areaMode, selected, profileOpen, setProfileOpen, viewMode } = useView()
  const profileState = useProfile()
  const criteria = useMemo(() => toCriteria(profileState), [profileState])
  const [hover, setHover] = useState<{ p: Profession; x: number; y: number } | null>(null)
  const [introOpen, setIntroOpen] = useState(() => !localStorage.getItem(INTRO_SEEN_KEY))
  const onHover = useCallback((p: Profession | null, ev?: { clientX: number; clientY: number }) => {
    setHover(p && ev ? { p, x: ev.clientX, y: ev.clientY } : null)
  }, [])

  const results = useMemo(() => (atlas ? evaluate(criteria, atlas.bundle) : []), [atlas, criteria])
  const useCompat = colorMetric === COMPAT || (colorMetric === null && criteria.criteria.length > 0)

  const color = useMemo(() => {
    if (!atlas) return null
    if (useCompat) return makeCompatColor(atlas, new Map(results.map((r) => [r.code, r])))
    const kids = atlas.children.get(focus) ?? []
    const visible = [...kids, ...kids.flatMap((k) => atlas.children.get(k.code) ?? [])]
    return makeColor(atlas, colorMetric, visible)
  }, [atlas, focus, colorMetric, useCompat, results])

  if (error) return <div className="app-error">Impossibile caricare i dati: {error}</div>
  if (!atlas || !color) return <div className="app-loading">Caricamento dell'atlante…</div>

  const proportional = isAreaProportional(atlas, focus, areaMode)

  return (
    <div className="app">
      <Toolbar atlas={atlas} onHelp={() => setIntroOpen(true)} />
      <div className="app-sub">
        {atlas.bundle.partialSnapshots?.length > 0 && (
          <div className="partial-banner" role="status">
            Dati parziali: lo scaricamento di {atlas.bundle.partialSnapshots.join(', ')} non era completo quando è stato
            generato questo bundle. Le professioni senza dato risultano «non disponibile».
          </div>
        )}
        <Breadcrumb atlas={atlas} />
        {viewMode === 'mappa' && areaMode === 'occupati' && proportional && (
          <p className="notice notice-quiet" role="note">
            Area dei grandi gruppi = occupati {atlas.bundle.referenceYear} (ISTAT). Le suddivisioni interne{' '}
            <strong>non</strong> sono proporzionali: ISTAT non pubblica gli occupati sotto il grande gruppo.
          </p>
        )}
        {viewMode === 'mappa' && areaMode === 'occupati' && !proportional && (
          <p className="notice" role="note">
            <strong>Area non proporzionale agli occupati.</strong> ISTAT pubblica gli occupati solo per grande
            gruppo: qui lo spazio del gruppo è diviso in parti uguali tra le sue unità professionali.
          </p>
        )}
        {viewMode === 'mappa' && areaMode === 'unita' && <p className="notice notice-quiet">Area = numero di unità professionali.</p>}
      </div>
      <div className={`app-main${selected ? ' has-detail' : ''}${profileOpen ? ' has-profile' : ''}`}>
        {profileOpen && (
          <ProfilePanel atlas={atlas} results={results} criteria={criteria.criteria} onClose={() => setProfileOpen(false)} />
        )}
        <main className="app-map">
          {viewMode === 'universo' ? (
            <Universe atlas={atlas} color={color} onHover={onHover} current={profileState.currentUnit} />
          ) : viewMode === 'mappa' ? (
            <Treemap atlas={atlas} color={color} onHover={onHover} current={profileState.currentUnit} />
          ) : viewMode === 'dispersione' ? (
            <Scatter atlas={atlas} color={color} onHover={onHover} current={profileState.currentUnit} />
          ) : (
            <TreeView atlas={atlas} color={color} />
          )}
          <Legend color={color} atlas={atlas} compat={useCompat} />
        </main>
        {selected && <Detail atlas={atlas} code={selected} />}
      </div>
      {introOpen && <Intro onClose={() => setIntroOpen(false)} />}
      {showMethod && <Methodology atlas={atlas} onClose={closeMethod} />}
      <a className="method-link" href="#/metodologia">
        Metodologia e fonti
      </a>
      {hover && <Tooltip atlas={atlas} p={hover.p} x={hover.x} y={hover.y} color={color} />}
    </div>
  )
}
