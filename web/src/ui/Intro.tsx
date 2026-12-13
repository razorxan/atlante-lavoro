import { useEffect, useRef } from 'react'
import { useView } from '../state/store'
import './intro.css'

export const INTRO_SEEN_KEY = 'atlante-intro-vista'

/**
 * Benvenuto: spiega in tre passi da dove partire. Compare alla prima visita
 * e si riapre dal pulsante «Come si usa». Ogni passo porta direttamente all'azione.
 */
export function Intro({ onClose }: { onClose: () => void }) {
  const { setProfileOpen, setViewMode, setFocus, select } = useView()
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus(), [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])

  const close = () => {
    localStorage.setItem(INTRO_SEEN_KEY, '1')
    onClose()
  }

  return (
    <div className="intro-backdrop" onClick={close}>
      <section className="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="intro-title">Tutte le professioni italiane, in un universo</h2>
        <p className="intro-lead">
          Ogni stella è una professione, e stelle vicine hanno giornate di lavoro simili. Dati ufficiali ISTAT, INAPP,
          Eurostat e ILO, con la fonte sempre indicata.
        </p>
        <ol className="intro-steps">
          <li>
            <span className="intro-n">1</span>
            <div>
              <h3>Esplora</h3>
              <p>
                Trascina per ruotare, usa la rotella per avvicinarti, clicca una stella per aprirne la scheda: cosa si fa,
                quanto si guadagna in media, com'è la giornata, e quali sono le professioni più simili. La vista
                «Mappa» mostra invece quante persone lavorano in ogni gruppo.
              </p>
              <button
                ref={first}
                className="btn"
                onClick={() => {
                  setViewMode('universo')
                  setFocus(null)
                  select(null)
                  close()
                }}
              >
                Esplora l'universo
              </button>
            </div>
          </li>
          <li>
            <span className="intro-n">2</span>
            <div>
              <h3>Cerca un mestiere</h3>
              <p>Scrivi nella casella in alto, ad esempio «infermiere» o «pasticciere», e premi Invio.</p>
              <button
                className="btn"
                onClick={() => {
                  close()
                  requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.toolbar-search input')?.focus())
                }}
              >
                Cerca una professione
              </button>
            </div>
          </li>
          <li>
            <span className="intro-n">3</span>
            <div>
              <h3>Trova il tuo posto</h3>
              <p>
                Indica cosa vuoi di più o di meno (lavoro all'aperto, stare seduti, autonomia, retribuzione…). Ottieni una
                classifica spiegata e le stelle si colorano: <span className="intro-blue">blu</span> se ti somiglia,{' '}
                <span className="intro-red">rosso</span> se è l'opposto. Il profilo resta solo nel tuo browser.
              </p>
              <button
                className="btn-primary"
                onClick={() => {
                  setProfileOpen(true)
                  close()
                }}
              >
                Trova il tuo posto
              </button>
            </div>
          </li>
        </ol>
        <p className="intro-foot">
          Il menu <b>Colore</b> cambia cosa indica il colore. Nella mappa il tratteggio, nell'universo il grigio scuro = dato non disponibile (mai zero).
        </p>
        <button className="intro-close" onClick={close} aria-label="Chiudi">
          ×
        </button>
      </section>
    </div>
  )
}
