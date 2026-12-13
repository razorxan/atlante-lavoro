# 01: Gerarchia CP2021 e occupati navigabili in treemap

**What to build:** la pipeline produce un bundle con le 1.502 professioni CP2021 (5 livelli, nomi, descrizioni, denominazioni) e gli occupati RCFL 2025 per grande gruppo (con sesso, ripartizione, serie 2018–2025). L'app mostra la treemap a tutto schermo con area = occupati al livello 1, drill-down fino alle UP, breadcrumb, avviso quando l'area non è più proporzionale.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `build_bundle` sugli snapshot reali produce 9/40/130/510/813 nodi, ognuno con parent valido
- [x] Totale occupati 2025 = 24.117 migliaia (ISTAT); somma dei 9 GG entro ±5 migliaia (arrotondamenti)
- [x] Nessun valore di occupati sotto il livello 1
- [x] Treemap: click entra nel nodo, breadcrumb e tasto indietro risalgono
- [x] Avviso "area non proporzionale" sotto il livello 1 in modalità occupati
