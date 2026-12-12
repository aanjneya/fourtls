# Live Task Board

> Lightweight shared board synced via `.brain/` on `main` (replaces separate lock files).
> Format: `[ ]` todo, `[~] @<id> Task (active/folder/, shared-hub-file)` in progress, `[x] @<id>` done.
> **Collision check**: Always list active folders and shared hub files (`API_CONTRACT.ts`, `package.json`, root router/layout, DB schema) in parentheses on your `[~]` task. Warn the user before editing a path listed on another teammate's active `[~]` task.

## Now (Active Sprint)

- [~] @shaurya Astra-style circuit film: agent characters, circuit map with supplier profile colour-in, storyboard (cinema/ only, no edits to launch/ or frontend/film/ while the Codex V3 render runs). Plan: cinema/PLAN.md

- [~] @shaurya Synchronized offline narration for both Walter demos (frontend/src/negotiation/CaseRoom.tsx, frontend/src/Demo.tsx, frontend/src/narration/, frontend/tests/)

- [ ] Drop CSEE Hack challenge briefs & rubric into `challenge/`
- [ ] Fill in `.brain/GOAL.md` (Core Goal, Must-Have Scope, Non-Goals)
- [ ] Define initial endpoints & types in `API_CONTRACT.ts` + mock payloads
- [ ] Fill in `.brain/DESIGN_SYSTEM.md` and `.brain/DEMO_SCRIPT.md`

## Next

- [ ] _Add vertical slices here once the challenge is chosen_

## Done

- [x] @shaurya Langfuse bonus · The Seventh Document. The one-minute film, judge brief, redacted trace evidence and 50-order offline replay are on the editing Mac in `../LangfuseBonus/Walter-Langfuse.zip`. For authorized judges only.

- [x] @shaurya Walter · Same as last time? Four-minute story film with ten W agents, two orders and Future Paths (frontend/film/same/, launch/same/). [Screening notes](DEMO_SCRIPT.md) for the local cut. V7 and V9 preserved.
- [x] @shaurya Walter V8 and V9 · 3:58 with final Walter OS captures, supplier memory, simulated backup flight, client pricing and subtitles (frontend/film/v9/, launch/v9/). [Screening notes](DEMO_SCRIPT.md) for the final supplier narration at ebfb851 on shaurya. Matching copies on main and devansh. V7 and V8 preserved.

- [x] @shaurya Walter V7 · 3:58 following one price decision through the supplier profile, agents, Radar and shared port (launch/v7/, frontend/film/v7/). [Screening notes](DEMO_SCRIPT.md) on shaurya. V6 preserved.

- [x] @aanjneya Added autonomous New Order end-to-end flow on `feat/new-order-flow` with top-nav tab, live header notifications, ECN/BOM grounding, custom supplier discovery, multi-round negotiation, and Walter-tagged PO recording (`walter/`, `backend/agents/order_agent.py`, `backend/app/orders.py`, `backend/tests/test_orders.py`, `API_CONTRACT.ts`).
- [x] @shaurya Walter V6 · 3:58 with a quieter opening, one supplier exchange, a longer forecast and impeller-to-tyre transition (launch/v6/, frontend/film/v6/). [Playback notes](DEMO_SCRIPT.md) on shaurya. V5 preserved.

- [x] @shaurya Walter V5 · 3:58 on supplier profiles, predictive risk and preapproved follow-ups (launch/v5/, frontend/film/v5/). [Screening notes](DEMO_SCRIPT.md) on shaurya. V3, V4 and cinema unchanged.

- [x] @shaurya Walter V4 · 3:58 supplier decisions, shortage radar and financial scenarios (launch/v4/, frontend/film/v4/). [Playback notes](DEMO_SCRIPT.md) on shaurya. V3 unchanged.

- [x] @shaurya Walter V3 · 2:54 supplier intelligence film, interactive Profiles and timing study (launch/, frontend/film/, frontend/src/launch/, frontend/public/launch/, frontend/tests/launch.spec.ts). [Demo beats](DEMO_SCRIPT.md) and paired study on shaurya.

- [x] @shaurya Walter 4:58 film and interactive risk replay on shaurya (launch/, frontend/film/, frontend/src/launch/, frontend/public/launch/, frontend/tests/launch.spec.ts). Includes the a021ab7 Product and Network captures, next-day receipts and a separate 90-second stage cut. [Viewing notes](DEMO_SCRIPT.md)

- [x] @shaurya Walter launch film, supplier decision replay and pitch research on shaurya (launch/, frontend/film/, frontend/src/launch/, backend/app/studio.py). See [presenter notes](DEMO_SCRIPT.md). Both prior guided demos remain available.

- [x] @leo Connected Walter’s Product page to the indexed Product API, evidence downloads and reviewed drafts (`walter/`, `backend/app/`, `API_CONTRACT.ts`). Removed the parts rail and fixed viewport resizing on part selection.

- [x] @leo Integrated the original 2D supplier map into Walter OS on port 5177 (`walter/`, `frontend/src/SupplierRouteMap.tsx`, `scripts/walter*.sh`). Verified map, outage and navigation on desktop and mobile.

- [x] @shaurya Added public discovery, negotiation follow-up, mail and sync recovery, saved watches, amendment, schedule and capacity checks, release and receipt evidence (backend/, API_CONTRACT.ts). Both HTTP replays passed. See [live checks](../backend/LIVE.md) for reproduction and outstanding buyer evidence.

- [x] @shaurya Sourcing roadmap, opportunity monitoring, catalogue search, receipt savings ledger, revision checks and live portal, OpenAI, tracing and mail verification (backend/, API_CONTRACT.ts). External directory and Finance evidence still needed for live validation.

- [x] @shaurya Buyer headroom, supplier learning, portfolio decisions and approved negotiation rounds (backend/, API_CONTRACT.ts)

- [x] @shaurya Procurement discrepancy attribution, profiles, contract audits, sourcing paths, negotiation briefs, outreach review and Langfuse (backend/, API_CONTRACT.ts, .env.example)

- [x] @shaurya One negotiation test covering alternatives, competing volume, evidence and deadlines (backend/agents/negotiation.py, backend/app/atlas.py, frontend/src/negotiation/, frontend/src/Overview.tsx, API_CONTRACT.ts)

- [x] @shaurya Visual demo with 3D dock and packing line, animated sketches, guided app controls and live coverage dial (frontend/src/, frontend/tests/)

- [x] @shaurya Walter guided walkthrough, animated assembly warnings, supplier and employee profiles, on-device intake, receiving agent and tests (frontend/, backend/, scripts/, API_CONTRACT.ts)

- [x] @shaurya Assembly explorer, versioned file drops and evidence links (frontend/, backend/app/atlas.py, backend/core/atlas.py, API_CONTRACT.ts)

- [x] `@aanjneya` Initialize 4-person hackathon repo, `second-brain` skill, `AGENTS.md`, and symlinks
- [x] `@aanjneya` Harden hackathon infra: 3-way `brain-push.sh`, `.githooks/pre-push`, `verify.sh`, `setup.sh`, `@AGENTS.md`, zero-intervention brain sync
- [x] `@aanjneya` Port `titans-procurement-intel` backend into `fourtls` and adapt to Acme Corporation (`backend/`, `API_CONTRACT.ts`, `.env.example`)

- [x] @leo Sourcing allocation comparison and one-click comparable RFQ (walter/, backend/app/rounds.py, backend/agents/rounds.py, API_CONTRACT.ts)

- [x] @leo Show the source supplier, destination and annual volume in Walter switch scenarios (walter/src/SourcingReview.jsx, walter/src/style.css)

- [x] @leo Group backend-backed sourcing actions into supplier checks and cost checks with owners and evidence (walter/src/SourcingReview.jsx, walter/src/style.css)

- [x] @leo Show one backend-ranked supplier move per part in Walter and remove priority badges from the action checklist (walter/src/SourcingReview.jsx, walter/src/style.css)

- [x] @leo Persist supplier switch handoffs and resume blocked requests in the Chaser worker without a user retry (backend/app/rounds.py, backend/app/assignments.py, walter/src/SourcingReview.jsx)

- [x] @leo Run Scout automatically on single-source opportunities and show sourced, unverified leads in Walter (backend/agents/backup_scout.py, backend/app/, walter/src/SourcingReview.jsx, API_CONTRACT.ts)

- [x] @leo Reuse the Walter globe closing screen as the workspace landing page while retaining deep links (walter/src/main.jsx, walter/src/style.css)

- [x] @leo Add page-shaped loading skeletons and explicit retry states to Walter (walter/src/)
