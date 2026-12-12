# Walter

Walter helps a buyer answer three questions. Which material limits the next production week? Which delivery could cover it? Has receiving posted the goods?

## Run the private pilot

From the repository root, run `./scripts/walter.sh`. Open **http://127.0.0.1:5177**. The first run installs the Python and npm dependencies, starts the API on loopback port 8017, and indexes the local folder. Allow extra time for scan transcription on macOS. Use Node 22.12+ and Python 3.12+ or uv. No model or supplier credentials are required.

The local runner uses `MOCK_MODE=true`, `CHASER_SEND=false` and an isolated SQLite file at `backend/data/workspace.db`. These switches disable cloud language models, mail and portal requests. Data, classification rules, reconciliation, projections and source history run locally. Draft edits stay in this browser. The app has no user authentication. Keep it on loopback and keep all Acme files, screenshots and video inside the team.

## A buyer's first minute

1. Open a product. Drag the pump, toggle **Exploded view**, or click a callout. Select **Supply network** to trace the suppliers and parts behind that product. The pump is an illustrative exploded view. The graph uses actual BOM and supplier links. Other product types can use the graph without a 3D model.
2. Select **Review recovery plan**. The slider changes a scenario only. Check the named shipment, order item, written confirmation and posted receipt. Open a source to inspect a preview or download the exact version. Review the editable buyer draft.
3. Drop a file or folder anywhere on the page. Confirm the batch and compare coverage before and after the import. Use **Data hub** for version history, extracted headers, conflicts, agent activity and cases requiring a human. Search with Cmd/Ctrl+K.
4. The local watcher checks added and changed files under `DATA_ROOT` every 15 seconds. The browser checks the backend activity version every five seconds. This does not fetch GitHub changes or poll the sponsor portal. Another process can place new exports in the watched folder.

## Import and evidence model

| Source | Matching rule | Outcome |
| --- | --- | --- |
| CSV, XLSX, JSON rows | Normalized headers, saved mapping, glossary, SAP codes | Typed records or review for unknown schemas |
| PDF, Word, text, Markdown | Extract text, classify, link known identifiers | Confirmation rows, engineering changes or searchable evidence |
| JPEG, PNG, scanned PDF | Optional macOS Vision transcript | Unverified search and links. Review required before relying on handwritten quantities |
| New file at the same path | SHA-256 and immutable original bytes | Revision history and field changes on updates |
| Existing material and site | Latest snapshot date per material and site | Preserve unrelated materials on partial drops. Supply all lots of a material for its new date |

Intake accepts up to 512 files of 16 MB each, with an 80 MB batch limit. Browser imports use an isolated `imports/` namespace. Reuse the same relative path for revisions. Deleting a file retains its history. Row omissions are not cancellations. Whole-file duplicates are skipped. A partial agent run can have committed rows, so inspect its trace before retrying. Source previews show the first 1,000 characters. Download originals to see every row. The UI lists the latest 80 field changes.

The operational ontology is a set of typed relationships over SQLModel, served through `GET /api/atlas`. A product consumes a material by BOM quantity. A material has lots and qualified or conditional supplier records. An order line has separate confirmation and receipt observations. A shipment can mention many orders and materials. Exact PO, line and part keys prevent a multi-line order from inheriting another line's confirmation. Extracted mentions aid discovery and carry less weight than posted facts.

This is a fixed procurement vocabulary with automatic mapping, not unrestricted ontology induction. For another manufacturer, configure customer setup, import the company masters and BOM, and check unfamiliar headers and identifier formats. New document templates may need parser work. Use one customer and plant per local database.

## Assumptions behind the numbers

The five workday scenario divides each part's book stock by demand summed over all products, including BOM multiplicity. Coverage is capped by the scarcest separately stocked input. Days are displayed rounded. Unit projections use the original ratio, rounded per product, so totals can differ from a whole-unit allocation. A forecast is a planning estimate. Inbound deliveries, holds, release decisions, holidays, work in progress and production capacity are outside this stock calculation. Review quality and revision cases before treating book inventory as usable. A closed stock gap does not certify supplier performance.

## Research and design rationale

- [Rahm and Bernstein on schema matching](https://pubs.dbs.uni-leipzig.de/files/research/publications/2001-1/pdf/VLDBJ-Dec2001.pdf) informed the use of names, schema structure and value checks. A normalized header fingerprint reuses a known map while binding to the new spelling.
- [W3C PROV](https://www.w3.org/TR/prov-primer/) separates a source version from the activity that processed it. Here the content digest, agent run ID, source path and field history support that distinction. This implementation does not claim PROV conformance.
- [Palantir's object and link model](https://www.palantir.com/docs/foundry/object-backend/overview/index.html) and [SAP IBP case management](https://help.sap.com/docs/SAP_INTEGRATED_BUSINESS_PLANNING/6b0a6820ebf94ff4a15d68af6db7745b/8bf2e3546f42ee05e10000000a4450e5.html?locale=en-US&state=PRODUCTION&version=2605) informed the move from relationships to a concrete recovery action.
- [Shneiderman's visual information seeking model](https://www.cs.umd.edu/users/ben/papers/Shneiderman1996eyes.pdf) informed the overview, product filters and evidence drawer. [IBM's illustration guidance](https://www.ibm.com/design/language/illustration/tips-and-techniques/) and [WCAG 2.2](https://www.w3.org/TR/wcag/) informed the graphite and teal palette with amber and red warnings, text labels alongside status colors and reduced motion.
- [Three.js metallic and roughness materials](https://threejs.org/docs/pages/MeshStandardMaterial.html) give machined metal, copper, plastic and rubber different responses to the same light. Geometry is generated locally. No remote model or image assets are needed.

## Verify

From the root after setup, use `backend/.venv/bin/python -m pytest -q -rs backend/tests`, `npm --prefix frontend run test:ui` and `./scripts/verify.sh`. Browser tests use local Chrome, a disposable database and ports 5178 and 8019. The stock correction in the browser test is synthetic. It never writes to the customer's files or to the demo database.

## Guided playback and receiving

The [one-click walkthrough](http://127.0.0.1:5177/?demo=1) follows two customer interviews. On the initial Acme data the story runs for about 82 seconds. Space pauses or resumes, the arrows and chapter bar jump between scenes, and Escape exits. The 3D dock, rotor, conveyor, packaging and electronics are local illustrations. The shipping records and order dates come from the loaded workspace. The dial follows the buyer's stock slider. It previews how many pumps the available materials could cover if receiving accepts the cartons. A separate receipt replay uses historical postings. The envelope stops at buyer review. No email leaves the browser.

The player supports reduced motion and includes an illustrated fallback for devices without WebGL. The production components run in a same-origin frame with a guided cursor. Playback highlights, scrolls and activates a small allowlist of navigation and simulation controls. The receipt watcher is real. Only manual review downloads the receiving checklist. The review flag is stored locally against the exact plan so a change requires a fresh review.

**Supply network** shows indicative connections from shipping origins to the plant. The dots use Acme port and site coordinates over [Natural Earth land outlines](https://github.com/topojson/world-atlas). Paths are schematic. They do not measure vehicle position, mileage or actual routing. Select a supplier for terms, contact, parts and buyers, or an employee for their interview and linked order lines. **Directory** includes all named staff and all suppliers, including those outside the selected assembly. Named procurement assignments come from purchase orders. Vacant positions are excluded.

The Acme setup contains an excerpt from [the team's interviews](../.brain/ACME_INTERVIEWS.md). On supported Macs, [Apple Foundation Models](https://developer.apple.com/documentation/FoundationModels/generating-content-and-performing-tasks-with-foundation-models) reads the excerpt with a constrained output schema. Local extraction checks the ID against the text. An ambiguous ID blocks the handoff. Machines without the model use the local matching rules. The receiving view displays the engine and source note. No customer data leaves the pilot to perform this extraction.

Opening the workspace requests `POST /api/atlas/handoff`. The Receiving agent keeps the latest matching plan in the local trace and rechecks on `truth.updated`. `GET /api/atlas/handoff` returns the last watch. The plan requires an unambiguous CSV shipment, order item, supplier and quantity-matched confirmation. It checks both the inbound ETA and supplier date against the shortage date, then replays a previous split delivery for the same supplier and material when available. It supports the configured interview and one active receiving plan per workspace. It does not book transport, release quality holds, post a receipt or contact a supplier.

The distinction between movement, receipt and acceptance follows [GS1 EPCIS guidance](https://ref.gs1.org/guidelines/epcis-cbv/2.0.0/). [SAP scenario analysis](https://help.sap.com/docs/SAP_INTEGRATED_BUSINESS_PLANNING/819ab3bf1b26452381944db750013621/0f943dc67b324bd8a58466c28afe902f.html) and [Lio supplier management](https://www.lio.ai/product/supplier-relationship-management) informed the stock simulation and supplier review.

## The walk-away test

Open **Test a negotiation** on Overview, or use the [interactive case](http://127.0.0.1:5177/?negotiation=1) and the [78-second walkthrough](http://127.0.0.1:5177/?negotiation=play). The original receiving demo is still available. A backend started before this feature needs a restart. In the case, select **Evidence** to get the original documents and compare order lines. Arrow keys move between steps and Esc closes the case.

- The read-only `GET /api/atlas/negotiation` endpoint reads the indexed letter, order book, confirmations, shipments, engineering notice, volume memo and relevant renewal terms. If there is no supported letter, memo and qualified alternative combination, the endpoint returns null. The parser supports the current customer's layouts. It chooses the largest eligible dual-source volume in the letter. A scan is a lead to check, never a pricing decision.
- The letter's proposed increase uses open or pending quantities net of posted receipts, by requested delivery date. A confirmed line needs a unique match on supplier, order, line, material, currency, price, quantity and date. Shipment IDs shared by two systems count once for each supplier. Conflicting origins cannot establish a shared port.
- The outage, commitment overlap, example replies and elapsed days are explicit simulations. The clock starts on the day of the notice and assumes no renewal. Changing the allocation changes the capacity question. The rule-based reply check looks for an explicit drawing revision, annual units with the year, and a named port. Try “We can supply 1,051,200 units annually in 2027 to revision C via Shanghai.” Matches are unverified. Ambiguous or negative language needs human review.
- Drafts and pasted text stay in this browser session. The internal review download includes unsent drafts, scenario quantities and evidence. It requires a balanced split and cannot award orders, send email, update SAP or certify a release. New indexed source versions refresh the case and clear temporary edits. Keep the report inside the team.
