# Walter | Should we switch suppliers?

**Launch film · 02:30 · 24 fps · 3,600 frames · 16:9 · English**

Walter investigates a price increase so a buyer can negotiate without jeopardizing production. A backup supplier looks faster. Its quotation covers an older drawing. The pivotal moment is when Walter withdraws its earlier advice.

The audience follows a single reinforced plastic impeller through three views. The **physical view** shows where it travels and which pumps need it. The **evidence view** connects orders, drawings and receipts. The **agent view** shows what changes when a file arrives and who must act next. The pump coming back together signifies a decision the buyer understands. Production has yet to confirm any change.

## Reading the cut

The first column gives picture boundaries. The time by each line is its scheduled narration start, in seconds from the first frame. The words follow [the recording script](lines.json). See [English captions](../frontend/public/launch/Walter.vtt) for phrase timing. The last column names the relevant Lio judging criterion and the point the audience should take away.

**Evidence key.** The product views come from [Walter](../frontend/src/launch/Launch.tsx). The floating files visualize [an offline execution](../frontend/src/launch/proof.json), which the presenter can [run again](EVIDENCE.md#reproduce-the-decision). Agent handoffs are condensed for legibility. The case uses sequential event handling and local checks with external calls disabled. The later quotation came from a separate portal snapshot. Industrial footage illustrates the setting. The people and locations in those shots do not identify Acme employees, facilities or live shipments.

### 00:00–00:30 · The buyer’s question

| Picture | Narration | Framing, movement and sound | Evidence and takeaway |
|---|---|---|---|
| 00:00–00:04 | **0.25** Walter is your AI procurement team. | Open on the actual Notice screen. Hold the purchasing question, the 6% and the action in one composition. Sparse felt piano leaves space for the first line. | **Real product.** The buyer sees the request beside the recorded price and can inspect the run. |
| 00:04–00:09 | **4.85** Your supplier wants six percent more. Would you switch? | Click at 4.00, release at 4.066, low impact at 4.30. Push into the button, then pull away as the captured interface separates into planes. Attach the labels to the moving layers. Four rising notes give depth to the reveal. | **Taste.** One click opens the story. The separate “Run agents again” control repeats the analysis. |
| 00:09–00:13 | **9.45** Follow one part through Acme’s supply chain. | Cut wide to the working harbor at sunset. Let the horizon settle after the pullback. Low engine sound, water and distant whistle introduce the first pulse. | **Taste.** The problem has a physical setting. The harbor is illustrative. |
| 00:13–00:18 | **13.80** Two suppliers. One way out through the port. | Dive from overhead to a low tracking angle on the moving container truck. Another truck passes in the opposite direction. Geometry resolves into a blueprint. Engine pitch rises through the move. | **Technical depth.** All seven observed impeller routes share Yantian. No claim is made about every possible route. |
| 00:18–00:25 | **18.30** Inside every one of these three pumps is the same reinforced plastic impeller. | Pull back from the housing. Separate the assembly along its shaft, rotate the wheel and move past the seal. Finish tight on the blueprint. Mechanical taps follow each separation. | **Technical depth.** The bill of materials links CMP-ECP-003 to ECP-12, ECP-48 and ECP-HV. One component can affect all three models. |
| 00:25–00:30 | **25.20** Order the wrong version, and production of all three models could stop. | Drop toward the conveyor. The stations change from green to amber to red in sequence as the pallets brake. Percussion drops out. A falling two-note warning repeats twice. | **Taste.** This is a conditional disruption. Three models depend on the part. The pilot has no observed shutdown or evidence of three separate physical production lines. |

### 00:30–01:05 · The investigation

| Picture | Narration | Framing, movement and sound | Evidence and takeaway |
|---|---|---|---|
| 00:30–00:35 | **30.10** One buyer told us he can spend a day just piecing the evidence together. | Still, table-height wide shot. A buyer reaches between papers and a laptop. Paper movement, keys and a much thinner piano arrangement replace the factory rhythm. | **Business case.** [Felix described the lost day](../.brain/ACME_INTERVIEWS.md#L170). It is one interview report, with no measured productivity claim. |
| 00:35–00:39 | **35.25** That’s a day he could spend negotiating. | Cut from the desk to the actual interface. Follow the local run through its processing state to the result. A file-drop accent gives way to a rising sweep. | **Real product.** The opportunity cost is buyer time. Processing is shortened for the edit. |
| 00:39–00:46 | **39.25** Here’s Walter running on Acme’s files. We held back one letter, then added it. | Bring the held-out PDF forward in depth. Move from the baseline to the newly linked record. A low accent and quick alternating ticks mark ingestion. | **Technical depth.** The baseline has 407 files and 913 order lines. Dongguan’s notice triggers 18 handler invocations. The draft now addresses the proposal. |
| 00:46–00:52 | **46.10** The contract agent flags the increase. Forty-four thousand parts stay at the original price. | Hold the order steady as the requested unit price appears beside it. A two-note handoff punctuates the comparison. | **Real product.** PO 4500319000, line 2, stays at CNY 6.46. Applying CNY 6.85 to all 44,000 units would mean CNY 17,160 in exposure. There is no booked saving. |
| 00:52–00:58 | **52.10** The letter blames aluminium. For a plastic part? Walter drafts a request for the breakdown. | Shift focus from the stated input costs to the impeller material, then the buyer’s question. Three brighter notes introduce Negotiation Prep. | **Technical depth.** The notice covers multiple parts and cites energy too. PPS GF40 makes the material charge worth questioning. The actual draft requests evidence. |
| 00:58–01:05 | **58.10** The other supplier looks faster. More deliveries on time, and two weeks less lead time on paper. | Hold the two supplier records at comparable scale. Reveal matched receipt counts and reference lead times in the same order. Keep the pulse steady under the reading time. | **Real product.** Dongguan has 19 of 28 matched lines on time and a 70-day reference. Guangzhou has 24 of 30 and 56 days. These are historical postings and reference terms. |

### 01:05–01:40 · The offer that changes the answer

| Picture | Narration | Framing, movement and sound | Evidence and takeaway |
|---|---|---|---|
| 01:05–01:09 | **65.15** But switching won’t protect you if that port closes. | Cut back to a high, head-on view of an approaching container vessel. The whistle and engine from the first harbor return over a darker chord. | **Business case.** Supplier diversity can leave a common logistics dependency. The closure is hypothetical. |
| 01:09–01:14 | **69.15** Acme’s quality team told us a supplier confirmation had slipped through before. | Move to a tight tablet-and-hands shot. A small touch sound makes the next question personal. | **Real product.** [Clara described the August confirmation gap](../.brain/ACME_INTERVIEWS.md#round-4--clara-weiss). That interview explains why the drawing matters. |
| 01:14–01:17.8 | **74.20** The new quote says revision B. | Reintroduce the impeller as a technical drawing and isolate the quote revision. Click and pitch B mark the first document. | **Technical depth.** A separate Guangzhou quotation names revision B. Its arrival triggers 17 handler invocations. |
| 01:17.8–01:22 | **77.80** Starting Monday, new orders require revision C. | Keep the same wheel in frame. Bring C and its effective date against B. A semitone rise to C, tightening ticks and a brief drop in level set up the correction. | **Technical depth.** ECN-2026-118 applies from 14 December 2026. Eligible earlier orders and stock have a use-up provision. |
| 01:22–01:27 | **82.40** Walter withdraws the comparison. The parts don’t match. | Reverse out of the blueprint. Pull away from the wheel as the housing and seal slide home. A low hit, reverse sweep and descending piano answer the opening. | **Real product.** Opportunity Monitor withdraws the cost and time suggestions. Walter needs comparable terms for the required drawing. |
| 01:27–01:31 | **87.25** Now the buyer knows exactly what to ask. | Reverse the exploded screen move. The four notes return in descending order as the planes settle into a single readable surface. | **Taste.** The buyer returns to the same decision with a reason to pause. |
| 01:31–01:36.75 | **91.30** Get both suppliers to confirm the right drawing, delivered cost and capacity. | Land on Walter’s Decision view with a short latch sound. Hold the mismatch and the unchanged order together. The harmony resolves to D. | **Real product.** Request comparable C terms, capacity and delivered costs. Engineering and Quality still own release. |
| 01:36.75–01:40 | **96.75** The buyer decides what gets sent. | Open the draft and linger over the unsent status. A single high confirmation tone leaves space for the wording. | **Real product.** The displayed Dongguan excerpt asks for a cost breakdown and existing terms. It differs from the wider sourcing checklist. Nothing leaves the buyer workspace. |

### 01:40–02:10 · Why suppliers would come back

| Picture | Narration | Framing, movement and sound | Evidence and takeaway |
|---|---|---|---|
| 01:40–01:45 | **100.30** And the supplier? They get a specific problem they can fix. | Hard cut to a yellow factory robot working in a bright cell. Follow its motion across the frame. The rhythm returns under a lighter chord. | **Business case.** The supplier can resolve a concrete qualification gap. The footage illustrates possible work. |
| 01:45–01:52 | **105.15** Submit a revised quote. With only two sources, Walter keeps the competitor’s numbers private. | Move to a supplier-facing explanation of the missing terms. Reveal the request in steps with three quiet, spaced taps. Leave the buyer comparison behind. | **Technical depth.** This visual illustrates the next request. The [benchmark rule](../backend/core/benchmarks.py) needs two other qualifying peers. The impeller has only one other source. |
| 01:52–01:58 | **112.20** Each confirmed delivery adds evidence for the next decision at that plant. | Pull back to a globe. Trace arcs from individual records into the next evaluation. A second string line widens the sound field. | **Technical depth.** Within the buyer workspace, matched receipts and reviewed outcomes inform [supplier history](../backend/agents/learning.py). A receipt alone cannot establish release or fault. |
| 01:58–02:05 | **118.15** Our bet is that better feedback brings more suppliers back with offers buyers can actually use. | Expand the connections around the globe. Close the loop from useful responses to richer profiles and clearer requests. Alternating sweeps accompany the expanding arcs. | **Business case.** Repeat participation and consented reuse across customers are hypotheses. The network is an illustration of that ambition. |
| 02:05–02:10 | **125.20** We’d charge manufacturers a subscription for each plant. | Cut to an aerial tracking shot of a truck on an open road. Pass the engine across the stereo field before the market figures. | **Business case.** The manufacturer pays for recurring work across a plant. Suppliers could answer for free. |

### 02:10–02:30 · The commercial test

| Picture | Narration | Framing, movement and sound | Evidence and takeaway |
|---|---|---|---|
| 02:10–02:16 | **130.20** Germany alone has over twenty thousand manufacturing businesses with fifty or more employees. | Keep the globe at frame right while the first two figures appear at left. Mark their entries at 130 and 133.5 seconds. | **Business case.** [Destatis 2025 and model assumptions](STRATEGY.md#german-annual-subscription-opportunity) give 20,766 legal units. One €12,000 plant subscription each implies €249.2m TAM. A 10% fit assumption on 16,175 mid-sized units gives €19.4m SAM. |
| 02:16–02:21 | **136.00** Our target is thirty plants, starting with one category each. | Bring in the third number on the high piano accent. Hold all three long enough to compare before the final rush of cuts. | **Business case.** Thirty active sites imply €360,000 annual recurring revenue at the assumed price. This is a year-three target. |
| 02:21–02:27 | **141.20** Let Walter chase the details. Give buyers time to make the deal. | Four 36-frame shots. Wide factory at 141, sparks in close-up at 142.5, night roads at 144, harbor at 145.5. The opening theme reaches its fullest arrangement. Pull the sound away just before the logo. | **Taste.** The viewer returns to the real work behind the original question. No later shipment or factory restart is asserted. |
| 02:27–02:30 | **147.30** Walter. | Cut to the wordmark against black. A final chord and a single centered voice leave nearly two seconds for the music to decay. | **Taste.** End on the company that takes on the investigation. |

## Direction and verification

The [reference film](https://www.youtube.com/watch?v=DqJv5m-Tr6s) moves from a physical harbor into a digital representation around 00:25–00:31 and returns from technical imagery to physical motion around 01:38–01:43. Walter uses those changes of perspective to explain a single purchase. The launch opens in the product so the judge knows whose decision matters before seeing the network. The large globe comes later, when the story has earned a claim about scale.

An alternate opening would start with the entire supply chain and zoom down to the buyer. That delays the commercial question. A second approach would visualize every agent as a separate node. The selected cut follows the documents through a few consequential actions, with [the full agent map](EVIDENCE.md#which-agents-do-the-work) available for technical questions. An alternate closing, “Get the right drawing before you change the deal,” is accurate but too specific to this one case. The recorded ending returns to the buyer’s lost time.

**Sound and access.** [Voice generation](voice.py) uses a local preset narrator. [The original score](score.py) synthesizes the instruments, machines, paper, interface clicks and transitions. [The mix](mix.py) fits six longer recordings without cutting off speech. The stereo master runs 150 seconds at 48 kHz and measured −16 LUFS integrated with −1.8 dB true peak. The 53 WebVTT cues preserve the script. Cue changes follow phrase boundaries, with a timed sound cue at the opening. For a silent review, enable English captions.

### Critical viewing questions

| Viewer | Ask after watching | Evidence of a clear cut |
|---|---|---|
| Procurement executive | Why would you pause the switch, and what would you ask for first? | They identify the drawing mismatch and request comparable written terms while protecting the existing order. |
| Technical researcher | Which input changes the answer? Can you reproduce the change? | They can distinguish the withheld notice from the later quote and rerun the checks. |
| First-time viewer | What does the little wheel have to do with the factory? | They identify a common component and understand that the stoppage was a possibility. |
| Investor | Which number comes from a register, and which numbers depend on the plan? | They distinguish 20,766 legal units from the assumed fee, fit rate and target of 30 sites. |
| Lio judge | Where did an interview change the product? Where did an agent act? | They connect the lost day or missing confirmation to the evidence review and point to the changed draft or withdrawn advice. |
| Supplier | What can I correct? What can my competitor learn about me? | They can name the revision, capacity or cost evidence to provide and understand why rival figures remain private. |
