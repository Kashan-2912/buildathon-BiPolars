# EE Service: real Sentinel-1 flood analysis

A FastAPI service that runs the satellite analysis on **Google Earth Engine** and returns:
- **Flood mask:** flooded % and ha inside the plot, share of valid pixels, the pre/post scene dates, orbit and pass, and PNG thumbnails (pre, post, flood overlay).
- **Cultivation series:** the 90-day Sentinel-1 VH backscatter series. The Next.js app turns it into `confirmed`, `uncertain` or `not_detected`.

The Next.js app calls `POST /v1/analyze` when `EE_SERVICE_URL` is set, and caches each result in `flood_cache` with `source='live'`. If the service is down or not configured, the app falls back to the existing cache.

**Privacy (INV-4):** the request model rejects any field except `polygon_coordinates`, `loss_date` and `include_thumbs`.

## Method
1. **Pick the scenes.** Use the first Sentinel-1 IW scene within 12 days after the loss date. Pair it with the latest scene within 24 days before, from the same relative orbit and pass if one exists.
2. **Detect flooding.** Apply a 50 m focal-median speckle filter. A pixel counts as flooded when `post VV − pre VV < −3 dB` **and** `post VV < −15 dB`.
3. **Remove false positives.** Mask out water present 5 or more months a year (JRC GSW seasonality), slopes over 5% (SRTM), and clusters smaller than 8 connected pixels.
4. **Measure.** Sum the areas at 10 m inside the plot polygon.

All thresholds come from `config/thresholds.yaml`, the same file the TypeScript side uses.

## One-time GCP setup
```bash
gcloud projects create <PROJECT_ID>        # or use an existing one
gcloud config set project <PROJECT_ID>
gcloud services enable earthengine.googleapis.com run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com
```
1. Register the project for Earth Engine at https://code.earthengine.google.com/register (choose "Noncommercial / academic").
2. Create a service account and give it access:
```bash
gcloud iam service-accounts create ee-runner
gcloud projects add-iam-policy-binding <PROJECT_ID> \
  --member=serviceAccount:ee-runner@<PROJECT_ID>.iam.gserviceaccount.com \
  --role=roles/earthengine.writer
gcloud projects add-iam-policy-binding <PROJECT_ID> \
  --member=serviceAccount:ee-runner@<PROJECT_ID>.iam.gserviceaccount.com \
  --role=roles/serviceusage.serviceUsageConsumer
```

## Run locally
```bash
cd ee-service
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt pytest httpx
pytest -q                                   # no credentials needed (EE is mocked)

gcloud iam service-accounts keys create key.json --iam-account=ee-runner@<PROJECT_ID>.iam.gserviceaccount.com
export EE_PROJECT=<PROJECT_ID>
export GEE_SERVICE_ACCOUNT_JSON="$(cat key.json)"   # never commit key.json
uvicorn app.main:app --port 8080
```
Then, in the Next.js `.env.local`, set `EE_SERVICE_URL=http://localhost:8080` and `DEMO_MODE=live`.

Smoke test (a ~4 ha field near Muzaffargarh during the Aug 2025 floods):
```bash
curl -s localhost:8080/v1/analyze -H 'content-type: application/json' -d '{
 "polygon_coordinates":[[[71.190,30.070],[71.212,30.070],[71.212,30.088],[71.190,30.088],[71.190,30.070]]],
 "loss_date":"2025-08-28","include_thumbs":false}' | python -m json.tool
```

## Deploy to Cloud Run (run from the repo root)
No key file is needed: the service uses the Cloud Run service account through Application Default Credentials.
```bash
gcloud run deploy ee-service --source . --dockerfile ee-service/Dockerfile \
  --region asia-south1 --service-account ee-runner@<PROJECT_ID>.iam.gserviceaccount.com \
  --set-env-vars EE_PROJECT=<PROJECT_ID>,EE_SERVICE_KEY=<random-long-string> \
  --memory 1Gi --timeout 120 --allow-unauthenticated
```
If your gcloud version doesn't support `--dockerfile`, build first with `gcloud builds submit --tag <region>-docker.pkg.dev/<PROJECT_ID>/<repo>/ee-service -f ee-service/Dockerfile .`, then deploy with `--image`.

Set `EE_SERVICE_URL` (the Cloud Run URL) and `EE_SERVICE_KEY` as secrets on the Next.js deployment.
