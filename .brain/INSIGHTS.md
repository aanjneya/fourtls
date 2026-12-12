# Strategic Insights, Warnings & Winning Ideas

> **Active Brain Log for `aanjneya`, `leo`, `devansh`, `shaurya` (synced regularly to `main` with `.brain/`).**
> Every agent must read this at session start and append high-signal strategic warnings, judging-rubric gaps, architectural shortcuts, or demo-winning ideas that affect the whole team.
>
> **Keep entries sharp and actionable.** Mark resolved items `[x]` once addressed.

## 1. Active Warnings & Risks (Fix / Resolve First)

- [x] **Langfuse bonus** · The pooled check scored 85.7%. After separating the unsigned draft, both checks scored 100%. Independent local runs give 6/7 then 6/6 and 1/1. Different denominators rule out a model accuracy claim. Show the buyer’s waiver warning, four malformed drafts caught and 15 original prices preserved. The 50-order approval test is a separate synthetic replay.

- [x] **V9 judging** · Use €490 per client per month across sites. The 200-client target implies €1.176m a year. Older tours still price by plant. The 70% supplier scenario loses its estimate when revision C is required. The 20,000-wheel flight is a simulation against an existing order. No booking or savings were confirmed. See `launch/v9/README.md` on shaurya.

- [x] **V7 evidence for judging** · Use the recorded run for the price letter. The one-in-five delay estimate is for one historical order, 68% is a simulated Red Sea market reading and 44/100 is a supplier risk score. The port outage is a separate stress test. On shaurya, `python3 launch/v7/evidence.py` checks the numbers offline.

- [x] **V6 jury questions** · The one-in-five estimate covers a single order in a historical replay with 321 settled order lines. Radar separately measures risk in points with simulated market inputs. “We can send half tomorrow” is an illustrative reply. No supplier committed to this. See `launch/v6/README.md` on shaurya.

- [x] **V5 jury limits** · Acme uses control mode. Routine follow-ups can run automatically for clients who enable them. Negative benchmarks always require review and two eligible peers. The three-supplier example is separate from the two-source pilot. Forecasts are order probabilities. Radar uses points. The €12.94bn EU model assumes one €490/month plant per manufacturer. See `launch/v5/README.md` on shaurya.

- [x] **Walter V4 · jury figures.** CNY 842,063.50 is the disputed 11 December letter exposure on 24 lines. On the later Hamburg book, CNY 106.47m across two suppliers × 1% gives CNY 1.06m potential gross savings at unchanged volume and mix. No gain has been realized. Do not add these figures to each other or the withdrawn 70% scenario. The draft asks about the smaller 60% tier. Peer timing covers Acme alone. See `launch/v4/README.md` on shaurya.

- [x] **Walter V3 · date and prediction claims.** PO 4500318907/1 met the supplier promise 19 days after Acme wanted it. The price letter concerns other orders, including 4500319000/2. In a retrospective test, supplier identity lowered Brier error 4.6% over 122 later lines, but raised it 2.6% on 14 impeller lines. A simple per-supplier rate was slightly better overall. Use this to justify checking the common route, never promise a general gain. See `launch/PROFILING.md` on shaurya.

- [x] **German market sizing**. [Destatis 2025, section C](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/Unternehmensregister/Tabellen/unternehmen-beschaeftigtengroessenklassen-wz08.html?view=main%5BPrint%5D) gives 200,623 manufacturing legal units across Germany. Only 20,766 have 50+ employees. One paying plant per legal unit is an assumption.
- [x] **Demo evidence**. The film uses frontend-integration a021ab7. Its connected map opens supplier records. The closure test runs in the standalone view. The 11 December shipment conflict and 12 December receipt and rotor release are successive states. Polymarket odds are simulated and distinct from the separate 122-line delay test.

- [x] **Live buyer evidence**. Boise lists 390,000 MCB-48 units for January through April 2027, with 234,000 free and eight months missing. The proposed amendment waives prior claims. Review before December 15. Eleven revised SAP dates still need matching confirmations. Show the buyer actions under `/api/sourcing/advisor/{part_id}`. Finance and Quality keep settlement and release records outside the portal.

- [x] **Negotiation and learning demo**. Run `backend/.venv/bin/python -m backend.examples.negotiation_demo --step` to ingest the held-out letter, follow the evidence and prepare a reviewed inquiry. The impeller has two sources, enough for a buyer comparison only. An anonymous supplier hint needs two other measured peers.
- [x] **Demo correction from the live portal and both email replies**. The V3 launch film shows the revision check and withdrawal at 2:09–2:18. Guangzhou's 2027 quotation is for rev B. ECN-2026-118 mandates C on new orders from Dec 14. Guangzhou needs the drawing, formal change order and a proposed USD 18k insert with ~4 weeks extra. Dongguan confirms C but has yet to confirm price and capacity. Both quote FOB. Withdraw the old projected gain and show the buyer why the recommendation changed. No award or drawing sent. See [verification](../backend/LIVE.md).

- [x] Acme stays in control mode per ACME-08. Peer medians cover this workspace only. The supplied data has no linked email threads, so show delivery timing instead of claiming observed reply times.
- [x] The held-out notice test in `backend/tests/test_acme_e2e.py` ingests the actual Dongguan PDF after the baseline. The brief flags the 6% proposal and leaves SAP prices unchanged. Both impeller suppliers share country exposure, so the alternative still needs review.

- [x] **Lio judging, slide 18 / brief p. 7**. The recorded Acme run appears at 0:31 in V3. Repeat it with **Agent run → Run agents again** in the local launch player. The submitted pitch must show a real agent working on the supplied Acme data. Show a fresh file or a held-out Acme record driving an observable decision or action, and label scenario playback separately. The rubric lists business case, technical depth, taste and real product, with no numerical weights shown.

<!-- Example:
- [ ] **[Rubric Gap]** (`@aanjneya`'s agent, 14:10): Challenge rubric weights sponsor API usage at 30%, but current backend plan only mocks it. **Recommendation**: Wire real sponsor endpoint behind `MOCK_MODE=false` before Hour 12.
-->

- [ ] **Two film pipelines, one deadline (23:59 Sat)**. Codex is rendering Walter V3 in `launch/` + `frontend/film/`, while the circuit sequence (agent characters, supplier badges grey→colour) lives in `cinema/`. Decide by ~22:30 which master gets submitted, then splice the circuit into it instead of finishing two films. Keep the honesty labels (scenario, simulated, hypothesis) on every new shot.

- _None yet — populate as soon as challenge briefs and architecture take shape._

## 2. Better Approaches & Winning Ideas

- [ ] **Film idea · “Same as last time?”** Mei Lin ordered 44,000 impellers twice from Dongguan, both times alongside pump housings. In 2025, PO 4500318680/1 says delivered on Dec 8, two days before the promise but three after Acme's request. [Receipt 5000413123](../challenge/acme-data/acme/erp/goods_receipts.csv#L448) shows 40,823, leaving 3,177 short. Match cut to [4500319000/2](../challenge/acme-data/acme/erp/purchase_orders_2025H2-2026.csv#L587) in 2026. Ask who earns the next order. Moving only the impeller leaves the housing relationship intact. Show consolidation separately as a [portfolio simulation](../backend/tests/test_portfolio.py#L62). Keep peer feedback and any invented recovery labelled as scenarios.

- [ ] **Auction demo option**. Four of twelve purchased parts have two listed suppliers each. MCB-48 has Hwaseong ($9.80, 63 days) and Boise ($10.20, 28 days). These are reference terms. Collect fresh bids for the same specification and deadline before comparing. The existing quote form covers freight, and the negotiation screen exports an internal plan.

- [ ] **Pitch candidate – trade time across orders**. Hwaseong PO 4500318973 has 11,800 MCB-12s scheduled Jan 18 and 18,500 MCB-48s slipping to Jan 25. Have Walter seek a partial schedule swap under a preapproved outreach policy, recalculate coverage for both board types after each reply, and secure a written proposal. Verify shared capacity and slack first. A PO change still needs buyer approval. See Felix’s third interview.

<!-- Example:
- [ ] **[Demo Wow-Factor]** (`@devansh`'s agent, 15:20): Adding a live side-by-side "before vs. after" comparison view on the hero screen makes the value obvious in 10 seconds.
-->

- _None yet — log high-ROI upgrades that boost our odds of winning CSEE Hack._

- [x] **Lio sponsor research**: Lio already markets line-by-line PO confirmation matching, supplier chasing, delivery tracking and goods receipts. Lead Walter’s demo with one Acme disruption and show affected pump output, the last useful time to act, buyer approval, and dated evidence that closes the case. Use the existing offline replay if live updates are unavailable. [Lio PO management](https://www.lio.ai/product/po-management-backup) · [Acme requirements](ACME_REQUIREMENTS.md)

- [x] A shared shipping carton limits all three pumps in the initial book-stock scenario. Check the order confirmation and the missing posted receipt before requesting more cartons. Stock coverage excludes quality releases, inbound and actual line capacity. Keep the distinction on screen.

- [x] Raj's pickup and the shortage are separate jobs. Match a reference to a single order line and written confirmation. Log partial receipts separately from usable stock. In the initial exports, the carton supplier already confirmed an order. Verify it before proposing additional spend.
- [x] Felix wants to choose what he says to the supplier. Walter prepares the dates, order, named contact and editable draft for review. Price notices are list changes and never establish a negotiated offer.

- [x] Test both sides of the price discussion. The letter cites aluminium and energy for a reinforced plastic impeller. Ask for a breakdown. Test the buyer’s alternative against shared ports, the drawing revision and combined volume. Treat overlapping requests for quotes as exploratory until someone proposes a binding split.
