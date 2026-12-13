"""Assemblaggio del bundle e controlli di qualità.

Uso:  uv run python -m atlante_pipeline.build   → web/public/data/bundle.json
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

import polars as pl

from . import normalize as N
from .raw_store import REPO_ROOT, latest_snapshot

BUNDLE_VERSION = "0.1.0"
OUT = REPO_ROOT / "web" / "public" / "data" / "bundle.json"
REFERENCE_YEAR = "2025"


class QualityError(Exception):
    pass


def _retrieved(snap) -> str:
    m = snap.manifest()
    return min(r["retrieved_at"] for r in m.values()) if m else snap.snapshot


def build_bundle() -> dict:
    cp = latest_snapshot("istat-cp2021")
    rcfl = latest_snapshot("istat-rcfl-occupati-professione")

    hierarchy = N.cp2021_hierarchy(cp)
    denominations = N.cp2021_denominations(cp)
    employment = N.rcfl_employment(rcfl)

    sources = {
        "istat-cp2021": {
            "id": "istat-cp2021",
            "publisher": "ISTAT",
            "dataset": "Classificazione delle professioni CP2021",
            "url": "https://www.istat.it/classificazione/classificazione-delle-professioni/",
            "license": "CC BY 4.0",
            "referencePeriod": "CP2021",
            "population": "—",
            "nativeLevel": 5,
            "geography": "—",
            "methodology": "Classificazione ufficiale a 5 livelli; le denominazioni (6° livello) provengono dall'API INAPP che pubblica la stessa classificazione.",
            "limitations": ["Le denominazioni sono esemplificative, non esaustive, e non hanno statistiche proprie."],
            "transformations": [
                "Nomi dei grandi gruppi convertiti da maiuscolo a maiuscola iniziale.",
                "Rimosso il punto finale da codici con refuso nel file ufficiale (es. '5.5.5.').",
            ],
            "retrievedAt": _retrieved(cp),
        },
        "istat-rcfl": {
            "id": "istat-rcfl",
            "publisher": "ISTAT",
            "dataset": "Rilevazione sulle forze di lavoro — Occupati per professione (DCCV_OCCUPATIT1_14)",
            "url": "https://esploradati.istat.it/databrowser/#/it/dw/categories/IT1,Z0500LAB,1.0/LAB_OFFER/LAB_OFF_EMPLOY/IT1,150_938_DF_DCCV_OCCUPATIT1_14,1.0",
            "license": "CC BY 4.0",
            "referencePeriod": REFERENCE_YEAR,
            "population": "Occupati di 15–89 anni residenti in famiglia",
            "nativeLevel": 1,
            "geography": "Italia e ripartizioni (Nord-ovest e Nord-est accorpati come 'Nord' nella fonte: ITC)",
            "methodology": "Stime campionarie trimestrali e medie annue della RCFL secondo il regolamento UE 2019/1700 (dal 2021); serie precedenti ricostruite da ISTAT.",
            "limitations": [
                "Pubblicato solo per grande gruppo professionale: sotto il 1° livello gli occupati non sono disponibili apertamente.",
                "Serie per grande gruppo disponibile dal 2018 secondo il regolamento attuale (2018–2020 ricostruiti da ISTAT); le serie precedenti appartengono al vecchio regolamento e non sono confrontabili direttamente.",
                "Stime campionarie: errori campionari non pubblicati in questo dataset.",
            ],
            "transformations": ["Codici aggregati RCFL (101, 102, …) ricondotti ai grandi gruppi CP 1–9."],
            "retrievedAt": _retrieved(rcfl),
        },
    }

    metrics = {
        "occupati": {
            "id": "occupati", "label": "Occupati", "unit": "migliaia", "sourceId": "istat-rcfl",
            "status": "observed", "family": "occupazione",
            "description": f"Media annua {REFERENCE_YEAR} degli occupati.",
        },
        "occupati_donne": {
            "id": "occupati_donne", "label": "Occupate (donne)", "unit": "migliaia", "sourceId": "istat-rcfl",
            "status": "observed", "family": "occupazione",
            "description": f"Media annua {REFERENCE_YEAR} delle occupate.",
        },
        "quota_donne": {
            "id": "quota_donne", "label": "Quota di donne", "unit": "%", "sourceId": "istat-rcfl",
            "status": "derived", "family": "occupazione",
            "description": "Occupate / occupati totali del grande gruppo.",
        },
        "quota_occupati": {
            "id": "quota_occupati", "label": "Quota sul totale degli occupati", "unit": "%", "sourceId": "istat-rcfl",
            "status": "derived", "family": "occupazione",
            "description": "Occupati del grande gruppo / totale occupati.",
        },
    }

    annual = employment.filter(pl.col("freq") == "A")
    it_year = annual.filter((pl.col("area") == "IT") & (pl.col("period") == REFERENCE_YEAR))
    total = it_year.filter((pl.col("code") == "TOTAL") & (pl.col("sex") == "T"))["value"].item()

    by_group = {
        r["code"]: r
        for r in it_year.pivot(on="sex", index="code", values="value").to_dicts()
    }

    examples: dict[str, list[str]] = {}
    for r in denominations.iter_rows(named=True):
        examples.setdefault(r["unit"], []).append(r["denomination"])

    professions = []
    for r in hierarchy.iter_rows(named=True):
        p = {
            "code": r["code"], "level": r["level"], "name": r["name"],
            "parent": r["parent"], "description": r["description"], "metrics": {},
        }
        if r["code"] in examples:
            p["examples"] = examples[r["code"]]
        if r["level"] == 1:
            g = by_group[r["code"]]
            p["metrics"] = {
                "occupati": {"v": g["T"]},
                "occupati_donne": {"v": g["F"]},
                "quota_donne": {"v": round(100 * g["F"] / g["T"], 2)},
                "quota_occupati": {"v": round(100 * g["T"] / total, 2)},
            }
            series = annual.filter((pl.col("code") == r["code"]) & (pl.col("sex") == "T"))
            p["series"] = {
                "occupati": [
                    {"t": s["period"], "v": s["value"]}
                    for s in series.filter(pl.col("area") == "IT").iter_rows(named=True)
                ],
            }
            areas = annual.filter(
                (pl.col("code") == r["code"]) & (pl.col("sex") == "T")
                & (pl.col("period") == REFERENCE_YEAR) & (pl.col("area") != "IT")
            )
            p["byArea"] = {s["area"]: s["value"] for s in areas.iter_rows(named=True)}
        professions.append(p)

    bundle = {
        "version": BUNDLE_VERSION,
        "builtAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "classification": "CP2021",
        "referenceYear": REFERENCE_YEAR,
        "totals": {"occupati": total},
        "sources": sources,
        "metrics": metrics,
        "professions": professions,
    }
    quality_checks(bundle)
    return bundle


def quality_checks(bundle: dict) -> None:
    profs = bundle["professions"]
    codes = {p["code"] for p in profs}
    for p in profs:
        if p["parent"] is not None and p["parent"] not in codes:
            raise QualityError(f"{p['code']}: parent {p['parent']} inesistente")
        for k, v in p["metrics"].items():
            if k not in bundle["metrics"]:
                raise QualityError(f"{p['code']}: metrica {k} non dichiarata")
            if v.get("v") is None:
                raise QualityError(f"{p['code']}: {k} senza valore (usare l'assenza della chiave)")
    gg_sum = sum(p["metrics"]["occupati"]["v"] for p in profs if p["level"] == 1)
    if abs(gg_sum - bundle["totals"]["occupati"]) > 5:
        raise QualityError(f"somma grandi gruppi {gg_sum} ≠ totale {bundle['totals']['occupati']}")


def main() -> None:
    b = build_bundle()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(b, ensure_ascii=False, separators=(",", ":")))
    print(f"bundle {b['version']}: {len(b['professions'])} professioni → {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
    sys.exit(0)
