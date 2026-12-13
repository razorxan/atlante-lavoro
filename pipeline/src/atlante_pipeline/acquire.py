"""Acquisizione delle fonti ufficiali nell'archivio raw.

Uso:  uv run python -m atlante_pipeline.acquire [istat-cp2021|istat-occupati|ilo-genai|eurostat-ses|inapp-icp|all]

Ogni fonte scrive uno snapshot datato in data/raw/<source_id>/<YYYY-MM-DD>/.
"""

from __future__ import annotations

import sys
import time

import polars as pl

from .raw_store import Snapshot, latest_snapshot, new_client, today

SDMX_CSV = {"Accept": "application/vnd.sdmx.data+csv;version=1.0.0"}
ISTAT_SDMX = "https://esploradati.istat.it/SDMXWS/rest"


def istat_cp2021(client: None) -> Snapshot:
    s = Snapshot("istat-cp2021", today())
    s.fetch(client, "CP2021.xlsx", "https://www.istat.it/wp-content/uploads/2011/03/CP2021.xlsx")
    s.fetch(
        client,
        "raccordo-ISCO08_III-Cp2021_V.xlsx",
        "https://www.istat.it/wp-content/uploads/2011/03/raccordo-ISCO08_III-Cp2021_V.xlsx",
    )
    s.fetch(
        client,
        "raccordoCp2011_III-Cp2021_V.xlsx",
        "https://www.istat.it/wp-content/uploads/2011/03/raccordoCp2011_III-Cp2021_V.xlsx",
    )
    # Voci professionali (6° livello) dall'API INAPP, chiavi CP2021
    s.fetch(
        client,
        "inapp_classificazione_flag2.json",
        "https://api.inapp.org/professioni/search.php?idFamiglia=1&idIndice=1&flag=2",
    )
    return s


def istat_occupati(client: None) -> Snapshot:
    """RCFL: occupati per grande gruppo professionale × sesso × ripartizione, annuali e trimestrali."""
    s = Snapshot("istat-rcfl-occupati-professione", today())
    key = "IT+ITC+ITD+ITE+ITFG..Y15-89.99.TOTAL.0010.0010...99..9.9"
    for freq in ("A", "Q"):
        s.fetch(
            client,
            f"DCCV_OCCUPATIT1_14_{freq}.csv",
            f"{ISTAT_SDMX}/data/IT1,150_938_DF_DCCV_OCCUPATIT1_14,1.0/{freq}.{key}?startPeriod=2004",
            headers=SDMX_CSV,
        )
    s.fetch(
        client,
        "dsd.xml",
        f"{ISTAT_SDMX}/dataflow/IT1/150_938_DF_DCCV_OCCUPATIT1_14/1.0?references=all&detail=full",
    )
    return s


def ilo_genai(client: None) -> Snapshot:
    s = Snapshot("ilo-genai-exposure", today())
    base = "https://raw.githubusercontent.com/pgmyrek/2025_GenAI_scores_ISCO08/main/"
    s.fetch(client, "Final_Scores_ISCO08_Gmyrek_et_al_2025.xlsx", base + "Final_Scores_ISCO08_Gmyrek_et_al_2025.xlsx")
    s.fetch(client, "LICENSE", base + "LICENSE")
    s.fetch(client, "README.md", base + "README.md")
    return s


def eurostat_ses(client: None) -> Snapshot:
    s = Snapshot("eurostat-ses-2022", today())
    base = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
    for ds in ("earn_ses22_14", "earn_ses22_21", "earn_ses22_28"):
        s.fetch(client, f"{ds}_IT.json", f"{base}{ds}?geo=IT&lang=en")
    return s


# Dataset dell'Indagine Campionaria sulle Professioni (vedi docs/research/data-sources.md §1.5)
ICP_DATASETS = {
    6: "condizioni di lavoro (dettaglio)",
    21: "condizioni di lavoro (sintesi)",
    2: "conoscenze",
    3: "skill",
    4: "attitudini",
    5: "attività generalizzate",
    7: "valori",
    8: "stili di lavoro",
    22: "RIASEC",
    1: "compiti",
}


def inapp_icp(client: None, delay: float = 0.25) -> Snapshot:
    """Descrittori ICP per ogni unità professionale. Riprendibile: salta i file già scaricati."""
    cp = latest_snapshot("istat-cp2021")
    ups = pl.read_excel(cp.path("CP2021.xlsx"), sheet_name="quinto_digit")["cod_5"].to_list()
    # Lo snapshot ICP riusa l'ultimo esistente se è di oggi o se è incompleto: evita doppioni a cavallo di mezzanotte
    try:
        s = latest_snapshot("inapp-icp")
    except FileNotFoundError:
        s = Snapshot("inapp-icp", today())
    todo = [(up, ds) for up in ups for ds in ICP_DATASETS if not s.has(f"{up}/ds{ds}.json")]
    todo += [(up, "eqf") for up in ups if not s.has(f"{up}/eqf.json")]
    print(f"inapp-icp: {len(todo)} richieste da fare su {len(ups)} unità professionali", flush=True)
    for i, (up, ds) in enumerate(todo):
        if ds == "eqf":
            url = f"https://api.inapp.org/professioni/search.php?codice={up}&flag=33"
            name = f"{up}/eqf.json"
        else:
            url = f"https://api.inapp.org/professioni/survey.php?codice={up}&idDataset={ds}"
            name = f"{up}/ds{ds}.json"
        try:
            s.fetch(client, name, url)
        except RuntimeError as e:
            print("ERRORE", e, flush=True)
        if i % 200 == 0:
            print(f"  {i}/{len(todo)}", flush=True)
        time.sleep(delay)
    missing = [(up, ds) for up in ups for ds in [*ICP_DATASETS, "eqf"]
               if not s.has(f"{up}/{'eqf' if ds == 'eqf' else f'ds{ds}'}.json")]
    if missing:
        print(f"inapp-icp: {len(missing)} file mancanti, snapshot NON chiuso: rieseguire", flush=True)
    else:
        s.mark_complete()
    return s


SOURCES = {
    "istat-cp2021": istat_cp2021,
    "istat-occupati": istat_occupati,
    "ilo-genai": ilo_genai,
    "eurostat-ses": eurostat_ses,
    "inapp-icp": inapp_icp,
}


def main(argv: list[str]) -> None:
    targets = argv or ["all"]
    if "all" in targets:
        targets = list(SOURCES)
    client = new_client()
    for t in targets:
        snap = SOURCES[t](client)
        if t != "inapp-icp":  # le fonti a download singolo sono complete appena scaricate
            snap.mark_complete()
        print(f"{t}: {snap.dir}{'' if snap.complete else ' (incompleto)'}")


if __name__ == "__main__":
    main(sys.argv[1:])
