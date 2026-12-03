"""Tests run without Earth Engine credentials: selection logic is pure, EE calls are mocked."""
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import analysis, ee_client, main
from app.analysis import Scene

RING = [[71.19, 30.07], [71.20, 30.07], [71.20, 30.08], [71.19, 30.08], [71.19, 30.07]]


def ms(day: str) -> int:
    from datetime import datetime, timezone
    return int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp() * 1000)


# ---------------- pure logic ----------------
def test_select_pair_prefers_same_orbit():
    pre = [Scene("2025-08-01", 107, "DESCENDING"), Scene("2025-08-10", 34, "ASCENDING")]
    post = [Scene("2025-08-25", 107, "DESCENDING"), Scene("2025-08-20", 107, "DESCENDING")]
    p, q, same = analysis.select_pair(pre, post)
    assert (p.day, q.day, same) == ("2025-08-01", "2025-08-20", True)


def test_select_pair_falls_back_to_any_orbit():
    p, q, same = analysis.select_pair([Scene("2025-08-10", 34, "ASCENDING")], [Scene("2025-08-20", 107, "DESCENDING")])
    assert same is False and p.day == "2025-08-10"


def test_select_pair_no_imagery():
    with pytest.raises(analysis.NoImageryError):
        analysis.select_pair([], [Scene("2025-08-20", 1, "ASCENDING")])
    with pytest.raises(analysis.NoImageryError):
        analysis.select_pair([Scene("2025-08-10", 1, "ASCENDING")], [])


def test_scenes_from_meta_and_dominant_orbit():
    scenes = analysis.scenes_from_meta(
        {"times": [ms("2025-08-01"), ms("2025-08-13")], "orbits": [107, 107], "passes": ["DESCENDING"] * 2}
    )
    assert [s.day for s in scenes] == ["2025-08-01", "2025-08-13"]
    assert analysis.dominant_orbit(scenes) == 107


def test_compute_stats_and_daily_average():
    s = analysis.compute_stats(flood_m2=30_000, valid_m2=50_000, total_m2=55_000)
    assert s == {"flooded_pct": 60.0, "flooded_ha": 3.0, "valid_pixel_share": 0.909, "plot_area_ha": 5.5}
    assert analysis.compute_stats(0, 0, 0)["flooded_pct"] == 0.0
    assert analysis.average_by_day([("2025-08-01", -15.0), ("2025-08-01", -17.0), ("2025-07-20", -18.0)]) == [
        {"date": "2025-07-20", "db": -18.0}, {"date": "2025-08-01", "db": -16.0}]


# ---------------- API ----------------
FAKE = {
    "flood": {
        "flooded_pct": 61.2, "flooded_ha": 3.1, "valid_pixel_share": 0.95, "plot_area_ha": 5.0,
        "pre": {"dates": ["2025-08-12"], "orbit": 107, "pass": "DESCENDING"},
        "post": {"dates": ["2025-08-24"], "orbit": 107, "pass": "DESCENDING"},
        "same_orbit": True, "gap_days": 12, "thumbs": None, "thresholds": {"diff_db": -3.0},
    },
    "cultivation": {"vh_series": [{"date": "2025-07-01", "db": -18.0}], "orbit": 107, "acquisitions": 1},
    "computed_at": "2025-08-25T00:00:00+00:00", "source": "live", "datasets": analysis.DATASETS,
}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(ee_client, "init_ee", lambda: None)
    monkeypatch.setattr(analysis, "run_analysis", lambda c, d, t: FAKE)
    monkeypatch.setenv("EE_SERVICE_KEY", "k")
    return TestClient(main.app)


def test_analyze_ok(client):
    r = client.post("/v1/analyze", json={"polygon_coordinates": [RING], "loss_date": "2025-08-18"},
                    headers={"x-service-key": "k"})
    assert r.status_code == 200
    assert r.json()["flood"]["post"]["pass"] == "DESCENDING"


def test_rejects_bad_key(client):
    r = client.post("/v1/analyze", json={"polygon_coordinates": [RING], "loss_date": "2025-08-18"},
                    headers={"x-service-key": "nope"})
    assert r.status_code == 401


@pytest.mark.parametrize("extra", ["farmer_id", "phone", "claim_id", "plot_code"])
def test_inv4_rejects_personal_fields(client, extra):
    r = client.post("/v1/analyze", json={"polygon_coordinates": [RING], "loss_date": "2025-08-18", extra: "x"},
                    headers={"x-service-key": "k"})
    assert r.status_code == 422


def test_no_imagery_maps_to_422(client, monkeypatch):
    def boom(*a):
        raise analysis.NoImageryError("none")
    monkeypatch.setattr(analysis, "run_analysis", boom)
    r = client.post("/v1/analyze", json={"polygon_coordinates": [RING], "loss_date": "2025-08-18"},
                    headers={"x-service-key": "k"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "NO_IMAGERY"
