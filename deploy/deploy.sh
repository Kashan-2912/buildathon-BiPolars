#!/usr/bin/env bash
# Full Google Cloud deployment: Cloud SQL (Postgres) + Secret Manager + Gemini key
# + Cloud Run (ee-service, web). Idempotent - safe to re-run.
# Usage: PROJECT_ID=... ./deploy/deploy.sh
set -euo pipefail
: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-asia-south1}"
REPO=floodclaim
SQL_INSTANCE=floodclaim-pg
DB_NAME=floodclaim
DB_USER=floodclaim
TAG="${TAG:-$(date +%Y%m%d-%H%M%S)}"
IMG="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}"
RUNTIME_SA="floodclaim-runtime@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID" >/dev/null
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')

secret() {  # secret NAME VALUE  (create or add new version)
  if gcloud secrets describe "$1" >/dev/null 2>&1; then
    printf '%s' "$2" | gcloud secrets versions add "$1" --data-file=- >/dev/null
  else
    printf '%s' "$2" | gcloud secrets create "$1" --data-file=- --replication-policy=automatic >/dev/null
  fi
}
has_secret() { gcloud secrets describe "$1" >/dev/null 2>&1; }
rand() { python3 -c "import secrets;print(secrets.token_urlsafe($1))"; }

echo "== Runtime service account =="
gcloud iam service-accounts describe "$RUNTIME_SA" >/dev/null 2>&1 || \
  gcloud iam service-accounts create floodclaim-runtime --display-name="Flood Claim runtime"
for role in roles/cloudsql.client roles/secretmanager.secretAccessor roles/earthengine.writer \
            roles/serviceusage.serviceUsageConsumer roles/aiplatform.user; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:${RUNTIME_SA}" \
    --role="$role" --condition=None >/dev/null
done
# Cloud Build default SA needs to push images
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role=roles/artifactregistry.writer --condition=None >/dev/null 2>&1 || true

echo "== Artifact Registry =="
gcloud artifacts repositories describe "$REPO" --location="$REGION" >/dev/null 2>&1 || \
  gcloud artifacts repositories create "$REPO" --repository-format=docker --location="$REGION"

echo "== Cloud SQL (Postgres 16) - first run takes ~10 min =="
if ! gcloud sql instances describe "$SQL_INSTANCE" >/dev/null 2>&1; then
  gcloud sql instances create "$SQL_INSTANCE" --database-version=POSTGRES_16 \
    --edition=ENTERPRISE --tier=db-g1-small --region="$REGION" --storage-size=10 --quiet
fi
gcloud sql databases describe "$DB_NAME" --instance="$SQL_INSTANCE" >/dev/null 2>&1 || \
  gcloud sql databases create "$DB_NAME" --instance="$SQL_INSTANCE"
if ! has_secret DATABASE_URL; then
  DB_PASS=$(rand 24)
  gcloud sql users create "$DB_USER" --instance="$SQL_INSTANCE" --password="$DB_PASS" 2>/dev/null || \
    gcloud sql users set-password "$DB_USER" --instance="$SQL_INSTANCE" --password="$DB_PASS"
  CONN="${PROJECT_ID}:${REGION}:${SQL_INSTANCE}"
  secret DATABASE_URL "postgres://${DB_USER}:${DB_PASS}@localhost/${DB_NAME}?host=/cloudsql/${CONN}"
fi

echo "== App secrets =="
has_secret AUTH_SECRET    || secret AUTH_SECRET "$(rand 48)"
has_secret HASH_SALT      || secret HASH_SALT "$(rand 32)"
has_secret EE_SERVICE_KEY || secret EE_SERVICE_KEY "$(rand 32)"
if ! has_secret GEMINI_API_KEY; then
  KEY_NAME=$(gcloud services api-keys create --display-name="floodclaim-gemini" \
    --api-target=service=generativelanguage.googleapis.com --format='value(response.name)' 2>/dev/null || true)
  [ -z "$KEY_NAME" ] && KEY_NAME=$(gcloud services api-keys list --filter='displayName=floodclaim-gemini' --format='value(name)' | head -1)
  secret GEMINI_API_KEY "$(gcloud services api-keys get-key-string "$KEY_NAME" --format='value(keyString)')"
fi

echo "== Build images (Cloud Build) =="
gcloud builds submit --config deploy/cloudbuild.yaml --substitutions="_IMG=${IMG},_TAG=${TAG}" .

echo "== Deploy ee-service =="
gcloud run deploy ee-service --image="${IMG}/ee-service:${TAG}" --region="$REGION" \
  --service-account="$RUNTIME_SA" --memory=1Gi --cpu=1 --timeout=180 --min-instances=0 \
  --set-env-vars="EE_PROJECT=${PROJECT_ID}" --set-secrets="EE_SERVICE_KEY=EE_SERVICE_KEY:latest" \
  --allow-unauthenticated --quiet
EE_URL=$(gcloud run services describe ee-service --region="$REGION" --format='value(status.url)')

echo "== Deploy web =="
gcloud run deploy floodclaim-web --image="${IMG}/web:${TAG}" --region="$REGION" \
  --service-account="$RUNTIME_SA" --memory=1Gi --cpu=1 --timeout=300 \
  --min-instances=1 --max-instances=3 \
  --add-cloudsql-instances="${PROJECT_ID}:${REGION}:${SQL_INSTANCE}" \
  --set-env-vars="EE_SERVICE_URL=${EE_URL},DEMO_MODE=${DEMO_MODE:-live},AGENT_MODE=llm,GEMINI_MODEL=${GEMINI_MODEL:-gemini-3.5-flash-lite},REQUIRE_CROP_CONFIRMED=true,ALLOW_DEV_SEED=true" \
  --set-secrets="DATABASE_URL=DATABASE_URL:latest,AUTH_SECRET=AUTH_SECRET:latest,HASH_SALT=HASH_SALT:latest,GEMINI_API_KEY=GEMINI_API_KEY:latest,EE_SERVICE_KEY=EE_SERVICE_KEY:latest" \
  --allow-unauthenticated --quiet
WEB_URL=$(gcloud run services describe floodclaim-web --region="$REGION" --format='value(status.url)')

echo
echo "Web:        $WEB_URL"
echo "EE service: $EE_URL"
curl -s "$WEB_URL/api/health" | head -c 600; echo
