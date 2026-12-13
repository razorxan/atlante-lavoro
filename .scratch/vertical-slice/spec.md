# Spec: vertical slice — Atlante navigabile con dati ufficiali reali

Status: ready-for-agent

## Problem Statement

Una persona che si chiede "quali vite professionali esistono in Italia e quali sono alla mia portata?" oggi trova solo portali di annunci, test di orientamento opachi o tabelle istituzionali sparse tra ISTAT, INAPP ed Eurostat, con classificazioni diverse e senza indicazione di quanto ogni numero sia affidabile. Non può partire dall'insieme di tutti gli occupati e scendere fino alla singola unità professionale, né confrontare in modo onesto reddito, stile di vita e barriere d'ingresso.

## Solution

Una web app che carica un bundle di dati ufficiali (ADR-0001) e permette di:

- esplorare l'intero universo CP2021 (9 grandi gruppi → 813 unità professionali → denominazioni) con una treemap a tutto schermo, drill-down, risalita, ricerca;
- colorare la mappa per una metrica scelta (retribuzione media del gruppo ISCO di raccordo, descrittori INAPP di stile di vita, livello EQF, esposizione alla GenAI);
- aprire una scheda professione con tutte le metriche disponibili, ciascuna con provenienza, stato del dato e limiti;
- costruire un profilo personale (vincoli e preferenze) salvato solo nel browser e vedere l'universo filtrato e ordinato per compatibilità spiegabile.

### Cosa i dati permettono davvero (dalla ricerca, `docs/research/data-sources.md`)

| Dimensione | Fonte | Livello nativo | Come entra nel bundle |
|---|---|---|---|
| Gerarchia, nomi, descrizioni | ISTAT CP2021.xlsx | 5 livelli | osservato |
| Denominazioni (6° livello) | API INAPP (classificazione CP2021) | sotto UP | osservato |
| Occupati, per sesso e ripartizione, serie 2018–2025 (regolamento attuale) | ISTAT RCFL, dataflow `DCCV_OCCUPATIT1_14` | **solo grande gruppo** | osservato al livello 1; sotto: non disponibile |
| Retribuzione lorda media annua/oraria (dipendenti, imprese ≥10 addetti, esclusa PA) | Eurostat SES 2022 | ISCO-08 1 cifra | ereditato su UP via raccordo ISTAT ISCO-3 → ISCO-1; marcato *ereditato* |
| Stile di vita (contesto di lavoro, 57 item 0–100), stili di lavoro, valori, RIASEC, skill, conoscenze | INAPP ICP | UP | osservato (indagine, ~20 intervistati per UP, numerosità non esposta) |
| Livello EQF | API INAPP | UP | derivato (assegnato da un modello INAPP su conoscenze, abilità, competenza) |
| Esposizione alla GenAI | ILO WP140 (2025) | ISCO-08 4 cifre | media non ponderata a ISCO-3, ereditata su UP; marcato *derivato* |

Non disponibili apertamente e quindi assenti (mostrati come tali): occupati sotto il grande gruppo, distribuzioni/percentili salariali per professione, redditi da lavoro autonomo per professione, lavoro da remoto, domanda Excelsior.

## User Stories

1. Come visitatore, voglio vedere all'apertura l'intera popolazione occupata italiana (24,1 milioni nel 2025) divisa nei 9 grandi gruppi con area proporzionale agli occupati, così da capire subito le proporzioni del mondo del lavoro.
2. Come visitatore, voglio cliccare un grande gruppo per entrare nei suoi gruppi, classi, categorie e unità professionali, così da scendere fino al livello che mi interessa.
3. Come visitatore, voglio risalire con un breadcrumb o con il tasto indietro, così da non perdermi.
4. Come visitatore, voglio che la mappa mi dica chiaramente quando l'area non è più proporzionale agli occupati perché ISTAT non pubblica quel dato, così da non leggere numeri che non esistono.
5. Come visitatore, voglio scegliere se l'area rappresenta gli occupati (dove noti) o il numero di unità professionali, così da esplorare anche la varietà e non solo la dimensione.
6. Come visitatore, voglio scegliere la metrica che colora le tessere, così da vedere dove sono il lavoro all'aperto, l'autonomia o le retribuzioni più alte.
7. Come visitatore, voglio che le professioni senza dato per la metrica scelta appaiano tratteggiate e non con il colore del valore minimo, così da non confondere "assente" con "basso".
8. Come visitatore, voglio una legenda che indichi scala, unità, fonte e anno della metrica di colore.
9. Come visitatore, voglio cercare una professione per nome o per denominazione ("pizzaiolo", "sviluppatore") e saltare direttamente al suo nodo.
10. Come visitatore, voglio passare il mouse su una tessera e vedere nome, codice, occupati (se noti) e valore della metrica colore.
11. Come visitatore, voglio aprire la scheda di una professione e leggerne descrizione ufficiale e denominazioni.
12. Come visitatore, nella scheda voglio vedere le metriche raggruppate per famiglia (occupazione, economia, stile di vita, accesso, prospettive).
13. Come visitatore, per ogni metrica voglio vedere fonte, dataset, anno, popolazione, livello nativo e stato del dato (osservato, ereditato, derivato), così da giudicarne l'affidabilità.
14. Come visitatore, voglio capire quando un valore è ereditato da un gruppo più ampio (es. retribuzione media del gruppo ISCO "Professionals"), così da sapere che professioni sorelle avranno lo stesso numero.
15. Come visitatore, voglio vedere per un grande gruppo la serie storica degli occupati 2018–2025 (regolamento attuale, 2018–2020 ricostruiti).
16. Come visitatore, voglio vedere per un grande gruppo la ripartizione per sesso e per ripartizione geografica.
17. Come visitatore, voglio vedere per una professione il profilo di stile di vita come insieme di barre confrontate con la mediana di tutte le unità professionali.
18. Come visitatore, per un nodo non foglia voglio vedere i descrittori come distribuzione (min–mediana–max) delle sue unità professionali, dichiarata come non ponderata per occupati.
19. Come persona che cerca alternative, voglio indicare il mio livello di istruzione attuale e quanto sono disposto a studiare, così che il sistema confronti con il livello EQF richiesto.
20. Come persona che cerca alternative, voglio indicare un reddito minimo, sapendo che il confronto è indicativo perché basato su medie di grandi gruppi.
21. Come persona che cerca alternative, voglio indicare preferenze di stile di vita (es. più lavoro all'aperto, meno tempo davanti a schermi e posta elettronica, più autonomia, meno ripetitività, meno rischio fisico) con un peso ciascuna.
22. Come persona che cerca alternative, voglio marcare una condizione come vincolo non negoziabile invece che come preferenza.
23. Come persona che cerca alternative, voglio indicare la mia professione attuale e vederla evidenziata nella mappa.
24. Come persona che cerca alternative, voglio che la mappa si ricolori per compatibilità e che le professioni escluse dai vincoli si attenuino, in tempo reale mentre muovo i pesi.
25. Come persona che cerca alternative, voglio una lista ordinata di professioni compatibili su tutto l'universo, non solo vicine alla mia attuale.
26. Come persona che cerca alternative, per ogni risultato voglio vedere i motivi di compatibilità, gli elementi incompatibili, i vincoli soddisfatti, violati e non verificabili, e la copertura dei dati.
27. Come persona che cerca alternative, voglio che un dato mancante renda un vincolo "non verificabile" e non lo consideri violato.
28. Come persona che cerca alternative, voglio confrontare la mia professione attuale con un risultato, metrica per metrica.
29. Come persona attenta alla privacy, voglio che il profilo resti nel mio browser e voglio un pulsante che lo cancelli completamente.
30. Come persona attenta alla privacy, voglio che l'app funzioni senza account e senza inviare il profilo a nessun server.
31. Come visitatore, voglio una pagina "Metodologia e fonti" che elenchi tutte le fonti, le trasformazioni e i limiti noti.
32. Come visitatore che usa la tastiera o uno screen reader, voglio navigare la gerarchia anche tramite un albero/elenco accessibile equivalente alla treemap.
33. Come visitatore da mobile, voglio che la mappa occupi lo schermo e che scheda e profilo si aprano come pannelli scorrevoli.
34. Come curatore dei dati, voglio rieseguire la pipeline da uno snapshot raw e ottenere lo stesso bundle, così da garantire la riproducibilità.
35. Come curatore dei dati, voglio che la pipeline fallisca se un controllo di qualità non passa (es. somma dei grandi gruppi diversa dal totale oltre la tolleranza di arrotondamento, codici UP non presenti nel raccordo).

## Implementation Decisions

- **Pipeline** (Python + Polars) in tre stadi: *acquire* (download in archivio raw immutabile con manifest SHA-256), *normalize* (una funzione per fonte che produce tabelle tipizzate), *build* (assemblaggio del bundle + controlli di qualità). Interfaccia pubblica: `build_bundle(snapshots) -> Bundle` più la scrittura del JSON.
- **Modello del bundle**: professioni come lista piatta con `parent`; metriche definite una volta con la propria fonte; valori per professione come mappa sparsa (chiave assente = non disponibile). Un valore può dichiarare `inherited` (da quale classificazione/gruppo proviene) e `agg` per nodi non foglia (distribuzione min/mediana/max delle UP, non ponderata).
- **Occupati** solo sul livello 1. Le aree sotto il livello 1 nella modalità "occupati" suddividono l'area del grande gruppo in parti uguali per unità professionale, con avviso esplicito.
- **Retribuzioni SES**: UP → ISCO-3 (raccordo ufficiale) → ISCO-1 → media annua lorda e oraria (sesso totale, età totale, imprese ≥10). Per nodi CP superiori: valore solo se tutte le UP discendenti cadono nello stesso gruppo ISCO-1, altrimenti intervallo min–max dichiarato.
- **Descrittori ICP**: si conserva la scala 0–100 della fonte. Nessun indice composito nella prima slice: ogni preferenza del profilo punta a uno o più item espliciti (elenco documentato nella pagina metodologia).
- **GenAI ILO**: punteggio medio di esposizione ISCO-4 mediato (non ponderato) a ISCO-3, assegnato alle UP; stato *derivato*.
- **Motore di compatibilità** (TypeScript, puro, nel browser): `evaluate(profile, bundle) -> Compatibility[]`. Per ogni UP: ogni vincolo → soddisfatto/violato/non verificabile; ogni preferenza → contributo in [-1, 1] × peso, calcolato sul percentile dell'item tra le 813 UP; punteggio = media pesata dei contributi *disponibili*; copertura = peso disponibile / peso totale. Le UP con vincoli violati sono escluse; quelle con vincoli non verificabili restano, segnalate.
- **Frontend**: React + TypeScript + D3 (layout treemap e scale), stato globale minimale (nodo corrente, metrica colore, modalità area, profilo). Profilo in `localStorage`, cancellabile.
- **Nessun backend**: il bundle è un file statico.

## Testing Decisions

Un buon test verifica il comportamento osservabile attraverso l'interfaccia pubblica, con valori attesi presi da fonte indipendente (numeri pubblicati, esempi calcolati a mano), non ricalcolati come fa il codice.

Seam scelte (tre, la più alta possibile per ciascun sottosistema):

1. **`build_bundle` sui raw snapshot reali** (pytest): verifica invarianti statistiche e valori noti (es. totale occupati 2025 = 24.117 migliaia come pubblicato; 813 UP; ogni UP ha un parent; nessuna metrica con valore 0 inventato per assenza; retribuzione di una UP di GG2 = valore SES "Professionals").
2. **`evaluate(profile, bundle)`** (vitest) su un bundle di fixture minimo e dichiaratamente fittizio: vincoli soddisfatti/violati/non verificabili, dati mancanti non penalizzanti, ordinamento, spiegazioni.
3. **App nel browser** (Playwright) sul bundle reale: apertura, drill-down fino a una UP, ricerca, cambio metrica, profilo che filtra, cancellazione profilo.

## Out of Scope

Mappa geografica coropletica (i dati per ripartizione esistono solo per grande gruppo: arriverà come vista dedicata), simulatore What If con frontiera di Pareto, ricerca in linguaggio naturale, Excelsior (accesso non automatizzabile), microdati RCFL MFR (accesso su richiesta), redditi da lavoro autonomo, sunburst e diagrammi di relazione.

## Further Notes

- Questioni aperte da portare a INAPP: edizione e anno dell'ICP servita dall'API, metodo di trasformazione in scala 0–100, numerosità per UP.
- La richiesta del file MFR RCFL (CP a 4 cifre con retribuzioni) è la leva principale per aumentare la granularità: richiede un ente di ricerca richiedente.


## Comments

**Dopo la code review (13/12/2026).**
- Aggiunti oltre la spec, perché richiesti dalla visione del progetto (§3 «scatter plot multidimensionali», §5 «professioni con caratteristiche simili / radicalmente differenti»): vista a dispersione coordinata e confronto per somiglianza di stile di vita con la professione attuale. Restano fuori i diagrammi di relazione.
- Il livello EQF è *derivato*, non osservato: lo assegna un modello INAPP.
- Le retribuzioni SES hanno stato *ereditato*; sui nodi misti si pubblica solo l'intervallo.
- Gli indici di sintesi INAPP (metodo non documentato) sono stati esclusi.
- `build_bundle(snapshots)` accetta gli snapshot; `builtAt` è la data dell'ultimo download, quindi la build è deterministica su snapshot chiusi.
