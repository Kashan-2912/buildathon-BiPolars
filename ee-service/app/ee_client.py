"""Earth Engine initialisation. Supports a service-account JSON (env) or Application
Default Credentials (the Cloud Run service account)."""
import json
import os
import threading

import ee

_lock = threading.Lock()
_ready = False

SCOPES = [
    "https://www.googleapis.com/auth/earthengine",
    "https://www.googleapis.com/auth/cloud-platform",
]


def init_ee() -> None:
    global _ready
    if _ready:
        return
    with _lock:
        if _ready:
            return
        project = os.environ.get("EE_PROJECT") or None
        sa_json = os.environ.get("GEE_SERVICE_ACCOUNT_JSON")
        if sa_json:
            info = json.loads(sa_json)
            creds = ee.ServiceAccountCredentials(info["client_email"], key_data=sa_json)
            ee.Initialize(creds, project=project or info.get("project_id"))
        else:
            import google.auth

            creds, adc_project = google.auth.default(scopes=SCOPES)
            ee.Initialize(creds, project=project or adc_project)
        _ready = True


def is_ready() -> bool:
    return _ready
