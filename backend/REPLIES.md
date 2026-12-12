# Reviewing a negotiation thread

Open `GET /api/negotiation/cases/{case_id}/review` in the trusted buyer workspace. Each supplier has a proposed move, source inbox and outbox IDs, quoted excerpts, unmet evidence requirements and the number of approved rounds. The report reads the case without sending mail or running a model. Keep this endpoint behind the same private buyer access controls as the [negotiation case](NEGOTIATION.md). The pilot has no separate user authentication layer.

The report recognizes selected English, German and simplified Chinese phrases for reply dates, drawing revisions, withdrawals, tooling cost and time, and freight exclusions. Indicative unit price extraction is limited to explicit English phrases. Read the original message before acting. These deterministic checks do not translate or interpret every formulation. Unrecognized prose never creates a verified offer.

Matching promises in two languages count once. Conflicting dates hold follow-up for buyer review. A date without a year uses the first matching day on or after receipt in the workspace timezone. Requests for a reply and dispatch dates do not establish a supplier response deadline. Conflicting tooling costs stay empty. An extra tooling interval does not establish a production lead time. A quoted price in prose does not establish a landed cost.

| Move | Buyer action |
| --- | --- |
| `wait` | Check the current thread. Give the supplier the entire promised day. A promise beyond the deadline escalates to the buyer. |
| `engineering` | Verify the drawing release. Obtain an updated written reply on the correct revision before continuing. |
| `invite` or `clarify` | POST the supplier ID to the case's `/invite` route. The generated draft uses outstanding questions and the original quantities. |
| `review_draft` | Edit, approve or reject the existing message using `/api/chaser/drafts/{outbox_id}/review`. Approval can send live mail. |
| `verify` | Check the exact written tiers on the case and post each confirmed tier with buyer attribution to `/offers`. |
| `counter` | Review the supplier's own better tier at unchanged volume and POST the returned counter to `/counter`. This creates another draft for approval. |
| `compare` | Check eligible proposals, release requirements and allocation constraints before a nonbinding recommendation. |
| `escalate` or `stop` | Review deadlines, delivery evidence, withdrawal or unresolved terms with the buyer. Preserve existing orders. |

An answered target cannot be repeated. Counters cannot worsen price or lead time, breach the mandate, rely on expired or insufficient capacity, or consume a known exhausted production window. All outreach remains subject to thread and minimum interval checks. Missing terms describe evidence still awaiting verification, even when the supplier mentions them in prose.

Run the offline checks from the repository root with `backend/.venv/bin/python -m pytest -q backend/tests/test_reply_review.py backend/tests/test_rounds*.py`.
