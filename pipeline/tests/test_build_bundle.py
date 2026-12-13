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
