# End-to-End Deploy Guide (Buildathon)

**Deadline:** Fri 4 Dec 2026, 11:59 PM PKT. **Time needed:** about 1 hour, mostly waiting.

At the end you'll have:
- **Two Cloud Run services:**
  - `floodclaim-web`: the Next.js app, with Gemini handling the agent's tool choice, intake and narration.
  - `ee-service`: real Sentinel-1 flood analysis on Earth Engine.
- **A Cloud SQL Postgres database.**
- **Secrets in Secret Manager**, all billed to the GDG credits.

---

## Step 1: Merge the changes (5 min, on your machine)
```bash
cd buildathon-BiPolars
git pull
git am buildathon-gcp.patch          # if it conflicts: git am --abort && git am --3way buildathon-gcp.patch
npm install
npm test                             # expect: all tests pass (1 Postgres test skipped)
npm run dev                          # sanity check http://localhost:3000 (offline mode still works)
git push
```
The patch adds three commits:
- the real Earth Engine service (`ee-service/`);
- Postgres + Cloud Run support (`src/lib/db/pg-client.ts`, `Dockerfile`, `deploy/`);
- the Urdu/English date parsing fix.

## Step 2: Open Cloud Shell (no installs needed)
1. Go to https://shell.cloud.google.com, signed in with the account that redeemed the credits.
2. Clone the repo:
```bash
git clone https://github.com/Kashan-2912/buildathon-BiPolars && cd buildathon-BiPolars
chmod +x deploy/*.sh
```
If you'd rather work locally, install the gcloud CLI and run `gcloud auth login` first. Docker isn't needed either way, because the images are built on Cloud Build.

## Step 3: Create the project and link the credits (3 min)
```bash
./deploy/setup-project.sh
```
- If it asks for a billing account, pick the GDG credits one. Its name usually mentions credits or "GDP".
- **Write down the printed `PROJECT_ID`.**

Then check the credits are attached: Console → Billing → **Credits** should show the GDG credit.

## Step 4: Register for Earth Engine (2 min)
1. Open the link the script printed: `https://code.earthengine.google.com/register?project=<PROJECT_ID>`.
2. Choose **Unpaid usage → Academia & research** (or "Noncommercial") and confirm the project.

Without this step the satellite analysis returns 503, and the app quietly falls back to cached data.

## Step 5: Deploy everything (about 25 min, the first run creates Cloud SQL)
```bash
PROJECT_ID=<PROJECT_ID> ./deploy/deploy.sh
```
The script:
1. creates a runtime service account with the right roles;
2. creates the Artifact Registry repository;
3. creates the Cloud SQL Postgres 16 instance and database, with a random password stored in Secret Manager;
4. creates the secrets `AUTH_SECRET`, `HASH_SALT` and `EE_SERVICE_KEY`, plus a **Gemini API key** billed to the credits;
5. builds both images on Cloud Build;
6. deploys `ee-service`, then `floodclaim-web`, and prints both URLs and the health check.

The script can be re-run safely after any fix. Each run builds and deploys a new image.

## Step 6: Verify (5 min)
```bash
WEB=<web url printed>
curl -s $WEB/api/health | python3 -m json.tool
```
Expected health output:
- `"database": "connected"`
- `gemini.configured: true` and `effective_mode: "llm"`
- `earth_engine.configured: true`
- `claims_count: 11` (seeded automatically on first boot)
- `audit_chain.valid: true`

Test the satellite service directly (a field near Muzaffargarh, Aug 2025 floods):
```bash
EE=<ee-service url printed>
KEY=$(gcloud secrets versions access latest --secret=EE_SERVICE_KEY)
curl -s $EE/v1/analyze -H "x-service-key: $KEY" -H 'content-type: application/json' -d '{
 "polygon_coordinates":[[[71.190,30.070],[71.212,30.070],[71.212,30.088],[71.190,30.088],[71.190,30.070]]],
 "loss_date":"2025-08-28","include_thumbs":false}' | python3 -m json.tool
```
You should see real `flooded_pct`, scene dates, orbit and a `vh_series`. Then run the full flow in the browser:
1. **`/farmer`:** submit an Urdu claim with a photo.
2. **`/adjuster`:** log in as `adjuster@floodclaim.pk` / `adjuster123`, open the claim and check that the radar slider shows **real Sentinel-1 PNGs**, not drawings.
3. **`/governance`:** check the hash chain and run the red-team probes.

## Step 7: If something breaks
| Symptom | Fix |
|---|---|
| `billing account not found` / `permission denied` linking billing | The account running the script must be Billing Account User on the credits account. Use the same Google account that redeemed the credits. |
| Cloud Build fails at `next build` fetching Google Fonts | Re-run `deploy.sh`; this is a transient network issue. |
| `ee-service` returns 503 "earth engine unavailable" | Earth Engine registration (Step 4) isn't done, or isn't finished processing. Wait 5 min and retry. |
| `ee-service` returns 422 `NO_IMAGERY` | That plot or date has no Sentinel-1 pass in the window. Try a loss date between 2025-08-20 and 2025-09-05. |
| `ee-service` returns 502 with an EE error | Logs: `gcloud run services logs read ee-service --region asia-south1 --limit 50`. Send the error to Saad or Claude. |
| Web app 500 / database errors | Logs: `gcloud run services logs read floodclaim-web --region asia-south1 --limit 50` |
| Health shows `gemini.configured: false` | `gcloud secrets versions access latest --secret=GEMINI_API_KEY` should print a key. If it's empty, create a key in AI Studio (https://aistudio.google.com/apikey) **on this project**, then run `printf KEY \| gcloud secrets versions add GEMINI_API_KEY --data-file=-` and re-run `deploy.sh`. |
| Want the demo to use cached radar (faster, offline-safe) | `DEMO_MODE=cached ./deploy/deploy.sh`, or flip Demo Mode in the admin panel (`admin@floodclaim.pk` / `admin123`). |

## Step 8: Submit
- **GitHub repo:** https://github.com/Kashan-2912/buildathon-BiPolars
- **Deployed link:** the `floodclaim-web` URL.
- **Credits proof:** a screenshot of the credit redemption, plus Console → Billing → Reports filtered to this project.
- **Credits usage text:** see `docs/SUBMISSION.md`.
- **Demo video:** follow the script in `docs/SUBMISSION.md`.

## After the buildathon
To stop paying for the database once judging is over: `gcloud sql instances patch floodclaim-pg --activation-policy=NEVER` (or delete the project).
