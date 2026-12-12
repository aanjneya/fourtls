# Acme stakeholder interviews

11 December 2026 · CSEE × OpenAI Hackathon · Lio challenge

These are in-character interviews from the challenge sandbox. They are evidence about the simulated customer, not commercial customer validation.

## First-round questions and replies

### Dr. Maren Vogt · Head of Procurement

**Email sent**

> Hi Dr. Vogt,
> I’m on a team in Lio’s CSEE hackathon track. If we could fix one recurring procurement problem at Acme, which would you pick? Could you share a recent example, what it cost in time or money, and what outcome would make a pilot worth keeping?
> Thanks,
> Shaurya

**Reply, verbatim**

> hi shaurya. i hear about shortages when theyre already a fire, via a 14-reply mail chain w/ no agreed number. then buyers chase suppliers and i can only buy speed.
> 
> a pilot earns its keep if one buyer sees teh risk early and gets a clear recommended action. four weeks, one category. running into cfo jour fixe
> m.
> Sent from my iPhone


### Felix Brunner · Senior Buyer, Electronics

**Email sent**

> Hi Felix,
> I’m on a team in Lio’s CSEE hackathon track. Could you walk me through one recent electronics order or supplier issue that took too much manual work? What first tipped you off, where did you have to look for answers, and what could a tool have prepared before you made the decision?
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> A late board confirmation is the usual time sink. I open SAP in the morning, see an order with no confirmation or a date that looks optimistic, then hunt through Outlook, the Hwaseong folder and my own chase-list Excel to work out whether Seo-yeon has actually said anything. On paper, yes. In real life, the PDF was often sitting in an inbox since yesterday and the date in it differs from the PO.
> 
> Then I compare the PDF line by line with the order, check stock and open demand, and ring or mail the supplier. A tool could have read the confirmation, matched it to the PO, highlighted the changed date or quantity, and put the affected production exposure in front of me. I still want to decide what we say to Seo-yeon. She'd call me within a minute if a machine sent some stiff escalation in my name.
> 
> In 2021 I asked IT for a “confirmed by supplier” field in SAP. Ticket is still open, so there is Excel, because otherwise you wait for IT. Anyway, that is where I would start.
> 
> Felix


### Raj Patel · Logistics Planner

**Email sent**

> Hi Raj,
> I’m on a team in Lio’s CSEE hackathon track. Could you walk me through a recent late shipment, from the first warning to the action you took? Which signal could have helped you act earlier, and when is a delay serious enough to escalate?
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> The rotor container was the usual flavour of fun. It discharged at Hamburg on Thursday, while my tracker still said in transit because v38 is apparently a living organism. I saw it in the carrier portal, then arranged the Saturday 07:30 truck slot because free days and demurrage start making decisions for you.
> 
> The earlier useful signal would be a carrier ETA change tied to the actual rotor part and the line demand. At the moment I see a container, while the plant sees parts, so someone has to connect those dots, usually when Katrin calls at 05:45. I escalate when a changed ETA threatens production, misses a receiving slot, or starts burning free days. One phone ping for that would beat forty status mails.
> 
> Could this not be on WhatsApp? Nils says no, of course.
> 
> Raj
> (yard, gate 3)


### Nils Berger · IT & Systems Lead, Procurement

**Email sent**

> Hi Nils,
> I’m on a team in Lio’s CSEE hackathon track. In the challenge data, which sources should we trust for order status, supplier IDs and contract terms when records disagree? Is there a join key or data pitfall we should know about, and which actions should stay read-only or require human approval?
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> For order status, SAP is the source, specifically the PO and GR extracts. Do not call an ME2N-style list a database, though. Supplier IDs should join on the SAP vendor number, where it is present, and purchase-order item is EBELN plus EBELP.
> 
> Contract terms are commercial territory and Felix or Maren can tell you how they use them. The delivery term on an order is often inherited from LFM1, so treat it as copied master data, not proof that someone negotiated it for that PO.
> 
> Keep everything read-only for a pilot. Anything that proposes a master-data correction or changes a PO needs a person to approve it, with an audit log of the evidence and approver. SAP holds what was posted, and my cat Sudo has better change control than most spreadsheet workflows.
> 
> Nils


### Clara Weiss · Quality & Compliance Manager

**Email sent**

> Hi Clara,
> I’m on a team in Lio’s CSEE hackathon track. Could you share a recent quality issue or supplier claim that stalled? What evidence was missing or hard to find, and what would you need to see before approving the next step?
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> For the record, a claim stalls when we cannot connect the failed part to a specific lot, drawing revision and inspection result. I then spend time looking through receiving emails, inspection records and supplier confirmations, which is item 48 on my list of things that went wrong because nobody asked quality.
> 
> Before I approve the next step, I need the nonconformance evidence attached to the claim, clear lot traceability, the applicable released revision, containment action and someone accountable at the supplier. A supplier saying “we will investigate” is not containment. 95 days until the audit. Not that I’m counting.
> 
> Kind regards,
> Clara

## Second-round follow-up questions (sent)

**Ask for one real example per problem, with the IDs and files needed to replay it.** “What’s messy?” will get you opinions. “Show us a PO where the wrong number changed a decision” gets you something you can build and demo.

The brief already lists two years of POs, goods receipts, stock and shipments, plus contracts, confirmations and delivery-note scans. It also spells out **unchecked contracts**: what Acme orders or receives drifts from the agreed price or terms. That’s separate from Clara’s stalled quality claims. What we don’t know yet is which exports are reliable, where the drift starts, and which case matters most.

**Follow-ups I’d ask, in order:**

1. **Nils · Data map and Acme-side errors:** “Can you point us to the exact files and columns that link PO line → supplier confirmation → goods receipt → stock → part/BOM → production demand? Are BOM and open demand actually available, or should we label them as scenario inputs? How do we tell an old export from a correction? Give us one PO or part ID where Acme’s own records disagree, and tell us what you’d trust for that specific field.”
2. **Felix · Supplier-side errors and price hikes:** “Can you give us the PO and line for the Hwaseong board case, the confirmation filename, and the date and quantity each source showed? Was the supplier late or wrong, was Acme’s PO stale, or did the right PDF simply never make it into SAP? Separately, can you point to one price increase: was it an announced hike, an expired price, or an order that didn’t honor an active contract?”
3. **Raj · Shipment delays that actually matter:** “Can you give us the rotor part ID, shipment or container ID, and the original vs. revised ETA? Did this one threaten production, miss a receiving slot, or incur demurrage? What was the latest time you could still do something useful?”
4. **Maren · What goes unchecked and what’s worth fixing:** “When you say terms go unchecked, which failures actually recur: price, quantity tiers, freight terms, delivery commitments, or claims nobody follows up on? Can you point to one contract clause and the PO or delivery that drifted from it? If the pilot could fix only one thing, would you choose earlier shortage warnings, catching overcharges, or closing claims? What would you measure after four weeks?”
5. **Clara · Unchecked quality issues:** “Can you point us to one claim, lot, drawing revision and inspection record from a case that stalled? Which evidence was missing versus just hard to find? Who owns the next step, and what would count as real containment?”

**What I’d build now:** A **“Can we build the planned pumps by Friday?”** view. Under that, show the limiting part, the conflicting records side by side, and the action that would actually improve coverage. Label the source of the mismatch as **supplier, Acme, handoff, or unknown** only when the evidence supports it. Keep supplier messages buyer-approved and SAP read-only. Add a contract-price check only if Maren or Felix gives you a concrete case worth showing; don’t build a separate module for every issue.

If you only ask two people tonight, start with **Nils and Felix**. Together they can give you the file map and one case to trace end to end. Nothing new has been emailed.

## Second-round questions and replies · 11 December 2026

### Dr. Maren Vogt

**Follow-up sent**

> Hi Dr. Vogt,
> 
> Thanks for your reply. When you say terms go unchecked, which failures actually recur: price, quantity tiers, freight terms, delivery commitments, or claims nobody follows up on? Can you point to one contract clause and the PO or delivery that drifted from it? If the pilot could fix only one thing, would you choose earlier shortage warnings, catching overcharges, or closing claims? What would you measure after four weeks?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> hi shaurya. earlier shortage warnings, every time. an overcharge is annoying, a stopped line is a board-room problem.
> 
> the clause and po detail are in teh data or ask felix. measure risks found early enough to act, and expedites avoided. another vendor pitch, naturally
> m.
> Sent from my iPhone

### Felix Brunner

**Follow-up sent**

> Hi Felix,
> 
> Thanks for your reply. Can you give us the PO and line for the Hwaseong board case, the confirmation filename, and the date and quantity each source showed? Was the supplier late or wrong, was Acme’s PO stale, or did the right PDF simply never make it into SAP? Separately, can you point to one price increase: was it an announced hike, an expired price, or an order that didn’t honor an active contract?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> The PO lines, confirmation filenames, dates and quantities are in SAP and the Hwaseong supplier folder. I do not know them from memory, and that is exactly the irritation, I have to reconstruct the story from three places before I can even decide whether it is a supplier delay, an old PO, or somebody who never typed the confirmation into SAP. On paper, yes. In real life, it is usually a bit of each.
> 
> For price increases, I would pull the PO history from SAP, the current agreement from the contract location, and any announcement from the supplier emails. I cannot point you to a specific case without looking it up. Before a negotiation, that hunt eats a day I never have, while Nils will tell you it is all on the S/4 roadmap. Nice guy, though.
> 
> A useful screen would show the order price, agreed price period, supplier notice and the buyer’s next action together, with links back to the originals. No typing it twice.
> 
> Felix

### Raj Patel

**Follow-up sent**

> Hi Raj,
> 
> Thanks for your reply. Can you give us the rotor part ID, shipment or container ID, and the original vs. revised ETA? Did this one threaten production, miss a receiving slot, or incur demurrage? What was the latest time you could still do something useful?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> The container is NHSU4471921. Part IDs, shipment references and the planned versus revised ETAs are in SAP and my tracker, though I do not carry those numbers in my head between trucks.
> 
> It did not become a production emergency as far as I knew when I booked the Saturday slot. The useful action point was before the free days ran out, while there was still a Saturday slot and a carrier willing to answer the phone. Once the terminal charges start, everyone suddenly discovers urgency. Rain has started again, naturally.
> 
> Raj
> (yard, gate 3)

### Nils Berger

**Follow-up sent**

> Hi Nils,
> 
> Thanks for your reply. Can you point us to the exact files and columns that link PO line → supplier confirmation → goods receipt → stock → part/BOM → production demand? Are BOM and open demand actually available, or should we label them as scenario inputs? How do we tell an old export from a correction? Give us one PO or part ID where Acme’s own records disagree, and tell us what you’d trust for that specific field.
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> PO line is EBELN plus EBELP. Goods receipts link back through the PO reference on the material document, and stock is material, plant and where relevant batch. In SAP terms that is MSEG against EKPO, then MCHB or MB52-level stock.
> 
> Supplier confirmations are the awkward bit. EKES would be the proper place, yet confirmation control was never switched on, so buyers type dates into EKET-EINDT in ME22N. You have a planned or manually maintained schedule-line date, not a reliable structured supplier-confirmation chain.
> 
> I cannot tell you exact export column names without opening the extract definition, and I do not have that in my head at 21:48. BOM and open production demand are not procurement facts I would assume are available. Label them scenario inputs unless you can point to explicit files for them.
> 
> The old PO export ran until June 2025 and the newer interface took over after that. Current exports are full nightly files, replacing the file at the same path when content changes. A replacement is not necessarily a correction, which is why I would keep an ingestion timestamp and version every file yourselves. Sudo, my cat, also distrusts files called “final_v2”.
> 
> I will not invent a PO or material number where records disagree. If you show me one from your files, I can explain the likely SAP path and what field I would treat as authoritative.
> 
> Nils

### Clara Weiss

**Follow-up sent**

> Hi Clara,
> 
> Thanks for your reply. Can you point us to one claim, lot, drawing revision and inspection record from a case that stalled? Which evidence was missing versus just hard to find? Who owns the next step, and what would count as real containment?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> I cannot point you to a particular claim from memory, and the claim file itself is with Daniel in Supplier Quality. Inspection records sit with the plant receiving and quality records, while the supplier’s confirmations are in its folder. That separation is precisely the irritation.
> 
> Missing means there is no lot reference, no revision stated, or no inspection evidence at all. Hard to find means it exists somewhere in email or a scanned attachment and nobody linked it to the claim. Daniel owns the supplier-quality next step, with receiving responsible for immediate physical segregation.
> 
> Real containment identifies every affected lot, blocks it from use, checks stock and goods in transit, and gives a defined inspection or sorting instruction. For a leaking casting, that means a 100 % pressure test. 95 days until the audit. Not that I’m counting.
> 
> Kind regards,
> Clara

**Build note:** Nils says the SAP schedule date may be maintained manually and is not reliable as a structured supplier confirmation. Treat BOM and demand as scenario inputs unless the files prove otherwise. Version snapshot files: replacement at the same path does not necessarily mean a correction.

## Third-round questions and replies · 11 December 2026

### Dr. Maren Vogt

**Follow-up sent**

> Hi Dr. Vogt,
> 
> Think of the last risk your team spotted early but still handled too late. What held up the decision, and what would have let you act sooner? If that rarely happens, what recurring problem would you fix even if every shortage were flagged early?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> hi shaurya. we lose time working out which number is real, then waiting for someone to turn it into options. a warning w/o a recommendation just creates another meeting.
> 
> if shortages vanished, i'd fix negotiation prep. buyers walk in from memory far too often. i pay negotiators to be secretaries, apparently. heading to steerco
> m.
> Sent from my iPhone

### Felix Brunner

**Follow-up sent**

> Hi Felix,
> 
> Once you’ve found a mismatch and heard back from the supplier, what still eats up your time before you can close the case? Can you recall one fix that looked possible but fell through? What was missing: a firm commitment, approval, or something else?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> After the supplier answers, I still have to decide whether the new date is credible, update SAP, tell planning what changed, and keep chasing until there is a real commitment. The phone call is the awkward bit, because useful promises made on a call usually end up in nobody’s notes, including mine.
> 
> A common “fix” is Hwaseong saying they will try to pull boards forward. That sounds fine in the moment, then there is no firm revised confirmation, no allocation detail, and a week later we learn their assembly bottleneck has won again. On paper, yes. In real life, “we will try” is not a date.
> 
> I would want a case view that records the original confirmation, the promised recovery action, who said it, and whether a revised document arrived. Then it should keep the case open until that happens, without turning my supplier relationship into a scorecard. My relationships are my capital.
> 
> Felix

### Raj Patel

**Follow-up sent**

> Hi Raj,
> 
> For NHSU4471921, what made the Saturday slot actually bookable, and what closing time mattered first? After the truck was booked, what did you still need to verify before handing it off to receiving? If another case better shows where that handoff breaks, I’d love that example.
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> The container had discharged, customs and terminal release had to be clear, and I needed a haulier with a truck plus an open plant slot. The terminal cut-off and the carrier's booking window matter first, then our receiving capacity. Those details sit in the carrier portal and terminal messages, which is exactly why I spend so much time hopping between screens.
> 
> After booking I check the collection reference, truck ETA, plant slot and that receiving knows what is arriving. They still need the paperwork and the physical count when it reaches the dock. Receiving books the paper. If the paper is wrong, the stock is wrong until the next count.
> 
> The handoff breaks when my container reference never becomes a part and order reference for receiving. They get a truck at the gate and I get asked afterwards whether it was urgent. Coffee machine at gate 3 is broken again, which is less critical but feels comparable.
> 
> Raj
> (yard, gate 3)

### Nils Berger

**Follow-up sent**

> Hi Nils,
> 
> Separate from the file-mapping question: when a buyer and planner agree on a fix, where is the decision recorded today? Is there any record of who owns it, when it expires, and whether it actually happened? One example that fell between systems would help.
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> There is no single decision record. A buyer may amend EKET-EINDT in ME22N, a planner may update their plan, and the reason is usually in email, a Teams message, or one of Felix’s macros. SAP change documents in CDHDR and CDPOS show who changed a field and when, though they do not capture why or who agreed the action.
> 
> Ownership and expiry are generally whatever the people involved remember, which is an excellent system until someone is on holiday. A useful product would create an action with an owner, due date, evidence, approval and a later check that the PO date, GR, or other expected event actually moved.
> 
> A common gap is a buyer changing a schedule-line date after speaking to a supplier while planning still works from an earlier local list. I cannot give you a specific live example from memory, and it would need checking in SAP anyway. My cat Sudo closes the loop by sitting on the keyboard. We have not automated that part.
> 
> Nils

### Clara Weiss

**Follow-up sent**

> Hi Clara,
> 
> If a team rushes a replacement lot to avoid a stoppage, what can still prevent receiving from releasing it for use? Can you recall a case where purchasing thought a fix was settled but quality couldn’t clear it, and what evidence or approval would have prevented the surprise?
> 
> Thanks,
> Shaurya

**Reply, verbatim**

> Hi Shaurya,
> 
> A rushed replacement lot can still be held if its supplier release or PPAP status is unclear, the lot does not match the released drawing revision, required compliance evidence is missing, or a previous failure requires an agreed inspection condition. Receiving urgency does not create approval. That would be item 49.
> 
> I cannot recall a specific purchasing case closely enough to name it responsibly. The usual surprise is that Purchasing has a supplier email promising a corrected lot, while Quality has no traceable link to the failed lot, no evidence of the correction, and no signed concession where one is needed.
> 
> A replacement for a deviating lot needs documented containment and, before use, the relevant release or a concession signed by Supplier Quality and the responsible Category Lead. For a leaking casting, the concession conditions would include a 100 % pressure test. 95 days until the audit. Not that I’m counting.
> 
> Kind regards,
> Clara

**Product synthesis:** Act by is one field, not the entire feature. Make recovery cases stay open from tentative promise through owned, approved action and verification of the expected event. Example: Hwaseong says it will try to pull boards forward; keep the case tentative until a revised confirmation substantiates date and quantity, then track the expected receipt separately. Capture owner, deadline, source, approval and verification criteria. Expose unresolved truck-to-PO handoffs or quality-release gates rather than counting a promised lot as usable stock. Keep SAP read-only. Negotiation prep is a separate opportunity, not the first demo.


## Fourth-round questions and replies · 12 December 2026

Scope: comprehensive pain-point mapping across procurement. All five contacts replied; each describes their own remit rather than certifying complete coverage.

### Round 4 · Dr. Maren Vogt

**Question**

> Hi Dr. Vogt,
>
> Thanks again for your help. We’re putting together a complete inventory of pain points across Acme’s procurement process. Could you go step by step through the parts you own or see, from initial planning and buying through delivery, receiving, and closure, and list every issue you know of? Please don’t limit it to one case, the biggest problems, or things we’ve already discussed.
>
> We especially want what’s easy to miss: workarounds people take for granted, decisions only one person knows how to make, missing or conflicting records, spreadsheet or inbox work the system never sees, stalled approvals, handoffs nobody owns, and failures discovered only much later. Include small daily frustrations and rare but costly exceptions. If a problem starts in another team or with a supplier, note where it starts and where it shows up. Please also flag any stage or team we haven’t asked about.
>
> One bullet per issue is perfect. If you know it, include the step, what goes wrong, who is affected, how often or how badly, the workaround, and where we could verify it. Examples are optional. If you suspect something but haven’t verified it, please label it as such. Start with the issue list even if you don’t have all the details. No sensitive documents needed.
>
> From your perspective, include sourcing, supplier selection, contract and price changes, negotiations, escalation, approvals, and anything that quietly gets deferred or never reaches leadership.
>
> Thanks,
> Shaurya

**Answer**

> hi shaurya. i own supply, not an audit of every handoff. my big one is still late risk visibility and no clear decision w/ options, then everyone rebuilds the truth in excel.

> for shipments ask raj, systems nils, releases and drawings clara, daily supplier work felix. procurement has enough inventories already. heading into supplier day
> m.
> Sent from my iPhone

### Round 4 · Felix Brunner

**Question**

> Hi Felix,
>
> Thanks again for your help. We’re putting together a complete inventory of pain points across Acme’s procurement process. Could you go step by step through the parts you own or see, from initial planning and buying through delivery, receiving, and closure, and list every issue you know of? Please don’t limit it to one case, the biggest problems, or things we’ve already discussed.
>
> We especially want what’s easy to miss: workarounds people take for granted, decisions only one person knows how to make, missing or conflicting records, spreadsheet or inbox work the system never sees, stalled approvals, handoffs nobody owns, and failures discovered only much later. Include small daily frustrations and rare but costly exceptions. If a problem starts in another team or with a supplier, note where it starts and where it shows up. Please also flag any stage or team we haven’t asked about.
>
> One bullet per issue is perfect. If you know it, include the step, what goes wrong, who is affected, how often or how badly, the workaround, and where we could verify it. Examples are optional. If you suspect something but haven’t verified it, please label it as such. Start with the issue list even if you don’t have all the details. No sensitive documents needed.
>
> Please cover the full buyer workflow: requisitions, quotes, order creation and changes, confirmations, allocations, price or quantity mismatches, supplier follow-ups, and what gets missed when someone else takes over.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,

> That is a much bigger process map than I can responsibly dump into an email, and I only own the electronics buying part. My daily pain starts after planning creates demand, when I turn that into orders and then spend the first two hours playing detective across SAP, Outlook and Excel for missing confirmations, changed dates and suppliers gone quiet.

> The main invisible workaround is my Excel chase list and macros. They compare exports, flag things for follow-up and break whenever IT changes an export. Nils does not know about half of them, which is how we got here. The PO and goods-receipt history is in the ERP files, confirmations are under each supplier’s order_confirmations folder, and current planning is in weekly_plan_2026-W51.xlsx.

> For delivery and receiving, Raj owns the shipment and carrier side, and the receiving evidence is with the Hamburg receiving files. Clara owns release and quality issues. Mei covers Dongguan and Pune, Paul covers ProRotor and Karton Nowak, and the casting Category Lead seat is currently empty, so there is a handoff worth understanding there.

> What gets missed when a buyer is away is usually the context in inbox threads and phone calls. A proper tool should make the open case, supplier commitment, order mismatch and next owner visible without asking buyers to type the same story into another system. On paper, yes. In real life, the system sees the PO and maybe a goods receipt, while the actual problem is sitting in a PDF or in somebody’s head.

> Felix

> P.S. The canteen has attempted currywurst again. A bold choice.

### Round 4 · Raj Patel

**Question**

> Hi Raj,
>
> Thanks again for your help. We’re putting together a complete inventory of pain points across Acme’s procurement process. Could you go step by step through the parts you own or see, from initial planning and buying through delivery, receiving, and closure, and list every issue you know of? Please don’t limit it to one case, the biggest problems, or things we’ve already discussed.
>
> We especially want what’s easy to miss: workarounds people take for granted, decisions only one person knows how to make, missing or conflicting records, spreadsheet or inbox work the system never sees, stalled approvals, handoffs nobody owns, and failures discovered only much later. Include small daily frustrations and rare but costly exceptions. If a problem starts in another team or with a supplier, note where it starts and where it shows up. Please also flag any stage or team we haven’t asked about.
>
> One bullet per issue is perfect. If you know it, include the step, what goes wrong, who is affected, how often or how badly, the workaround, and where we could verify it. Examples are optional. If you suspect something but haven’t verified it, please label it as such. Start with the issue list even if you don’t have all the details. No sensitive documents needed.
>
> Please include booking, transit, customs and release, cutoffs, carrier and plant handoffs, dock and stock updates, and exceptions such as partial shipments, missing paperwork, or unexpected charges.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,

> I can give you the logistics view, though I cannot map every team’s process from the yard. The central break is transit planning. I update roughly 25 open shipments by hand from three carrier portals, usually Tuesday and Thursday, and SAP gets a revised ETA only when a buyer enters it. Carrier data is the place to verify the live movement, my tracker is where the workaround lives, and v38 is in progress.

> What matters operationally is that a container, its PO and the parts needed on a line do not join up in one place. I spend about an hour and a half copying ETAs and chasing carriers, then decide on truck slots, terminal cut-offs and free days with incomplete production context. Air freight and express trucks happen when someone shouts. There is no agreed trigger for when the cost is worth it.

> At delivery, I pass the truck ETA, plant slot and collection reference to receiving. They handle the paperwork, physical count and goods receipt. A wrong delivery paper can leave stock wrong until the next count, and any partials or missing paperwork are really for Receiving to explain.

> For buying, order confirmation, supplier contact and SAP updates, Felix is closer. Customs, releases and quality paperwork go to Clara. Nils owns the systems and exports. I’d build one mobile view that reads carrier updates and pings me once when a delay affects a part that matters. Please do not make it another portal or a daily email report. The rain is already doing enough reporting.

> Raj
> (yard, gate 3)

### Round 4 · Nils Berger

**Question**

> Hi Nils,
>
> Thanks again for your help. We’re putting together a complete inventory of pain points across Acme’s procurement process. Could you go step by step through the parts you own or see, from initial planning and buying through delivery, receiving, and closure, and list every issue you know of? Please don’t limit it to one case, the biggest problems, or things we’ve already discussed.
>
> We especially want what’s easy to miss: workarounds people take for granted, decisions only one person knows how to make, missing or conflicting records, spreadsheet or inbox work the system never sees, stalled approvals, handoffs nobody owns, and failures discovered only much later. Include small daily frustrations and rare but costly exceptions. If a problem starts in another team or with a supplier, note where it starts and where it shows up. Please also flag any stage or team we haven’t asked about.
>
> One bullet per issue is perfect. If you know it, include the step, what goes wrong, who is affected, how often or how badly, the workaround, and where we could verify it. Examples are optional. If you suspect something but haven’t verified it, please label it as such. Start with the issue list even if you don’t have all the details. No sensitive documents needed.
>
> Please include master data, IDs and mappings, exports and refreshes, corrections and overrides, records that can’t be joined, and any offline step or discrepancy the systems can’t reliably detect.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,

> No, I cannot give you a complete process inventory from IT, and I would not pretend to know where every buyer, planner or supplier workaround lives. Felix owns day-to-day buying, Raj owns shipments and receiving flow, Clara owns releases, and Maren decides priorities. Ask them directly.

> What I see starts with master data and ends with exports. Nobody owns master-data quality across the process, yet every bad vendor, material or purchasing record appears in my extracts. A correction needs the responsible procurement owner to request it in writing. Ticket, please. SAP change documents in CDHDR and CDPOS can show the field change and user, though they do not explain the decision.

> The recurring IT issues are five to ten “quick” export requests each week, a changed export taking roughly six weeks through test and the monthly STMS transport, and laptop macros or add-ins that become my problem after their author leaves. Felix has fourteen macros, I know of seven. The supplied extracts are nightly full-file outputs, not an API, so consumers must retain versions and detect changes themselves.

> For POs, buyers manually maintain confirmed delivery dates in EKET-EINDT because confirmation control and EKES were never adopted. That creates a date without structured confirmation evidence or workflow approval. Goods receipt is a 101 posting in MIGO and the extracts reflect what was posted. If stock looks implausible, SAP has recorded the posting and Raj’s plant team must establish what is physically on the shelf.

> Supplier documents are network-drive files by supplier, outside SAP. A PO change, a confirmation PDF, a shipment tracker update and a receiving image therefore do not form one reliable workflow or audit trail. Packaging has unlimited over-delivery tolerance through EKPO-UEBTK, so a receiving warning is easily clicked through. A material without a master record can also be received to a cost centre.

> The old PO export ran through June 2025, then the replacement interface began. Prices in the old file are vendor currency. Everybody knows that, apparently. Current files keep the same layout and path and are replaced when changed, which means an external tool needs its own ingestion timestamp, hash and history.

> The stages you have not yet covered properly are commercial terms with Felix and Maren, physical shipment and receiving exceptions with Raj, and engineering releases and supplier quality with Clara. My cat Sudo has a clearer owner model. He owns every chair in the flat.

> Nils

### Round 4 · Clara Weiss

**Question**

> Hi Clara,
>
> Thanks again for your help. We’re putting together a complete inventory of pain points across Acme’s procurement process. Could you go step by step through the parts you own or see, from initial planning and buying through delivery, receiving, and closure, and list every issue you know of? Please don’t limit it to one case, the biggest problems, or things we’ve already discussed.
>
> We especially want what’s easy to miss: workarounds people take for granted, decisions only one person knows how to make, missing or conflicting records, spreadsheet or inbox work the system never sees, stalled approvals, handoffs nobody owns, and failures discovered only much later. Include small daily frustrations and rare but costly exceptions. If a problem starts in another team or with a supplier, note where it starts and where it shows up. Please also flag any stage or team we haven’t asked about.
>
> One bullet per issue is perfect. If you know it, include the step, what goes wrong, who is affected, how often or how badly, the workaround, and where we could verify it. Examples are optional. If you suspect something but haven’t verified it, please label it as such. Start with the issue list even if you don’t have all the details. No sensitive documents needed.
>
> Please include onboarding and supplier qualification, inspection, traceability, revisions and compliance evidence, quality holds, claims, corrective actions, and issues that recur after closure.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,

> For the record, I cannot give you an inventory of every procurement problem. I own releases, concessions, quality aspects of engineering changes and compliance evidence. Ask Maren about qualification and commercial decisions, Felix about buying, Raj about delivery and receiving operations, and Nils about system records.

> The problem keeping me awake is that releases, PPAP status, concessions and certificates sit between my spreadsheet and folders, with no owner-driven expiry reminders. An auditor asks who approved use, under which evidence and when, and I reconstruct it from emails. Daniel is also one person handling six suppliers, so PPAP review can wait far too long.

> The handoff most worth mapping is engineering change to supplier confirmation to receiving. Changes are emailed by whoever happens to handle them, and there is no reliable check that every affected supplier received and confirmed the released revision. ECN-2026-118 and ECN-2026-119 are in the context documents. Purchasing must obtain written confirmations, which was lost once already in August. For the record.

> For receiving, a failed lot may already be in free stock before Quality asks by email for a block. The plant records and goods receipts can help you trace that sequence, while Daniel holds the supplier-quality evidence. Your product should make the hold, the evidence and the eventual signed decision visible together. 94 days until the audit. Not that I’m counting.

> Kind regards,
> Clara

## Fifth-round questions and replies · Walter prototype feedback · 12 December 2026

All five contacts responded to a written description of the prototype. Their replies establish conditional interest and requirements, not hands-on testing or approval for production.

- [Dr. Maren Vogt](#round-5--dr-maren-vogt): One recommendation with cost, line impact, visible assumptions and evidence would help Maren approve an expedite faster. She would revert to Excel if quality holds are ignored. Start with one buyer; Clara owns release decisions.
- [Felix Brunner](#round-5--felix-brunner): PO line, confirmation delta and editable follow-up could replace much of Felix’s chase list. Handoffs need who spoke, when, the exact firm or tentative commitment, next evidence, next chase date and the revised confirmation. Test against his macros and keep SAP and Outlook authoritative for their respective records.
- [Raj Patel](#round-5--raj-patel): Raj values container-to-PO-to-part linkage. A dock view needs current carrier and release status, collection reference, truck ETA and plant slot. Alert once only when production or an imminent cutoff requires a decision. Show freight cost and cutoff; leave booking to Raj.
- [Nils Berger](#round-5--nils-berger): Nils supports a read-only pilot with source path, ingestion time, file hash, record key and source link. Stop on ambiguous keys, parts or revisions, unreconciled line quantities, cross-vendor or plant joins, or an EKET date without supplier evidence. Show stale-data limits; log acceptance and investigate EU hosting, SSO, DPA and model-data terms before production.
- [Clara Weiss](#round-5--clara-weiss): Clara requires traceable lot and released revision, incoming inspection, documented containment and valid release or PPAP. Deviations need signed, dated concessions; she cites PP-07 v3.3 as a possible route for the vacant Castings role, not independently verified. Keep cases open if evidence or a human signature is missing, and show original documents with owner and expiry.

**Suggested first pilot:** One buyer, read-only, with one late PO. Show one recommended next action, cost and line impact with source evidence. Keep supplier promise, SAP receipt and Quality release separate; do not mark a held or unverified lot as usable. Keep final decisions with the appropriate owner. This is a recommended next step, not a feature-completion claim.

### Round 5 · Dr. Maren Vogt

**Question**

> Hi Dr. Vogt,
>
> Thanks again for telling us where the work gets stuck. We’ve built a local prototype called Walter, and I’d like your honest take on whether it would help.
>
> Walter links purchase orders, supplier confirmations, shipment records, stock, and posted receipts back to the original evidence. It shows which part limits planned production and lets a buyer compare what could change if a delivery comes through. It can turn a shipment reference into a receiving checklist and recheck when new records arrive. There’s also a negotiation view to compare a proposed price increase with a possible alternative, including its volume, route, revision, and deadline.
>
> A scenario is an estimate, a supplier promise isn’t a receipt, and a receipt doesn’t clear a quality hold. The pilot leaves supplier messages, order changes and release decisions to people.
>
> If Walter showed the limiting part, the likely production impact, and the evidence behind the recovery options, would that let you make a decision sooner? What would you need to see before approving an expedite or trusting an alternative in a negotiation?
>
> What would still send you back to your spreadsheet, inbox, or SAP? A specific reason you wouldn’t use it is just as helpful as something you like.
>
> Thanks,
> Shaurya

**Answer**

> hi shaurya. yes, if it gives me one credible recommendation, cost, line impact and teh evidence behind it. then i can approve an expedite faster.
>
> i go back to excel when the assumptions are hidden or stock ignores quality holds. clara owns release calls. try it w/ one buyer first. cfo jour fixe next
> m.
> Sent from my iPhone

### Round 5 · Felix Brunner

**Question**

> Hi Felix,
>
> Thanks again for telling us where the work gets stuck. We’ve built a local prototype called Walter, and I’d like your honest take on whether it would help.
>
> Walter links purchase orders, supplier confirmations, shipment records, stock, and posted receipts back to the original evidence. It shows which part limits planned production and lets a buyer compare what could change if a delivery comes through. It can turn a shipment reference into a receiving checklist and recheck when new records arrive. There’s also a negotiation view to compare a proposed price increase with a possible alternative, including its volume, route, revision, and deadline.
>
> A scenario is an estimate, a supplier promise isn’t a receipt, and a receipt doesn’t clear a quality hold. The pilot leaves supplier messages, order changes and release decisions to people.
>
> Would seeing the PO line, supplier confirmation, changed date or quantity, and an editable follow-up together replace any part of your chase list? What would Walter have to capture from a phone call before you’d trust another buyer to take over?
>
> What would still send you back to your spreadsheet, inbox, or SAP? A specific reason you wouldn’t use it is just as helpful as something you like.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,
>
> Yes, the PO line, confirmation difference and editable follow-up in one place could replace a good part of my chase list. The production impact is useful too, provided it shows me the evidence and does not pretend it knows more than planning does. On paper, yes. In real life, one late board can look harmless until somebody has changed the schedule.
>
> For a handover, I would record who I spoke to, when, the exact commitment, whether it was a firm date or “we will try”, what I asked them to send next, and when the next chase is due. A link or attachment to the revised confirmation matters. Otherwise the next buyer inherits a nice story and no proof.
>
> I would still go to SAP for the actual order and stock position, Outlook for the full thread, and probably Excel while I am testing whether Walter catches what my macros catch. I would also go to Raj for shipment reality and Clara for a quality hold. If Walter runs in Outlook or Excel and does not require another IT project, I would try it with one buyer straight away. Nils will say that is not possible. Nils says that about everything. Nice guy, though.
>
> Felix

### Round 5 · Raj Patel

**Question**

> Hi Raj,
>
> Thanks again for telling us where the work gets stuck. We’ve built a local prototype called Walter, and I’d like your honest take on whether it would help.
>
> Walter links purchase orders, supplier confirmations, shipment records, stock, and posted receipts back to the original evidence. It shows which part limits planned production and lets a buyer compare what could change if a delivery comes through. It can turn a shipment reference into a receiving checklist and recheck when new records arrive. There’s also a negotiation view to compare a proposed price increase with a possible alternative, including its volume, route, revision, and deadline.
>
> A scenario is an estimate, a supplier promise isn’t a receipt, and a receipt doesn’t clear a quality hold. The pilot leaves supplier messages, order changes and release decisions to people.
>
> If Walter turned a container reference into a checklist tied to the exact PO lines and parts, what would still be missing for you to hand it over to receiving? Which change should trigger a single alert, and which updates should stay quiet?
>
> What would still send you back to your spreadsheet, inbox, or SAP? A specific reason you wouldn’t use it is just as helpful as something you like.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,
>
> That container-to-PO-lines-and-parts link is the useful bit. For handover I would still need the live carrier status, terminal or customs release, collection reference, truck ETA and our plant slot. If Walter can show those in one dock-friendly screen, Receiving has something practical before the truck appears at the gate.
>
> Send one alert when a carrier ETA change means a part will miss the production need, or when free days and a terminal cut-off are about to force a truck decision. Quiet updates are routine vessel movement, small ETA wobble with enough buffer, and anything already received. One alert, not forty. Could this not be WhatsApp? Apparently IT prefers us cold and compliant.
>
> I would go back to the tracker when Walter has no current carrier data, or when the record cannot tell me whether a container is released and collectable. I would use SAP for the posted receipt and the buyer’s order change, because that is where the official record lives. I also would not let it book freight itself. Prepare the booking, show me the cost and cut-off, then let me press the button.
>
> Raj
> (yard, gate 3)

### Round 5 · Nils Berger

**Question**

> Hi Nils,
>
> Thanks again for telling us where the work gets stuck. We’ve built a local prototype called Walter, and I’d like your honest take on whether it would help.
>
> Walter links purchase orders, supplier confirmations, shipment records, stock, and posted receipts back to the original evidence. It shows which part limits planned production and lets a buyer compare what could change if a delivery comes through. It can turn a shipment reference into a receiving checklist and recheck when new records arrive. There’s also a negotiation view to compare a proposed price increase with a possible alternative, including its volume, route, revision, and deadline.
>
> A scenario is an estimate, a supplier promise isn’t a receipt, and a receipt doesn’t clear a quality hold. The pilot leaves supplier messages, order changes and release decisions to people.
>
> Would a read-only pilot that keeps every version of an export and points back to the original record fit your environment? Which mismatch should make Walter stop and ask for review instead of matching records automatically?
>
> What would still send you back to your spreadsheet, inbox, or SAP? A specific reason you wouldn’t use it is just as helpful as something you like.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,
>
> Yes. A read-only pilot on the existing exports fits, provided Walter keeps source path, ingestion time, file hash, record key and a link back to the original document or row. That would save me export archaeology, which is currently a real job.
>
> Stop for review when the PO item key does not match cleanly, when a supplier document identifies a different material or revision, when quantities cannot be reconciled at PO item level, or when a proposed match crosses vendor or plant. Also stop where the only “confirmation” is EKET-EINDT, because that may be a buyer’s manual entry rather than supplier evidence.
>
> I would still open SAP for current detail, especially ME23N and the change history, because your nightly extract can already be behind the last ME22N change. Raj and Clara will still need their own sources for physical receipt and quality status. Do not turn an estimate into a green traffic light without showing its assumptions. Sudo, my cat, would approve a dashboard by walking across it, which is about the same evidential standard I see in some macros.
>
> The negotiation view is Felix and Maren’s territory. Keep it clearly separated from a recommendation to change a PO, and log who accepted any scenario. For production I would ask about EU hosting, SSO, a DPA, and whether Acme data trains anyone’s model. Every vendor this year had an agent. None had a DPA.
>
> Nils

### Round 5 · Clara Weiss

**Question**

> Hi Clara,
>
> Thanks again for telling us where the work gets stuck. We’ve built a local prototype called Walter, and I’d like your honest take on whether it would help.
>
> Walter links purchase orders, supplier confirmations, shipment records, stock, and posted receipts back to the original evidence. It shows which part limits planned production and lets a buyer compare what could change if a delivery comes through. It can turn a shipment reference into a receiving checklist and recheck when new records arrive. There’s also a negotiation view to compare a proposed price increase with a possible alternative, including its volume, route, revision, and deadline.
>
> A scenario is an estimate, a supplier promise isn’t a receipt, and a receipt doesn’t clear a quality hold. The pilot leaves supplier messages, order changes and release decisions to people.
>
> A posted receipt wouldn’t clear a hold in Walter. What evidence should someone see before they can count a replacement lot as usable, and who should sign off? Which missing detail should block the case from being marked resolved?
>
> What would still send you back to your spreadsheet, inbox, or SAP? A specific reason you wouldn’t use it is just as helpful as something you like.
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,
>
> For the record, Walter sounds useful if the link is evidence, not a cheerful status label. Before a replacement lot counts as usable, I need its lot traceability, the released drawing revision, incoming-inspection evidence, the supplier’s containment evidence, and a valid supplier release or PPAP status. Where the lot deviates, it needs a concession with conditions and signatures from Supplier Quality and the responsible Category Lead. For the current vacant Castings role, PP-07 v3.3 gives Maren a defined exception route.
>
> A case must stay open when the lot is unidentified, the revision is absent or differs from the released one, inspection evidence is missing, containment is merely promised, or the decision has no named human signature and dated attachments. A receipt proves arrival. It proves very little else.
>
> I would return to my spreadsheet and inbox if Walter cannot show the actual certificate, concession, confirmation or inspection record beside its conclusion, including expiry date and owner. A summary drops exactly the sentence an auditor asks about. I would also need SAP to remain the source for posted receipts and stock. 94 days until the audit. Not that I’m counting.
>
> Kind regards,
> Clara

## Contract Guard follow-up · 12 December 2026

### Felix Brunner · unit price, amendments and FX

**Takeaway:** Felix does not use a buyer tolerance for changed unit prices. He would flag €4.25 against €4.20 and ask why. Use the applicable agreement, effective dates and amendments to determine the baseline; expect the existing PO price on an open order unless a change was properly agreed. A supplier notice alone does not authorize the change. Route EUR/USD mismatches to human review with Finance or Maren, without automatic conversion. Felix identifies Maren as the owner of the approval rules and points to PP-07 and its change sheet. The approval limits, exact effective-date rule and authorized FX source, rate date and rounding are not established by this reply.

**Question**

> Hi Felix,
>
> We’re defining how Walter should check order prices against the agreement. Could you sanity-check three examples?
>
> 1. Small difference: The contract says €4.20 per unit, but the supplier confirms €4.25 for the same item, currency and unit. Do you accept the 5-cent difference, flag it, or ask for a correction? Is there a tolerance in cents per unit, percentage, or total order-line value? If several limits apply, which one wins? Does it differ for POs, confirmations, or invoices?
> 2. Price changes over time: If we agreed on €4.20 three months ago and the supplier now asks for more, when would you still expect €4.20 and when would you accept the new price? What counts as evidence: a contract clause, an amended agreement, or a written approval? Which date determines the price, and does it apply to already-open POs or only new orders?
> 3. Currency changes: If the agreement is in EUR but the supplier confirms or invoices in USD, is that allowed at all? If yes, which exchange-rate source, date and rounding rule do you use? Who absorbs FX changes, and how do you tell a currency conversion from an actual price increase?
>
> If a price needs an exception, who can approve it and where is that recorded? A policy name or non-sensitive example is plenty. If there’s no formal rule, what do buyers actually do?
>
> Thanks,
> Shaurya

**Answer**

> Hi Shaurya,
>
> I do not work from a buyer tolerance for a changed unit price. A confirmation at €4.25 against an agreed €4.20 gets flagged and I ask why, even when it is five cents. Small differences become expensive surprisingly quickly, and once we accept one without a record, it becomes the new “understanding”.
>
> The agreement, its effective dates and any amendment are the evidence I would use. For an open PO, I expect the price on that PO unless we have agreed a change properly. A supplier email may explain the request, it does not settle it by itself. The contracts are in the supplier contract folders, PO history is in the ERP purchase-order files, and Boise price notices sit in their notices folder. Before a negotiation I spend a day stitching those together, which is exactly the work Walter should save.
>
> Currency and FX rules are not mine to invent. Boise is a good example of paper saying one thing and our order saying another, and their freight terms have been muddled since the vendor was created. I would flag an agreement in EUR and a USD confirmation for review, then check the agreement and speak to Finance or Maren before accepting anything.
>
> Approval limits, exceptions and where the formal approval must be recorded are Maren’s area. The policy documents you received are approval_policy_PP-07.pdf and its change sheet. Walter should show the mismatch, the governing document and the decision trail. It should not silently convert currencies or decide that a price increase is fine, because that is how buyers end up typing explanations into SAP after the invoice arrives.
>
> Felix
