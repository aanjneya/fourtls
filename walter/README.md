# Walter OS

Run `./scripts/walter-os.sh` from the repository root with Node 22.12+ and Python 3.11+. Open [Walter](http://127.0.0.1:5194/). From this directory use `npm ci && npm run build && python3 server.py 5194`.

This branch has its own React application and Python API. The manufacturing archive is read-only. Actions persist in a separate local SQLite journal. The app binds to loopback. Buyer and supplier views share one workstation and are not authenticated company accounts. Do not expose this service publicly. No real email, purchase, or ERP write is made by the app.

On a clean checkout the backend uses a frozen pilot snapshot, with a writable journal. Set WALTER_HISTORY to an existing Acme history database to follow updates. The app also detects the existing local WalterHistory installation and history/acme.sqlite3. For an independent local archive, run python3 history/sync.py seed and optionally python3 history/sync.py sync with PORTAL_API_TOKEN set privately. Use one collector. Never commit secrets, raw messages, downloads or journal files.

Play demo uses a frozen copy of snapshot 2, local synthetic narration and temporary events. The live archive remains untouched. ?mock=1 runs a local browser-only copy. Original document retrieval requires the connected archive. Only use inside the hackathon team.
