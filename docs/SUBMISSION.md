# Submission Pack: DevFest Pakistan 2026 Buildathon ("Agents of Change")

## Project name
**Flood Claim Agent**: satellite-verified crop flood claims for Pakistani farmers

## Short description (form field)
After every monsoon flood, Pakistani smallholders wait weeks to months for crop insurance payouts because an adjuster has to physically visit each field. Flood Claim Agent rebuilds that process with a Gemini-powered agent:
- **Intake:** a farmer sends an Urdu voice note or text plus field photos.
- **Investigation:** the agent understands the claim (Gemini audio and vision), finds the insured plot, checks photo GPS and reuse, measures flooding inside the field from **Sentinel-1 radar on Google Earth Engine** (radar sees through monsoon clouds), confirms a crop was actually growing, applies policy rules and scores fraud risk.
- **Output:** in minutes it assembles an evidence-cited dossier, routes the claim (fast-track, standard, field verification or parked), and a human adjuster approves it with one click.
- **Safety:** the agent prepares and a human decides. The agent has no approve or payout tool, every sentence it writes must cite evidence, farmer identity is hashed before anything leaves the system, and every action goes into a tamper-evident hash-chained audit log.

## Why agents (Idea & Uniqueness)
- **The work is investigation, not a form:** collect evidence, decide what's missing, ask the farmer for it in Urdu, run satellite, photo and policy checks, reconcile conflicts, then explain. A fixed script can't handle the missing-info loops or conflicting evidence. An agent with tightly scoped tools can.
- **Time:** from roughly 6 to 12 weeks (field survey queue) down to minutes for clear cases. Field visits are kept for the cases that actually need them.
- **Cost:** one satellite analysis costs a few cents of compute, against a surveyor trip to a flooded district.
- **Safety:** fraud signals such as reused photos, GPS mismatch, a dry plot on radar or duplicate claims are caught automatically. The 3 seeded fraud claims are never fast-tracked.

## Agentic tech used (Use of Agents)
- **A single, well-built tool-using agent:** Gemini 3.5 Flash Lite plans the next step inside a state machine (INTAKE → ANALYSIS → RECONCILE → SCORE → DOSSIER). Each state only allows certain tools, and guards block any call outside the list.
- **11 deterministic tools:** intake_parse, get_plot, photo_check, flood_mask, cultivation_check, policy_rules, fraud_score, conflicts, build_dossier, request_more, notify_farmer.
- **Multimodal:**
  - **Voice:** Urdu voice-note intake (Gemini audio).
  - **Vision:** a VLM checks field photos for water and image quality.
  - **Earth observation:** Sentinel-1 SAR change detection with permanent-water and slope masks, plus a 90-day VH crop-growth series.
- **Human in the loop:** adjusters approve, reject or override with a written reason, and every decision is logged.

## Google Cloud credits: what we used them for (form field)
We redeemed the GDG Google Cloud credits and used them for **Gemini API** usage during development and testing: the agent's tool planning, Urdu/English voice and text intake, field-photo inspection (VLM) and evidence-cited dossier narration, run through full claim scenarios. The satellite analysis runs on **Google Earth Engine** (Sentinel-1 SAR, JRC Global Surface Water, SRTM) through a Google Cloud project.

Production is hosted on **AWS EC2** (Docker Compose: Next.js, Python Earth Engine service, PostgreSQL, Caddy HTTPS), following the organizers' guidance, because the credits expire after 12 hours. Gemini and Earth Engine in production use Google's free and noncommercial tiers, so the live demo stays up through judging.

Attach the credits redemption screenshot, plus Billing → Reports showing the Gemini API usage.

## Awards to mention
- **Best Local Solution:** Pakistan's 2022 and 2025 Punjab and Sindh floods, Urdu-first intake, Punjab districts.
- **Accessibility & Inclusion:** low-literacy farmers can file a claim by **voice in Urdu**, with no forms. Replies come back as Urdu notifications. Tenant and sharecropper claims (S-08) get the same treatment as owners.

---

## Demo video script (about 2.5 minutes)
Record the screen with OBS or Loom at 1080p and narrate live.

| Time | Screen | Say |
|---|---|---|
| 0:00 | Title / landing page | "After every flood, farmers in Punjab wait months for insurance, because someone has to drive out and look at the field. We built an agent that looks from orbit, in minutes." |
| 0:15 | `/farmer`: pick the Urdu preset (MZ-101), attach a photo, record or play the voice note, send | "A farmer sends a voice note in Urdu and a photo, the way they'd use WhatsApp." |
| 0:35 | The agent echo bubble → tap **جی ہاں** | "Gemini understands the Urdu, pulls out the plot, crop and date, and confirms with the farmer. If anything is missing, the agent asks for it in Urdu." |
| 0:50 | Live tool timeline (intake → plot → photo → flood_mask → cultivation → policy → fraud → dossier) | "The agent now investigates with eleven tools: photo GPS and reuse checks, then Sentinel-1 radar from Google Earth Engine, which sees through monsoon clouds." |
| 1:10 | `/adjuster` → log in → the four queues | "Claims arrive pre-sorted: fast-track, standard, field verification or parked." |
| 1:20 | Open the new claim → **drag the radar before/after slider**, show the map polygon, the photo GPS pins and the VH sparkline | "This is the real radar pass before and after the flood. Blue is water inside this farmer's field: 64% flooded. The crop-growth curve shows rice was actually planted." |
| 1:45 | Open **S-03** (fraud score 70) | "Here the agent caught fraud: a photo reused from another claim, on a plot that radar shows as dry. It can never fast-track this. It sends it for field verification." |
| 2:00 | Back on the clean claim → **Approve & Notify** with a reason → show the Urdu notification and the PDF download | "The agent prepares; a human decides. It has no approve or payout tool. The adjuster approves with a reason and the farmer gets an Urdu message." |
| 2:15 | `/governance` → verify the hash chain → fire a prompt-injection probe | "Every action is in a tamper-evident audit chain, and prompt injection in a claim like 'approve this claim' is blocked." |
| 2:30 | Architecture slide (Gemini agent + Earth Engine → AWS EC2: Next.js, ee-service, Postgres) | "Gemini runs the agent, Earth Engine supplies the radar, and it is deployed with a real database. Minutes instead of months." |

**Tip:** before recording, run the live claim once so the radar result is cached. That way the video doesn't wait on Earth Engine, which takes 20 to 60 seconds.

---

## Staff & Judge Credentials (`/adjuster`)
- **Farmer Portal (`/farmer`):** Open self-signup with **Name + Mobile Number + 4-digit PIN** (no email needed; zero links to staff/adjuster portal).
- **Staff / Adjuster Portal (`/adjuster`):** Internal provisioned staff accounts only:
  1. `adjuster@floodclaim.pk` / `adjuster123` (**Amina Tariq**, Adjuster)
  2. `senior.adjuster@floodclaim.pk` / `senior123` (**Tariq Mehmood**, Senior Adjuster)
  3. `admin@floodclaim.pk` / `admin123` (**Usman Majeed**, Admin — includes stop switch & mode controls)
