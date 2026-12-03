#!/usr/bin/env bash
# One-time: create the Google Cloud project, link the GDG credits billing account, enable APIs.
# Usage: ./deploy/setup-project.sh            (run in Cloud Shell or anywhere gcloud is logged in)
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-floodclaim-$(date +%m%d)-$RANDOM}"

echo "== Open billing accounts =="
gcloud billing accounts list --filter=open=true --format="table(name,displayName)"
COUNT=$(gcloud billing accounts list --filter=open=true --format="value(name)" | wc -l)
if [ "$COUNT" -eq 1 ]; then
  BILLING=$(gcloud billing accounts list --filter=open=true --format="value(name)")
else
  read -rp "Paste the ID of the GDG credits billing account: " BILLING
fi

if ! gcloud projects describe "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud projects create "$PROJECT_ID" --name="Flood Claim Agent"
fi
gcloud billing projects link "$PROJECT_ID" --billing-account="$BILLING"
gcloud config set project "$PROJECT_ID"

echo "== Enabling APIs (~2 min) =="
gcloud services enable \
  run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  sqladmin.googleapis.com secretmanager.googleapis.com earthengine.googleapis.com \
  generativelanguage.googleapis.com aiplatform.googleapis.com apikeys.googleapis.com \
  iam.googleapis.com cloudresourcemanager.googleapis.com serviceusage.googleapis.com

echo
echo "Project ready: $PROJECT_ID"
echo "Next: register it for Earth Engine (Noncommercial / academic):"
echo "  https://code.earthengine.google.com/register?project=${PROJECT_ID}"
echo "Then deploy:  PROJECT_ID=$PROJECT_ID ./deploy/deploy.sh"
