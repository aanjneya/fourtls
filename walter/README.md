# Walter OS

Run `./scripts/walter.sh` from the repository root with Node 22.12+ and Python 3.12. Open [Walter](http://127.0.0.1:5177/). The launcher starts the Product API and indexes local Acme files if an API is not already listening on port 8017. Its default backend runs with `MOCK_MODE=true` and `CHASER_SEND=false`.

The manufacturing archive is read-only. The pilot journal records actions from the shared buyer and supplier views. The app binds to loopback and those views share one workstation. Do not expose this service publicly.

The Product page uses the indexed FastAPI workspace for the BOM, order lines, contract audit, continuity checks, evidence downloads and supplier drafts. Product draft approval follows the API's dispatch settings. With the default local launcher it records approval without sending mail. The narrated demo and the `?mock=1` view keep their frozen data.

On a clean checkout the backend uses a frozen pilot snapshot, with a writable journal. Set WALTER_HISTORY to an existing Acme history database to follow updates. The app also detects the existing local WalterHistory installation and history/acme.sqlite3. For an independent local archive, run python3 history/sync.py seed and optionally python3 history/sync.py sync with PORTAL_API_TOKEN set privately. Use one collector. Never commit secrets, raw messages, downloads or journal files.

Play demo uses a frozen copy of snapshot 2, local synthetic narration and temporary events. The live archive remains untouched. ?mock=1 runs a local browser-only copy. Original document retrieval requires the connected archive. Only use inside the hackathon team.

Select **Network** for the 2D supplier map. Select **By part** to trace a component or simulate a route interruption.

## One order across both views

1. [Walter operations](http://127.0.0.1:5177/#ops) groups open reviews by component. Select **Impeller** and **Queue for Acme**. A Walter handoff is an internal event. It gives the buyer a review packet with references.
2. [Acme operations](http://127.0.0.1:5177/#assembly) opens the part on a 3D pump. Select a check to see its evidence, or open the impact estimate to edit manual preparation time.
3. Review the draft, then pass it to the local supplier view. Use a second tab on [Inbox](http://127.0.0.1:5177/#inbox) to reply. In the first tab, attribute the discrepancy, attach a reference and close or reopen the review. The log retains the original promise.
4. [Sourcing](http://127.0.0.1:5177/#paths) models a future split while preserving open orders. The 14:00 archive has a new quote with the wrong drawing revision. Walter withholds the switch estimate and prepares a corrected quote request. The negotiation and trial screens remain conditional models.
5. The standalone **Play demo** is a repeatable, narrated walkthrough of the earlier snapshot. The sample response and proposal are simulated. Closing the tour restores the live journal.

## What the pilot measures

A plant subscription is the proposed revenue model. Supplier access is free. Buyers can see which follow-ups are ready and who must act. Suppliers can challenge a record, see buyer forecast discipline and test the performance needed to earn future volume. Test the business case on preparation minutes per case, unresolved orders, and verified net costs after freight and switching overhead. Treat every commercial scenario as an estimate until confirmed with orders, receipts and invoices.

For the impeller, two revised dates affect 89,500 units. A separate notice asks for CNY 0.39 more across 225,500 open pieces. The resulting CNY 87,945 is exposure. The 34-minute baseline is editable and unvalidated. Neither is booked as savings. See [research and controls](RESEARCH.md).

## Reproduce the checks

Run these commands from this directory. The browser checks require Chrome installed locally. The flow check starts a separate test journal on port 5196. The tour and render checks expect the normal server on port 5177 unless testing an offline export.

```sh
npm test
python3 tests/test_service.py
python3 -m unittest discover -s history -p 'test_*.py'
node tests/flow.mjs
node tests/render.mjs all mobile
node tests/tour.mjs
python3 make_release.py ../release
node tests/tour.mjs offline ../release/Walter.html
```

The packaged pilot uses the derived snapshot in src/current.json. The recording uses src/recording.json. The browser worker performs deterministic matching, estimates and draft preparation. Checks against the three price documents in terms.json and the reviewed documents in documents.py require matching file digests. A changed PDF needs review before its terms can be trusted. The app does not extract every new document automatically. For another manufacturer, configure its source mappings, approval rules, drawings and accounting assumptions, and add tenant isolation and authenticated actors before deployment.
