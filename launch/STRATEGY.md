# Walter | Why a manufacturer would pay

Internal jury notes · 12 December 2026 · Acme is the fictional Lio pilot. All prices, customer counts, conversion rates and operating costs for Walter below are hypotheses.

**Walter prepares the negotiation before a buyer risks the line.** Give it the supplier's letter, the orders and the drawing. It shows which terms are in dispute, what would make a second source credible and which question the buyer should ask next.

The longer-term business is an AI procurement service. The manufacturer delegates investigation and follow-up preparation. The supplier gets a specific request it can answer. The buyer keeps authority over contact, purchase and release. A growing record of verified outcomes could make the next intervention more useful.

## What we learned by asking

| Pilot interview | Why it changes the product |
|---|---|
| [Felix, purchasing](../.brain/ACME_INTERVIEWS.md#L170) describes spending a day assembling evidence before a negotiation. Even a small price discrepancy needs an explanation. | Put the order, agreement period, notice and editable request together. A day is one interviewee’s account. We have no measured time saving. |
| [Maren, procurement](../.brain/ACME_INTERVIEWS.md#round-5--dr-maren-vogt) wants one credible recommendation with line impact, costs and assumptions. | Check whether the buyer has time to negotiate. If stock, demand or releases are uncertain, make the next job evidence collection. |
| [Clara, quality](../.brain/ACME_INTERVIEWS.md#round-5--clara-weiss) requires the correct drawing, inspection evidence and named sign-off. In [an earlier interview](../.brain/ACME_INTERVIEWS.md#round-4--clara-weiss), she described a missed written confirmation in August. | A lower-looking price on an old revision cannot justify changing suppliers. A posted receipt alone cannot release a lot. |
| [Nils, IT](../.brain/ACME_INTERVIEWS.md#round-5--nils-berger) and [Raj, logistics](../.brain/ACME_INTERVIEWS.md#round-5--raj-patel) need source records and a meaningful trigger for intervention. | Use the order and line as a join key, preserve conflicting dates and identify evidence gaps. A timestamped tracker entry cannot establish a truck’s present location. |

This is one buyer opportunity with three costs. Accepting an unsupported increase can raise spend. Matching files manually consumes staff time. While the buyer searches, the window to qualify a backup or reserve a production slot can close. The last cost is an opportunity lost, even if the plant never stops. Keep it separate from realized losses.

## One decision worth filming

1. **Dongguan proposes 6%.** At Acme, add the held-out letter after ingestion. The [integration test](../backend/tests/test_acme_e2e.py) checks that the notice appears in a blocked audit and an updated draft, with the original order prices intact. A request to explain the increase and protect existing terms is useful before any other supplier joins.
2. **Can Acme credibly move the work?** The [initial export test](../backend/tests/test_negotiation.py) finds 1,752,000 annual impellers in the plan, a 20% minimum for each source and a shared port across the observed routes. The existing product can simulate the loss of that route. Neither an outage nor a production loss occurred in this demonstration.
3. **The drawing decides what can be compared.** The [later quotation and reply context](../backend/examples/impeller.md) concerns Guangzhou’s revision B offer. ECN-2026-118 requires C on new orders from 14 December 2026. Existing qualifying B stock and earlier orders have a use-up provision. Separate that later evidence from the original dataset. Suppress the old savings scenario. Request matching C terms, delivered cost, capacity and production release. Buyer approval remains open.
4. **Give each supplier a useful response.** Ask Dongguan for the input-cost breakdown and evidence for any change to existing orders. Ask Guangzhou for a quote on the applicable revision and the tooling and timing implications. A precise request lets the supplier correct a bid without exposing its rival. Neither an award nor an accepted concession follows from the film.

**What makes this useful before a disruption.** At 01:48 the buyer can see what a shared port means in production days and how soon to seek an alternate booking. At 02:22 the planner identifies cartons as the more immediate constraint. The next day’s evidence resolves the intake question. A duplicate purchase would tie up cash, but the archive cannot tell us whether the buyer would have placed it. The model study at 03:58 tests a separate prediction on historical data. It cannot certify the risk score or prove savings.

**Numbers a judge can check.** [The order export](../challenge/acme-data/acme/erp/purchase_orders_2025H2-2026.csv) assigns PO 4500319000, line 2, to Mei Lin. Felix supplied the interview insight. The order predates the drawing cutoff. On that open line, applying the entire proposed change would expose 44,000 × (CNY 6.85 − 6.46) = **CNY 17,160**. Use the actual rounded unit prices for this calculation. No invoice or realized saving follows from it.

The [saved run](../frontend/src/launch/proof.json) records on-time completion for 19 of 28 matched lines at Dongguan and 24 of 30 at Guangzhou. [The profiler](../backend/agents/profiler.py) measures when posted receipts cumulatively cover the order against a single written confirmation date. Posting delays can affect the result. Those small samples support questions about feasibility. They cannot establish future performance or supplier fault. The [replay](proof.py) checks that the later quote withdraws both cost and time suggestions and creates the revision warning.

Two buyers can reasonably ask different questions about the same impeller. A buyer with verified cover can seek comparable landed price tiers. A buyer near its production deadline first needs written confirmation of protected slots. These are illustrative inputs to the [time available for action](../backend/agents/headroom.py). Both buyers must satisfy the same applicable engineering requirements. Walter has no demonstrated second customer.

### Jury checklist

The [Lio brief, pp. 2–7](../challenge/Lio%20Challenge%20Keep%20the%20Line%20Running%20-%20CSEE%202026%20%281%29.pdf), [slides 14–18](../challenge/CSEE_Hack_Lio_Acme-Presentation%20%281%29.pdf) and [kickoff transcript](../challenge/LIO_Challenge_Transcript.txt) call for a branded creative pitch video with a working product. The sponsor names four criteria and gives no numerical weights. Each row describes evidence a judge should be able to identify.

| Criterion | Film moment | Evidence to keep available |
|---|---|---|
| Real product | Actual Walter screen, incoming letter and changed buyer response | Show a run using the supplied data. Replay must identify its source. A drawn interface, imaginary supplier dashboard or canned recommendation cannot substitute for execution. |
| Technical depth | Follow a document through a decision to an action | [Contract checks](../backend/agents/contract_guard.py), [brief generation](../backend/agents/negotiation_prep.py) and [traceable handoffs](../backend/core/coordinator.py). The offline workflow processes files with local rules. Describe only model calls actually made. |
| Taste | Open on one purchasing question, reveal the dependencies, return to one reviewable decision | Show how an Acme interview changed a product decision. Keep evidence, uncertainty and the approval boundary legible. Clearly label industrial illustrations and conditional outcomes. |
| Business case | Show why the buyer pays, what the supplier gets and where Walter sells next | Per-plant proposal, initial segment and measurable pilot below. Use the same part across the buyer and supplier views. |

The [organizer schedule](https://luma.com/x73mq3l9) lists demo submissions due **Saturday 12 December at 23:59** in Munich. The brief lists Sunday demos and jury at 17:00, subject to change. These materials specify no runtime, codec, upload limit or submission URL. A two-to-three-minute cut is a production choice. Use the provided data only for this hackathon. Keep inputs, drafts and captures within the team and use only the authorized judging channel for the pitch. No public release is implied.

## Where to start

Start with German component assemblers employing 50–249 people. Look for purchased parts shared across products, revisions that affect eligibility, a lean buying team, repeat orders, two viable sources and order exports plus supplier documents. A letter, an expiring contract or a drawing change creates a reason to run a pilot now. Ask the head of procurement to sponsor one buyer and one part family. Involve Quality and IT from day one.

Small shops with occasional purchases may never recover the fee. Large groups offer more sites but introduce identity, controls, integration and vendor-review work before first use. A narrowly defined, read-only pilot should test the middle segment’s sales cycle and data readiness. We have yet to measure either. After one repeatable pilot, pursue adjacent pump, motor and industrial equipment plants that buy from similar suppliers.

### Category context and growth

[Apps Run The World, December 2026](https://www.appsruntheworld.com/top-10-procurement-software-vendors-and-market-forecast) estimates **$7.4bn** of worldwide procurement applications revenue in 2025 and **$9.6bn** in 2030, reporting **5.2% CAGR**. Its definition includes purchasing, sourcing, contracts, supplier ratings and networks across industries. The rounded endpoints imply about 5.34% using (ending value / starting value)^(1/5) − 1. Quote the publisher's reported rate with attribution.

[Mordor Intelligence](https://www.mordorintelligence.com/industry-reports/procurement-software-market) estimates **$10.74bn** globally in 2026 and **$17.11bn** in 2031, a **9.76% CAGR**. Its breakdown includes services and software licenses, and cites workflow automation and ERP integration as demand drivers. Its 2025 manufacturing share of 21.63% on $9.81bn implies about $2.12bn worldwide for that industry across all covered modules. These estimates have different definitions, methodologies and dates. Neither growth rate forecasts Walter’s revenue.

| Budget or metric | Relationship to Walter |
|---|---|
| Procurement applications | Closest category for the initial subscription. Walter addresses only the portion connected to recurring sourcing decisions. |
| Outsourced procurement | Fees for delegated operational work. Addressable later if Walter can staff and contract for response deadlines. |
| Supply chain management software | Planning, logistics and operational systems may supply data. Their entire budgets are outside this model. |
| Supplier intelligence | Discovery, risk feeds and supplier data can be purchased inputs or overlap with procurement applications. |
| Purchase volume | Money paid for parts belongs to suppliers. The model collects no percentage of that spend. |

### German annual subscription opportunity

The [2025 Destatis business register, section C](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/Unternehmensregister/Tabellen/unternehmen-beschaeftigtengroessenklassen-wz08.html?view=main%5BPrint%5D) counts **200,623 manufacturing legal units** in Germany. The four employment classes contain 133,342 with fewer than 10 employees, 46,515 with 10–49, 16,175 with 50–249 and 4,591 with 250 or more. The **20,766 with 50 or more employees** form the proposed initial segment. For sizing, assume one subscribing plant per legal unit and €12,000 annually per plant. Legal entities may share central purchasing or operate several sites. The register measures the prospect pool. Site counts and purchasing intent still need validation.

| Market | Calculation | Annual opportunity |
|---|---|---:|
| TAM · German manufacturing, 50+ employees | (16,175 + 4,591) × €12,000 | **€249.2m** |
| SAM · suitable mid-sized assemblers | 16,175 × 10% assumed operational and data fit × €12,000 | **€19.4m** |
| SOM · active plants at end of year three | 30 × €12,000 | **€360k** |

The fit assumption is the largest unknown. At 5–20% fit, SAM ranges from €9.7m to €38.8m. Sample 100 target accounts and count how many meet the part, frequency, access and budget conditions before trusting the 10% estimate. Validate against respondents and record unknowns separately. At €8k–€16k per site, the same 30 sites imply €240k–€480k annual recurring revenue. This is a German entry strategy. Do not extrapolate it to all manufacturing spend worldwide.

One possible sales plan is 10, 25 and 45 completed pilots over three years. At 40% conversion, 32 sign and two leave. The resulting 30 sites represent about 1.9% of the modeled serviceable pool. At 20% conversion with two departures, only 14 sites remain, or €168k. Year three would require around four concurrent four-week pilots. At 20 setup hours each, 45 pilots consume 900 hours even before support. Reusable mappings and faster reviews determine whether that pace is plausible.

## How to earn the subscription

**Offer one plant an annual subscription for €12,000**, including up to 200 case evaluations per month and buyer-reviewed drafts. Suppliers answer for free. Test the scope before promising it. [Precoro’s public pricing](https://precoro.com/pricing) lists its broader Automation plan from €999 per month. That is a budget reference for a different product, with a different licensing unit. No Acme payment or willingness to pay is established.

At the [Destatis 2025 German manufacturing labor cost](https://www.destatis.de/DE/Presse/Pressemitteilungen/2026/04/PD26_148_624.html) of €49.50 per hour, €1,000 per month equates to about **20.2 staff hours**. This sector average is a proxy. Use the customer's own cost rate and account for setup, review and rework. Redeployed time creates capacity. Cash savings require separate evidence.

**Four-week test.** Compare like-for-like disputes with the buyer’s existing process. Log time from notice to reviewable draft, minutes of buyer work including corrections, missing evidence caught before the deadline, unnecessary alerts, supplier clarification rounds and disposition. Count time saved only on correctly resolved cases. For expedites, preserve the original approved plan, actual shipment and Finance-verified cost difference. If the sample is too thin, extend the test. Stop if a recommendation silently bypasses a hold, treats a notice as acceptance or contacts a supplier without approval.

| Potential charge | Commercial decision |
|---|---|
| Buyer subscription | Start here. A fixed plant fee aligns with recurring investigation work and avoids incentives to generate extra messages or transactions. |
| Managed service fee | Later, quote separately for human response coverage once review minutes and service levels are predictable. |
| Per-order commission | Avoid. The most useful outcome may be to decline a purchase. |
| Share of savings | Defer. Baselines, freight, foreign exchange, tooling and common volume make attribution disputed. Require reconciled receipts and Finance evidence first. |
| Supplier insights | Keep participation free. Consider optional private analytics only with informed consent, separate data access and no ranking benefit. Never sell access to rivals’ terms. |
| Integration, API or premium analytics | Quote exceptional connector work separately. Offer cross-site reporting to buyers once permissions and mappings are repeatable. Exclude both from the model. |

### What must scale

A workflow here means one evaluated purchasing exception, including its evidence and proposed response. Assume €0.35 per workflow for processing, models and third-party data, €100 monthly fixed delivery costs per plant, and ten minutes at €60/hour for each exception escalated to a Walter operator. Buyer approval time belongs in the customer value test. All costs are assumptions. Replace them with observed usage and operator time during the pilot.

| Cases per month | Walter operator share | Variable cost per case | Direct monthly cost | Gross margin at €1,000 |
|---:|---:|---:|---:|---:|
| 200 | 5% | €0.85 | €270 | 73% |
| 200 | 20% | €2.35 | €570 | 43% |
| 400 | 5% | €0.85 | €440 | 56% |
| 400 | 20% | €2.35 | €1,040 | −4% |

The last two rows stress-test an uncapped plan. At 200 cases, a 60% recurring gross margin permits roughly 11.5% operator review at these costs. Sales, development and onboarding sit outside the recurring table. At €60 per setup hour, 20 hours per pilot and 40% conversion, setup alone consumes €3,000 per win across all trials. At €730 monthly recurring gross profit that takes about four months to recover before sales costs. Count customer-specific implementation as a delivery cost when evaluating full first-year profitability.

Automation helps if a second site can reuse parsers, mappings and exception checks. [Buyer policy](../backend/core/policy.py) is configurable, but [revision matching](../backend/agents/revisions.py) supports particular formats and [portfolio search](../backend/agents/portfolio.py) is bounded. Validate source keys and effective dates at every deployment. Keep drawings, concessions, contact, awards and financial settlement under named human control. Measure human minutes per case and setup hours per plant before claiming volume can grow faster than headcount.

## Why would the supplier participate?

An accurate reply preserves the opportunity to quote. The supplier can resolve the gap that blocks consideration, such as a missing drawing acknowledgment, capacity statement or delivery basis. A private note can say “We need written confirmation of revision C and your available volume before comparing this offer.” It should never reveal another firm's quote, propose a target price set by peers or imply payment affects ranking.

**What exists today.** [Supplier learning](../backend/agents/learning.py) records attributed outcomes, receipt history and reviewed tactics. The [next brief](../backend/agents/negotiation_prep.py) can use that evidence. [Peer feedback rules](../backend/core/benchmarks.py) require the subject plus two other measured suppliers on the same material, at least three observations each, six weeks of overlapping evidence with each peer and an absolute gap of at least five percentage points. The two-source impeller fails that test. The internal buyer can compare options. No anonymous market-price claim goes to either supplier.

**What could compound.** More participants could create more verified replies and receipts. More complete histories could reduce repeated questions, improve matching and make a supplier’s next quote easier to assess. If that increases useful responses and renewals, it could attract more participants. Test repeated clarification rate, time to comparable offers, verified evidence reuse and retention against a clean-start cohort. A faster parser is a software efficiency. A new customer benefiting from another participant’s consented information would demonstrate a network effect.

Start with a single buyer's history and approved directories. Treat [public matches](../backend/agents/discovery.py) as leads. Reuse public or supplier-authorized capability records only with provenance, expiry and correction rights. Keep quotes, buyer policies, tactical feedback, drawings and settlement evidence private. The pilot has no proven cross-customer network, autonomous customer preference learning or enterprise identity service. Retention should follow from trusted mappings and useful history, with export and correction available.

## What an investor will challenge

| Alternative | What a buyer can already obtain | What Walter must prove |
|---|---|---|
| [SAP S/4HANA and Ariba](https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/af9ef57f504840d2b81be8667206d485/144e987fe3a74a79a4c764a2aabc3a80.html) | Requests for quotes and sourcing integration | A faster route from a disputed letter across several files to a decision inside the existing buying process. |
| [GEP managed procurement](https://www.gep.com/managed-services/procurement-outsourcing/procurement-support-services) | Sourcing expertise and AI-assisted operations | Comparable evidence quality with lower manual effort per site. Established providers automate too. |
| [Scoutbee](https://media.scoutbee.com/scoutbee-advances-ai-vision-with-core-product-shift-and-strategic-move-to-san-francisco) | Supplier discovery and qualification | Show why an existing alternative is eligible for this specific revision, deadline and volume. |
| [Xometry](https://www.xometry.com/xometry-enterprise/onboard-xometry/) | Quotes and fulfillment through a manufacturing marketplace | Preserve the buyer's established suppliers and explain which commercial and technical terms are still missing. |
| [Interos](https://www.interos.ai/blog/press/interos-ai-launches-itariffs-to-help-companies-identify-and-act-on-tariff-risks-in-real-time) | Multi-tier exposure analysis | Convert a specific shared dependency into a documented request for an alternate route. |
| [Lio](https://www.lio.ai/product/po-management) | Agents matching confirmations to order lines and following deliveries | Win a narrow use case where the engineering change invalidates an apparently attractive negotiating alternative. |

**Why can't an incumbent copy this?** It can copy a feature. The investment case depends on how quickly Walter can map new plants, how reliably it records outcomes and whether suppliers choose to keep facts current. A failure to improve these measures leaves a useful workflow with limited defensibility.

**What would change the recommendation?** Comparable written terms for the required drawing, documented capacity and qualification, a credible route and a reviewed delivered-cost case. Until then, protect the existing orders and ask for evidence. The first customer benefit is knowing what can safely be decided today.
