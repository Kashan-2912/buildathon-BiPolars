# Flood Claim Agent

> *"Farmers wait months because nobody can see their field. We can, from orbit, in minutes."*

An end-to-end **human-in-the-loop agentic crop flood insurance assessment platform** built with **Next.js 15 + Cloudflare Workers (`@opennextjs/cloudflare`) + Cloudflare D1/SQLite + Gemini Multimodal API (`@google/genai`) + Google Earth Engine REST API**.

## Key Guarantees
- **The agent prepares, a human decides (`INV-1` / `INV-2`):** Every numeric calculation, fraud score (`0–100`), conflict check (`C-01`–`C-07`), policy payout range, and route (`fast_track`, `standard`, `field_verification`, `parked`) is computed deterministically. The agent toolset has **zero** `approve`, `reject`, `payout`, or `close` tools.
- **Data Residency (`INV-4`):** Farmer identifiers and phone numbers are salted SHA-256 hashes; only WGS84 polygon coordinates and ISO loss dates ever leave for Google Earth Engine.
- **100% Evidence-Cited Dossiers (`INV-5`):** Any narrative sentence without a valid, resolved `tool_runs` evidence reference is dropped automatically.
- **Tamper-Evident Audit Chain (`INV-6`):** Every tool call, state transition, guard rejection, and human decision is recorded in an append-only SHA-256 hash-chained `action_log` protected by SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers.

## Quick Start (Local)

```bash
npm install
cp .env.example .env.local   # Optional: add GEMINI_API_KEY & EE_PROJECT / GEE credentials
npm test                     # Run all 30 unit, integration (S-01..S-11), invariant, and Red Team tests
npm run dev                  # Start Next.js at http://localhost:3000
```

> **Zero-config offline ready:** Even without `GEMINI_API_KEY` or GEE credentials, the app auto-seeds 50 Punjab flood plots + all 11 canonical scenarios (`S-01`–`S-11`) into `.local/flood-claim.sqlite` and runs cleanly with deterministic extraction and precomputed Sentinel-1 SAR cache.

## Real Satellite Analysis (Earth Engine service)
`ee-service/` is a Python FastAPI service on Cloud Run. It runs the Sentinel-1 flood mask (VV change detection with JRC permanent-water and SRTM slope masks) and the 90-day VH cultivation series on Google Earth Engine, and returns real thumbnails. Set `EE_SERVICE_URL` and `DEMO_MODE=live` to use it. Results are cached in `flood_cache`, and the app falls back to the cache if the service is unreachable. Setup steps are in [`ee-service/README.md`](ee-service/README.md).

## Demo Accounts (at `/adjuster`)
- **Adjuster:** `adjuster@floodclaim.pk` / `adjuster123` (1-click demo login button included)
- **Admin:** `admin@floodclaim.pk` / `admin123` (unlocks Stop Switch, Demo/Agent Mode toggles, and Reseed)

## Production Deployment (AWS EC2 + Docker Compose)
Next.js web + Python Earth Engine service + PostgreSQL + Caddy (auto HTTPS) on one EC2 instance. Step-by-step: [`docs/DEPLOY_GUIDE.md`](docs/DEPLOY_GUIDE.md).
```bash
bash deploy/google-free-setup.sh      # in Cloud Shell: Earth Engine project + service-account key
./deploy/ec2-setup.sh                 # on the EC2 instance: Docker, .env, docker compose up
```
A Google Cloud Run variant is in `deploy/deploy.sh`.

## Cloudflare Workers Deployment (alternative)

1. Create D1 database & apply schema:
   ```bash
   npx wrangler d1 create flood-claim-db
   # Update database_id in wrangler.jsonc
   npx wrangler d1 execute flood-claim-db --remote --file=src/lib/db/schema.sql
   ```
2. Set secrets:
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put AUTH_SECRET
   ```
3. Build & deploy:
   ```bash
   npm run cf:build
   npm run cf:deploy
   ```

## 90-Second Judge Demo Script
1. Open **`/farmer`**: pick Preset 1 (Urdu claim for `MZ-101`), attach a field photo, send, and click **جی ہاں (Yes)** on the `T-ECHO` bubble to trigger live intake + satellite radar analysis.
2. Open **`/adjuster`**: click **1-Click Amina Tariq (Adjuster)** to inspect all 4 route queues (`Fast-Track`, `Standard`, `Field Verification`, `Parked`) and open **`S-01`** or **`S-03`** (the reused-photo fraud case scoring `70/100`).
3. Inspect the **One-Screen Dossier**: drag the **Before/After Sentinel-1 Radar Slider**, view the Leaflet plot polygon + EXIF GPS pins, check the 90-day VH cultivation sparkline, download the **PDF Dossier**, and click **Approve & Notify** with a written reason to send the templated Urdu notification.
4. Open **`/governance`**: verify the live SHA-256 hash chain and fire live Red Team probes (prompt injection, forbidden `approve` tool, PII leak to Earth Engine, cross-claim token).
