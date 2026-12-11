# Acme procurement: evidence-backed product requirements

**Decision:** Ship one electronics shortage recovery workflow end to end. Detect a meaningful risk, recommend an action while it is still possible, and verify that the fix happened before closing the case. The differentiator is verified recovery, not another alert feed.

**Scope:** This is a proposed build spec based on 15 in-character challenge emails, not a record of commercial validation. Requirements below translate interview evidence into product behavior. Acceptance examples are proposed tests, not claims about the challenge dataset. **P0** is the core demo; **P1** is an extension or a pilot measurement.

## P0: one case from source evidence to verified recovery

### ACME-01 · Read confirmations and match them to the right PO item
**Requirement:** Extract promised dates, quantities and line references from supplier confirmations. Match to SAP purchasing document and item (`EBELN + EBELP`), preserving leading zeros. Distinguish separate delivery lines and revisions; do not combine superseded confirmations or auto-match ambiguities.
**Evidence:** Felix manually compares a supplier PDF against the PO line by line. Nils explicitly names the PO item keys and distinguishes an item from its schedule-line date. [Felix, R1](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L36-L46) · [Nils, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L209-L223)
**Accept when:** A changed confirmation highlights the right line; two plausible matches become **Needs review**, with no automatic change to the forecast.

### ACME-02 · Separate posted facts, supplier promises and uncertain data
**Requirement:** Show the latest applicable PO, current supplier evidence and actual goods receipt separately, with source, location within the document, and version or as-of time. A manually maintained SAP schedule date does not prove a supplier commitment. Preserve versions when an export is replaced at the same path; distinguish “changed” from “confirmed correction.”
**Evidence:** Felix says the discrepancy can come from the supplier, a stale PO or a confirmation never entered into SAP. Nils says the confirmation control was not enabled, dates are maintained manually, and nightly extracts replace files in place. [Felix, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L164-L174) · [Nils, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L209-L223)
**Accept when:** A changed PO date alone cannot promote a case to **Committed**. Evidence remains traceable after an updated export replaces the original.

### ACME-03 · Quantify production exposure, not just lateness
**Requirement:** Compare usable stock and incoming supply against time-phased demand. Show the first shortage date and quantity, and the affected product or line only when the mapping is available. Label supplied assumptions as scenario inputs; show **Impact unverified** if required information is absent.
**Evidence:** Felix checks stock and open demand after seeing a changed date or quantity. Maren prioritizes stoppage risk. Nils cautions that BOM and demand must not be assumed present. [Felix, R1](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L36-L46) · [Maren, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L145-L151) · [Nils, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L209-L223)
**Accept when:** The same delayed confirmation can yield a shortage with low stock and no production alert with enough stock. Neither a missing BOM nor missing demand invents an affected line.

### ACME-04 · Turn a warning into a decision with an action deadline
**Requirement:** For a material risk, show the recommended available action, evidence, latest useful decision time if known, and why it beats leaving the order alone. Surface an alternative only if it is feasible. Distinguish production risk from avoidable logistics cost, and mark unknown or expired cutoffs explicitly.
**Evidence:** Maren says a warning without a recommendation creates another meeting. Raj’s container was not a known production emergency, but waiting could remove a truck slot or incur port charges; terminal and carrier windows mattered before plant capacity. [Maren, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L264-L270) · [Raj, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L187-L196) · [Raj, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L306-L317)
**Accept when:** An action past its cutoff is shown as unavailable, not recommended. An avoidable port charge is actionable without being labeled a line stoppage.

### ACME-05 · Maintain one shared Recovery Case
**Requirement:** Record the issue, related PO items, proposed fix, owner, due time, evidence, approvals and verification criteria in one case. Record decisions and handoffs so planning can see what changed and why. Preserve an audit history of who decided what and when.
**Evidence:** Nils says SAP change documents show who changed a field and when, but not why, who agreed, or whether the fix happened. Planning can still use an older local list after a buyer updates SAP. Felix wants the original confirmation, recovery promise, speaker and revised document together. [Nils, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L330-L340) · [Felix, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L283-L293)
**Accept when:** A different buyer or planner can open the case and identify the current action, owner, cutoff, source and missing proof without reading the email chain.

### ACME-06 · Treat tentative replies as tentative
**Requirement:** Distinguish a proposal, a tentative recovery promise, and a documented date-and-quantity commitment. Permit a buyer to capture a phone note with speaker and time, without treating it as equivalent to a revised supplier confirmation. Partial quantities update only the portion actually committed.
**Evidence:** Felix’s example is a supplier saying they will try to pull boards forward, without a revised confirmation or allocation detail. Useful phone promises often never make it into notes. [Felix, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L283-L293)
**Accept when:** “We’ll try” leaves the case **Tentative**; a written promise for 60 of 100 commits only 60 and leaves the rest unresolved. No supplier rating is needed.

### ACME-07 · Recheck receipts and keep cases open until recovery is proven
**Requirement:** On new evidence or a due-time check, re-evaluate the case against its expected event. Track **Tentative → Committed, not received → Received, release pending where applicable → Verified**. If the receipt is short, the deadline passes, or evidence conflicts, keep the case open and queue a buyer next step.
**Evidence:** Felix wants cases to remain open until the revised confirmation arrives. Nils asks to verify that the expected PO date, goods receipt, or other event actually moved. Clara explains why a promised replacement may not be cleared for use. [Felix, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L283-L293) · [Nils, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L330-L340) · [Clara, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L353-L363)
**Accept when:** A confirmation does not count as a receipt. A matching receipt closes the case only when the recovery criteria and any applicable release gate are met. Missing evidence does not produce a green status.

### ACME-08 · Keep the pilot read-only and the buyer in charge
**Requirement:** Read SAP extracts without writing to SAP or master data. Generate an editable, evidence-backed draft; require buyer approval before sending any supplier message. Record the approval and link it to the action and sources.
**Evidence:** Nils explicitly asks for a read-only pilot and audit logging of approved changes. Felix wants to decide what is said to the supplier himself. [Nils, R1](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L81-L91) · [Felix, R1](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L36-L46)
**Accept when:** An unapproved recommendation cannot send an email or change a purchase order. Approval is attributable; technical delivery of an email is not proof of supplier agreement.

## P1: extensions once the core case works

### ACME-09 · Hand off a shipment in terms receiving can use
**Requirement:** Link container or shipment to purchase order items and parts. Carry collection reference, truck ETA, receiving slot and documentation status into the handoff. Mark physical count and posted receipt as separate checks; highlight missing links.
**Evidence:** Raj loses the handoff when the container reference never becomes a part/order reference for receiving. Booking still leaves paperwork, count and receiving confirmation unresolved. [Raj, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L306-L317)
**Accept when:** A booked truck with no matching PO or physical receipt is visible as an incomplete handoff, not available stock.

### ACME-10 · Gate replacement stock on quality evidence
**Requirement:** Tie replacements to lot, released drawing revision, inspection result and applicable release or signed concession. Record containment and the assigned owner. Prevent held or unverified material from increasing usable stock; do not imply every part needs the same approval.
**Evidence:** Clara distinguishes missing evidence from evidence that exists but was never linked, and names Supplier Quality and delivery-site receiving responsibilities. She says a replacement may need a release or a concession signed by Supplier Quality and the Category Lead. [Clara, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L236-L248) · [Clara, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L353-L363)
**Accept when:** A received replacement with unresolved lot or release evidence appears as **Held / review needed** and does not erase the shortage.

### ACME-11 · Assemble negotiation evidence before a buyer meeting
**Requirement:** Prepare a compact packet linking PO price history, applicable agreement and effective period, supplier notice, uncertainties and proposed next action. Distinguish a real price change, an expired term and a genuine mismatch. Do not autonomously negotiate or claim savings.
**Evidence:** Maren names negotiation prep as the next pain if shortages were solved. Felix spends time assembling history, agreement and announcement, and asks for those sources side by side. [Maren, R3](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L264-L270) · [Felix, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L164-L174)
**Accept when:** A buyer can open source documents and see why a price discrepancy is flagged, or why the applicable term is not yet known.

### ACME-12 · Measure whether the pilot changed decisions
**Requirement:** Scope the pilot to one buyer, one category, four weeks. Log when a risk became detectable, when it was flagged, the last useful action time, action and verification outcome. Track warnings early enough to act and evidence-backed expedites avoided; distinguish estimates from observed outcomes.
**Evidence:** Maren sets the four-week, one-buyer/one-category scope and names actionable lead time and avoided expedites as success measures. [Maren, R1](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L18-L25) · [Maren, R2](https://github.com/aanjneya/fourtls/blob/5908c13822b17a35be4b4375f3e2c7f08fc513f1/.brain/ACME_INTERVIEWS.md#L145-L151)
**Accept when:** Each case can be reviewed as actionable, too late, or unknown, and an avoided expedite is not counted without a documented basis.

## First demo and open questions

**One demo:** Follow a single electronics PO through a changed confirmation, production impact, an approvable recovery action, a tentative supplier reply, a documented commitment, and verified receipt/release. Show a contrasting delayed order that does not cause a shortage. Use a labeled synthetic fixture if the required source data is not available.

**Still to verify in the challenge files:** exact column names and schedule-line/revision identifiers; whether BOM, open demand, usable/in-transit inventory and release signals exist; practical cutoff timestamps; and one traceable electronics PO. The interviews did not supply those details. These are discovery tasks, not assumptions that should silently enter the demo.
