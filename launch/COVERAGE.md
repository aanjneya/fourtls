# Walter in 174 seconds

Use the [V3 narration](lines.json) and the evidence below to trace one buying decision. Acme is the fictional Lio pilot. Walter leaves the order book intact. The figures come from three different checks. The [supplier profiles](PROFILING.md) compare dates, the historical model predicts a missed promise, and the [operational score](INTELLIGENCE.md) ranks risks worth investigating.

## What the viewer can verify in V3

| Seconds | Buyer question | Evidence and consequence |
|---|---|---|
| 0–12 | How can 43,500 impellers be on time and 19 days later than requested? | [PO 4500318907/1](../challenge/acme-data/acme/erp/purchase_orders_2025H2-2026.csv#L435) requests 23 October. Dongguan promises 11 November. [Receipt 5000413552](../challenge/acme-data/acme/erp/goods_receipts.csv#L849) records 43,500 on 11 November. The supplier met its promise. |
| 12–27 | Why would the gap matter? | One PPS GF40 impeller fits ECP-12, ECP-48 and ECP-HV. [Felix](../.brain/ACME_INTERVIEWS.md#L170) describes spending a day assembling evidence. There is no documented production loss on that delivery. |
| 27–37 | Does a supplier letter change an open order? | The [offline replay](../frontend/src/launch/proof.json) imports 407 files, then the held-out PDF. It records 18 handler calls across 11 agents. Contract Guard flags +6%. A **different** PO, 4500319000/2, keeps 44,000 units at CNY 6.46 against a proposed 6.85. All 913 order lines retain their prices. |
| 37–62 | Would another supplier meet Acme’s dates more often? | The [Walter OS capture](PRODUCT.md) opens a supplier history. The [date comparison](profiling.py) follows 66 delivered impeller lines. Dongguan met 21 of 32 promises and 13 of 32 requested dates. Guangzhou met 24 of 34 requested dates. Three lines differ in quantity. The marks measure timing only. |
| 62–87 | Does supplier identity improve predictions? | The [paired test](PROFILING.md) trains on 321 settled lines and scores 122 later lines across parts. Including supplier identity lowers Brier error from 0.197388 to 0.188330, a relative 4.59%. On the 14 impeller lines, error rises from 0.207014 to 0.212353. A simple per-supplier late rate scores 0.186755 overall. Keep the comparison and its limits together. |
| 87–107 | What might the history miss? | [Risk inputs](INTELLIGENCE.md) include Acme tracking and news plus simulated weather, regulation and Polymarket readings. Guangzhou’s external points are capped at 24. With 20 internal points its score is 44/100, falling to 38.1 without markets. The score ranks exposure. It cannot tell the buyer the probability of a delay. |
| 107–129 | Does switching suppliers bypass Yantian? | Both use the same port. The [standalone Network simulation](PRODUCT.md) assumes zero arrivals. 82,627 impellers less 7,300 per production day gives +31,527 after seven days and −19,573 after fourteen. Acme would need replacement supply before exhausting stock during day 12. |
| 129–138 | Can the competing offer support a switch? | The [later quotation](proof.py) covers B. ECN-2026-118 mandates C on new orders from 14 December 2026. Walter withdraws the cost and time suggestions. Qualifying older B stock has a separate use-up rule. |
| 138–154 | What should the buyer do? | Keep existing terms. Request a comparable C quotation and another route, subject to buyer review. [Supplier learning](../backend/agents/learning.py) can use later receipt evidence. This demo makes no award, reserves no route and sends no commercial inquiry. |
| 154–174 | Who pays and why? | Under the [pilot proposal](STRATEGY.md), a motor plant would pay €490 a month. Suppliers reply free. At 60 cases a month, saving 20 minutes per case would return 20 buyer hours. The price, volume and time target are hypotheses. |

### How to reproduce the new comparison

The [pinned code](https://github.com/aanjneya/fourtls/blob/a021ab770a780a62d617343dccf1b839fdaa9380/walter/engine.py#L24-L64) simulates five supplier groups locally. The product’s Evidence screen compares the full model with one pooled rate, which scores 0.197552. The V3 animation adds a second run with supplier identity omitted. Both runs use the same records, split, training groups and 48 rounds. Sixty-three lines spanning the cutoff are excluded. [Paired predictions and dated receipts](../frontend/src/launch/profiles.json) support the animation and interactive replay.

## Earlier 298-second cut and extended code inventory

The tables below retain the original **V2** times for the longer demonstration at [revision c60db1b](https://github.com/aanjneya/fourtls/tree/c60db1b/launch). They document related checks and cases that the shorter story leaves out, including the rotor, cartons, allocation and German market sizing. Use the first table above for V3 playback.

| V2 seconds | What happens | How to check it |
|---|---|---|
| 0–35 | A buyer considers switching suppliers. One PPS GF40 impeller fits ECP-12, ECP-48 and ECP-HV. Both suppliers use Yantian. | The [order replay](EVIDENCE.md) joins the bill of materials to seven route records. The factory stoppage is a possibility. One interview describes time spent gathering evidence. |
| 35–57 | Hold back the Dongguan letter, import 407 files, then add the PDF. Contract Guard flags +6%. | [Replay output](../frontend/src/launch/proof.json) shows 18 handler calls across 11 agents. PO 4500319000/2 retains 44,000 units at CNY 6.46 against a proposed 6.85. All 913 order lines are unchanged. |
| 57–78 | Five signal families feed a supplier score. A graphic explains the calculation. | [Risk replay](INTELLIGENCE.md) counts 21 observations across the portfolio. Simulated Polymarket readings of 72% and 68% contribute 11.2 **before** the cap. External inputs of 29.3 are capped at 24, plus 20 internal points. Removing markets gives 38.1 instead of 44. Neither is a probability of delay. |
| 78–104 | A licensing watch triggers a bilingual clearance draft for the sole magnetic rotor source. | [Receiving evidence](../frontend/src/launch/intelligence.json) ties SHP-2026-04234 to PO 4500318944/1. ERP and tracker disagree on the 42,000, with zero receipts posted. The 37,000 awaiting buyer approval belong to 4500319005. The scoring example uses a different stale update, SHP-2026-04294. |
| 104–142 | Walter OS Network tests a closure. The chart extends the scenario to the last unit. | [Route controls](PRODUCT.md) model zero arrivals. 82,627 impellers less 7,300 per production day gives +31,527 after seven days and −19,573 after fourteen. Stock runs out during day twelve. The buyer still needs to confirm another route. |
| 142–163 | A separate five-day plan starts on the 11 December stock snapshot. The buyer tests adding usable cartons. | 36,500 required less 29,627 on hand leaves 6,873. Check PO 4500318981/1 for 20,000 due 12 December. The [coverage control](../frontend/src/Detail.tsx) changes ECP-48 from 19,481 to 24,000 in a scenario. The 12 December archive confirms both deliveries and the rotor quality release. |
| 163–177 | The price letter cites aluminium and energy. Ask for the cost basis for plastic. Compare suppliers. | [Matched receipts](EVIDENCE.md) give 19/28 on time for Dongguan and 24/30 for Guangzhou, with reference leads of 70 and 56 days. The material difference warrants a question. |
| 177–194 | Two proposals count 350,400 units twice. The buyer changes the allocation and tests a reply missing the port. | [Captured negotiation](../frontend/film/actions.mjs) uses 1,752,000 annual units. At 55% Guangzhou would get 963,600. This sample reply is a UI exercise. Walter OS also offers a separate 60% scenario for 1,051,200. |
| 194–207 | A later portal quotation for B withdraws the cost and time suggestions. | [Second document replay](proof.py) records 17 handler calls and a revision warning. ECN-2026-118 requires C on **new orders** from 14 December. Older B stock has a separate use-up rule. |
| 207–238 | Keep the PO. Review the draft, request comparable terms and check the route. | [Brief and peer check](proof.py) require buyer approval and suppress supplier hints when fewer than two **other** eligible peers exist. This run has two suppliers total. No booking, supplier acceptance or commercial email follows. |
| 238–251 | A historical delay model faces a later set of orders. | The [Walter OS model](https://github.com/aanjneya/fourtls/blob/a021ab7/walter/engine.py) simulates five supplier groups locally. It trains on 321 settled lines, excludes 63 crossing the cutoff and tests 122 later lines. Lower Brier scores are better. The model scores 0.188330 versus a constant late-rate baseline of 0.197552. This comparison evaluates a different calculation from the risk score above. |
| 251–298 | Supplier history leads into a proposed network and pricing model. | [Destatis 2025](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/Unternehmensregister/Tabellen/unternehmen-beschaeftigtengroessenklassen-wz08.html?view=main%5BPrint%5D) counts 200,623 manufacturing legal units in Germany, including 20,766 with 50+ employees. €12,000 per plant × 30 plants = €360,000 annually under the earlier V2 proposal. V3 tests €490 monthly per plant. The count measures businesses, while the fee assumes sites. |

### Agent modules behind V2 and the replay checks

The two offline checks below reached functions in **36 of 56** [agent modules](../backend/agents). Each file appears once in this index. “Reached” means a Python call profile observed at least one function during either check. This includes supporting work behind the scenes. The separate [statement report](STATEMENTS.md) lists measured coverage for 91 files. It gives no branch or line coverage percentage. The V2 table above identifies the specific outputs checked.

| V2 seconds | Reached during replay | Contribution |
|---|---|---|
| 35–57, 194–207 | `__init__.py`, `base.py` | Register event handlers, link evidence, raise issues and log individual steps. |
| 35–57 | `ingest.py`, `ingest_docs.py`, `ingest_mapping.py` | Resolve suppliers and parts, map columns and extract facts from files in offline mode. |
| 35–57, 88–104 | `reconciler.py`, `reconciler_rules.py` | Compare orders, confirmations, tracker status, approvals, sourcing and revisions. |
| 39–48, 163–173 | `contract_guard.py`, `amendments.py`, `supplier_updates.py` | Check terms, signatures, proposed changes and supplier updates. The linked blocked audit is the visible result. |
| 57–88 | `risk.py`, `risk_signals.py`, `risk_scoring.py`, `risk_breakers.py`, `risk_playbook.py` | Load feeds, score supplier, part and product, evaluate thresholds and prepare an alert. Only the intelligence check calls the playbook. |
| 83–104, 142–163 | `handoff.py`, `chaser.py` | Match shipment, PO and receipts, resolve contacts and check follow-up status. Baseline status inquiries can receive simulated send timestamps. |
| 126–163 | `planner.py`, `planner_inputs.py`, `planner_counts.py`, `planner_people.py`, `planner_regulatory.py` | Inspect plan inputs, owners and constraints. Acme uses the steady-state stock calculation. The chart and added-carton scenario have separate display logic. |
| 163–194, 207–238 | `negotiation.py`, `negotiation_prep.py` | Assemble the notice, split, supplier comparison, signed-basis question and buyer brief. |
| 173–207 | `capacity.py`, `headroom.py`, `portfolio.py`, `sourcing_paths.py` | Evaluate offers, capacity evidence, split choices and sourcing paths. A feasible allocation still needs supplier confirmation. |
| 194–222 | `releases.py`, `revisions.py`, `advisor.py`, `watch_plan.py`, `opportunities.py` | Recheck quote compatibility, release evidence, review actions and active opportunities as the evidence changes. |
| 173–177, 232–260 | `detective.py`, `profiler.py`, `learning.py` | Attribute issues and refresh supplier histories and recommendations. Walter OS computes the separate model benchmark. |

### Outside the two checks

The remaining 20 modules need separate evidence. Times below identify the closest related topic. Test names refer to [backend tests](../backend/tests) that exercise related flows. Verify the extra conditions in the final column before extending the film's claims.

| Related V2 seconds | Modules | Further verification |
|---|---|---|
| 35–57, 194–207 | `watcher.py` | Run `test_ingest_watcher.py` and `test_portal_recovery.py` for file staging and retries. The film injects known files directly. |
| 57–88 | `risk_recourse.py`, `risk_scout.py` | Exercise grade improvement options and regional alternatives with controlled inputs. Check the proposed actions against actual eligibility. |
| 104–142 | `discovery.py`, `public_directory.py`, `roadmap.py` | Run discovery, public search and roadmap tests. Independently qualify leads and validate longer-term actions. |
| 142–163 | `planner_delivery.py`, `planner_evidence.py`, `planner_forecast.py`, `planner_risk.py` | Use a dated production fixture with a deadline, shifts, delivery advice and evidence trails. Check `test_dated_routing.py` and `test_planner_contract.py`. |
| 142–163 | `planner_options.py`, `planner_queue.py`, `planner_history.py`, `planner_outcomes.py`, `planner_sample.py` | Compare recovery costs, accept a versioned decision, review sample qualification and replay a confirmed outcome against the prior forecast. |
| 177–238 | `rounds.py`, `reply_review.py`, `chaser_autonomy.py` | Run rounds, reply review and autonomy tests with mock mail to verify routing, approval, counteroffers and closure. |
| 207–260 | `savings.py`, `material_activity.py` | Reconcile buyer history and obtain invoice evidence and finance attestation before reporting realized savings. |

### V2 service and client surfaces

- **35–207.** [System](../backend/system.py) runs each file drop through the [core](../backend/core) coordinator, event types, data models, store, versions, parsing, configuration, policy, mock extraction, tracing and observability. The benchmark, bid and message-ID helpers also run. Separate replay archives, live FX, supplier links, external intake, hosted model calls and delivery need independent checks.
- **35–57, 194–238.** [Studio](../backend/app/studio.py) exposes the local proof route used in [browser capture](../frontend/film/capture.mjs). The offline checks query [profiles](../backend/app/profiles.py) directly. [Atlas](../backend/app/atlas.py) supplies product data and receiving views. Exercising every [service route](../backend/app) would also require API tests for contracts, detective, chaser, sourcing, discovery, negotiation, opportunities, watch plans, rounds and savings.
- **0–35, 88–142, 194–260.** [Product capture](../frontend/film/product.mjs) uses Walter OS [a021ab7](https://github.com/aanjneya/fourtls/tree/a021ab770a780a62d617343dccf1b839fdaa9380/walter), matching `origin/frontend-integration` at review. [Reproduction steps](PRODUCT.md) separate the 408-file API data behind Product and the connected map from the later 432-file archive in the simulator, Sourcing, Inbox and Evidence. At 89 seconds [Chaser is assigned](https://github.com/aanjneya/fourtls/blob/a021ab7/backend/app/assignments.py) to the tracker conflict. The subsequent bilingual draft comes from the separate risk playbook. Evidence displays 590 order lines and identifies another 323 legacy lines separately. Camera moves, diagrams and cursor paths are editorial animation.
- **142–194, 232–238.** [Buyer controls](../frontend/film/actions.mjs) exercise the local recovery, negotiation and private comparison views. Further supplier interactions, operator controls and machine-to-machine training would require separate evidence.

## Recheck from the repository root

```sh
backend/.venv/bin/python launch/proof.py --check
backend/.venv/bin/python launch/intelligence.py --check
backend/.venv/bin/python launch/benchmark.py
backend/.venv/bin/python launch/profiling.py --check
backend/.venv/bin/python -m launch.citations
git ls-remote origin refs/heads/frontend-integration
```

Both replay checks matched the saved outputs in this review, including the later local quotation. If that private file is absent, `launch/proof.py --check --snapshot-only` skips the later quotation and cannot verify the withdrawal at 129–138 seconds in V3 (194–207 in V2). Recheck the frontend commit before a new recording.
