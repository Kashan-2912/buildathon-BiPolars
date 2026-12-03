"""Flood Claim Agent — Earth Engine analysis service (FastAPI, deployable to Cloud Run)."""
import hmac
import logging
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.concurrency import run_in_threadpool

from . import analysis, ee_client
from .schemas import AnalyzeRequest, AnalyzeResponse

log = logging.getLogger("ee-service")
app = FastAPI(title="Flood Claim EE Service", version="1.0.0")


def require_key(x_service_key: str | None = Header(default=None)) -> None:
    expected = os.environ.get("EE_SERVICE_KEY")
    if not expected:
        return  # local dev: no key configured
    if not x_service_key or not hmac.compare_digest(x_service_key, expected):
        raise HTTPException(status_code=401, detail="invalid service key")


@app.get("/health")
def health():
    return {"ok": True, "ee_ready": ee_client.is_ready(), "project": os.environ.get("EE_PROJECT")}


@app.post("/v1/analyze", response_model=AnalyzeResponse, dependencies=[Depends(require_key)])
async def analyze(req: AnalyzeRequest):
    try:
        await run_in_threadpool(ee_client.init_ee)
    except Exception as e:  # credentials / project misconfiguration
        log.exception("EE init failed")
        raise HTTPException(status_code=503, detail=f"earth engine unavailable: {e}") from e
    try:
        return await run_in_threadpool(
            analysis.run_analysis, req.polygon_coordinates, req.loss_date, req.include_thumbs
        )
    except analysis.NoImageryError as e:
        raise HTTPException(status_code=422, detail={"code": "NO_IMAGERY", "message": str(e)}) from e
    except Exception as e:
        log.exception("analysis failed")
        raise HTTPException(status_code=502, detail=f"earth engine error: {e}") from e
