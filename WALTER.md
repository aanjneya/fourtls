# Walter — current product and roadmap

**12 December 2026 · CSEE × OpenAI Hackathon · Lio challenge · Team working notes**

Walter helps manufacturing buyers spot shortages, trace conflicting records and prepare a response. The proposed next step is to let Walter run a recovery case independently, from the first warning through supplier negotiation and verified fulfillment.

**Recommended demo** — Show Walter detecting a shortage, requesting a partial delivery against an existing order and tracking the written commitment through receipt. Acme’s pilot keeps SAP read-only and requires human approval for purchase order changes.

## What exists today

This inventory reflects the code and demo scripts. Live supplier negotiation and end-to-end recovery remain unverified. The local configuration reviewed had `MOCK_MODE=true` and `CHASER_SEND=false`.

| Area | What the user can see or do | Current boundary |
|---|---|---|
| [Production overview](frontend/src/Overview.tsx) | Explore a 3D pump assembly, inspect components at risk and see weekly coverage across products. | Coverage depends on inventory and demand assumptions. Actual output also depends on releases and line capacity. |
| [Data hub](frontend/src/Workspace.tsx) | Drop in files, inspect versions, preview sources, review column mappings and see agent runs. | The backend processes exports and documents. Unattended portal-to-case operation still needs verification. |
| [Supplier and employee profiles](frontend/src/Network.tsx) | Find contacts, linked cases, supplier terms and purchasing history. | Historical records provide context. Long-term negotiation memory is proposed. |
| [Recovery cases](frontend/src/Detail.tsx) | Trace discrepancies to orders and documents, inspect recommended actions and edit a buyer draft. | The draft is saved locally. Editing it does not dispatch an email. |
| [Receiving handoff](frontend/src/Handoff.tsx) | Check missing receipts, review a checklist and download the handoff. | Review is stored in the browser. Physical receipt, ERP posting and usable stock require separate evidence. |
| [Supplier communication](backend/agents/chaser.py) | Backend support exists for outbound email, inbox polling, matching replies and escalating silence. | Live sending requires a configured mailbox and authorized sender. Automatic follow-up based on the supplier’s reply remains open. |
| [Quote handling and approvals](backend/app/main.py) | Accept structured delivery responses, freight quotes and buyer decisions. | Freight quotes cover expedite, air and pickup costs. A revised delivery still needs written confirmation. |
| [Negotiation room](frontend/src/negotiation/Scenes.tsx) | Challenge a price increase, compare alternative suppliers, check drawing revisions and identify competing claims on the same volume. | The workflow produces an internal plan and unsent inquiries. |
| [Guided demos](.brain/DEMO_SCRIPT.md) | Watch a receiving and shortage walkthrough or a negotiation walkthrough with animated scenes and working product controls. | Playback illustrates the workflow. It skips sending, purchasing and approval actions. |

## Ideas already visible in the frontend

These experiences are useful starting points for automation. The interface lets the buyer explore them today.

| Experience | What a user can test today | What Walter would do autonomously |
|---|---|---|
| Shortage recovery | Add hypothetical usable cartons and watch pump coverage change. | Find the smallest early delivery that bridges the gap, check existing orders first and request a split shipment. |
| Supplier failure | Remove a supplier or close a shared port in a scenario. | Detect a disruption, reject alternatives exposed to the same failure and pursue a feasible route. |
| Volume allocation | Adjust sourcing shares and resolve overlapping allocations. | Check whether existing orders can be rescheduled without creating another shortage. |
| Negotiation evidence | Test a sample or pasted reply for missing detail and advance a simulated calendar. | Read the real thread, challenge vague promises, request missing evidence and reopen the case if a deadline passes. |
| Receiving | Review a shipment-to-order match and download instructions. | Track the expected event, reconcile partial receipts and confirm usable inventory before closing. |
