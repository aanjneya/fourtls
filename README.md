# Walter — Autonomous Procurement & Supply Chain OS

**[Open the live hackathon demo](http://3.79.229.6/?access=0b13ee1d535689bdb48d309e0cdacd6cae875265)** and choose **Open workspace**, then **Guided tour**.

**Walter** is a multi-agent procurement and supply chain operating system built for mid-market manufacturers (piloted on **Acme Corporation GmbH** for the **CSEE × OpenAI Hackathon — Lio Challenge**).

Manufacturers lose production days when delivery slips, unilateral price notices, engineering changes, and unconfirmed POs stay buried across SAP exports, carrier trackers, PDFs, and supplier email threads. Walter unifies ERP truth, supplier reliability, contract audits, and live multi-round email negotiation into one shared workspace — keeping buyers in control of every purchase order commitment.

---

## Multi-Agent Architecture

Walter runs **14 specialized agents** coordinated through a deterministic event bus (`backend/core/coordinator.py`) over a **single-writer SQLite truth store** (`backend/core/store.py`). Agents never mutate each other's state directly; every handoff is a typed event (`backend/core/events.py`) and every fact change is recorded with source provenance in `field_changes` and `agent_log`.

```mermaid
flowchart TD
    Portal["ERP Exports · PDFs · Trackers · ECNs"] --> Watcher
    Watcher["Watcher"] -->|"files.changed"| Ingest["Ingest (Sole Truth Writer)"]
    Ingest -->|"truth.updated"| Reconciler["Reconciler"]
    Ingest -->|"truth.updated"| Risk["Risk"]
    Ingest -->|"truth.updated"| ContractGuard["Contract Guard"]
    Ingest -->|"truth.updated"| Receiving["Receiving"]
    Ingest -->|"truth.updated"| Detective["Detective"]

    Reconciler -->|"issue.raised"| Planner["Planner"]
    Reconciler -->|"issue.raised"| Chaser["Chaser (SMTP / IMAP)"]
    Reconciler -->|"issue.raised"| Detective
    Risk -->|"risk.updated"| Planner
    Risk -->|"risk.updated"| SourcingPaths["Sourcing Paths"]

    Detective -->|"root_cause.attributed"| Profiler["Profiler"]
    Profiler -->|"profile.updated"| SourcingPaths
    Profiler -->|"profile.updated"| NegPrep["Negotiation Prep"]
    SourcingPaths -->|"paths.updated"| NegPrep
    SourcingPaths -->|"paths.updated"| Opportunities["Opportunities"]

    Planner -->|"decision.created"| Buyer["Buyer Sign-Off (PP-07)"]
    Buyer -->|"decision.approved"| Planner
    Planner -->|"email.requested"| Chaser

    Buyer -->|"Plain-English Order"| OrderAgent["Autonomous Order Agent"]
    OrderAgent <-->|"Parallel RFQs · Multi-Round Negotiation · POs"| Suppliers["Live Supplier Emails"]
    Chaser <-->|"Follow-Ups & Replies"| Suppliers
    OrderAgent -->|"reply.received"| Ingest
    Chaser -->|"reply.received"| Ingest
```

### Agents & Responsibilities

| Agent | Module | What It Does | Listens To → Emits |
| :--- | :--- | :--- | :--- |
| **Watcher** | `backend/agents/watcher.py` | Monitors the customer portal and local mirror for new or updated ERP CSVs, spreadsheets, PDFs, and ECNs using content digests. | Portal / mirror → `files.changed` |
| **Ingest** | `backend/agents/ingest.py` | **Sole writer** to the supply-chain truth tables. Parses structured exports, PDFs/OCR, and supplier emails, logging every cell update in `field_changes`. Emits only on real diffs to prevent loops. | `files.changed`, `reply.received` → `truth.updated` |
| **Reconciler** | `backend/agents/reconciler.py` | Cross-checks POs, order confirmations, shipments, goods receipts, and drawing revisions to surface shortages, date slips, tracker mismatches, and rev-blocked stock in standardized Finding v1 format. | `truth.updated`, `risk.updated` → `issue.raised` |
| **Risk** | `backend/agents/risk.py` | Grades suppliers, parts, and products (`AAA`–`CCC`), detects shared-port/corridor exposure (e.g., Yantian), incorporates external market signals, and computes PP-07 risk circuit breakers. | `truth.updated`, `risk.refresh.requested` → `risk.updated` |
| **Planner** | `backend/agents/planner.py` | Computes steady-state coverage forecasts, evaluates recovery options (expedites, split deliveries, working-capital liquidity swaps), enforces Acme's PP-07 approval matrix, and executes approved actions. | `truth.updated`, `issue.raised`, `risk.updated`, `decision.approved`, `decision.rejected` → `forecast.updated`, `decision.created`, `email.requested` |
| **Chaser** | `backend/agents/chaser.py`, `chaser_autonomy.py` | Handles outbound supplier follow-ups over SMTP and inbound reply matching over IMAP (`In-Reply-To` / `References`), enforces anti-spam rate limits and buyer-review guardrails, and escalates silent threads. | `issue.raised`, `email.requested` → `reply.received` |
| **Receiving** | `backend/agents/handoff.py` | Connects arriving containers, terminal cut-offs, dock slots, and partial goods receipts so receiving teams match physical arrivals to exact PO lines. | `truth.updated` → dock handoff state |
| **Contract Guard** | `backend/agents/contract_guard.py`, `amendments.py` | Audits POs, confirmations, and draft amendments against signed contract terms — flagging unilateral price notices, claims waivers, and ECN revision mismatches (`ECN-2026-118 rev. C`). | `truth.updated`, `strategy.refresh.requested` → contract audits & findings |
| **Detective** | `backend/agents/detective.py` | Attributes delivery slips and confirmation discrepancies to root cause (`Supplier`, `Buyer`, `Carrier`, or `Unclear`) backed by document citations. | `truth.updated`, `issue.raised` → `root_cause.attributed` |
| **Profiler** | `backend/agents/profiler.py` | Computes supplier reliability scores (on-time %, average slip days, quantity accuracy), anonymous peer-median benchmarks (`faster` / `average` / `slower`), and contact-level negotiation memory. | `truth.updated`, `root_cause.attributed`, `reply.received`, `negotiation.closed` → `profile.updated` |
| **Sourcing Paths** | `backend/agents/sourcing_paths.py`, `portfolio.py` | Models dual-source allocations, switching costs, qualification gates, and 12-month net economics while holding quotes that fail active drawing revision checks. | `truth.updated`, `profile.updated`, `risk.updated` → `paths.updated` |
| **Negotiation Prep** | `backend/agents/negotiation_prep.py`, `rounds.py` | Combines buyer headroom, BATNA alternatives, contract audits, and supplier history into structured negotiation briefs and counter-offer playbooks. | `profile.updated`, `paths.updated` → negotiation briefs & playbooks |
| **Opportunities** | `backend/agents/opportunities.py` | Continuously scans portfolio changes, replies, and risk shifts to surface dated buyer actions and sourcing opportunities. | `truth.updated`, `paths.updated`, `risk.refresh.requested`, `reply.received`, `negotiation.closed`, `offer.verified`, `strategy.refresh.requested` → opportunity monitor |
| **Autonomous Order Agent** | `backend/agents/order_agent.py` | Runs end-to-end live purchasing from plain-English requests: matches Acme BOM & ECNs, emails parallel competitive RFQs over SMTP, polls IMAP every 15s, parses quotes (ignoring tooling/rejected counter numbers), answers supplier clarification questions, negotiates adaptively up to 4 rounds, pauses for PP-07 buyer sign-off, emails the PO confirmation, tracks post-PO acknowledgements, and supports 60-day delivery benchmark nudges. | Buyer prompt + IMAP replies → `reply.received`, `OutboxMessage`, `PurchaseOrder` |

### How Agents Communicate

1. **Event-Driven Handoffs (`Coordinator`)**: Every agent subscribes to specific event topics in `backend/core/events.py`. When an agent finishes work, it emits a compact payload (IDs only — e.g. `{issue_id, kind}` or `{inbox_id, supplier_id}`) onto the FIFO bus, and `Coordinator.run_until_idle()` drains downstream handlers deterministically under a shared lock.
2. **Single-Writer Truth Store (`SQLite`)**: Only **Ingest** mutates baseline supply-chain tables (`purchase_orders`, `order_confirmations`, `shipments`, `goods_receipts`, `stock`), writing every field diff to `field_changes`. Other agents read current truth and write only to their own derived tables (`issues`, `risk_scores`, `decision_cards`, `supplier_profiles`, `contract_audits`, `autonomous_orders`, `outbox`, `inbox`).
3. **Closed-Loop Email & Governance**: Outbound emails (`Chaser` and `Autonomous Order Agent`) stamp a unique `Message-ID` on `OutboxMessage`. When a supplier replies over email, IMAP polling matches `In-Reply-To` / `References`, persists the raw reply in `InboxMessage`, and emits `reply.received` — waking **Ingest**, **Profiler**, and **Opportunities** automatically while keeping every binding PO or contract commitment behind explicit **PP-07 buyer approval**.
4. **Full Auditability & Optional Telemetry**: Every agent step, LLM call, and guardrail score is recorded locally in `agent_log` and `guardrail_scores` (with optional Langfuse v3 export when keys are configured in `.env`).

---

## Repository Layout

| Layer | Path | Purpose |
| :--- | :--- | :--- |
| **Walter OS Frontend** | `walter/` | React + Vite workspace (3D Product assembly, Supply network map, New Order, Inbox, Supplier profiles, Sourcing, Evidence) served on `http://127.0.0.1:5177` |
| **FastAPI Multi-Agent Backend** | `backend/` | FastAPI + SQLite truth store (`backend/app/`, `backend/agents/`, `backend/core/`) running on `http://127.0.0.1:8017` |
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
