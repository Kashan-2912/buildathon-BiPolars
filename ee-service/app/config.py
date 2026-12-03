"""Loads the shared thresholds.yaml so Python and TypeScript use one source of truth."""
import os
from functools import lru_cache
from pathlib import Path

import yaml

_DEFAULT_PATHS = [
    Path(os.environ.get("THRESHOLDS_PATH", "")),
    Path(__file__).resolve().parents[2] / "config" / "thresholds.yaml",  # repo layout
    Path(__file__).resolve().parents[1] / "config" / "thresholds.yaml",  # docker layout
]


@lru_cache(maxsize=1)
def thresholds() -> dict:
    for p in _DEFAULT_PATHS:
        if str(p) and p.is_file():
            with open(p, "r", encoding="utf-8") as f:
                return yaml.safe_load(f)
    raise FileNotFoundError("thresholds.yaml not found; set THRESHOLDS_PATH")


def flood_cfg() -> dict:
    return thresholds()["flood_mask"]


def cultivation_cfg() -> dict:
    return thresholds()["cultivation_check"]
