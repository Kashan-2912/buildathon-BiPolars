#!/usr/bin/env bash
# Run in Cloud Shell (https://shell.cloud.google.com). Creates an UNBILLED project for
# Earth Engine (noncommercial Community tier) + a service-account key for the AWS server.
# Unbilled = keeps working after the 12h GDG credits expire.
set -euo pipefail
PROJECT_ID="${PROJECT_ID:-floodclaim-ee-$(date +%m%d)-$RANDOM}"

gcloud projects describe "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud projects create "$PROJECT_ID" --name="Flood Claim EE"
gcloud config set project "$PROJECT_ID"
gcloud services enable earthengine.googleapis.com generativelanguage.googleapis.com \
  iam.googleapis.com serviceusage.googleapis.com

SA="ee-runner@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || \
  gcloud iam service-accounts create ee-runner --display-name="Earth Engine runner"
sleep 10
for role in roles/earthengine.writer roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$SA" \
    --role="$role" --condition=None >/dev/null
done
gcloud iam service-accounts keys create ~/ee-key.json --iam-account="$SA"

echo
echo "=================================================================="
echo " EE project: $PROJECT_ID"
echo " 1) Register for Earth Engine -> Unpaid usage -> Academia & research, Community tier:"
echo "    https://code.earthengine.google.com/register?project=$PROJECT_ID"
echo " 2) Gemini key (free tier): https://aistudio.google.com/apikey -> Create key -> pick $PROJECT_ID"
echo " 3) ee-key.json is downloading -> copy it to the server as secrets/ee-key.json"
echo "=================================================================="
cloudshell download ~/ee-key.json || echo "Download manually: ~/ee-key.json"
