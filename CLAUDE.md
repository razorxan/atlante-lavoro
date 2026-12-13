# Atlante del lavoro italiano

Atlante interattivo, statistico e multidimensionale del mondo del lavoro italiano, organizzato per professione (classificazione ISTAT CP2021).

Regole non negoziabili (integrità statistica):
- Nessun dato sintetico al posto di dati reali. Dati dimostrativi solo in fixture di test, marcati come tali.
- Ogni metrica porta la sua provenienza (fonte, dataset, anno, popolazione, granularità, trasformazioni).
- Un dato mancante è "non disponibile", mai zero e mai penalizzante nel matching.
- Non derivare distribuzioni da medie.

## Agent skills

### Issue tracker

Issue e spec sono file markdown locali in `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Etichette canoniche di default (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` e `docs/adr/` alla radice. See `docs/agents/domain.md`.
