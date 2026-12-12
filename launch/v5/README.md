# Walter · Keep the line running

**3:58 · 24 fps · English** · [Portable film](Walter-V5.mp4) · [English captions](Walter-V5.vtt) · [Timed narration](lines.json)

For judging on the editing Mac, play `launch/build/Walter-V5-Captioned-1080p.mp4` locally. The master beside it, `Walter-V5-1080p.mp4`, has selectable captions. The portable copy also carries an English track. All three play offline. The fictional Acme pilot is for the team and the authorized judging channel. The [existing interactive player](../README.md) and [V4 film](../v4/README.md) remain available separately.

## The question the film answers

A factory with two suppliers and 82,627 impellers can still run out on day 12. Walter connects an order to the supplier’s record, the part, its route and the next decision. Its agents handle routine work within the client’s rules. When there is a better option, the buyer sees what it costs and what risk remains.

| Time | Picture and action | Evidence |
|---|---|---|
| 0:00–0:19 · Situation | Two belts of impellers stop. One wheel comes out of the pump. The primary supplier asks for 6% more. Should the buyer switch? | The [part and shipment records](../EVIDENCE.md) connect the impeller to three pump models. Day 12 is a no-arrivals simulation. |
| 0:19–0:38 · Obstacle | The exploded pump sits under two moving planes, intelligence and agents. A price letter reaches review. The buyer opens a delivery that arrived as promised but 19 days after the factory wanted it. | [Felix’s interview](../../.brain/ACME_INTERVIEWS.md#L170) explains the day spent assembling evidence before negotiation. The [recorded run](../../frontend/src/launch/proof.json) adds one document to 407 files. Eighteen handler calls across eleven agents leave all 913 order lines at their agreed prices. |
| 0:38–1:13 · Action | A receipt becomes one light on a profile. Move the deadline from the promise to the factory’s need. Dongguan drops from 21 to 13 of 32. Guangzhou met 24 of 34 requested dates. | [Delivery history](../PROFILING.md) counts timing on delivered impeller lines. It does not certify full quantity. The highlighted example is PO 4500318907/1. |
| 1:13–1:58 | Eight of ten pallets arrive. Receiving verifies the missing 200 before the record changes. The buyer’s next negotiation can draw on three successful attempts in five reviews. | The [receiving case](../v4/PROFILE.md) and [five reviews](../../backend/tests/test_learning.py#L64) are separate examples. The two real pilot reply times, 2m48s and 3m47s, each measure one thread. Dongguan confirmed the design and left price open. |
| 1:58–2:18 | An anonymous comparison gives a supplier a chance to improve its delivery plan. Keeping the relationship could avoid a costly transition. | [Benchmark rules](../../backend/core/benchmarks.py#L90) need two other qualifying suppliers for the same part, at least three observations each, six weeks of overlapping history and a material gap. The film uses the [three eligible suppliers in a test](../../backend/tests/test_learning.py#L95). The two Acme sources alone would trigger no supplier message. No order uplift has been measured. |
| 2:18–2:40 | Two profiles become late-order forecasts. Shortage Radar brings in tracking, weather, trade, news and prediction markets. Seven shipments converge on Yantian. | The [historical predictions](../../frontend/src/launch/profiles.json) and [risk calculation](../INTELLIGENCE.md) answer different questions. One shipment was still booked. The port is a 3D illustration. |
| 2:40–2:58 | The buyer tests a 14-working-day interruption. At 7,300 units a day, 31,527 remain after seven days. The trace crosses zero after 11.32 days. The score cuts out. | [Walter OS Network](../PRODUCT.md) models no arrivals. The day-14 gap is 19,573. No actual closure or production loss is asserted. |
| 2:58–3:26 · Result | Walter tests shifting orders, exposes the same port and spots an obsolete drawing. Keep the existing order, price the new design at a smaller volume and request another route. The buyer decides on a switch. | [Sourcing Scout](../v4/SCOUT.md) tests 70% Guangzhou. The [recorded review](../PRODUCT.md) asks for a comparable revision C quote at 60%. No message, purchase or booking went out. |
| 3:26–3:58 | A truck leaves the Hamburg plant. Its two suppliers’ order book becomes a savings example. The view widens to the proposed subscription market. | The [order ledger](../v4/value.json) and [market calculation](../../frontend/film/v5/market.ts) use different currencies and populations. |

## Three distinctions for jury questions

**Autonomy.** The third plane is agents. [Client policy](../../backend/core/policy.py) can preapprove routine status inquiries, quote requests and positive benchmarks in auto mode. [The outreach service](../../backend/agents/chaser_autonomy.py) also checks transport, duplicate threads and rate limits. Price challenges, disputes, escalations and negative peer feedback still need explicit review. Acme’s [read-only setup](../../backend/setup/acme.json) defaults to control mode. The automatic follow-up describes a configurable capability. The recorded pilot never sends autonomously. The sourcing comparison illustrates rechecking an existing plan. It does not claim that every prior approval is continuously optimized.

**Prediction.** The replay trains on 321 settled order lines and tests 122 subsequent ones, leaving out 63 that span the cutoff. The first two 1 July impeller orders use supplier, part, quantity and time information. PO 4500318876/1 for 43,000 had a 24.1% estimate of missing its promise and arrived on time. PO 4500318875/1 for 32,000 had a 20.6% estimate and arrived three days late. These are probabilities for individual orders. This pair does not demonstrate correct ranking. Buyer feedback informs future tactics through a separate mechanism. [The full study](../PROFILING.md) records the limitations. The independent priority score uses 21 offline signals. Guangzhou moves from 38.1 to 44.0 risk points with simulated Polymarket readings. Weather and trade signals are also simulated.

**Money.** Keep these three estimates separate.

- The disputed letter would add **CNY 842,063.50** to 24 open lines across four parts on the 11 December run. This is potential exposure.
- Moving 525,600 units a year at reference prices suggests **CNY 194,472** lower annual spend and 4.2 fewer weighted lead days. Part risk rises from 19.2 to 19.5. Both suppliers still need managing. The estimate allows eight weeks, 24 buyer hours at €60 and €2,500 in tooling, or €3,940 before buffer costs. The later B quote cannot price C. Both benefits are withdrawn. A supplier also proposed an $18,000 insert and four extra weeks. Potential overlap is unresolved.
- The [later ledger](../v4/value.py) has 180 positive entries less one cancellation, totaling **CNY 106,466,998.50**. At the same mix and volume, 1% lower prices could yield **CNY 1,064,669.99** gross, before costs. The saving is hypothetical.

## Who pays

A proposed €490 per plant per month gives €5,880 a year. Suppliers can reply free. This model assumes one subscribing plant per qualifying organization. It estimates a ceiling using counts of firms. It cannot establish demand, actual plant counts or willingness to pay.

| Annual scenario | Basis | Value |
|---|---|---|
| TAM | [Eurostat, 2024](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Structural_business_statistics_overview) reports approximately 2.2 million EU manufacturing enterprises. | €12.94bn |
| SAM | [Destatis, 2025, section C](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/Unternehmensregister/Tabellen/unternehmen-beschaeftigtengroessenklassen-wz08.html?view=main%5BPrint%5D) lists 200,623 manufacturing legal units in Germany. The three groups with 10+ employees total 46,515 + 16,175 + 4,591. | €395.61m |
| SOM | A year-three target of 200 paying plants would cover about 0.30% of the German segment. | €1.176m |

This broad EU scenario replaces the smaller starting segment in the film. The [pilot plan, cost assumptions, competition and growth research](../STRATEGY.md) still describe how to test the first sale. The subscription ceiling should never be quoted as current software spending or revenue.

## Judging and production

The [Lio brief](../../challenge/Lio%20Challenge%20Keep%20the%20Line%20Running%20-%20CSEE%202026%20%281%29.pdf) asks for a working product, technical depth, taste and a business case. The four checks for this cut are the added letter and actual controls at 0:25 and 2:40, evidence and predictions from 0:38 to 2:58, the interview and precise decision at 0:30 and 3:10, and the supplier incentive and plant economics at 1:58 and 3:26. The [agent inventory](../COVERAGE.md#agent-modules-behind-v2-and-the-replay-checks) and [statement audit](../STATEMENTS.md) trace work outside this edit.

The [reference study](../REFERENCE.md) informed the camera and transitions. [A discussion by editors](https://www.reddit.com/r/NewTubers/comments/1y58b3z/editing_youtube_since_2016_heres_the_intro_stuff/) and [YouTube’s retention guidance](https://support.google.com/youtube/answer/9314415?hl=en-GB) informed the decision to open on the consequence and bring the same day back at the stockout. Retention has not been measured. The [edit](../../frontend/film/v5/cut.ts) uses original geometry and private product recordings. The pump remains a complete 3D assembly as the planes rise above it. The ship and truck are illustrations.

The [score](score.py) is an original 120 BPM composition. [Synchronized effects](foley.py) pair each receipt with an impact, bring two tones together at the port and fall away at stockout. The [mix](master.py) follows 57 directed takes of the stock Ryan voice in Qwen3-TTS. No reference speaker was cloned. The supplied WAVs avoid model downloads during a rebuild.

## Rebuild on the editing Mac

Use Python 3.12 with NumPy, SciPy and SoundFile, local Chrome, the frontend packages, FFmpeg and the [private captures](../PRODUCT.md) in `launch/build/media`. Rebuilding the music requires the installed GarageBand orchestra and Logic SoCal sampler instruments. Only the sequenced music is in the film. The raw sampler library stays on the Mac. Use a fresh working directory. Export writes the V5 files only.

```sh
python3 -m launch.v4.value
backend/.venv/bin/python -m launch.v4.profileproof
backend/.venv/bin/python -m launch.v4.scoutproof
frontend/node_modules/.bin/tsc --project frontend/film/v5
work=launch/build/v5-media
mkdir -p "$work"
python3 launch/v5/score.py "$work/score238.wav"
python3 -m launch.v5.master "$work"
node frontend/film/v5/render.mjs "$work" 1
python3 launch/v5/export.py "$work"
python3 launch/v5/review.py
```

## Release checks

All three H.264 exports decoded through 5,712 frames at 24 fps with 238 seconds of stereo AAC at 48 kHz. The master measured −15.3 LUFS and −1.7 dB true peak. The captioned copy carries the same audio. The subtitle check verified 107 timed cues against the complete script. Only the end mark stayed below the motion review threshold for over 0.6 seconds. The portable copy is 24,457,178 bytes.

The following tests exercise profiles, receipt reconciliation, negotiation outcomes, supplier anonymity, automatic contact and review. The mail tests intercept deliveries.

```sh
backend/.venv/bin/python -m pytest -q \
  backend/tests/test_learning.py backend/tests/test_profiler.py \
  backend/tests/test_rounds.py backend/tests/test_detective.py backend/tests/test_acme_e2e.py \
  backend/tests/test_chaser_autonomy.py backend/tests/test_procurement_hub.py \
  backend/tests/test_shared_backend.py::test_approval_matrix_and_autonomy_from_setup
```
