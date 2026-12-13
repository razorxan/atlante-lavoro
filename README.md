# Atlante del lavoro italiano

Atlante interattivo dell'universo professionale italiano (classificazione ISTAT CP2021), alimentato solo da dati ufficiali pubblici, con provenienza esplicita per ogni valore e un profilo personale che resta nel browser.

## Struttura

- `pipeline/` — Python 3.12 + Polars. Acquisizione delle fonti in un archivio raw immutabile (`data/raw/<fonte>/<data>/` + `manifest.jsonl` con SHA-256), normalizzazione, assemblaggio del bundle con controlli di qualità.
- `web/` — React + TypeScript + D3. Carica `web/public/data/bundle.json` e fa tutto in locale: treemap, scheda, profilo, compatibilità.
- `docs/research/data-sources.md` — ricerca sulle fonti e matrice di disponibilità.
- `docs/adr/` — decisioni architetturali. `GLOSSARY.md` — linguaggio del dominio.
- `.scratch/` — spec e ticket (tracker locale).

## Uso

```sh
# 1. scaricare le fonti (l'API INAPP richiede ~2 ore: 813 professioni × 11 richieste, riprendibile)
cd pipeline
uv run python -m atlante_pipeline.acquire all

# 2. costruire il bundle (fallisce se un controllo di qualità non passa)
uv run python -m atlante_pipeline.build
uv run pytest

# 3. avviare l'app
cd ../web
pnpm install
pnpm dev
pnpm test        # motore di compatibilità
pnpm e2e         # percorso principale nel browser, sul bundle reale
```

## Fonti nella versione attuale

| Fonte | Cosa fornisce | Livello |
|---|---|---|
| ISTAT CP2021 + raccordo ISCO-08 | gerarchia, descrizioni | 5 livelli, 813 unità |
| API INAPP (classificazione) | denominazioni | sotto l'unità |
| ISTAT RCFL `DCCV_OCCUPATIT1_14` | occupati, sesso, ripartizione, serie 2018–2025 | grande gruppo |
| Eurostat SES 2022 | retribuzioni lorde medie annue e orarie dei dipendenti | ISCO-08 1 cifra (ereditate) |
| INAPP Indagine Campionaria sulle Professioni | condizioni di lavoro, stili, valori, RIASEC, EQF | unità professionale |
| ILO WP140 (2025) | esposizione alla GenAI | ISCO-08 3 cifre (ereditata) |

Ciò che non è pubblicato apertamente (occupati sotto il grande gruppo, percentili salariali per professione, redditi autonomi, lavoro da remoto, domanda Excelsior) è mostrato come non disponibile. Vedi la pagina «Metodologia e fonti» nell'app.
