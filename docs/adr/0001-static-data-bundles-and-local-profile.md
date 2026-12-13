# Bundle di dati statici e profilo elaborato in locale

Per la prima fase non c'è backend: una pipeline Python (Polars) scarica le fonti ufficiali in `data/raw/` (immutabili, con checksum e data di acquisizione), le normalizza in Parquet versionati e pubblica un **bundle** JSON compatto (gerarchia CP2021 + metriche con provenienza) servito come file statico. Il frontend (React + TypeScript + D3) carica il bundle ed esegue in locale filtri, matching e scenari.

Motivi: l'universo è piccolo (~800 unità professionali × qualche centinaio di metriche: pochi MB), le fonti si aggiornano al più trimestralmente, e il profilo personale contiene dati sensibili (reddito, famiglia, capitale) che così non lasciano mai il dispositivo: privato per costruzione, cancellabile svuotando lo storage locale. PostgreSQL/PostGIS e un'API server diventano necessari solo con microdati non pubblicabili o ricerca semantica lato server; il bundle è il contratto che un'API futura dovrà rispettare.

## Considered Options

- PostgreSQL + API: infrastruttura prematura per dati aggregati pubblici, e costringerebbe a inviare il profilo al server.
- DuckDB-WASM nel browser: utile se il bundle crescerà oltre ~20 MB; per ora JSON è più semplice.
