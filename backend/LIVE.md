# Checking the Acme backend

Open the ignored repo-root `.env`. Keep your keys local. Restart the process after editing.
Leave the default demo on `MOCK_MODE=true` and `CHASER_SEND=false`. A process override below lasts for one command.

* In [Lio portal Settings](https://start-hack-portal-cxh3crbdaef2f8gt.westeurope-01.azurewebsites.net/) copy the team API token to `PORTAL_API_TOKEN`. Register the exact sender address there.
* For Gmail enter the complete address in `MAIL_ADDRESS`. With two-step verification enabled, create a [Google app password](https://myaccount.google.com/apppasswords) and put the generated code without spaces in `MAIL_PASSWORD`. Never enter the account password. Use `smtp.gmail.com`, port 587, starttls and `imap.gmail.com`, port 993. For accounts restricted to OAuth this mailbox adapter needs additional work.
* Create a project key at [OpenAI](https://platform.openai.com/api-keys) for `OPENAI_API_KEY`. Limit testing to approved inputs. Full online ingestion can send files to the model. The isolated portal check below keeps content local.
* In [Langfuse](https://cloud.langfuse.com) select the project, Settings → API Keys. Copy the project public key, secret key and regional base URL. `LANGFUSE_BASE_URL` takes precedence over `LANGFUSE_HOST`. Project tracing exports counts, labels and model usage. Store raw emails locally only.

Run these checks from the repo root. They send no email. The first is offline. The second authenticates, compares the live file manifest, and opens the inbox read-only. The third uses two Watcher passes, checksum verification and local analysis in the ignored `backend/data/portal-check` folder. It updates that database and mirror without writing to Acme. The last starts a temporary FastAPI server over a private copy, replays the files locally through `POST /api/run`, reads case reviews and planning results, matches a pilot receipt and checks that the outbox count stayed unchanged.

```sh
backend/.venv/bin/python -m backend.examples.check_integrations
MOCK_MODE=false backend/.venv/bin/python -m backend.examples.check_integrations --connect portal smtp imap
MOCK_MODE=false backend/.venv/bin/python -m backend.examples.verify_portal
backend/.venv/bin/python -m backend.examples.check_workflow
```

To repeat the HTTP checks without portal or email access, run `backend/.venv/bin/python -m backend.examples.check_workflow --snapshot`. This starts with an empty database and reads `challenge/acme-data/`. The original export predates the new capacity workbook, draft amendment, revised schedules and supplier replies. Expect different recommendations from the synchronized workspace.

To inspect that workspace locally with mail disabled, use the following command and open [API docs](http://127.0.0.1:8000/docs). This selects live cases. Avoid triggering a new full ingestion from this server unless model access to those files is approved.

```sh
DB_PATH=backend/data/portal-check/acme.db REPLAY_DB_PATH='' DATA_ROOT=backend/data/portal-check/files PORTAL_MIRROR=backend/data/portal-check/files MOCK_MODE=false WATCH_INTERVAL_MIN=0 RISK_REFRESH_INTERVAL_MIN=0 CHASER_SEND=false backend/.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1
```

Keep one buyer-controlled dispatch process. Follow the [negotiation procedures](NEGOTIATION.md), [reply review](REPLIES.md) and [interrupted send recovery](RECOVERY.md). Reuse an open case. Approving a draft rechecks the current drawing revision, sourcing mandate, recipient, contact interval and deadline. Save new evidence even if it disqualifies a proposal. Delivery alone establishes neither agreement nor savings.

## Strategy API

* Start with `GET /api/sourcing/advisor/CMP-ECP-003`. The [part review](advisor.ts) combines dated actions, evidence, owners, negotiation threads, receipt exceptions and 3-, 6- and 12-month plans. Use POST for a temporary scenario. Use `POST /api/sourcing/watch/{part_id}` to [save assumptions](watch_plan.ts) with an owner, evidence source and expiry date. Updates require the last version. Use null inputs to retire the watch.
* `GET /api/sourcing/opportunities` returns the last change and active buyer actions. Case activity and new evidence trigger scans. In live mode the running server also recomputes dates at startup and every `STRATEGY_REFRESH_INTERVAL_MIN` minutes (default 15, zero disables). A stale scan preserves the last good results. Use `POST /api/sourcing/opportunities/refresh` to retry. Portal sync, risk refresh and mailbox polling have separate timers. Set `WATCH_INTERVAL_MIN`, `RISK_REFRESH_INTERVAL_MIN` and `CHASER_POLL_MIN` for those jobs. A scheduled review grants no authority to buy.
* `POST /api/sourcing/roadmap` accepts the portfolio inputs. Compare alternative plans separately. A conflicting drawing blocks transfer of old economics. The year-specific English quote and released engineering change formats have explicit checks. Review other document formats manually.
* `POST /api/sourcing/discover` accepts a known part ID and optional buyer catalogue. Choose an approved HTTPS catalogue via `SUPPLIER_CATALOG_URL` or request a [public capability search](DISCOVERY.md). Leads need buyer verification and qualification before outreach or award.
* `GET /api/contracts/amendments` compares draft terms with signed terms. Review claims waivers, price changes, capacity pools and signature deadlines. PP-07 routing for open decisions and dated historical coverage are scored separately. A verified route does not establish approval.
* `GET /api/sourcing/capacity` compares offered units with uncommitted monthly capacity. The planner tests an even monthly split and flags unknown months. `GET /api/sourcing/supplier-updates` reconciles revised dates with SAP and written confirmations. New-order lead times only apply at the effective cutover. Neither endpoint changes a PO.
* Use `POST /api/sourcing/releases` to record a signed hold, a controlled drawing handoff or a release. Tie a handoff to the specific inbox request. Release requires separate drawing, supplier, Engineering, PPAP and Quality evidence. Review the audit trail at `GET /api/sourcing/releases/{part_id}`. Never treat an email acknowledgment as a release.
* `GET /api/sourcing/receipts/{part_id}` identifies posted receipts with ambiguous lines, missing baselines or missing settlements. Reconcile quantity and the exact order line with Receiving before recording the financial basis.
* `POST /api/sourcing/savings` freezes an approved projection on an existing order line. Repeat the same basis with a settlement for each posted receipt. `GET /api/sourcing/savings` rechecks ERP details. This is a trusted pilot with buyer-attested evidence references. The service does not authenticate signatories or validate invoices against a Finance API. See [cost and evidence fields](savings.ts).
