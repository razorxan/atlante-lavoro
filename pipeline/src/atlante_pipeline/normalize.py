"""Normalizzazione: una funzione per fonte, dal raw snapshot a tabelle tipizzate.

Nessuna funzione qui inventa valori: le righe assenti nella fonte restano assenti.
"""

from __future__ import annotations

import json
import math

import polars as pl

from .raw_store import Snapshot

LEVEL_SHEETS = ["primo_digit", "secondo_digit", "terzo_digit", "quarto_digit", "quinto_digit"]


def _read_inapp_json(path) -> object:
    # L'API INAPP antepone spazi/BOM al JSON e dichiara text/plain
    text = path.read_text(encoding="utf-8-sig").strip()
    return json.loads(text) if text else None


def cp2021_hierarchy(snap: Snapshot) -> pl.DataFrame:
    """code, level, name, parent, description: 1.502 righe."""
    frames = []
    for level, sheet in enumerate(LEVEL_SHEETS, start=1):
        df = pl.read_excel(snap.path("CP2021.xlsx"), sheet_name=sheet)
        df = df.select(
            # Il file ufficiale contiene refusi come "5.5.5." (punto finale): li togliamo
            pl.col(f"cod_{level}").cast(pl.Utf8).str.strip_chars().str.strip_chars_end(".").alias("code"),
            pl.col(f"nome_{level}").str.strip_chars().alias("name"),
            pl.col(f"descr_{level}").str.strip_chars().alias("description"),
        ).with_columns(level=pl.lit(level))
        frames.append(df)
    out = pl.concat(frames).with_columns(
        parent=pl.when(pl.col("level") > 1)
        .then(pl.col("code").str.replace(r"\.[^.]+$", ""))
        .otherwise(None)
    )
    # I nomi dei grandi gruppi sono in maiuscolo nel file: li riportiamo in forma leggibile
    out = out.with_columns(
        name=pl.when(pl.col("level") == 1)
        .then(pl.col("name").str.to_lowercase().str.slice(0, 1).str.to_uppercase() + pl.col("name").str.to_lowercase().str.slice(1))
        .otherwise(pl.col("name"))
    )
    return out.select("code", "level", "name", "parent", "description")


def cp2021_denominations(snap: Snapshot) -> pl.DataFrame:
    """unit (codice dell'unità professionale), denomination: voci professionali di 6° livello dall'API INAPP."""
    j = _read_inapp_json(snap.path("inapp_classificazione_flag2.json"))
    rows = [
        (h["_source"]["fkLivello"], h["_source"]["nome"].strip())
        for h in j["hits"]["hits"]
        if h["_source"]["pkLivello"].count(".") == 5
    ]
    return pl.DataFrame(rows, schema=["unit", "denomination"], orient="row")


def isco_crosswalk(snap: Snapshot) -> pl.DataFrame:
    """unit (unità professionale CP2021) -> isco3 (raccordo ufficiale ISTAT, univoco per unità)."""
    df = pl.read_excel(snap.path("raccordo-ISCO08_III-Cp2021_V.xlsx"))
    return df.select(
        pl.col("codice CP2021").cast(pl.Utf8).str.strip_chars().alias("unit"),
        pl.col("codice Isco 08").cast(pl.Utf8).str.strip_chars().str.zfill(3).alias("isco3"),
        pl.col("nome Isco 08").alias("isco3_name"),
    )


# Codici CL_PROFESSIONE1 dell'RCFL che coincidono con un grande gruppo CP
RCFL_TO_MAJOR_GROUP = {
    "101": "1", "102": "2", "103": "3", "201": "4", "202": "5",
    "301": "6", "302": "7", "40": "8", "50": "9",
}
SEX = {"9": "T", "1": "M", "2": "F"}
AREA = {"IT": "IT", "ITC": "Nord", "ITD": "Nord-est", "ITE": "Centro", "ITFG": "Mezzogiorno"}


def rcfl_employment(snap: Snapshot) -> pl.DataFrame:
    """code (grande gruppo o TOTAL), sex, area, period, freq, value (migliaia)."""
    frames = []
    for freq in ("A", "Q"):
        df = pl.read_csv(snap.path(f"DCCV_OCCUPATIT1_14_{freq}.csv"), infer_schema_length=0)
        frames.append(df)
    df = pl.concat(frames, how="diagonal")
    # Solo righe totali sulle altre dimensioni: il filtro della query le fissa già, lo verifichiamo
    for col, val in {"AGE": "Y15-89", "POSIZ_PROF": "9", "CITIZENSHIP": "TOTAL"}.items():
        assert df[col].unique().to_list() == [val], f"dimensione {col} inattesa"
    mapping = {**RCFL_TO_MAJOR_GROUP, "99": "TOTAL"}
    return (
        df.filter(pl.col("OCCUPATION_2011").is_in(list(mapping)))
        .select(
            pl.col("OCCUPATION_2011").replace_strict(mapping).alias("code"),
            pl.col("SEX").replace_strict(SEX).alias("sex"),
            pl.col("REF_AREA").replace_strict(AREA).alias("area"),
            pl.col("TIME_PERIOD").alias("period"),
            pl.col("FREQ").alias("freq"),
            pl.col("OBS_VALUE").cast(pl.Float64).alias("value"),
        )
        .sort("code", "freq", "period")
    )


def _jsonstat_rows(path) -> list[dict]:
    """JSON-stat 2.0 (Eurostat) → righe {dim: code, ..., value, status}."""
    import itertools

    j = json.loads(path.read_text())
    ids, size = j["id"], j["size"]
    cats = [sorted(j["dimension"][d]["category"]["index"].items(), key=lambda x: x[1]) for d in ids]
    rows = []
    for combo in itertools.product(*cats):
        idx = 0
        for (_, i), s in zip(combo, size):
            idx = idx * s + i
        v = j["value"].get(str(idx))
        if v is None:
            continue
        row = dict(zip(ids, (c for c, _ in combo)))
        row["value"] = v
        row["status"] = j.get("status", {}).get(str(idx))
        rows.append(row)
    return rows


def ses_by_isco1(snap: Snapshot) -> pl.DataFrame:
    """isco1 (OC1..OC9, OC0), annual (EUR), hourly (EUR): totale sessi ed età, imprese ≥10 addetti."""
    out = {}
    for name, col in (("earn_ses22_28_IT.json", "annual"), ("earn_ses22_14_IT.json", "hourly")):
        for r in _jsonstat_rows(snap.path(name)):
            if (
                r["sex"] == "T" and r["age"] == "TOTAL" and r["indic_se"] == "ERN"
                and r["unit"] == "EUR" and r["sizeclas"] == "GE10"
                and r["isco08"].startswith("OC") and len(r["isco08"]) == 3
            ):
                out.setdefault(r["isco08"], {})[col] = float(r["value"])
    return pl.DataFrame([{"isco1": k, **v} for k, v in sorted(out.items())])


def ilo_genai_by_isco3(snap: Snapshot) -> pl.DataFrame:
    """isco3, genai (media non ponderata dei mean_score_2025 delle occupazioni ISCO-4), n_isco4."""
    df = pl.read_excel(snap.path("Final_Scores_ISCO08_Gmyrek_et_al_2025.xlsx"))
    occ = df.select(pl.col("ISCO_08").cast(pl.Utf8).alias("isco4"), "mean_score_2025").unique().sort("isco4")
    # Media calcolata in Python con fsum: esatta e indipendente dall'ordine (il group_by parallelo
    # di Polars somma in ordine variabile e su valori al limite cambiava il terzo decimale).
    groups: dict[str, list[float]] = {}
    for isco4, score in occ.iter_rows():
        groups.setdefault(isco4[:3], []).append(score)
    return pl.DataFrame(
        {
            "isco3": list(groups),
            "genai": [math.fsum(v) / len(v) for v in groups.values()],
            "n_isco4": [len(v) for v in groups.values()],
        }
    ).sort("isco3")


def icp_items(snap: Snapshot, datasets: tuple[int, ...] = (6, 7, 8, 21)) -> pl.DataFrame:
    """unit, dataset, item, value (0–100 'importanza'), label, question.

    Un'unità professionale senza file o con risposta vuota non produce righe: resta "non disponibile".
    """
    rows = []
    for unit_dir in sorted(p for p in snap.dir.iterdir() if p.is_dir()):
        for ds in datasets:
            f = unit_dir / f"ds{ds}.json"
            if not f.exists():
                continue
            data = _read_inapp_json(f)
            if not isinstance(data, dict):
                continue
            for item, rec in data.items():
                if "importanza" not in rec:
                    continue
                label = (rec.get("label") or [{}])[0]
                rows.append({
                    "unit": unit_dir.name, "dataset": ds, "item": item,
                    "value": float(rec["importanza"]),
                    "label": (label.get("descDimensione") or "").strip(),
                    "question": (label.get("longDescDimensione") or "").strip(),
                })
    schema = {"unit": pl.Utf8, "dataset": pl.Int64, "item": pl.Utf8, "value": pl.Float64, "label": pl.Utf8, "question": pl.Utf8}
    return pl.DataFrame(rows, schema=schema)


def icp_riasec(snap: Snapshot) -> dict[str, list[str]]:
    """unit -> codici Holland in ordine di rilevanza (1 Realistico … 6 Convenzionale)."""
    out = {}
    for unit_dir in sorted(p for p in snap.dir.iterdir() if p.is_dir()):
        f = unit_dir / "ds22.json"
        if f.exists():
            data = _read_inapp_json(f)
            if isinstance(data, dict) and data:
                out[unit_dir.name] = list(data.keys())
    return out


def inapp_eqf(snap: Snapshot) -> pl.DataFrame:
    """unit, eqf, conoscenza, abilita, competenza (livelli EQF assegnati dal modello INAPP)."""
    rows = []
    for unit_dir in sorted(p for p in snap.dir.iterdir() if p.is_dir()):
        f = unit_dir / "eqf.json"
        if not f.exists():
            continue
        data = _read_inapp_json(f)
        # eqf "0" è il codice INAPP per "non disponibile" (es. tutto il 1° grande gruppo): non è un livello
        if isinstance(data, list) and data and int(data[0].get("eqf") or 0) >= 1:
            r = data[0]
            rows.append({
                "unit": unit_dir.name, "eqf": int(r["eqf"]),
                "conoscenza": int(r["conoscenza"]), "abilita": int(r["abilita"]), "competenza": int(r["competenza"]),
            })
    schema = {"unit": pl.Utf8, "eqf": pl.Int64, "conoscenza": pl.Int64, "abilita": pl.Int64, "competenza": pl.Int64}
    return pl.DataFrame(rows, schema=schema)
