# End-to-End Deploy Guide: AWS EC2 (Buildathon)

**Deadline:** Fri 4 Dec 2026, 11:59 PM PKT. **Live judging:** Sun 6 Dec. **Time needed:** about 45 min.

**Why this setup:** the GDG $5 Google Cloud credits expire after 12 hours, and the organizers advised against deploying on GCP. So the app runs on **one EC2 instance with Docker Compose**:

```
Internet ──HTTPS──> Caddy ──> web (Next.js + Gemini agent) ──> Postgres
                                   └──> ee-service (Python) ──> Google Earth Engine
```

Gemini and Earth Engine use an **unbilled** Google project (free tier and noncommercial Community tier), so they keep working after the credits expire. The credits are only for development and testing usage, to give you the required proof (step 7).

---

## Step 1: Merge the changes (5 min, Kashan's laptop)
```bash
cd buildathon-BiPolars && git pull
git am buildathon-aws.patch            # if it conflicts: git am --abort && git am --3way buildathon-aws.patch
npm install && npm test                # all tests pass (1 Postgres test skipped)
git push
```

## Step 2: Google side: Earth Engine + Gemini keys (10 min)
1. Open https://shell.cloud.google.com, clone the repo, and run:
   ```bash
   git clone https://github.com/Kashan-2912/buildathon-BiPolars && cd buildathon-BiPolars
   bash deploy/google-free-setup.sh
   ```
   **Note the `EE project` ID.** `ee-key.json` downloads to your laptop.
2. **Register Earth Engine.** Open the printed link → **Unpaid usage** → **Academia & research** → **Community tier** (this tier doesn't need billing).
3. **Create a Gemini key.** Go to https://aistudio.google.com/apikey → **Create API key** → choose the same EE project. Copy the key.

## Step 3: Launch EC2 (5 min, AWS console)
| Setting | Value |
|---|---|
| Region | **ap-south-1 (Mumbai)**, the closest to Pakistan |
| AMI | **Ubuntu Server 24.04 LTS** |
| Instance type | **t3.small** (2 GB) works; **t3.medium** builds faster |
| Storage | **20 GB gp3** |
| Security group | Inbound **22** (your IP), **80** and **443** (0.0.0.0/0) |
| Elastic IP | **Allocate and associate one**, so the URL stays the same if the instance restarts before Sunday |

## Step 4: Deploy (10 to 15 min)
From the laptop:
```bash
scp -i key.pem ee-key.json ubuntu@<ELASTIC_IP>:~/ee-key.json
ssh -i key.pem ubuntu@<ELASTIC_IP>
```
On the server:
```bash
git clone https://github.com/Kashan-2912/buildathon-BiPolars && cd buildathon-BiPolars
mkdir -p secrets && mv ~/ee-key.json secrets/ee-key.json
./deploy/ec2-setup.sh
```
The script:
1. installs Docker and adds 4 GB swap (the Next.js build needs it);
2. asks for the **EE project ID**, the **Gemini key** and the domain. Press Enter for the default `<ip-with-dashes>.sslip.io`, which gives free HTTPS with no domain to buy;
3. writes `.env` with random secrets;
4. builds and starts all 4 containers.

On first boot the app creates the schema and seeds 50 plots and 11 demo claims automatically.

## Step 5: Verify (5 min)
```bash
curl -s https://<DOMAIN>/api/health | python3 -m json.tool
```
Expected:
- `"database": "connected"`
- `gemini.configured: true` and `effective_mode: "llm"`
- `earth_engine.configured: true`
- `claims_count: 11`
- `audit_chain.valid: true`

Test the satellite service from inside the server. It isn't exposed to the internet:
```bash
sudo docker compose exec ee-service python -c "
import json,os,urllib.request
body=json.dumps({'polygon_coordinates':[[[71.190,30.070],[71.212,30.070],[71.212,30.088],[71.190,30.088],[71.190,30.070]]],'loss_date':'2025-08-28','include_thumbs':False}).encode()
r=urllib.request.Request('http://localhost:8080/v1/analyze',body,{'content-type':'application/json','x-service-key':os.environ['EE_SERVICE_KEY']})
print(json.dumps(json.load(urllib.request.urlopen(r,timeout=120)),indent=1)[:1500])"
```
You should see a real `flooded_pct`, scene dates, orbit and a `vh_series`. Then run the full flow in the browser:
1. **`/farmer`:** submit an Urdu claim with a photo.
2. **`/adjuster`:** log in as `adjuster@floodclaim.pk` / `adjuster123`, open the claim and check the radar slider shows **real Sentinel-1 images**.
3. **`/governance`:** check the hash chain and run the red-team probes.

**Before judging:** run each demo claim once so its radar result is cached. The demo then won't wait 20 to 60 seconds on Earth Engine.

## Step 6: If something breaks
| Symptom | Fix |
|---|---|
| Build killed / out of memory | Check swap is on (`swapon --show`), or resize to t3.medium. Then `sudo docker compose up -d --build`. |
| HTTPS doesn't work | Ports 80 and 443 must be open in the security group. Check `sudo docker compose logs caddy`. The domain must match the Elastic IP. |
| `earth_engine` errors / 503 from ee-service | Earth Engine registration (step 2.2) isn't done or not processed yet. Wait 5 min. Check `sudo docker compose logs ee-service`. |
| 422 `NO_IMAGERY` | No Sentinel-1 pass in the window. Use a loss date between 2025-08-20 and 2025-09-05. |
| `gemini.configured: false` / 429 rate limit | Check `GEMINI_API_KEY` in `.env`. On free-tier 429s, retry, or set `AGENT_MODE=deterministic` in `.env` (the app works without Gemini). |
| Web 500 errors | `sudo docker compose logs web --tail 100` |
| Change settings | Edit `.env`, then `sudo docker compose up -d` |
| Pull new code | `git pull && sudo docker compose up -d --build` |
| Demo must not depend on Earth Engine | Set `DEMO_MODE=cached` in `.env`, then `sudo docker compose up -d` |

## Step 7: Google Cloud credits proof (required by the rules)
Do this **within the 12-hour credit window**:
1. **Screenshot the credits redemption page** (or Billing → Credits showing the GDG credit).
2. In a project **linked to the credits billing account**, create a second Gemini key (AI Studio → Create key → pick that project). Use it locally (`.env.local`, `npm run dev`) for development and test runs, e.g. a few full claim runs. It must **not** go on the server, because it dies when the credits expire.
3. Screenshot **Billing → Reports** showing the Gemini API usage against the credits.
4. Usage text for the form: see `docs/SUBMISSION.md`.

## Step 8: Submit (form link on the GDG Discord)
- **Repo:** https://github.com/Kashan-2912/buildathon-BiPolars
- **Deployed link:** `https://<DOMAIN>`
- **Credits proof:** the screenshots from step 7 plus the usage text.
- **Demo video:** follow the script in `docs/SUBMISSION.md`.

---
### Alternative: Google Cloud Run (not used)
`deploy/setup-project.sh` and `deploy/deploy.sh` deploy the same app to Cloud Run + Cloud SQL. They aren't used because the credits expire in 12 hours.
