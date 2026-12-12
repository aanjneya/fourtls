# Backend (shared base + agents)

Python 3.12+, FastAPI, SQLModel on SQLite, OpenAI or Anthropic, and optional Langfuse v3.
Plan: `.brain/PLAN.md` · agent tasks: `.brain/tasks/` · API types: `API_CONTRACT.ts`.

## Run the negotiation walkthrough

[Live portal, email, model and strategy checks](LIVE.md)

From the repository root, run `backend/.venv/bin/python -m backend.examples.negotiation_demo --step` to replay the actual held-out price notice, inspect buyer timing, compare 2027 impeller offers and queue a private draft. Omit `--step` for unattended playback. This uses a fresh temporary database with external delivery disabled.

[Negotiation workflow](NEGOTIATION.md) · [Impeller inputs and economics](examples/impeller.md) · [Offline exercise](examples/negotiation_demo.py)

## Run it (from the repo root)

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/pytest backend/tests -q            # all green before you push
backend/.venv/bin/uvicorn backend.app.main:app --reload --port 8000
```

Then:
- `GET  localhost:8000/api/health`: mock mode + registered agents
- `POST localhost:8000/api/run`: push the whole portal mirror through all agents
- `GET  localhost:8000/api/trace`: what every agent did (newest first)
- `GET  localhost:8000/api/changes`: change log of the source of truth · `POST /api/inbox`: feed a supplier reply into the loop
- `backend/.venv/bin/python -m backend.core.replay --list`: the real drops found in git history
- `backend/.venv/bin/python -m backend.core.replay`: resume historical drops in a separate persistent SQLite database (defaults to a sibling named `truth.replay.db` for `truth.db`)
- `POST /api/replay/step`: resume the next Git drop on a dedicated replay backend. For example, start `MOCK_MODE=true CHASER_SEND=false REPLAY_DB_PATH=backend/data/demo/replay.db backend/.venv/bin/uvicorn backend.app.main:app --port 8000`. For a new rehearsal use a new replay path. Live instances refuse replay and reset requests.
- `POST /api/watch/check` checks the portal with `MOCK_MODE=false` and `PORTAL_API_TOKEN`. Use `WATCH_INTERVAL_MIN` for periodic checks.
- `POST /api/risk/refresh` checks current external signals against existing customer records. Set `RISK_REFRESH_INTERVAL_MIN` on a live instance for periodic checks independent of portal drops. The public HTTP cache lasts five minutes. Replay reads historical fixtures. An unavailable feed makes the check partial. When prior readings exist, other feeds can still change the grade. A total outage preserves the previous assessment. An open PO and an external warning can trigger an applicability review.

`MOCK_MODE=true` (default, from `.env`) = fully offline: no Claude calls, no emails, no portal calls.
In live mode, `LLM_PROVIDER=openai` or `auto` uses OpenAI when configured and falls back to Anthropic when only its key is present. Use `LLM_PROVIDER=anthropic` to select Claude explicitly. A failed request or refusal is never forwarded to another provider. Chaser's Claude tool loop uses deterministic templates on OpenAI.

### Telemetry and demo controls

In a dedicated demo database, use `MOCK_MODE=true CHASER_SEND=false`. A request with `?mock=1` also disables integrations for that request and sets the response header `X-Procurement-Mode: mock`. This still writes to the configured database. It does not change background jobs or replay permissions.

For a configured live project, set `LANGFUSE_ENABLED=true`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and the appropriate `LANGFUSE_HOST`. Run IDs link local scores to coordinator traces. The first 32 hex characters of SHA-256 of the UTF-8 run ID are the Langfuse trace ID. Remote exports include nested spans, generation metrics, scores and reduced feedback features. Full comments, drafts and negotiation tactics stay in SQLite. Avoid putting private content in agent or task names.

`GET /api/observability/scores?limit=100` returns the latest local measurements. `POST /api/observability/feedback` takes an existing trace run ID, a human score name, a value from 0 to 1 and an optional comment. For example, submit `{"trace_id":"<run_id>","name":"buyer_approved","value":1}`. This records a rating only. An actual approval must use the corresponding buyer review action.

## Launch Planner demo

To present the real Soony warning, start `backend/.venv/bin/python -m backend.planner_demo --serve-soony --port 8000` from the repository root. Open the frontend connected to that API and click **Play next data drop**. The server starts from the recorded drop immediately before the supplier notice and keeps the rehearsal in a temporary database. For the €500 financial follow-up, start the same command with `--serve-pickup` instead.

Run `backend/.venv/bin/python -m backend.planner_demo` from the repository root. It replays the Git data drops through the 17:23 sleeve scenario into a temporary SQLite database and prints both edition forecasts, the revision decision, the mock Chaser handoff, the accepted supplier reply, and its trace ID. For the latest data, run the full replay in an isolated database. The 21:38 drop includes the receipt for that shipment.

The baseline uses the workbook timestamp, working shifts, eligible lots and confirmed line-ready inbound. An option’s copies gained measures its effect on finished copies by the deadline. The published print quote excludes freight. For an amendment to an existing PO, approval uses the whole priced PO plus the incremental charge.

For the optional market-only demonstration, start `backend/.venv/bin/python -m backend.planner_demo --serve-market --port 8000` and open the buyer screen pointed at that API. The temporary database contains a fictional Canadian supplier with an initial BBB grade. Click **Check signals**. The same binary question moves from 20% to 85% in a labeled simulation. The Risk Rater updates the grade to B. Rei Ito can open an applicability review for KIT-9/2. All purchasing records remain constant. A second refresh preserves the existing decision.

A decision-linked supplier reply enters `POST /api/inbox` with the outbox ID and either `quote` or `delivery` as specified in `API_CONTRACT.ts`. A plain-text confirmation can also identify one PO/line, shipment, quantity, revision and timezone-qualified arrival. Ambiguous answers remain in the inbox for review. Correcting an accepted answer requires its inbox ID in `supersedes_inbox_id`.

An internal receiving table supplies `receiving_site`, `delivery_reference` (shipment ID), `approved_revision` and `dock_released_at` (ISO time). The demo labels and injects its simulated site release separately from the supplier confirmation. In mock mode Chaser creates the decision-linked outbox message. The pickup integration test feeds a threaded supplier reply through its mailbox reader and verifies the resulting forecast.

## Layout

```
backend/
  app/main.py          FastAPI routes (ApiResponse envelope, see API_CONTRACT.ts)
  system.py            wires the Coordinator + one instance of every agent; process_drop(), run_full()
  core/config.py       settings from env/.env (nothing customer-specific in code)
  core/models.py       truth-store tables (PLAN.md §3b) + Issue, DecisionCard, Forecast, RiskScore, Outbox, AgentLog
  core/store.py        engine/session, add_all (new rows), update_row (logged changes), latest_by, find_rows, part_journey view, query()
  core/events.py       event names agents hand work over with
  core/coordinator.py  in-process event bus; errors are logged, never stop other agents
  core/trace.py        agent log (AI traceability)
  core/llm.py          complete() / extract() with OpenAI or Anthropic (extract(files=[...]) for images/PDFs = OCR); MOCK via register_mock()
  core/parsing.py      CSV sniffing (, ; tab |), xlsx/docx/pdf text, safe paths
  core/replay.py       rebuild each real drop from git history and replay it (T0.8)
  core/policy.py       customer setup: approver_for(amount), needs_approval(amount) from setup/<customer>.json
  setup/soony.json     Soony's approval matrix + autonomy switch (office hours Sat 18:00)
  agents/base.py       Agent base class: subscriptions, log(), emit(), raise_issue() (dedup + reopen)
  agents/watcher.py    ✅ agent 1: portal diff (live) / replay (demo)
  agents/ingest*.py    ✅ agent 2: tables (learned column mappings), documents (OA parser, facts, Claude), aliases, replies
  agents/planner*.py   pack projection, option comparison, approval handoff and correlated delivery advice
  agents/*.py          other agent implementations and assigned tasks in .brain/tasks/
  tests/               pytest; each test gets its own temp DB
```

## How to build your agent

1. Claim the tasks in `.brain/tasks/<n>-<agent>.md` (add `— @you`).
2. Open `backend/agents/<agent>.py`, keep the class name / `name` / subscriptions, replace the TODOs.
3. Read files from `Path(event.payload["data_root"])`, never a hardcoded path (replay uses snapshots).
4. New rows: `store.add_all([...])` with `source=` (path relative to the data root). Changing existing values: `self.update_row(Model, row_id, {...}, source=..., reason=...)` (logged in `field_changes`). **Only Ingest writes supply-chain data**; announce changes with `self.emit_truth_updated(...)`.
5. Problems: `self.raise_issue(type=..., kind=IssueKind.MISSING_INFO|COPIES_AT_RISK|HUMAN_CHECK, key=..., evidence=[Evidence(path=..., locator=...)])`.
6. Claude: `llm.extract(prompt, MyPydanticModel, agent=self.name, task="...")` and register a mock for offline demos.
7. Add a test in `backend/tests/test_<agent>.py` that replays the real drops (`backend.core.replay`).


Drop responses include `status`, `run_id` and a list of failures (agent, event, trace row ID). Inspect `/api/trace?run_id=...` for details. On a partial replay fix the cause and play the same step again. Each completed Git commit is checkpointed in the demo database. The control room opens one future-supply review for a matched supplier exposure and shows which dated order lines fall inside the notice window.

## Procurement workflow

Run the private pilot on loopback. The buyer name on a review is self-reported. There is no authentication in this pilot. To exercise the workflow without modifying an existing workspace, start a separate API process from the repository root.

```bash
export DB_PATH="$(mktemp -d)/procurement.db"
MOCK_MODE=true CHASER_SEND=false REPLAY_DB_PATH='' DATA_ROOT=challenge/acme-data \
  backend/.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Open [the API explorer](http://127.0.0.1:8000/docs) and use `POST /api/run` with `{}`. Check that the run completed before reviewing results. A repeated run updates derived rows by key and retains the evidence history.

| Buyer question | Read endpoint | How to interpret it |
| --- | --- | --- |
| What differed? | `/api/detective/root-causes/SUP-0019` | Only attributed supplier faults count against reliability. Unknown causes stay neutral. |
| Is the pattern unusual? | `/api/profiles/suppliers/SUP-0019`, `/api/profiles/benchmarks` | The default cohort covers just this workspace. The comparison excludes the subject. If there are insufficient matched reply threads, compare days late against written promises. |
| What was agreed? | `/api/contracts/terms`, `/api/contracts/audits?kind=unilateral_notice` | Read a proposal alongside dated prices and the matching order line. A flag is a request to check, never authority to amend an order. |
| Can volume move? | `/api/sourcing/paths/CMP-ECP-003` | Check allocation, PPAP, written release, shared geography and capacity. We show country options for an RFQ when there is no verified independent source. |
| What should I ask? | `/api/negotiation/brief/SUP-0019` | Review the contact, representative findings, alternative constraints and editable wording together. |
| Who decides? | `/api/profiles/customer`, `/api/setup` | Acme remains in control mode per ACME-08. |
| How did it perform? | `/api/observability/scores`, `/api/trace?run_id=…` | Scores measure rule checks and traceable evidence. They are not recovery or savings outcomes. |

**Evidence limits.** Contract Guard parses the six supplied agreements. Two scans (SUP-0019 and SUP-0028) use manually checked, SHA-256-bound excerpts. A replacement scan without parseable text goes to review. Price changes use decimal comparisons. Currency mismatches require Finance and Head of Procurement review. The scoring inputs and observation counts are in each supplier's `metrics`. The anonymized BenchmarkStore can combine tenant snapshots in memory. The API does not claim an industry-wide sample.

**Scenario assumptions.** The allocation memo takes priority over annualized weekly BOM consumption. Mapped prices are indicative. No automatic FX conversion is applied. Savings and payback remain null when the EUR comparison lacks evidence. Buyer time at €60/hour, tooling, ramp time, buffer coverage and 10% carrying cost are scenario assumptions returned in `details`. The model credits no unverified avoided charges. A blocked alternative needs further evidence before a buyer can rely on it.

**Buyer feedback.** To record a tactic, post `{"strategy":"Ask for a cost breakdown","worked":true}` to `/api/profiles/suppliers/SUP-0019/strategy`. Provide `contact_email` for ambiguous contacts. Reopen the brief to check the updated strategy.

**Outreach.** Post `{"supplier_id":"SUP-0018","category":"quote_request","part_id":"CMP-ECP-007"}` to `/api/chaser/outreach`. Use the returned ID in `POST /api/chaser/drafts/{outbox_id}/review`. An edit such as `{"action":"edit","buyer":"Felix Brunner","body":"Please confirm price and validity."}` stays a draft. Submit `approve` or `reject` with the buyer separately. Offline approval does not queue a later send. Existing mock replay messages can appear as simulated sent items. Check `/api/outbox` before starting another thread.

Automatic delivery is limited to fixed routine status, quote request and positive benchmark templates. It requires a separate setup with autonomy mode `auto`, the template on the allowlist, live mode, a configured mailbox and `CHASER_SEND=true`. Keep the Acme setup in control mode. Free-form wording, price pushback, disputes, slower comparisons and escalation require review. The service checks one open thread per supplier and the configured minimum interval. An uncertain delivery result needs manual verification.
