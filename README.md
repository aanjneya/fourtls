# Walter — Autonomous Procurement & Supply Chain OS

**Walter** is an autonomous procurement and supply chain operating system built for mid-market manufacturers (piloted on **Acme Corporation GmbH** for the **CSEE × OpenAI Hackathon — Lio Challenge**).

Manufacturers lose production days when delivery slips, unilateral price notices, engineering changes, and unconfirmed POs stay buried across SAP exports, carrier trackers, PDFs, and supplier email threads. Walter unifies ERP truth, supplier reliability, contract audits, and live multi-round email negotiation into a single shared workspace — keeping buyers in control of every purchase order commitment.

---

## What Walter Does

- **Autonomous New Orders & Live Supplier Negotiation**: Describe an order in plain English (e.g., *"50,000 impellers by Feb 20 under CNY 6.00"*). Walter matches the component to Acme's BOM, auto-enforces active Engineering Change Notices (such as `ECN-2026-118 rev. C`), emails all eligible suppliers in parallel over SMTP, polls IMAP for live replies, parses quotes and clarifications with OpenAI/Anthropic, runs adaptive multi-round counter-offers (up to 4 rounds), and notifies the buyer for **PP-07 policy sign-off** before sending the PO confirmation and tracking the supplier's formal acknowledgement.
- **3D Product & BOM Risk Inspector**: Interactive 3D pump assembly view linking every component to live stock coverage, open PO lines, contract audits, ECN drawing revisions, and downloadable source evidence.
- **Supply Network & Continuity Modeling**: 2D supplier map across all connected vendors and shipments with on-time delivery histories, shared-port outage exposure (e.g., Yantian concentration), and live Walter-created PO tracking.
- **Contract Guard, Discrepancy Attribution & Sourcing Advisor**: Automatically detects unilateral price notices, confirmation mismatches, capacity limits, and outdated revision quotes (holding outdated rev. B quotes when rev. C is mandated), and models multi-supplier transition paths with ECB FX normalization.
- **Supplier Reliability & Bi-Monthly Benchmark Nudges**: Tracks supplier-weighted on-time performance and average delivery slip against anonymous workspace peer medians, with a 60-day rate-limited benchmark follow-up workflow (`POST /api/orders/benchmark-nudge`).
- **Buyer-Controlled Governance (`PP-07`)**: Keeps baseline ERP files read-only, enforces approval thresholds by EUR order value, and logs full provenance across SQLite (`OutboxMessage`, `InboxMessage`, `PurchaseOrder`, `AgentLog`) with optional Langfuse telemetry.

---

## Architecture

| Layer | Path | Purpose |
| :--- | :--- | :--- |
| **Walter OS Frontend** | `walter/` | React + Vite workspace (Product 3D assembly, Supply network, New Order, Inbox, Supplier profiles, Sourcing, Evidence) served on `http://127.0.0.1:5177` |
| **FastAPI Multi-Agent Backend** | `backend/` | FastAPI + SQLite truth store (`backend/app/`, `backend/agents/`, `backend/core/`) running on `http://127.0.0.1:8017` — includes Ingestion, Reconciler, Contract Guard, Risk/Profiler, Sourcing Advisor, Chaser, and Autonomous Order Agent |
| **Shared API Contract** | `API_CONTRACT.ts` | Single source of truth for REST endpoints and domain types across frontend and backend |

---

## Getting Started

- **Live setup (OpenAI/Anthropic keys, Gmail SMTP/IMAP, `.env`, launch)**: See **[SETUP.md](SETUP.md)**
- **Workspace & narrated demo guide**: See **[walter/README.md](walter/README.md)**

Quick start after configuring `.env`:
```bash
./scripts/walter.sh
```
Then open **[http://127.0.0.1:5177/](http://127.0.0.1:5177/)** (or `http://127.0.0.1:5177/?mock=1` for the offline snapshot preview).
