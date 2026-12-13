"""Seam: build_bundle sugli snapshot raw reali.

I valori attesi vengono dalle pubblicazioni ufficiali, non dal codice:
- CP2021: 9 grandi gruppi, 40 gruppi, 130 classi, 510 categorie, 813 unità professionali (ISTAT).
- Occupati 2025 (RCFL, IstatData DCCV_OCCUPATIT1_14): totale 24.117,234 migliaia;
  grande gruppo 2 "professioni intellettuali" 3.752,423 migliaia; donne GG2 2.079,54.
"""

from collections import Counter

import pytest

from atlante_pipeline.build import build_bundle


@pytest.fixture(scope="module")
def bundle():
    return build_bundle()


def by_code(bundle):
    return {p["code"]: p for p in bundle["professions"]}


def test_hierarchy_has_official_counts_per_level(bundle):
    levels = Counter(p["level"] for p in bundle["professions"])
    assert levels == {1: 9, 2: 40, 3: 130, 4: 510, 5: 813}


def test_every_profession_hangs_from_an_existing_parent(bundle):
    codes = by_code(bundle)
    for p in bundle["professions"]:
        if p["level"] == 1:
            assert p["parent"] is None
        else:
            assert codes[p["parent"]]["level"] == p["level"] - 1


def test_unit_professions_carry_official_names_and_denominations(bundle):
    pastry = by_code(bundle)["6.5.1.3.1"]
    assert pastry["name"] == "Pasticcieri e cioccolatai"
    assert pastry["description"]
    assert any("pasticciere" in d for d in pastry["examples"])


def test_employment_of_major_groups_matches_istat_2025(bundle):
    gg2 = by_code(bundle)["2"]["metrics"]
    assert gg2["occupati"]["v"] == pytest.approx(3752.423)
    assert gg2["occupati_donne"]["v"] == pytest.approx(2079.54)
    assert bundle["totals"]["occupati"] == pytest.approx(24117.234)


def test_major_groups_add_up_to_total_within_rounding(bundle):
    total = sum(p["metrics"]["occupati"]["v"] for p in bundle["professions"] if p["level"] == 1)
    assert abs(total - bundle["totals"]["occupati"]) < 5


def test_employment_is_not_invented_below_major_groups(bundle):
    for p in bundle["professions"]:
        if p["level"] > 1:
            assert "occupati" not in p["metrics"]


def test_employment_series_covers_current_regulation_2018_2025(bundle):
    # Nel dataflow DCCV_OCCUPATIT1_14 i grandi gruppi partono dal 2018 (solo il totale dal 2004)
    series = by_code(bundle)["6"]["series"]["occupati"]
    assert series[0]["t"] == "2018"
    assert series[-1]["t"] == "2025"


def test_every_metric_points_to_a_declared_source(bundle):
    for m in bundle["metrics"].values():
        assert m["sourceId"] in bundle["sources"]
    for p in bundle["professions"]:
        for key in p["metrics"]:
            assert key in bundle["metrics"]


# --- Retribuzioni SES 2022 (Eurostat earn_ses22_28 / _14, IT, sesso e età totali, imprese ≥10 addetti)
# Valori letti dalla tabella Eurostat: OC2 annua 44.773 €, oraria 24,31 €; OC5 annua 27.782 €.


def test_unit_inherits_ses_earnings_of_its_isco_major_group(bundle):
    # 2.7.1.1.1 Analisti e progettisti di software → ISCO 251 → OC2 "Professionals"
    m = by_code(bundle)["2.7.1.1.1"]["metrics"]
    assert m["retribuzione_media_annua"]["v"] == 44773
    assert m["retribuzione_media_oraria"]["v"] == pytest.approx(24.31)
    assert m["retribuzione_media_annua"]["inherited"] == "ISCO-08 OC2"
    assert bundle["metrics"]["retribuzione_media_annua"]["status"] == "inherited"


def test_non_leaf_gets_earnings_only_if_all_units_share_isco_group(bundle):
    codes = by_code(bundle)
    # Il gruppo CP 2.1 (scienze matematiche, informatiche...) cade interamente in ISCO OC2
    assert codes["2.1"]["metrics"]["retribuzione_media_annua"]["v"] == 44773
    # Il grande gruppo CP 1 contiene unità raccordate a ISCO 1 e a ISCO 6: nessun valore unico,
    # solo l'intervallo tra i due gruppi (spec: "altrimenti intervallo min–max dichiarato")
    gg1 = codes["1"]
    assert "retribuzione_media_annua" not in gg1["metrics"]
    r = gg1["ranges"]["retribuzione_media_annua"]
    assert (r["min"], r["max"]) == (27911, 129937)  # SES 2022: OC6 27.911 €, OC1 129.937 €


# --- Esposizione GenAI (ILO WP140, 2025)


def test_genai_exposure_is_derived_from_isco3_and_bounded(bundle):
    m = by_code(bundle)["2.7.1.1.1"]["metrics"]["esposizione_genai"]
    assert 0 <= m["v"] <= 1
    assert m["inherited"].startswith("ISCO-08 251")


def test_isco3_siblings_share_genai_value(bundle):
    codes = by_code(bundle)
    xs = [p for p in bundle["professions"] if p["level"] == 5 and p.get("isco3") == "251"]
    assert len(xs) > 1
    assert len({p["metrics"]["esposizione_genai"]["v"] for p in xs}) == 1
    assert codes["2.7.1.1.1"]["isco3"] == "251"


# --- Indagine Campionaria sulle Professioni (INAPP), valori letti dai file raw dell'API
# 1.1.1.1.1 (Membri di organismi di governo e assemblee nazionali): H4 posta elettronica 100,
# H17 lavoro all'aperto esposto 30, H34 seduto (vedi file); EQF 3.2.1.1.1 = 6.


def test_unit_carries_icp_work_context_on_source_scale(bundle):
    m = by_code(bundle)["1.1.1.1.1"]["metrics"]
    assert m["icp_email"]["v"] == 100
    assert m["icp_aperto"]["v"] == 30
    assert bundle["metrics"]["icp_aperto"]["scale"] == [0, 100]


def test_eqf_level_of_unit(bundle):
    assert by_code(bundle)["3.2.1.1.1"]["metrics"]["eqf"]["v"] == 6


def test_icp_metrics_document_the_survey_item(bundle):
    m = bundle["metrics"]["icp_aperto"]
    assert m["item"] == "H17"
    assert "aperto" in m["question"].lower()


def test_units_without_survey_data_have_no_survey_keys_rather_than_zeros(bundle):
    # Nessuna chiave con valore nullo: l'assenza della chiave È il "non disponibile"
    for p in bundle["professions"]:
        for k, v in p["metrics"].items():
            assert v.get("v") is not None, (p["code"], k)


def test_build_is_deterministic_for_the_same_snapshots():
    from atlante_pipeline.build import latest_snapshots

    snaps = latest_snapshots()
    if not all(s.complete for s in snaps.values()):
        pytest.skip("snapshot ancora in scaricamento: il determinismo vale solo su snapshot chiusi")
    assert build_bundle(snaps) == build_bundle(snaps)


def test_no_composite_indices_in_first_slice(bundle):
    assert not [m for m in bundle["metrics"] if "sintesi" in m]


def test_eqf_zero_sentinel_means_not_available(bundle):
    # INAPP restituisce eqf "0" con la nota "non disponibile per le unità del primo Grande Gruppo"
    unit = by_code(bundle)["1.1.1.2.0"]
    assert "eqf" not in unit["metrics"]
