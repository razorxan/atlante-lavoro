import type { Atlas } from '../data/atlas'
import './methodology.css'

const STATUS: Record<string, string> = {
  observed: 'Osservato: valore pubblicato dalla fonte per quel livello.',
  aggregated: 'Aggregato: valore pubblicato per un gruppo più ampio di un\'altra classificazione e attribuito alle professioni che vi rientrano.',
  derived: 'Derivato: calcolato dall\'atlante o dalla fonte combinando altri valori, con il metodo indicato.',
  inherited: 'Ereditato: valore pubblicato per un gruppo ISCO-08 e attribuito, tramite il raccordo ufficiale ISTAT, a tutte le professioni che vi rientrano.',
  estimated: 'Stimato: stima modellistica.',
}

export function Methodology({ atlas, onClose }: { atlas: Atlas; onClose(): void }) {
  const b = atlas.bundle
  const metrics = Object.values(b.metrics)
  return (
    <div className="method" role="dialog" aria-modal="true" aria-labelledby="method-title">
      <div className="method-inner">
        <button className="detail-close" onClick={onClose} aria-label="Chiudi">
          ×
        </button>
        <h1 id="method-title">Metodologia e fonti</h1>
        <p className="lead">
          L'atlante usa solo dati ufficiali pubblici. Nessun valore è inventato o simulato: quando una fonte non pubblica
          un dato a un certo livello, l'atlante lo mostra come <em>non disponibile</em> e non lo tratta come zero.
          Versione dei dati {b.version}, generata il {new Date(b.builtAt).toLocaleDateString('it-IT')}.
        </p>

        <h2>Cosa si può sapere, e a che livello</h2>
        <table>
          <thead>
            <tr>
              <th>Dimensione</th>
              <th>Livello più fine disponibile apertamente</th>
              <th>Fonte</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Gerarchia, descrizioni, denominazioni</td><td>Unità professionale (813) e denominazioni</td><td>ISTAT CP2021, API INAPP</td></tr>
            <tr><td>Occupati, sesso, ripartizione, serie</td><td>Grande gruppo (9)</td><td>ISTAT RCFL</td></tr>
            <tr><td>Retribuzioni medie (dipendenti)</td><td>Grande gruppo ISCO-08 (1 cifra)</td><td>Eurostat SES 2022</td></tr>
            <tr><td>Condizioni di lavoro, stili, valori, EQF</td><td>Unità professionale</td><td>INAPP ICP</td></tr>
            <tr><td>Esposizione alla GenAI</td><td>ISCO-08 a 3 cifre (via raccordo)</td><td>ILO 2025</td></tr>
            <tr><td>Percentili delle retribuzioni per professione</td><td>Non disponibile</td><td>Solo microdati RCFL per la ricerca (accesso su richiesta)</td></tr>
            <tr><td>Redditi da lavoro autonomo per professione</td><td>Non disponibile</td><td>Le statistiche fiscali non classificano per professione</td></tr>
            <tr><td>Lavoro da remoto, turni</td><td>Non disponibile</td><td>Solo microdati RCFL per la ricerca</td></tr>
            <tr><td>Domanda di assunzioni, difficoltà di reperimento</td><td>Non integrata</td><td>Excelsior: accesso non automatizzabile</td></tr>
          </tbody>
        </table>

        <h2>Stato dei dati</h2>
        <ul>
          {Object.entries(STATUS).map(([k, v]) => (
            <li key={k}>{v}</li>
          ))}
          <li>
            Retribuzioni sui nodi superiori: un solo valore solo se tutte le unità cadono nello stesso grande gruppo
            ISCO; altrimenti si mostra soltanto l'intervallo.
          </li>
          <li>
            Nodi superiori della gerarchia: per le metriche misurate sulle unità professionali si mostra la mediana{' '}
            <strong>non ponderata</strong> delle unità (gli occupati per unità non sono pubblicati), con minimo e massimo.
          </li>
        </ul>

        <h2>Area della mappa</h2>
        <p>
          In modalità «Occupati» l'area dei nove grandi gruppi è proporzionale agli occupati {b.referenceYear}. ISTAT non
          pubblica gli occupati sotto il grande gruppo: all'interno di ciascun gruppo lo spazio è diviso in parti uguali
          tra le unità professionali, e l'interfaccia lo segnala. In modalità «Unità professionali» ogni unità ha la stessa
          area.
        </p>

        <h2>Compatibilità con il profilo</h2>
        <p>
          Il calcolo avviene interamente nel browser ed è deterministico. Un <strong>vincolo</strong> (minimo o massimo su
          una metrica) è soddisfatto, violato o non verificabile; solo la violazione esclude. Una{' '}
          <strong>preferenza</strong> («più» o «meno», con peso 1–3) contribuisce con il rango percentile del valore tra
          tutte le unità professionali che hanno il dato, trasformato in [−1, 1]. Il punteggio è la media pesata dei soli
          contributi disponibili; la copertura dichiara quale quota dei pesi era valutabile. Un dato mancante quindi non
          penalizza né premia: riduce la copertura, che viene mostrata.
        </p>

        <h2>Fonti</h2>
        {Object.values(b.sources).map((s) => (
          <section key={s.id} className="method-source">
            <h3>
              {s.publisher} — {s.dataset}
            </h3>
            <dl>
              <dt>Indirizzo</dt>
              <dd>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.url}
                </a>
              </dd>
              <dt>Licenza</dt>
              <dd>{s.license}</dd>
              <dt>Periodo</dt>
              <dd>{s.referencePeriod}</dd>
              <dt>Popolazione</dt>
              <dd>{s.population}</dd>
              <dt>Livello nativo</dt>
              <dd>{s.nativeGranularity}</dd>
              <dt>Geografia</dt>
              <dd>{s.geography}</dd>
              <dt>Metodo</dt>
              <dd>{s.methodology}</dd>
              <dt>Scaricato</dt>
              <dd>{s.retrievedAt}</dd>
            </dl>
            <div className="method-cols">
              <div>
                <h4>Limiti</h4>
                <ul>
                  {s.limitations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4>Trasformazioni applicate</h4>
                <ul>
                  {s.transformations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
            </div>
            <h4>Metriche</h4>
            <ul className="method-metrics">
              {metrics
                .filter((m) => m.sourceId === s.id)
                .map((m) => (
                  <li key={m.id}>
                    <strong>{m.label}</strong>
                    {m.item && <span className="muted"> · item {m.item}</span>} — {m.description}
                    {m.question && <div className="muted small">«{m.question}»</div>}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
