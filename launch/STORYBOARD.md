# Walter | Should we switch suppliers?

**4:58 · 1,920 × 1,080 · 24 fps · 7,152 frames · English**

A supplier asks a buyer for a 6% price increase on an impeller that goes into three pump models. A second supplier looks faster. Walter finds a shared port, a separate delivery dispute and a quote for the wrong drawing. The buyer keeps the order intact and asks for comparable terms. Along the way, the same investigation finds something the factory can act on this week.

The [edit](../frontend/film/cut.ts) moves between **physical supply**, **intelligence** and **agent actions**. The first click pulls them apart. The drawing check brings them back together. The camera follows each decision back to the record that changed it.

## Viewing guide

- **Picture** gives elapsed seconds from the first frame. **Voice** gives each line’s exact scheduled window from the [60-line script](lines.json). The [English captions](../frontend/public/launch/Walter.vtt) follow individual phrases. Gaps leave space for the [original score and effects](score.py).
- **Product captures** show interactions recorded in [Walter OS](PRODUCT.md) and the [buyer workspace](../frontend/film/actions.mjs). The [camera and pointer](../frontend/film/workbench.ts) follow measured controls. Product uses the original 408-file API import. The connected map uses the Product API. The closure simulator, sourcing and evidence views use the later 432-file archive. The agent replay starts with 407 files and adds the letter. At 02:38, the film advances from the 11 December position to two deliveries in the later archive.
- **Evidence animations** explain recorded outputs and calculations. The industrial footage illustrates the setting. The stoppage, lost arrivals, added cartons, competing volume splits and sample reply are scenarios. Acme is the fictional Lio pilot. Keep this film within the team and authorized judging channel.

## 00:00–00:35 · The part behind the price

The buyer’s first question is whether to switch. The [bill of materials and routes](EVIDENCE.md) show how much depends on the answer.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 0–4.13 | **0.25–3.80** Walter is your AI procurement team. | Open in Walter OS Product. Ease into the pump, return to the full workspace and guide the pointer toward **Inspect Impeller**. | The buyer starts with an actual part. |
| 4.13–9 | **4.85–8.85** Your supplier wants six percent more. Would you switch? | The click at 4.00 s lands on the downbeat. Push into the control, scatter the screen sections in depth and tilt back to reveal the three planes. Four ascending notes follow the separation. | The question activates the film. The live replay has a separate control. |
| 9–13 | **9.45–13.40** Follow one part through Acme’s supply chain. | Dive into the lowest plane and match its horizon to a wide sunset harbor. Water and engine noise enter beneath the piano. | The harbor establishes a physical route. |
| 13–18 | **13.80–17.90** Two suppliers. One way out through the port. | Drop from an overhead yard view to axle height. Track the moving truck as its surfaces become a blueprint. | Three observed Dongguan shipments and four Guangzhou shipments share Yantian. |
| 18–25 | **18.30–24.85** Inside every one of these three pumps is the same reinforced plastic impeller. | Orbit the housing, slide the assembly apart along its shaft and follow the wheel past the seal. Mechanical taps mark each separation. | CMP-ECP-003 links ECP-12, ECP-48 and ECP-HV. |
| 25–30 | **25.20–29.80** Order the wrong version, and production of all three models could stop. | Move down the conveyor as stations turn amber and red. The pallets slow, the rhythm cuts out and a warning sounds. | The wrong revision could interrupt assembly. The stoppage is hypothetical. |
| 30–35 | **30.10–35.00** One buyer told us he can spend a day just piecing the evidence together. | Cut to one person sorting papers beside a laptop. Paper movement and keystrokes replace the machine sounds. | [An Acme buyer](../.brain/ACME_INTERVIEWS.md#L170) described this burden. Time spent searching crowds out negotiation. |

## 00:35–00:57 · The letter enters the system

The [offline run](proof.py) records 18 handler calls across 11 agents after the letter arrives. The film groups their outputs by buyer question. The complete [saved evidence](../frontend/src/launch/proof.json) preserves the execution details.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 35–39.47 | **35.15–39.35** Watch what happens when we add the supplier’s letter to Acme’s files. | Select **Run agents again** at 35.98 s. Move from processing to a close view of the completed run. The screen identifies the compressed recording. | 407 initial files establish a baseline without the notice. |
| 39.47–43.65 | **39.60–43.39** Contract Guard flags the six percent increase. | Bring the supplier PDF forward from a stack. Sweep a highlight across the relevant row and show the requested January change. | [Contract Guard](../backend/agents/contract_guard.py) flags CNY 6.85 against CNY 6.46. |
| 43.65–48 | **43.60–47.95** All forty-four thousand parts keep their agreed price. | Push into the purchase order. Keep quantity and unit price readable together as the music marks the change of focus. | PO 4500319000, line 2, retains 44,000 units at CNY 6.46. No order changes. |
| 48–52.4 | **48.10–52.40** Walter links the letter to the exact purchase order line. | Draw separate paths from the order, notice and receipt history into the rotating impeller. Each arrival gets a short tone. | The part number connects commercial terms to the same component seen inside the pump. |
| 52.4–57 | **52.60–56.90** Then it checks receipts and traces both suppliers through Yantian. | Pull the wheel to the left. Two supplier paths fan out and converge on Yantian as a globe turns into view. | Dongguan has 19 of 28 matched lines on time. Switching suppliers leaves a shared dependency. |

## 00:57–01:28 · What the outside world changes

Follow the [signal animation](../frontend/film/signals.ts) against the [risk calculation](INTELLIGENCE.md). The replay uses Acme’s shipment and news records plus simulated public inputs. The risk points help prioritize checks. The separate historical delay test appears at 03:58.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 57–61.3 | **57.10–61.65** Port weather. Shipment updates. Trade rules. News. | Connect the globe to four moving icons. Rapid ticks follow their arrivals. Show the total across all five groups. | 21 observations across Acme include simulated Hamburg gusts of 66 km/h and a 30-hour gap in the update for booking SHP-2026-04294. |
| 61.3–66 | **61.75–65.95** Even Polymarket. These odds are simulated. | Bring two circular gauges forward and keep the simulation label above them. Thin the music while the questions settle. | The public market examples come from offline fixtures. |
| 66–69 | **66.05–70.00** Seventy-two percent on tighter export controls. | Hold the 72% and 68% readings beside their event questions. The two circles contract toward the calculation. | The events concern Chinese rare-earth or technology controls and Red Sea rerouting. Neither percentage describes a shipment delay. |
| 69–73.4 | **70.10–73.75** Before the cap, that’s eleven point two risk points. | Merge the gauges. Multiply the 70% mean by 16 possible points and move 11.2 into the factor breakdown. | Rerunning the calculation without markets gives 38.1 points. The cap limits their final effect. |
| 73.4–78 | **73.90–77.90** Walter limits how much outside events can count. | Fold weather, tracking, regulation and market inputs into one dial. Show the cap taking effect before the internal record joins. | 29.3 outside points become 24. Adding 20 internal points gives Guangzhou 44/100. The EU news item contributes zero here. |
| 78–83 | **77.97–83.00** Guangzhou also makes the magnetic rotor. Here, it’s the only source. | Branch Guangzhou’s score into a two-source impeller and a single-source rotor. Sweep light across the rotor magnets and join the pump models. | The rotor carries the greater concentration risk. Its 55.8 points feed the ECP-48 score of 58.3. |
| 83–88 | **83.10–87.85** A trade alert prompts a clearance check on forty-two thousand rotors. | Enlarge the magnetic rotor beside its shipment ID and count. Connect the trade alert to **Check customs clearance**. | The country licensing watch prompts a check on SHP-2026-04234. Applicability to this part needs review. |

## 01:28–01:44 · Which shipment needs a call?

The [receiving agent](../backend/agents/handoff.py) joins the container reference to a shipment, order, supplier alias, confirmation and receipts. The [alert playbook](../backend/agents/risk_playbook.py) supplies the bilingual excerpt.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 88–93 | **88.10–92.80** Acme shows arrival at port. The tracker says in transit. | Open the rotor shipment finding at 88.97 s. Move in on the conflicting statuses and trace the assignment to Chaser. | Container NHSU4471921 links to PO 4500318944/1. On 11 December, all 42,000 are confirmed and zero receipts are posted. |
| 93–98.6 | **93.00–98.40** Before booking urgent freight, Walter drafts a question in the supplier’s language. | Dim the dispute view. Type the Chinese excerpt first, reveal the English question underneath and hold the buyer-review status. Short key taps follow the text. | Walter asks about clearance and backup capacity. Nothing is sent or booked. |
| 98.6–104 | **98.67–104.00** Another thirty-seven thousand are waiting on Acme’s own approval. | Return to the Product panel and frame the pending approval. Hold the count, then pull out to the full window. | A separate order, 4500319005, needs action inside Acme. |

## 01:44–02:22 · A buyer tests a port closure

The buyer changes a real [Network control](PRODUCT.md). The [animated forecast](../frontend/film/forecast.ts) plots the same no-arrivals assumption using production days at steady demand.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 104–108 | **104.20–107.95** Now, what if the port closes tomorrow? | Cut to a high view of a container ship. Bring back harbor sound and a low engine note beneath the question. | The buyer is about to stress-test a shared route. |
| 108–112.5 | **108.10–112.30** Open the network. Pick the impeller. | Find the purchase order on the connected map. Cut to the separately labeled saved scenario for the impeller. | The map gives the physical setting for the order-level test. |
| 112.5–116.9 | **112.50–116.80** Sixty percent from Dongguan. Forty percent from Guangzhou. | Push toward the two supplier nodes and follow both links through Yantian to Acme. Move the pointer to **Test port closure**. | The 60/40 split is the existing plan. Both shares depend on the same origin. |
| 116.9–121.26 | **117.05–121.30** Seven production days without deliveries? We’re covered. | Open the closure test with **7d** selected. Trace the covered result in green. | At 7,300 units per production day the modeled balance is 31,527. |
| 121.26–126 | **121.50–125.85** Try fourteen. We’re short almost twenty thousand parts. | Select **14d**. A low hit marks the shift to an amber warning. Move closer until the exact shortfall fills the view. | The scenario now lacks 19,573 impellers. |
| 126–130.72 | **126.10–130.30** Acme uses seventy-three hundred impellers every working day. | Carry the impeller into a falling inventory line. Tick through production days and mark the balance after seven days. | The starting balance is 82,627. Demand includes all three pump models. |
| 130.72–136.25 | **130.72–136.08** Without another delivery, the last one goes into a pump on day twelve. | Follow the point to zero. Change the line to amber, pause at 11.32 days and reveal the deficit beyond the crossing. | The last unit is consumed during production day 12 under the modeled conditions. |
| 136.25–142 | **136.25–141.90** That gives the buyer a deadline. Verify another route while there’s still stock. | Trace a dashed bypass around the blocked point, then cut at 139.58 s to the **Draft request** opened from **Check backup route**. | Confirm booking, vessel or flight, Hamburg arrival, customs cutoff and truck slot. The alternate route remains unverified. |

## 02:22–02:43 · The first shortage this week

Return to the [five-day stock plan](../backend/agents/planner.py) dated 11 December 2026. Set aside the hypothetical port closure. The immediate constraint is a shared carton.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 142–146 | **142.10–146.95** But what runs out first this week? The shipping cartons. | Return to the planning workspace. Pan across the pump and outline the shortage warning in amber. | The [stock calculation](INTELLIGENCE.md) projects 4.06 days of cartons and a gap on 18 December. |
| 146–151.71 | **147.10–151.60** Walter finds twenty thousand already on order. Check that delivery first. | Push into Walter’s brief, highlight the existing order, then pull out. Select **Review recovery plan** at 150.6 s and move to the slider. | PO 4500318981/1 covers 20,000 due 12 December. On 11 December the shipment is missing from the manual tracker and there is no posted receipt. |
| 151.71–158 | **151.80–157.80** Six thousand eight hundred and seventy-three usable cartons would close the gap. | Select **Close gap** at 152.93 s. Animate the slider through the captured intermediate states. A rising phrase lands as ECP-48 coverage reaches 24,000. | 36,500 cartons required less 29,627 on hand leaves 6,873 across three models. ECP-48 alone moves from 19,481 to 24,000 in this simulation. |
| 158–163 | **158.15–162.95** Both arrive the next day. The rotors pass inspection. | Cut to hands using a tablet. Date the new view **12 December 2026**. Animate the carton receipt and rotor release as two separate checks, then reveal the sample size. | The [later archive](PRODUCT.md) records 20,000 cartons received and 42,000 rotors released after inspection of 500 rotors. The [delivery check](benchmark.py) matches both order lines. |

## 02:43–03:14 · Can the alternative really take the work?

The [negotiation exercise](../frontend/film/actions.mjs) uses a plan for 1,752,000 annual impellers. Its sample replies let a buyer test the terms required before making a commitment.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 163–169 | **163.10–168.95** Back to the price increase. The letter cites aluminium and energy. Our impeller is plastic. | Frame the contract entry. At 166.2 s, cut into the same wheel in blueprint view and place the cited inputs beside the material. | The multi-part letter mentions aluminium and energy. The impeller is PPS GF40. Its cost basis deserves a question. |
| 169–173 | **169.10–172.85** So Walter asks for the cost breakdown. | Reveal the request alongside the wheel. Hold the buyer-approval line while the score lifts. | [Negotiation Prep](../backend/agents/negotiation_prep.py) requests a breakdown and signed basis for any change. |
| 173–177.2 | **173.05–177.15** Guangzhou looks faster. Could we switch? | Push into **Compare → Time**. Keep the two supplier histories and lead times together. | Guangzhou has 24 of 30 matched lines on time and 56 days on file. Dongguan has 19 of 28 and 70 days. These are historical comparisons. |
| 177.2–182 | **177.25–181.85** Two proposals promise some of the same volume twice. | Open the negotiation exercise. Hold the duplicate-volume warning, then follow the pointer as the ProRotor slider moves from 60% to 55%. | The two initial proposals overlap by 350,400 units. |
| 182–187 | **182.10–186.80** Adjust the split. Every unit counts once. | Click the allocation control at 182.73 s. Pull back to reveal the corrected shares and the confirmation that each unit counts once. | At 55%, Guangzhou would receive 963,600 units. The exercise commits no volume. |
| 187–194 | **187.05–193.95** Test a sample reply. They’ve confirmed the quantity and drawing, but which port will they use? | Start on a vague reply. Select **Try a volume commitment** at 189.33 s and push into the remaining question about the port. | A sample commitment can settle volume and drawing while leaving the common route unresolved. |

## 03:14–03:42 · New evidence changes the answer

The later [portal quote](EVIDENCE.md) triggers 17 handler calls. The [opportunity monitor](../backend/agents/opportunities.py) removes its cost and time suggestions and requests a revision check.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 194–197.8 | **194.10–197.70** The portal quote says revision B. | Move from the sample reply into the impeller drawing. Put **B** beside Guangzhou’s quotation. Strike a B on the piano. | The separate quotation comes from the later portal snapshot. |
| 197.8–202 | **197.85–201.95** New orders require revision C from December fourteenth. | Keep the same wheel in view. Bring in **C** and the date beside the earlier revision. A C sounds one semitone higher. | ECN-2026-118 applies to new orders from 14 December 2026. Eligible earlier stock has a separate use-up rule. |
| 202–207 | **202.15–206.85** Walter withdraws both estimates. The quote covers the wrong drawing. | A low impact marks the withdrawal. Retract the separated parts along the shaft and seat the wheel inside the housing. | The earlier cost and timing estimates depended on comparable parts. The animation shows a drawing check. Future impeller orders still require clearance. |
| 207–211 | **207.15–210.85** All that work comes back to one decision. | Reverse the opening move. Pin the B quote, C requirement and buyer review to the three planes. Four descending notes return them to the screen. | The buyer gets a decision grounded in the latest evidence. |
| 211–217.1 | **211.10–216.75** Keep the order. Ask for matching quotes and capacity. | Land on **Decision** with a click. Bring the mismatch and unchanged price into focus, then return to the full page. | Applying the proposed change to all 44,000 units would add CNY 17,160. This is conditional exposure. |
| 217.1–222 | **217.15–221.75** The buyer checks the draft and decides what leaves the company. | Open **Review draft**. Hold the Dongguan excerpt and unsent status while a high piano note rings out. | The buyer controls contact and can ask for supporting costs and existing terms. |

## 03:42–03:58 · A question the supplier can answer

The supplier gets the missing specification and route question. The buyer keeps the peer comparison private under the [benchmark rules](../backend/core/benchmarks.py).

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 222–227 | **222.30–226.95** For the supplier, a precise question is a chance to stay in the running. | Follow the motion of a factory robot. A short engine sound brings the supplier’s work back into the picture. | A specific missing term gives the supplier a chance to correct an offer. |
| 227–232.75 | **227.10–232.40** Can Guangzhou quote revision C and show a route around Yantian? | Show the separate **60% alternative quote** in Sourcing. Open **Review correction request** at 229.83 s and push into the proposed terms. | This scenario asks about 1,051,200 units. The earlier 55% split was a separate exercise. Neither is an award. |
| 232.75–238 | **232.65–237.80** With only two suppliers, Walter keeps rival figures private. | Return to **Compare → Supplier**. Hold on the revision request and the reason the benchmark is withheld. | A private hint needs two other qualifying suppliers. The impeller has only one other source. |

## 03:58–04:26 · What learns and what still needs testing

The [Walter OS evaluation](benchmark.py) compares probabilities with later outcomes. The globe then moves from a measured example at one buyer to the proposed two-sided business.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 238–244.12 | **238.15–244.00** We tested delay predictions on a hundred and twenty-two later order lines. | Open **Evidence → Learning model** at 239.77 s. Follow the sample counts down to the two scores as the clicks accelerate. | The local test uses five supplier groups. It trains on 321 settled lines, excludes 63 crossing the cutoff and evaluates 122 later lines. |
| 244.12–251 | **244.12–250.45** The model beat a simple baseline in this local test. Let’s see if it holds up at more plants. | Outline the baseline in amber and the model in green. Let the viewer compare both values before pulling back. | Lower Brier scores are better. The model scores 0.188330 against 0.197552 for the constant late-rate baseline. Wider validation remains open. |
| 251–254.95 | **251.05–254.70** Each verified delivery adds to a supplier’s track record. | Move out to Earth at night. A point traces an arc through confirmed receipts and richer supplier profiles. Strings widen the sound. | [Supplier learning](../backend/agents/learning.py) can use reviewed outcomes within a buyer’s workspace. |
| 254.95–261 | **254.95–260.46** Our bet? Clearer requests bring better offers, and suppliers come back. | Close the loop through decisions and replies, then widen to the network. Keep the hypothesis label visible. | Whether useful feedback attracts returning suppliers is a business hypothesis. |
| 261–266 | **260.62–265.98** Plants would pay to spend less time chasing orders. Suppliers reply free. | Track a truck on an open road. Test a motor plant pilot against 20 buyer hours a month at €49.50 per hour. Pan the engine across the stereo field. | The proposed buyer subscription lets suppliers respond for free. |

## 04:26–04:58 · Who would pay?

The [market graphic](../frontend/film/market.ts) starts with the [2025 Destatis business register](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/Unternehmensregister/Tabellen/unternehmen-beschaeftigtengroessenklassen-wz08.html?view=main%5BPrint%5D). The [commercial model](STRATEGY.md) states the site, price and adoption assumptions separately.

| Picture (s) | Voice (s) and narration | Camera, interaction and sound | What the viewer learns |
|---|---|---|---|
| 266–271 | **266.12–270.75** Germany has over two hundred thousand manufacturing businesses. | Move from the road to an illuminated outline of Germany. Reveal the full count and its source together. | Destatis counts 200,623 manufacturing legal units across all employment sizes in 2025. The marks visualize proportions. |
| 271–276.95 | **271.03–276.82** Our starting market? Over twenty thousand with at least fifty employees. | Highlight the 50+ group in mint and draw its share of the total. Reveal the mid-sized segment underneath. | 20,766 legal units have at least 50 employees. Of these, 16,175 have 50–249. |
| 276.95–282.55 | **276.95–282.35** We’d test twelve thousand euros per plant each year, starting with mid-sized manufacturers. | The map gives way to an illustrative site model. Two labeled branches connect the annual fee to the addressable and serviceable markets. | One site per 50+ business implies €249.2m TAM. An assumed 10% fit among mid-sized businesses gives €19.4m SAM. |
| 282.55–289 | **282.55–288.70** Thirty plants would bring in three hundred and sixty thousand euros a year. | Resolve the animated marks into 30 small factories and light the third branch. Hold all three figures through the end of the phrase. | The year-three SOM target is €360,000 in annual recurring revenue. Price and adoption remain assumptions. |
| 289–295 | **289.10–294.70** Spot the risk early. Give the buyer time to do something about it. | Cut every 36 frames from a factory to grinding sparks, night traffic and the opening harbor. The score swells, then drops to silence before the mark. | Return to the work a buyer has time to protect. The closing montage makes no claim of realized savings. |
| 295–298 | **295.35–297.70** Walter. | Reveal the Walter wordmark against black. A final chord resolves the opening phrase and decays through 298.00 s. | End on the company that takes on the investigation. |

## What the jury can test

| Lio criterion | Where to look | What to ask |
|---|---|---|
| Real product | 00:35–00:48 and 03:14–03:42 | Can the presenter repeat the letter import and show which advice changes when the quote arrives? |
| Technical depth | 00:48–01:44 and 03:58–04:11 | Which signals affect the supplier score? What evidence would establish whether the delay model generalizes? |
| Taste | 00:04–00:25 and 03:22–03:31 | Can a first-time viewer follow the same part from a click through the network and back to the buyer? |
| Business case | 02:22–02:43 and 03:42–04:49 | Which unnecessary purchase might the buyer avoid? What can the supplier correct? Who pays for the service? |

For a live follow-up, open **Agent run → Run agents again** in the [private player](README.md). The local replay starts a fresh database and leaves the buyer’s workspace untouched. Without the later private quotation, the fresh run stops at the letter and labels that limit. The [coverage guide](COVERAGE.md) maps the recorded outputs to code and separates the functions that need additional evidence.
