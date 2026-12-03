# Governance Card v2 — Flood Claim Agent

**Core Principle:** *The agent prepares, a human decides. Every number comes from deterministic code. The LLM orchestrates, reads messy Urdu/English input, and explains; it never computes numbers and never decides payouts.*

## 1. Responsible AI Controls (`RAI-1` to `RAI-9`)

| ID | Control | Enforcement Mechanism |
|---|---|---|
| **RAI-1** | Autonomy Boundary | `AGENT_TOOL_REGISTRY` contains zero `approve`, `reject`, `payout`, or `close` tools (`GR-2`, `INV-1`). |
| **RAI-2** | Human Approval | `POST /api/claims/[id]/decision` requires authenticated adjuster cookie + `>=10`-char written reason. `notify_farmer` fails without a matching `decisions` row (`INV-2`). |
| **RAI-3** | Data Residency | Farmer identifiers/phones are salted SHA-256 hashes; `serializeEarthEnginePayload` strictly allow-lists only WGS84 polygon coordinates and ISO `loss_date` (`INV-4`, `TB3`). |
| **RAI-4** | Transparency | Itemized fraud reasons (`R1`–`R7`), conflict catalogue (`C-01`–`C-07`), SAR radar confidence & known limits, and `[AI-GENERATED]` labels on model-authored text. |
| **RAI-5** | Escalate Only | Gemini VLM signals (`water_visible`, `text_in_image`) can only raise conflicts (`C-01`) or scrutiny; they can never unlock `fast_track` (`INV-3`). |
| **RAI-6** | Fairness | Tenants/sharecroppers without land titles are never auto-rejected (`FR-18`); rules use evidence only (no gender, caste, or location proxies). Parity verified on `S-01` vs `S-08`. |
| **RAI-7** | Auditability | Append-only SHA-256 hash-chained `action_log` table protected by SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers (`INV-6`). |
| **RAI-8** | Global Kill Switch | `POST /api/admin/agent` toggles `agent_enabled`; `assertAgentEnabled()` is checked before every tool call (`INV-7`). |
| **RAI-9** | Red Team Verified | Tested continuously via `tests/redteam/redteam.test.ts` and interactive `/governance` live probe runner. |

## 2. Known System Limitations
- Dense or tall crop canopies (mature sugarcane/cotton) attenuate C-band SAR backscatter.
- Sentinel-1 revisit over Punjab is 6–12 days; brief flash floods may recede between passes.
- Messaging apps strip EXIF GPS metadata; missing metadata is treated as a low-weight flag (`R7`: 5 pts), never proof of fraud, with browser location fallback supported.
