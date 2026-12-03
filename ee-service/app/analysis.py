"""Sentinel-1 SAR flood mapping + VH cultivation series on Google Earth Engine.

Method (UN-SPIDER change-detection style, thresholds from config/thresholds.yaml):
  1. Pick the first post-event IW scene within `post_window_days` of the loss date.
  2. Pick the latest pre-event scene within `pre_window_days`, same relative orbit + pass
     when available (avoids incidence-angle artefacts); otherwise any orbit (same_orbit=False).
  3. Speckle filter (focal median), VV difference post - pre.
  4. Flooded = diff < diff_db_threshold AND post VV < post_db_threshold.
  5. Exclude permanent/seasonal water (JRC GSW seasonality >= N months) and slopes > slope_max_pct.
  6. Drop specks smaller than min_connected_pixels.
  7. Report flooded area within the plot, share of valid pixels, and PNG thumbnails.
"""
from __future__ import annotations

import base64
import math
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Sequence, Tuple

import ee

from .config import cultivation_cfg, flood_cfg

S1_ID = "COPERNICUS/S1_GRD"
JRC_ID = "JRC/GSW1_4/GlobalSurfaceWater"
DEM_ID = "USGS/SRTMGL1_003"
DATASETS = [S1_ID, JRC_ID, DEM_ID]

THUMB_PX = 320
VIS_MIN_DB, VIS_MAX_DB = -25, 0


class NoImageryError(Exception):
    """No suitable Sentinel-1 acquisitions for the requested window."""


# --------------------------------------------------------------------------- #
# Pure-Python scene selection (unit-testable without Earth Engine)
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class Scene:
    day: str  # YYYY-MM-DD
    orbit: Optional[int]
    pass_: Optional[str]


def scenes_from_meta(meta: dict) -> List[Scene]:
    times = meta.get("times") or []
    orbits = meta.get("orbits") or [None] * len(times)
    passes = meta.get("passes") or [None] * len(times)
    out = []
    for t, o, p in zip(times, orbits, passes):
        day = datetime.fromtimestamp(t / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
        out.append(Scene(day, int(o) if o is not None else None, p))
    return out


def select_pair(pre: Sequence[Scene], post: Sequence[Scene]) -> Tuple[Scene, Scene, bool]:
    if not post:
        raise NoImageryError("no Sentinel-1 scene after the loss date within the post window")
    if not pre:
        raise NoImageryError("no Sentinel-1 scene before the loss date within the pre window")
    post_scene = min(post, key=lambda s: s.day)
    same = [s for s in pre if s.orbit == post_scene.orbit and s.pass_ == post_scene.pass_]
    if same:
        return max(same, key=lambda s: s.day), post_scene, True
    return max(pre, key=lambda s: s.day), post_scene, False


def gap_days(a: str, b: str) -> int:
    return abs((date.fromisoformat(b) - date.fromisoformat(a)).days)


def dominant_orbit(scenes: Sequence[Scene]) -> Optional[int]:
    orbits = [s.orbit for s in scenes if s.orbit is not None]
    return Counter(orbits).most_common(1)[0][0] if orbits else None


def average_by_day(rows: Sequence[Tuple[str, float]]) -> List[Dict[str, float]]:
    buckets: Dict[str, List[float]] = defaultdict(list)
    for d, v in rows:
        if v is not None and math.isfinite(v):
            buckets[d].append(v)
    return [{"date": d, "db": round(sum(v) / len(v), 2)} for d, v in sorted(buckets.items())]


def compute_stats(flood_m2: float, valid_m2: float, total_m2: float) -> Dict[str, float]:
    valid_share = (valid_m2 / total_m2) if total_m2 > 0 else 0.0
    pct = (flood_m2 / valid_m2 * 100.0) if valid_m2 > 0 else 0.0
    return {
        "flooded_pct": round(pct, 1),
        "flooded_ha": round(flood_m2 / 1e4, 2),
        "valid_pixel_share": round(min(1.0, valid_share), 3),
        "plot_area_ha": round(total_m2 / 1e4, 2),
    }


# --------------------------------------------------------------------------- #
# Earth Engine helpers
# --------------------------------------------------------------------------- #
def _iso(d: date) -> str:
    return d.isoformat()


def _s1(aoi: ee.Geometry) -> ee.ImageCollection:
    return (
        ee.ImageCollection(S1_ID)
        .filterBounds(aoi)
        .filter(ee.Filter.eq("instrumentMode", "IW"))
        .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VV"))
        .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VH"))
        .select(["VV", "VH"])
    )


def _meta(col: ee.ImageCollection) -> ee.Dictionary:
    return ee.Dictionary(
        {
            "times": col.aggregate_array("system:time_start"),
            "orbits": col.aggregate_array("relativeOrbitNumber_start"),
            "passes": col.aggregate_array("orbitProperties_pass"),
        }
    )


def _scene_image(aoi: ee.Geometry, scene: Scene, speckle_m: float) -> ee.Image:
    day = date.fromisoformat(scene.day)
    col = _s1(aoi).filterDate(_iso(day), _iso(day + timedelta(days=1)))
    if scene.orbit is not None:
        col = col.filter(ee.Filter.eq("relativeOrbitNumber_start", scene.orbit))
    proj = col.first().select("VV").projection()
    # mosaic() drops the native projection; restore it so focal ops work in metres.
    img = col.mosaic().setDefaultProjection(proj)
    return img.focal_median(speckle_m, "circle", "meters").reproject(proj.atScale(10))


def _fetch_png_data_url(image: ee.Image, region: ee.Geometry) -> str:
    url = image.getThumbURL({"region": region, "dimensions": THUMB_PX, "format": "png"})
    with urllib.request.urlopen(url, timeout=60) as r:  # noqa: S310 (EE-signed URL)
        data = r.read()
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


# --------------------------------------------------------------------------- #
# Public analysis entry points
# --------------------------------------------------------------------------- #
def run_flood_mask(coords: List[List[Tuple[float, float]]], loss: date, include_thumbs: bool = True) -> dict:
    cfg = flood_cfg()
    aoi = ee.Geometry.Polygon(coords, proj="EPSG:4326", geodesic=False)
    s1 = _s1(aoi)

    pre_col = s1.filterDate(_iso(loss - timedelta(days=cfg["pre_window_days"])), _iso(loss))
    post_col = s1.filterDate(_iso(loss), _iso(loss + timedelta(days=cfg["post_window_days"] + 1)))
    meta = ee.Dictionary({"pre": _meta(pre_col), "post": _meta(post_col)}).getInfo()

    pre_scene, post_scene, same_orbit = select_pair(
        scenes_from_meta(meta["pre"]), scenes_from_meta(meta["post"])
    )

    pre = _scene_image(aoi, pre_scene, cfg["speckle_radius_m"])
    post = _scene_image(aoi, post_scene, cfg["speckle_radius_m"])
    proj = post.projection()

    diff = post.select("VV").subtract(pre.select("VV"))

    seasonality = ee.Image(JRC_ID).select("seasonality").unmask(0)
    permanent_water = seasonality.gte(cfg["jrc_seasonality_months"])
    slope_deg_max = math.degrees(math.atan(cfg["slope_max_pct"] / 100.0))
    slope_ok = ee.Terrain.slope(ee.Image(DEM_ID)).lte(slope_deg_max).unmask(1)

    has_data = post.select("VV").mask().And(pre.select("VV").mask())
    valid = has_data.And(permanent_water.Not()).And(slope_ok).reproject(proj)

    raw = (
        diff.lt(cfg["diff_db_threshold"])
        .And(post.select("VV").lt(cfg["post_db_threshold"]))
        .And(valid)
        .unmask(0)
        .reproject(proj)
    )
    connected = raw.selfMask().connectedPixelCount(100, True).unmask(0)
    flood = raw.And(connected.gte(cfg["min_connected_pixels"])).rename("flood")

    area = ee.Image.pixelArea()
    stack = ee.Image.cat(
        flood.multiply(area).rename("flood_m2"),
        valid.unmask(0).multiply(area).rename("valid_m2"),
        area.rename("total_m2"),
    )
    sums = stack.reduceRegion(
        reducer=ee.Reducer.sum(), geometry=aoi, scale=cfg["pixel_size_m"], maxPixels=1e9
    ).getInfo()
    stats = compute_stats(sums.get("flood_m2") or 0, sums.get("valid_m2") or 0, sums.get("total_m2") or 0)

    thumbs = None
    if include_thumbs:
        region = aoi.buffer(150).bounds()
        outline = (
            ee.Image().byte().paint(ee.FeatureCollection([ee.Feature(aoi)]), 1, 2)
            .visualize(palette=["ffcc00"])
        )
        pre_vis = pre.select("VV").visualize(min=VIS_MIN_DB, max=VIS_MAX_DB).blend(outline)
        post_vis = post.select("VV").visualize(min=VIS_MIN_DB, max=VIS_MAX_DB).blend(outline)
        mask_vis = (
            post.select("VV").visualize(min=VIS_MIN_DB, max=VIS_MAX_DB)
            .blend(flood.selfMask().visualize(palette=["1e90ff"]))
            .blend(outline)
        )
        with ThreadPoolExecutor(max_workers=3) as ex:
            futs = {k: ex.submit(_fetch_png_data_url, v, region)
                    for k, v in {"pre": pre_vis, "post": post_vis, "mask": mask_vis}.items()}
            thumbs = {k: f.result() for k, f in futs.items()}

    return {
        **stats,
        "pre": {"dates": [pre_scene.day], "orbit": pre_scene.orbit, "pass": pre_scene.pass_},
        "post": {"dates": [post_scene.day], "orbit": post_scene.orbit, "pass": post_scene.pass_},
        "same_orbit": same_orbit,
        "gap_days": gap_days(pre_scene.day, post_scene.day),
        "thumbs": thumbs,
        "thresholds": {
            "diff_db": cfg["diff_db_threshold"],
            "post_db": cfg["post_db_threshold"],
            "speckle_radius_m": cfg["speckle_radius_m"],
            "jrc_seasonality_months": cfg["jrc_seasonality_months"],
            "slope_max_pct": cfg["slope_max_pct"],
            "min_connected_pixels": cfg["min_connected_pixels"],
        },
    }


def run_cultivation_series(coords: List[List[Tuple[float, float]]], loss: date) -> dict:
    cfg = cultivation_cfg()
    aoi = ee.Geometry.Polygon(coords, proj="EPSG:4326", geodesic=False)
    col = _s1(aoi).filterDate(_iso(loss - timedelta(days=cfg["lookback_days"])), _iso(loss)).select("VH")

    orbit = dominant_orbit(scenes_from_meta(_meta(col).getInfo()))
    if orbit is not None:
        col = col.filter(ee.Filter.eq("relativeOrbitNumber_start", orbit))

    def per_image(img):
        # Average in linear power, then back to dB (averaging dB directly biases low).
        # ee.Image(10).pow(...) inherits band name "constant" from the LHS, so rename back to "VH".
        linear = ee.Image(10).pow(img.divide(10)).rename("VH")
        stats = linear.reduceRegion(ee.Reducer.mean(), aoi, 10, maxPixels=1e8)
        mean = ee.Algorithms.If(stats.contains("VH"), stats.get("VH"), None)
        return ee.Feature(None, {
            "d": img.date().format("YYYY-MM-dd"),
            "db": ee.Algorithms.If(mean, ee.Number(mean).log10().multiply(10), None),
        })

    fc = ee.FeatureCollection(col.map(per_image)).filter(ee.Filter.notNull(["db"]))
    raw = ee.Dictionary({"d": fc.aggregate_array("d"), "db": fc.aggregate_array("db")}).getInfo()
    series = average_by_day(list(zip(raw["d"], raw["db"])))
    return {"vh_series": series, "orbit": orbit, "acquisitions": len(series)}


def run_analysis(coords, loss: date, include_thumbs: bool = True) -> dict:
    with ThreadPoolExecutor(max_workers=2) as ex:
        f_flood = ex.submit(run_flood_mask, coords, loss, include_thumbs)
        f_cult = ex.submit(run_cultivation_series, coords, loss)
        flood = f_flood.result()
        cult = f_cult.result()
    return {
        "flood": flood,
        "cultivation": cult,
        "computed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "source": "live",
        "datasets": DATASETS,
    }
