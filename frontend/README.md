# LineGuard

LineGuard helps a buyer answer three questions. Which material limits the next production week? Which delivery could cover it? Has receiving posted the goods?

## Run the private pilot

From the repository root, run `./scripts/lineguard.sh`. Open **http://127.0.0.1:5177**. The first run installs the Python and npm dependencies, starts the API on loopback port 8017, and indexes the local folder. Allow extra time for scan transcription on macOS. Use Node 22.12+ and Python 3.12+ or uv. No model or supplier credentials are required.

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
- [Shneiderman's visual information seeking model](https://www.cs.umd.edu/users/ben/papers/Shneiderman1996eyes.pdf) informed the overview, product filters and evidence drawer. [IBM's illustration guidance](https://www.ibm.com/design/language/illustration/tips-and-techniques/) and [WCAG 2.2](https://www.w3.org/TR/wcag/) informed the restrained blue and amber palette, text labels alongside status colors and reduced motion.
- [Three.js metallic and roughness materials](https://threejs.org/docs/pages/MeshStandardMaterial.html) give machined metal, copper, plastic and rubber different responses to the same light. Geometry is generated locally. No remote model or image assets are needed.

## Verify

From the root after setup, use `backend/.venv/bin/python -m pytest -q -rs backend/tests`, `npm --prefix frontend run test:ui` and `./scripts/verify.sh`. Browser tests use local Chrome, a disposable database and ports 5178 and 8019. The stock correction in the browser test is synthetic. It never writes to the customer's files or to the demo database.
