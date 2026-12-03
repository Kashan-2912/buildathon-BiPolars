"""Request/response contracts. Requests are strict (extra fields rejected) to enforce INV-4:
only WGS84 polygon coordinates and an ISO loss date may reach Earth Engine."""
from datetime import date
from typing import List, Literal, Optional, Tuple

from pydantic import BaseModel, ConfigDict, Field, field_validator

LngLat = Tuple[float, float]


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    polygon_coordinates: List[List[LngLat]] = Field(..., min_length=1)
    loss_date: date
    include_thumbs: bool = True

    @field_validator("polygon_coordinates")
    @classmethod
    def _check_rings(cls, rings: List[List[LngLat]]) -> List[List[LngLat]]:
        for ring in rings:
            if len(ring) < 4:
                raise ValueError("each ring needs >= 4 points (closed)")
            for lng, lat in ring:
                if not (-180 <= lng <= 180 and -90 <= lat <= 90):
                    raise ValueError("coordinate outside WGS84 bounds")
        return rings


class PassInfo(BaseModel):
    dates: List[str]
    orbit: Optional[int]
    pass_: Optional[Literal["ASCENDING", "DESCENDING"]] = Field(None, alias="pass")

    model_config = ConfigDict(populate_by_name=True)


class Thumbs(BaseModel):
    pre: str
    post: str
    mask: str


class FloodResult(BaseModel):
    flooded_pct: float
    flooded_ha: float
    valid_pixel_share: float
    plot_area_ha: float
    pre: PassInfo
    post: PassInfo
    same_orbit: bool
    gap_days: Optional[int]
    thumbs: Optional[Thumbs]
    thresholds: dict


class VhPoint(BaseModel):
    date: str
    db: float


class CultivationResult(BaseModel):
    vh_series: List[VhPoint]
    orbit: Optional[int]
    acquisitions: int


class AnalyzeResponse(BaseModel):
    flood: FloodResult
    cultivation: CultivationResult
    computed_at: str
    source: Literal["live"] = "live"
    datasets: List[str]
