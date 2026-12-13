"""Normalizzazione: una funzione per fonte, dal raw snapshot a tabelle tipizzate.

Nessuna funzione qui inventa valori: le righe assenti nella fonte restano assenti.
"""

from __future__ import annotations

import json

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
    """unit (codice UP), denomination: voci professionali di 6° livello dall'API INAPP."""
    j = _read_inapp_json(snap.path("inapp_classificazione_flag2.json"))
    rows = [
        (h["_source"]["fkLivello"], h["_source"]["nome"].strip())
        for h in j["hits"]["hits"]
        if h["_source"]["pkLivello"].count(".") == 5
    ]
    return pl.DataFrame(rows, schema=["unit", "denomination"], orient="row")


def isco_crosswalk(snap: Snapshot) -> pl.DataFrame:
    """unit (UP CP2021) -> isco3 (raccordo ufficiale ISTAT, univoco per UP)."""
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
