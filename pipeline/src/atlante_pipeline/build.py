"""Assemblaggio del bundle e controlli di qualità.

Uso:  uv run python -m atlante_pipeline.build   → web/public/data/bundle.json

Ogni fonte contribuisce con una funzione `add_<fonte>(ctx)` che dichiara la propria
Source, le proprie MetricDef e i valori sulle professioni al livello in cui la fonte li
pubblica. Le metriche native delle unità professionali vengono poi riassunte sui nodi
superiori (mediana non ponderata, min, max), dichiarandolo.
"""

from __future__ import annotations

import json
import statistics
import sys
from dataclasses import dataclass, field

import polars as pl

from . import normalize as N
from .raw_store import REPO_ROOT, Snapshot, latest_snapshot

BUNDLE_VERSION = "0.2.0"
OUT = REPO_ROOT / "web" / "public" / "data" / "bundle.json"
REFERENCE_YEAR = "2025"


class QualityError(Exception):
    pass


def _retrieved(snap: Snapshot) -> str:
    m = snap.manifest()
    return min(r["retrieved_at"] for r in m.values()) if m else snap.snapshot


@dataclass
class Ctx:
    professions: dict[str, dict]
    sources: dict[str, dict] = field(default_factory=dict)
    metrics: dict[str, dict] = field(default_factory=dict)
    totals: dict = field(default_factory=dict)
    #: metriche definite sulle unità professionali, da riassumere sui livelli superiori
    unit_metrics: list[str] = field(default_factory=list)

    @property
    def units(self) -> list[dict]:
        return [p for p in self.professions.values() if p["level"] == 5]

    def metric(self, id: str, *, unit_level: bool = False, **kw) -> None:
        self.metrics[id] = {"id": id, **kw}
        if unit_level:
            self.unit_metrics.append(id)


# --------------------------------------------------------------------------- CP2021


def add_cp2021(snap: Snapshot) -> Ctx:
    hierarchy = N.cp2021_hierarchy(snap)
    examples: dict[str, list[str]] = {}
    for r in N.cp2021_denominations(snap).iter_rows(named=True):
        examples.setdefault(r["unit"], []).append(r["denomination"])
    crosswalk = {r["unit"]: r for r in N.isco_crosswalk(snap).iter_rows(named=True)}

    professions = {}
    for r in hierarchy.iter_rows(named=True):
        p = {
            "code": r["code"], "level": r["level"], "name": r["name"],
            "parent": r["parent"], "description": r["description"], "metrics": {},
        }
        if r["code"] in examples:
            p["examples"] = examples[r["code"]]
        if r["level"] == 5:
            x = crosswalk.get(r["code"])
            if x is None:
                raise QualityError(f"{r['code']}: unità professionale assente dal raccordo ISCO-08")
            p["isco3"] = x["isco3"]
            p["isco3Name"] = x["isco3_name"]
        professions[r["code"]] = p

    ctx = Ctx(professions)
    ctx.sources["istat-cp2021"] = {
        "id": "istat-cp2021",
        "publisher": "ISTAT",
        "dataset": "Classificazione delle professioni CP2021 e raccordo ISCO-08 (3 cifre) ↔ CP2021 (5 cifre)",
        "url": "https://www.istat.it/classificazione/classificazione-delle-professioni/",
        "license": "CC BY 4.0",
        "referencePeriod": "CP2021",
        "population": "—",
        "nativeGranularity": "CP2021, 5 livelli fino all'unità professionale",
        "geography": "—",
        "methodology": "Classificazione ufficiale a 5 livelli; le denominazioni (6° livello) provengono dall'API INAPP che pubblica la stessa classificazione.",
        "limitations": [
            "Le denominazioni sono esemplificative, non esaustive, e non hanno statistiche proprie.",
            "Il raccordo ufficiale con ISCO-08 esiste solo a 3 cifre ISCO: ogni unità professionale cade in un solo gruppo ISCO-3, che però contiene molte unità.",
        ],
        "transformations": [
            "Nomi dei grandi gruppi convertiti da maiuscolo a maiuscola iniziale.",
            "Rimosso il punto finale da codici con refuso nel file ufficiale (es. '5.5.5.').",
        ],
        "retrievedAt": _retrieved(snap),
    }
    return ctx


# --------------------------------------------------------------------------- ISTAT RCFL


def add_rcfl(ctx: Ctx, snap: Snapshot) -> None:
    employment = N.rcfl_employment(snap)
    ctx.sources["istat-rcfl"] = {
        "id": "istat-rcfl",
        "publisher": "ISTAT",
        "dataset": "Rilevazione sulle forze di lavoro — Occupati per professione (DCCV_OCCUPATIT1_14)",
        "url": "https://esploradati.istat.it/databrowser/#/it/dw/categories/IT1,Z0500LAB,1.0/LAB_OFFER/LAB_OFF_EMPLOY/IT1,150_938_DF_DCCV_OCCUPATIT1_14,1.0",
        "license": "CC BY 4.0",
        "referencePeriod": REFERENCE_YEAR,
        "population": "Occupati di 15–89 anni residenti in famiglia",
        "nativeGranularity": "CP2021, grande gruppo (1° livello)",
        "geography": "Italia e ripartizioni (Nord-ovest e Nord-est accorpati come 'Nord' nella fonte: ITC)",
        "methodology": "Stime campionarie trimestrali e medie annue della RCFL secondo il regolamento UE 2019/1700 (dal 2021); 2018–2020 ricostruiti da ISTAT.",
        "limitations": [
            "Pubblicato solo per grande gruppo professionale: sotto il 1° livello gli occupati non sono disponibili apertamente.",
            "Serie per grande gruppo disponibile dal 2018 secondo il regolamento attuale (2018–2020 ricostruiti da ISTAT); le serie precedenti appartengono al vecchio regolamento e non sono confrontabili direttamente.",
            "Stime campionarie: errori campionari non pubblicati in questo dataset.",
        ],
        "transformations": ["Codici aggregati RCFL (101, 102, …) ricondotti ai grandi gruppi CP 1–9."],
        "retrievedAt": _retrieved(snap),
    }
    common = {"sourceId": "istat-rcfl", "family": "occupazione"}
    ctx.metric("occupati", label="Occupati", unit="migliaia", status="observed",
               description=f"Media annua {REFERENCE_YEAR} degli occupati.", **common)
    ctx.metric("occupati_donne", label="Occupate (donne)", unit="migliaia", status="observed",
               description=f"Media annua {REFERENCE_YEAR} delle occupate.", **common)
    ctx.metric("quota_donne", label="Quota di donne", unit="%", status="derived",
               description="Occupate / occupati totali del grande gruppo.", **common)
    ctx.metric("quota_occupati", label="Quota sul totale degli occupati", unit="%", status="derived",
               description="Occupati del grande gruppo / totale occupati.", **common)

    annual = employment.filter(pl.col("freq") == "A")
    it_year = annual.filter((pl.col("area") == "IT") & (pl.col("period") == REFERENCE_YEAR))
    total = it_year.filter((pl.col("code") == "TOTAL") & (pl.col("sex") == "T"))["value"].item()
    ctx.totals["occupati"] = total
    by_group = {r["code"]: r for r in it_year.pivot(on="sex", index="code", values="value").to_dicts()}

    for p in ctx.professions.values():
        if p["level"] != 1:
            continue
        g = by_group[p["code"]]
        p["metrics"].update({
            "occupati": {"v": g["T"]},
            "occupati_donne": {"v": g["F"]},
            "quota_donne": {"v": round(100 * g["F"] / g["T"], 2)},
            "quota_occupati": {"v": round(100 * g["T"] / total, 2)},
        })
        mine = annual.filter((pl.col("code") == p["code"]) & (pl.col("sex") == "T"))
        p["series"] = {
            "occupati": [
                {"t": s["period"], "v": s["value"]}
                for s in mine.filter(pl.col("area") == "IT").iter_rows(named=True)
            ]
        }
        p["byArea"] = {
            s["area"]: s["value"]
            for s in mine.filter((pl.col("period") == REFERENCE_YEAR) & (pl.col("area") != "IT")).iter_rows(named=True)
        }


# --------------------------------------------------------------------------- Eurostat SES


ISCO1_NAMES = {
    "OC1": "Managers", "OC2": "Professionals", "OC3": "Technicians and associate professionals",
    "OC4": "Clerical support workers", "OC5": "Service and sales workers",
    "OC6": "Skilled agricultural, forestry and fishery workers", "OC7": "Craft and related trades workers",
    "OC8": "Plant and machine operators and assemblers", "OC9": "Elementary occupations",
    "OC0": "Armed forces occupations",
}


def add_ses(ctx: Ctx, snap: Snapshot) -> None:
    ses = {r["isco1"]: r for r in N.ses_by_isco1(snap).iter_rows(named=True)}
    ctx.sources["eurostat-ses"] = {
        "id": "eurostat-ses",
        "publisher": "Eurostat",
        "dataset": "Structure of Earnings Survey 2022 (earn_ses22_28, earn_ses22_14)",
        "url": "https://ec.europa.eu/eurostat/web/labour-market/database",
        "license": "Riuso Eurostat con citazione della fonte",
        "referencePeriod": "2022",
        "population": "Dipendenti di imprese con almeno 10 addetti, sezioni NACE B–S esclusa O (pubblica amministrazione)",
        "nativeGranularity": "ISCO-08, grande gruppo (1 cifra)",
        "geography": "Italia",
        "methodology": "Indagine quadriennale sulle retribuzioni presso le imprese. Media aritmetica delle retribuzioni lorde, tutti i sessi e tutte le età.",
        "limitations": [
            "Pubblicata solo per grande gruppo ISCO-08 (1 cifra): tutte le unità professionali dello stesso grande gruppo ISCO hanno lo stesso valore.",
            "È una media, non una mediana: non descrive la distribuzione e non va usata per dedurla.",
            "Esclude autonomi, liberi professionisti, imprese sotto i 10 addetti e pubblica amministrazione.",
            "Riferita al 2022: non rivalutata per l'inflazione.",
        ],
        "transformations": [
            "Unità professionale → gruppo ISCO-08 a 3 cifre (raccordo ufficiale ISTAT) → grande gruppo ISCO-08 → valore SES.",
        ],
        "retrievedAt": _retrieved(snap),
    }
    common = {"sourceId": "eurostat-ses", "family": "economia", "status": "inherited", "aggregate": "uniform-only"}
    ctx.metric("retribuzione_media_annua", unit_level=True, label="Retribuzione lorda media annua",
               unit="EUR", description="Media annua lorda dei dipendenti del grande gruppo ISCO-08 a cui la professione è raccordata (SES 2022).", **common)
    ctx.metric("retribuzione_media_oraria", unit_level=True, label="Retribuzione lorda media oraria",
               unit="EUR/ora", description="Media oraria lorda dei dipendenti del grande gruppo ISCO-08 a cui la professione è raccordata (SES 2022).", **common)
    for u in ctx.units:
        oc = "OC" + u["isco3"][0]
        row = ses.get(oc)
        if not row:
            continue
        tag = {"inherited": f"ISCO-08 {oc}", "inheritedName": ISCO1_NAMES.get(oc, oc)}
        if row.get("annual") is not None:
            u["metrics"]["retribuzione_media_annua"] = {"v": row["annual"], **tag}
        if row.get("hourly") is not None:
            u["metrics"]["retribuzione_media_oraria"] = {"v": row["hourly"], **tag}


# --------------------------------------------------------------------------- ILO GenAI


def add_genai(ctx: Ctx, snap: Snapshot) -> None:
    g = {r["isco3"]: r for r in N.ilo_genai_by_isco3(snap).iter_rows(named=True)}
    ctx.sources["ilo-genai"] = {
        "id": "ilo-genai",
        "publisher": "ILO",
        "dataset": "Generative AI and jobs: a refined global index of occupational exposure (WP140, 2025)",
        "url": "https://github.com/pgmyrek/2025_GenAI_scores_ISCO08",
        "license": "CC BY 4.0",
        "referencePeriod": "2025",
        "population": "Compiti delle occupazioni ISCO-08 (indice globale, non specifico per l'Italia)",
        "nativeGranularity": "ISCO-08, 4 cifre (ricondotto a 3 cifre)",
        "geography": "Globale",
        "methodology": "Punteggio 0–1 per compito (stimato con GPT-4o e Gemini, validato da esperti); media per occupazione ISCO-08 a 4 cifre.",
        "limitations": [
            "Misura il potenziale tecnico di esecuzione dei compiti da parte della GenAI, non la perdita di posti di lavoro.",
            "Il raccordo con CP2021 passa da ISCO-08 a 3 cifre: le unità professionali dello stesso gruppo ISCO-3 hanno lo stesso valore.",
        ],
        "transformations": [
            "Media non ponderata dei punteggi medi delle occupazioni ISCO-4 dentro ciascun gruppo ISCO-3 (ISTAT non pubblica pesi ISCO-4).",
        ],
        "retrievedAt": _retrieved(snap),
    }
    ctx.metric("esposizione_genai", unit_level=True, label="Esposizione alla GenAI", unit="indice 0–1",
               sourceId="ilo-genai", family="prospettive", status="derived", scale=[0, 1],
               description="Quota del lavoro potenzialmente eseguibile da GenAI secondo l'indice ILO 2025 (potenziale tecnico, non previsione di perdita di posti).")
    for u in ctx.units:
        row = g.get(u["isco3"])
        if row:
            u["metrics"]["esposizione_genai"] = {
                "v": round(row["genai"], 3),
                "inherited": f"ISCO-08 {u['isco3']}",
                "inheritedName": u["isco3Name"],
            }



# --------------------------------------------------------------------------- INAPP ICP

#: Item dell'Indagine Campionaria sulle Professioni esposti come metriche di stile di vita.
#: Ogni metrica è UN item del questionario, senza indici compositi: la domanda originale
#: viaggia con la metrica. (id, dataset, item, etichetta, famiglia, nota)
ICP_SELECTION = [
    ("icp_aperto", 6, "H17", "Lavoro all'aperto, esposto al clima", "stile", None),
    ("icp_chiuso", 6, "H15", "Lavoro al chiuso, in ambiente climatizzato", "stile", None),
    ("icp_email", 6, "H4", "Uso della posta elettronica", "stile",
     "Indicatore indiretto del lavoro davanti a uno schermo: l'indagine non misura il tempo al computer."),
    ("icp_seduto", 6, "H34", "Tempo trascorso seduti", "stile", "Indicatore di sedentarietà."),
    ("icp_in_piedi", 6, "H39", "Tempo trascorso in piedi", "stile", None),
    ("icp_cammina", 6, "H36", "Tempo trascorso camminando o correndo", "stile", "Indicatore di attività fisica."),
    ("icp_manuale", 6, "H40", "Uso delle mani per manipolare oggetti e attrezzi", "stile", None),
    ("icp_ripetitivita", 6, "H51", "Centralità di compiti ripetitivi", "stile", None),
    ("icp_autonomia", 6, "H48", "Libertà di decidere senza supervisione", "stile", None),
    ("icp_liberta_obiettivi", 6, "H52", "Libertà di definire compiti, priorità e obiettivi", "stile", None),
    ("icp_regolarita", 6, "H56", "Regolarità dell'organizzazione del lavoro", "stile", None),
    ("icp_pubblico", 6, "H8", "Interazione con clienti e pubblico", "stile", None),
    ("icp_colleghi", 6, "H7", "Interazione con colleghi e gruppi di lavoro", "stile", None),
    ("icp_coordinamento", 6, "H9", "Coordinamento di altre persone", "stile", None),
    ("icp_conflitto", 6, "H12", "Frequenza di situazioni di conflitto", "stile", None),
    ("icp_scadenze", 6, "H54", "Scadenze non rinviabili", "stile", "Indicatore di pressione temporale."),
    ("icp_gravita_errori", 6, "H45", "Gravità delle conseguenze degli errori", "stile", "Indicatore di responsabilità."),
    ("icp_rischio", 6, "H31", "Frequenza di situazioni di rischio", "stile", None),
    ("icp_attrezzature_pericolose", 6, "H32", "Lavoro con attrezzature pericolose", "stile", None),
    ("icp_rumore", 6, "H22", "Esposizione a rumore fastidioso", "stile", None),
    ("icp_temperature", 6, "H23", "Esposizione a temperature estreme", "stile", None),
    ("icp_contaminanti", 6, "H25", "Esposizione a contaminanti", "stile", None),
    ("icp_automazione", 6, "H49", "Livello di automazione del lavoro", "prospettive",
     "Quanto il lavoro è già legato a processi automatici secondo chi lo svolge; non è una previsione."),
    ("icp_creativita", 8, "F15", "Importanza dell'innovazione e della creatività", "stile", None),
    ("icp_indipendenza", 8, "F14", "Importanza dell'indipendenza", "stile", None),
    ("icp_stress", 8, "F9", "Importanza della tolleranza allo stress", "stile", None),
    ("icp_sperimentare", 7, "E19", "Si possono sperimentare le proprie idee", "stile", None),
    ("icp_varieta", 7, "E5", "Attività diversificate ogni giorno", "stile", None),
    ("icp_carriera", 7, "E9", "Possibilità di avanzamento di carriera", "prospettive", None),
    ("icp_impiego_sicuro", 7, "E7", "Impiego sicuro", "prospettive", None),
]

RIASEC = {"1": "Realistico", "2": "Investigativo", "3": "Artistico", "4": "Sociale", "5": "Intraprendente", "6": "Convenzionale"}


def add_icp(ctx: Ctx, snap: Snapshot) -> None:
    items = N.icp_items(snap, datasets=tuple(sorted({d for _, d, *_ in ICP_SELECTION})))
    eqf = N.inapp_eqf(snap)
    riasec = N.icp_riasec(snap)
    ctx.sources["inapp-icp"] = {
        "id": "inapp-icp",
        "publisher": "INAPP",
        "dataset": "Indagine Campionaria sulle Professioni (API api.inapp.org)",
        "url": "https://api.inapp.org/",
        "license": "Italian Open Data License v2.0",
        "referencePeriod": "edizione non indicata dall'API",
        "population": "Lavoratori delle unità professionali intervistati (circa 20 per unità, secondo la nota metodologica ICP)",
        "nativeGranularity": "CP2021, unità professionale (5° livello)",
        "geography": "Italia",
        "methodology": "Questionario sul modello O*NET. L'API restituisce per ogni item un valore 'importanza' su scala 0–100 derivato dalle risposte ordinali.",
        "limitations": [
            "L'API non indica l'anno né l'edizione dell'indagine, né la numerosità per unità professionale.",
            "La trasformazione dalla scala ordinale originale a 0–100 non è documentata nell'API.",
            "Circa 20 intervistati per unità professionale: differenze piccole tra professioni non sono significative.",
            "Livello EQF non assegnato da INAPP per 345 unità su 813: tutto il 1° grande gruppo, unità «cautelativamente non determinate» e unità senza risposta. Restano «non disponibile».",
            "Descrive la professione come la riportano i lavoratori intervistati: aspetti che dipendono dall'organizzazione (orari flessibili, lavoro da remoto) non sono misurati.",
        ],
        "transformations": ["Nessuna: valori riportati sulla scala della fonte; i nodi superiori mostrano la mediana non ponderata delle unità."],
        "retrievedAt": _retrieved(snap),
    }
    questions = {
        (r["dataset"], r["item"]): r["question"] or r["label"]
        for r in items.unique(["dataset", "item"]).iter_rows(named=True)
    }
    by_key = {(r["unit"], r["dataset"], r["item"]): r["value"] for r in items.iter_rows(named=True)}
    for mid, ds, item, label, family, note in ICP_SELECTION:
        ctx.metric(
            mid, unit_level=True, label=label, unit="0–100", sourceId="inapp-icp", family=family,
            status="observed", scale=[0, 100], item=item, dataset=ds,
            question=questions.get((ds, item), ""),
            description=note or "Valore 0–100 dell'item dell'indagine INAPP (importanza o frequenza).",
        )
        for u in ctx.units:
            v = by_key.get((u["code"], ds, item))
            if v is not None:
                u["metrics"][mid] = {"v": v}

    ctx.metric("eqf", unit_level=True, label="Livello EQF", unit="livello 1–8", sourceId="inapp-icp",
               family="accesso", status="derived", scale=[1, 8],
               description="Livello del Quadro europeo delle qualifiche assegnato da INAPP all'unità professionale sulla base di conoscenze, abilità e competenza. Indica la complessità, non il titolo di studio legalmente richiesto.")
    eqf_by = {r["unit"]: r for r in eqf.iter_rows(named=True)}
    for u in ctx.units:
        r = eqf_by.get(u["code"])
        if r:
            u["metrics"]["eqf"] = {"v": r["eqf"]}
            u["eqfDetail"] = {"conoscenza": r["conoscenza"], "abilita": r["abilita"], "competenza": r["competenza"]}
        if u["code"] in riasec:
            u["riasec"] = [RIASEC.get(c, c) for c in riasec[u["code"]]]

# --------------------------------------------------------------------------- aggregazione


def aggregate_unit_metrics(ctx: Ctx) -> None:
    """Riassume le metriche native delle unità professionali sui nodi superiori: mediana non ponderata, min, max.

    Non ponderata perché gli occupati per unità professionale non sono pubblicati. `n` = unità con dato,
    `of` = unità totali del nodo. `min`/`max` descrivono la dispersione tra le unità (non
    un'incertezza statistica). Per le metriche "uniform-only" vedi sotto.
    """
    children: dict[str, list[dict]] = {}
    for p in ctx.professions.values():
        if p["parent"]:
            children.setdefault(p["parent"], []).append(p)

    def units_of(code: str) -> list[dict]:
        kids = children.get(code, [])
        return [ctx.professions[code]] if not kids else [u for k in kids for u in units_of(k["code"])]

    for p in ctx.professions.values():
        if p["level"] == 5:
            continue
        us = units_of(p["code"])
        for mid in ctx.unit_metrics:
            vals = [u["metrics"][mid]["v"] for u in us if mid in u["metrics"]]
            if not vals:
                continue
            lo, hi = min(vals), max(vals)
            if ctx.metrics[mid].get("aggregate") == "uniform-only":
                # Valore ereditato da gruppi di un'altra classificazione: un solo numero
                # solo se tutte le unità cadono nello stesso gruppo, altrimenti solo l'intervallo.
                if lo == hi:
                    p["metrics"][mid] = {"v": lo, "n": len(vals), "of": len(us), "agg": "uniform"}
                else:
                    p.setdefault("ranges", {})[mid] = {"min": lo, "max": hi, "n": len(vals), "of": len(us)}
                continue
            agg = {"v": round(statistics.median(vals), 4), "n": len(vals), "of": len(us), "agg": "median-units"}
            if lo != hi:
                agg |= {"min": lo, "max": hi}
            p["metrics"][mid] = agg


# --------------------------------------------------------------------------- bundle


SOURCE_IDS = {
    "cp2021": "istat-cp2021",
    "rcfl": "istat-rcfl-occupati-professione",
    "ses": "eurostat-ses-2022",
    "genai": "ilo-genai-exposure",
    "icp": "inapp-icp",
}


def latest_snapshots() -> dict[str, Snapshot]:
    return {k: latest_snapshot(v) for k, v in SOURCE_IDS.items()}


def build_bundle(snapshots: dict[str, Snapshot] | None = None) -> dict:
    """Bundle dagli snapshot raw indicati (default: i più recenti).

    Deterministico: stessi snapshot → stesso bundle. `builtAt` è la data dell'ultimo
    download incluso, non l'ora di esecuzione.
    """
    snaps = snapshots or latest_snapshots()
    ctx = add_cp2021(snaps["cp2021"])
    add_rcfl(ctx, snaps["rcfl"])
    add_ses(ctx, snaps["ses"])
    add_genai(ctx, snaps["genai"])
    add_icp(ctx, snaps["icp"])
    aggregate_unit_metrics(ctx)

    # Uno snapshot ancora in scaricamento produce un bundle parziale: lo si dichiara
    partial = sorted(v.source_id for v in snaps.values() if not v.complete)
    bundle = {
        "version": BUNDLE_VERSION,
        "builtAt": max(s["retrievedAt"] for s in ctx.sources.values()),
        "snapshots": {v.source_id: v.snapshot for v in snaps.values()},
        "partialSnapshots": partial,
        "classification": "CP2021",
        "referenceYear": REFERENCE_YEAR,
        "totals": ctx.totals,
        "sources": ctx.sources,
        "metrics": ctx.metrics,
        "professions": list(ctx.professions.values()),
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
            scale = bundle["metrics"][k].get("scale")
            if scale and not (scale[0] <= v["v"] <= scale[1]):
                raise QualityError(f"{p['code']}: {k}={v['v']} fuori scala {scale}")
    for m in bundle["metrics"].values():
        if m["sourceId"] not in bundle["sources"]:
            raise QualityError(f"metrica {m['id']}: fonte {m['sourceId']} non dichiarata")
    gg_sum = sum(p["metrics"]["occupati"]["v"] for p in profs if p["level"] == 1)
    if abs(gg_sum - bundle["totals"]["occupati"]) > 5:
        raise QualityError(f"somma grandi gruppi {gg_sum} ≠ totale {bundle['totals']['occupati']}")


def main() -> None:
    b = build_bundle()
    if b["partialSnapshots"]:
        msg = f"ATTENZIONE: snapshot incompleti {b['partialSnapshots']}: bundle parziale"
        if "--strict" in sys.argv:
            raise QualityError(msg)
        print(msg)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(b, ensure_ascii=False, separators=(",", ":")))
    print(f"bundle {b['version']}: {len(b['professions'])} professioni → {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
    sys.exit(0)
