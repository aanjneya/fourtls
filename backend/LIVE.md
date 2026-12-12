# Checking the Acme backend

Open the ignored repo-root `.env`. Keep your keys local. Restart the process after editing.
Leave the default demo on `MOCK_MODE=true` and `CHASER_SEND=false`. A process override below lasts for one command.

* In [Lio portal Settings](https://start-hack-portal-cxh3crbdaef2f8gt.westeurope-01.azurewebsites.net/) copy the team API token to `PORTAL_API_TOKEN`. Register the exact sender address there.
* For Gmail enter the complete address in `MAIL_ADDRESS`. With two-step verification enabled, create a [Google app password](https://myaccount.google.com/apppasswords) and put the generated code without spaces in `MAIL_PASSWORD`. Never enter the account password. Use `smtp.gmail.com`, port 587, starttls and `imap.gmail.com`, port 993. For accounts restricted to OAuth this mailbox adapter needs additional work.
* Create a project key at [OpenAI](https://platform.openai.com/api-keys) for `OPENAI_API_KEY`. Limit testing to approved inputs. Full online ingestion can send files to the model. The isolated portal check below keeps content local.
* In [Langfuse](https://cloud.langfuse.com) select the project, Settings → API Keys. Copy the project public key, secret key and regional base URL. `LANGFUSE_BASE_URL` takes precedence over `LANGFUSE_HOST`. Project tracing exports counts, labels and model usage. Store raw emails locally only.

From the repo root, these checks send no email. The first is offline. The second authenticates, compares the live file manifest, and opens the inbox read-only. The third uses two Watcher passes, checksum verification and local analysis in the ignored `backend/data/portal-check` folder. This last command updates the dedicated database and mirror. It never writes to the challenge dataset.

```sh
backend/.venv/bin/python -m backend.examples.check_integrations
MOCK_MODE=false backend/.venv/bin/python -m backend.examples.check_integrations --connect portal smtp imap
MOCK_MODE=false backend/.venv/bin/python -m backend.examples.verify_portal
```

To inspect that workspace locally with mail disabled, use the following command and open [API docs](http://127.0.0.1:8000/docs). This selects live cases. Avoid triggering a new full ingestion from this server unless model access to those files is approved.

```sh
DB_PATH=backend/data/portal-check/acme.db REPLAY_DB_PATH='' DATA_ROOT=backend/data/portal-check/files PORTAL_MIRROR=backend/data/portal-check/files MOCK_MODE=false WATCH_INTERVAL_MIN=0 RISK_REFRESH_INTERVAL_MIN=0 CHASER_SEND=false backend/.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1
```

Keep one buyer-controlled dispatch process. See [negotiation procedures](NEGOTIATION.md) for message review and polling. Reuse a case and review its history before sending. Save new evidence even if it disqualifies a proposal. A delivery receipt proves neither agreement nor actual savings.

## Strategy API

* `GET /api/sourcing/opportunities` returns the last change and active buyer actions. Ingestion, path changes, verified tiers, replies, case closures and risk refreshes trigger scans. Schedule live risk refreshes with `RISK_REFRESH_INTERVAL_MIN`. A stale scan preserves the last good items for review. Each proposed shift is independent.
* `POST /api/sourcing/roadmap` accepts the portfolio inputs. Compare alternative plans separately. A conflicting drawing blocks transfer of old economics. The year-specific English quote and released engineering change formats have explicit checks. Review other document formats manually.
* `POST /api/sourcing/discover` accepts a known part ID and optional buyer catalogue. Live directory access uses an operator-configured HTTPS JSON URL in `SUPPLIER_CATALOG_URL`. Fetch the catalogue, then filter locally. The provider receives no material query. See [directory schema](discovery.ts). Catalogue matches are unverified leads.
* `POST /api/sourcing/savings` freezes an approved projection on an existing order line. Repeat the same basis with a settlement for each posted receipt. `GET /api/sourcing/savings` rechecks ERP details. This is a trusted pilot with buyer-attested evidence references. The service does not authenticate signatories or validate invoices against a Finance API. See [cost and evidence fields](savings.ts).
