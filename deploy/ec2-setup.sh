#!/usr/bin/env bash
# Run ON the EC2 instance (Ubuntu 24.04) from inside the cloned repo:
#   ./deploy/ec2-setup.sh
# Installs Docker, adds swap (Next.js build needs RAM), writes .env with random secrets, starts the stack.
set -euo pipefail

if ! command -v docker >/dev/null; then
  echo "== Installing Docker =="
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

if ! swapon --show | grep -q swapfile; then
  echo "== Adding 4G swap =="
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

if [ ! -f secrets/ee-key.json ]; then
  echo "!! Missing secrets/ee-key.json (Earth Engine service account key). See docs/DEPLOY_GUIDE.md step 2."
  exit 1
fi

if [ ! -f .env ]; then
  echo "== Writing .env =="
  IP=$(curl -s https://checkip.amazonaws.com)
  rand() { openssl rand -hex "$1"; }
  read -rp "Earth Engine project ID: " EE_PROJECT
  read -rp "Gemini API key: " GEMINI_API_KEY
  read -rp "Domain [${IP//./-}.sslip.io]: " DOMAIN
  DOMAIN=${DOMAIN:-${IP//./-}.sslip.io}
  cat > .env <<ENV
DOMAIN=$DOMAIN
POSTGRES_PASSWORD=$(rand 16)
AUTH_SECRET=$(rand 32)
HASH_SALT=$(rand 16)
EE_SERVICE_KEY=$(rand 24)
EE_PROJECT=$EE_PROJECT
GEMINI_API_KEY=$GEMINI_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
DEMO_MODE=live
AGENT_MODE=llm
ENV
  chmod 600 .env
fi

echo "== Building and starting (first build ~5-8 min) =="
sudo docker compose up -d --build
sleep 15
DOMAIN=$(grep ^DOMAIN= .env | cut -d= -f2)
echo
echo "App:    https://$DOMAIN"
echo "Health: https://$DOMAIN/api/health"
curl -sk "https://$DOMAIN/api/health" | head -c 500; echo
