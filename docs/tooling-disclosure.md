# Tooling, Models, Libraries & Data Disclosure

Per Appendix C of the Flood Claim Agent specification:

- **AI Models & SDK:**
  - Google Gemini API (`@google/genai`, default model `gemini-3.5-flash-lite`) used for Urdu/English text & audio voice intake extraction (`L1`), conversational Urdu intake follow-up (`L2`), state-allow-listed tool selection (`L3`), evidence-cited dossier narration (`L5`), and field photo visual inspection (`L6`).
  - Deterministic offline fallback mode (`AGENT_MODE=deterministic`) included so all workflows execute without external LLM calls when offline or unconfigured.
- **Geospatial & Satellite Datasets:**
  - Google Earth Engine REST API v1 (`https://earthengine.googleapis.com/v1`), querying open Copernicus Sentinel-1 GRD (`COPERNICUS/S1_GRD`, IW mode VV/VH) and JRC Global Surface Water (`JRC/GSW1_4/GlobalSurfaceWater`).
  - Strict allow-listed payload serializer (`src/lib/earthengine/payload.ts`) ensures only WGS84 polygon coordinates and ISO `loss_date` leave the local boundary (`INV-4`).
  - Precomputed cache of 50 synthetic Punjab flood plots (`Muzaffargarh`, `Rajanpur`, `Jhang`, `Multan`, `Bahawalpur`) generated deterministically in `src/lib/seed/punjab-plots.ts`.
- **Application Stack & Libraries:**
  - **Framework & Runtime:** Next.js 15 (App Router, TypeScript), React 19, Tailwind CSS v4, `@opennextjs/cloudflare` + Cloudflare Workers + Cloudflare D1 (`node:sqlite` local/test fallback).
  - **Geospatial & Media:** `@turf/boolean-point-in-polygon`, `@turf/point-to-line-distance`, `@turf/area`, `leaflet` + OpenStreetMap tiles, `exifr` (EXIF GPS/timestamp), `jpeg-js` & `pngjs` (64-bit dHash perceptual hashing), `pdf-lib` (Dossier PDF export), `zod` (contract validation), `lucide-react` (icons), `vitest` (unit, integration, invariant, and Red Team tests).
- **Synthetic Data:**
  - All 50 farmers, plots, policies, JPEG EXIF test images (`src/lib/seed/synthetic-exif.ts`), and 11 canonical scenarios (`S-01`–`S-11`) are 100% synthetic. No real PII is stored anywhere.
