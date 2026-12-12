# From a price notice to a sourcing decision

Run `backend/.venv/bin/python -m backend.examples.negotiation_demo --step` from the repository root. Start the story with the supplier's price letter. Show the buyer what changed on the order, how much time is left and which evidence would change the recommendation. Finish with the actual draft and buyer decision. The demo uses a temporary database and never sends mail.

## What to verify on Acme

| Question | API | Decision |
|---|---|---|
| What changed? | GET `/api/profiles/materials/CMP-ECP-003/activity` | Follow the recorded source, date, supplier evidence, approval history and next action. Findings reflect current projections. |
| Is the price agreed? | GET `/api/negotiation/brief/SUP-0019` | Compare the 6% letter with signed terms and PO 4500319000/2. Keep the order unchanged. |
| Can we wait? | GET or POST `/api/negotiation/headroom` | Protect present production before spending time negotiating annual terms. |
| Who competes on the same item? | GET `/api/profiles/materials/CMP-ECP-003` | Compare actual posted volumes, agreed and actual dates, attributed faults, timing and prior negotiations across categories. |
| What if the volume moves? | POST `/api/sourcing/optimize` with [the supplier tier inputs](examples/impeller.json) | Ask for the missing complementary price and verify the landed cost. See [the calculation](examples/impeller.md). |
| Who approves? | GET `/api/profiles/customer` | Apply the buyer's control policy, approval matrix, quality release and Finance requirements. |

This API is for the trusted buyer workspace. Keep it private. Approval records attribute an action to the supplied buyer name. The pilot has no enterprise identity service. Do not expose internal endpoints to suppliers.

## Buyer review and live delivery

1. After starting FastAPI, post `{}` to `/api/run` once. Inspect `failures`. Reprocess after changing workspace mode and keep separate live and offline database files.
2. For a single dispute, post to `/api/negotiation/brief/{supplier_id}/draft`. The service regenerates the current evidence-backed brief and puts that wording in the outbox. Review the returned body. A second open thread returns HTTP 409. A minimum-gap violation returns 429. Use `GET /api/outbox` to identify the earlier contact. Mock Chaser deliveries can also occupy a thread.
3. For competition, start with the optimizer's `options[].inquiry`. Add buyer, released specification including revision, and deadline. Check the primary quantity for comparison and keep other quantities as separate tiers. Post the object to `/api/negotiation/cases`. Acme's annual memo requires both sources, multiple quantities and a minimum share of 20% each. Opening an inquiry sends nothing.
4. Post `{"supplier_id":"SUP-0029"}` to `/api/negotiation/cases/{id}/invite`. Repeat separately for each supplier. Drafts ask for the same commercial basis and incorporate earlier discrepancy checks. They exclude tactic history, rival identities, rival prices and buyer ceilings.
5. Post `{"buyer":"Felix Brunner","action":"approve"}` to `/api/chaser/drafts/{outbox_id}/review` only after review. Use `edit` with `body` to revise the message and approve separately, or `reject` to release the unsent draft. In a live inquiry, configure the registered sender, SMTP and IMAP settings and `CHASER_SEND=true` on one process. Acme always requires approval. A send failure requires a manual delivery check. Offline approvals never initiate future dispatch.
6. Post to `/api/chaser/poll` or enable the polling timer. Replies must match the outbound message ID and supplier address. In a disposable mock workspace, use `POST /api/inbox` with `outbox_id`, `supplier_id`, `from_email` and `body` to rehearse after approval. Procurement correspondence never changes an order or confirmation.
7. Get `/api/negotiation/cases/{id}`. Review the original reply via `/api/inbox` and inspect each action’s `candidates`. Only exact matching confirmation lines with an unambiguous tier are candidates. Example of a synthetic response line for a test part follows.

```text
CONFIRMED | X | Rev D | units=52000 | landed=EUR 8 | days=14 | capacity=75000 | until=2027-01-31
```

8. For each confirmed tier, post the candidate unchanged with `buyer` and `confirmed_landed: true` to `/api/negotiation/cases/{id}/offers`. Verify freight, duty, insurance, quantity, revision, date and written capacity. For free-form replies, ask for clarification or use the indicative scenario input. Never promote an indication to a verified bid. New replies suspend older pricing pending review.
9. Post the supplier ID to `/api/negotiation/cases/{id}/advice`. The model can prioritize an existing check using past outcomes. Local rules keep the same checks available offline. The proposed counter uses the supplier's own evidence and respects buyer limits. It is suppressed when the production window is exhausted. If timing is unknown, verify it before acting. Post the chosen `counter` to `/api/negotiation/cases/{id}/counter` and repeat buyer review.
10. Re-evaluate the entire portfolio. A single tier ranking is a price comparison, does not allocate volume and cannot amend SAP. Post `buyer`, `reason`, optional `preferred_inbox_id` and optional `outcomes` to `/api/negotiation/cases/{id}/close`. An inquiry closed without a preference retires its offers. Check `refresh.failures`. Repeat the brief and inspect how the next check changed.

## What the agents learn

A first supplier mapping creates a profile immediately. Scores remain empty until a measured outcome exists. A provisional profile has fewer than five scored outcomes. Supplier and material histories retain sample counts, raw dates, evidence links, checks, first and recent discrepancy rates, observed shares and spend by currency. Only verified on-time, complete receipts and attributed supplier faults determine fulfillment. The negotiation score uses observed same-volume price flexibility when comparable written revisions exist, otherwise the reviewed result. Each component uses (successes + 1) / (observations + 2), weighted by the square root of its sample count. A supplier's score is one input to review. Price, quality, timing and eligibility remain separate checks.

Unedited counteroffers with reviewed replies can be checked against their approved targets at closure. Buyer feedback takes precedence. Manual tactics can be recorded through `/api/profiles/suppliers/{supplier_id}/strategy` with `observation_id` for retry safety, `part_id`, `strategy`, `worked` and `evidence`. Learning updates persistent evidence, rankings and prompts. It does not retrain model weights or guarantee fewer errors. Check the non-overlapping early and recent receipt windows before claiming improvement.

Benchmark mail requires a material ID and at least two other measured suppliers with three observations each over six overlapping weeks. Small gaps below five percentage points produce no hint. No peer identities or scores appear in generated supplier messages. Acme's two-source impeller comparison remains buyer-only. The multi-supplier inquiry can truthfully mention a planned comparison even when an anonymous performance hint is unavailable.

## Inputs that change the answer

Use an as-of stock count after holds, actual production demand, safety stock, response and approval time, and buyer budget or ceiling for headroom. The default projection uses a five-day week and reports confirmed inbound separately. A supplier's earlier acknowledgement cannot clear quality stock. For the 2027 proposal, obtain written multi-tier landed quotes, effective specification, shared capacity, current release, route costs, buyer time, tooling, documented charges and Finance-approved dated rates. Supply annual revenue for the same period to compute the change in margin points at constant revenue. Results are scenarios until receipts and invoices substantiate actual outcomes.

The optimizer enumerates the available allocation grid, keeping other parts fixed during each pairwise change. It compares eligible plans across the portfolio, accounts for supplier retirement once and respects provided shared capacity. A deployment with more than 50,000 combinations must limit the change set with `change_parts`. This pilot does not search for unidentified suppliers or infer a new route without evidence.

See [the multi-round test](tests/test_rounds.py), [the simulated transport test](tests/test_rounds_mail.py), [learning tests](tests/test_learning.py), and [portfolio tests](tests/test_portfolio.py).
