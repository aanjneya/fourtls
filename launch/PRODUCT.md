# Walter OS product capture

The film uses real screens from the team’s [Walter OS frontend](https://github.com/aanjneya/fourtls/tree/a021ab770a780a62d617343dccf1b839fdaa9380/walter). The [capture](../frontend/film/product.mjs) opens Chrome and follows the controls. It records their coordinates in `oslayout.json` for the camera and pointer. The browser allows only local GET requests. It opens drafts without passing them to a supplier. Contact names become role labels during capture.

**The two data sources have different dates.** Product and the connected Network view read FastAPI’s original 408-file Acme import. The shell, standalone map, Sourcing, Inbox and Evidence use Walter OS snapshot 3, a later 432-file archive. The file count in the footer belongs to the archive. Keep the 407-file baseline plus one letter in the agent replay separate from that count. Compare delivery percentages only within the same view. The standalone map uses delivered purchase order lines per supplier. The connected map matches written confirmations to posted receipts.

- **Network → Current findings** links recorded shipment origins to supplier profiles. Dongguan’s panel shows 29 open lines and a missing written confirmation for 44,000 impellers on PO 4500319000/2. Selecting Guangzhou ProRotor opens its profile and the conflict on SHP-2026-04234. The evidence dialogs link to the purchase order and shipment files. Routes are schematic. Live tracking and carrier booking are unavailable.
- **Product → All product findings → Rotor** opens the ECP-48 rotor findings. Select SHP-2026-04234 to see that the ERP records port arrival while the tracker says in transit. The follow-up is assigned to Chaser and ready for preparation. The capture stops before pressing **Prepare supplier request**. **Checks & impact → Follow-up** distinguishes order 4500318944 for 42,000 rotors from the 37,000 on 4500319005 awaiting approval. Neither fact proves usable stock.
- **Standalone Network → By part → Test port closure** models lost arrivals from Yantian. This simulation runs in the standalone release of the same commit. The connected map does not recalculate shortages. The impeller model subtracts 82,627 on hand from 7,300 per production day times the chosen horizon. Seven days are covered. At 14 days the shortfall is 19,573. At 21 days it is 70,673. **Check backup route → Draft request** asks for booking, vessel or flight, Hamburg arrival, customs cutoff and a truck slot. A request reserves nothing.
- **Sourcing → Move 20% → Review correction request** tests a 60% share for ProRotor. Its B quotation cannot establish a price for C. The request asks about 1,051,200 units under the scenario.
- **Suppliers → Dongguan → Performance → See individual deliveries** traces PO 4500318907/1. The blue strip shows 43,500 impellers delivered on the promised date, 11 November. Acme had requested 23 October. The [supplier analysis](PROFILING.md) distinguishes those two dates. **Evidence → Source files** finds the written confirmation by PO. The script verifies the two CSV exports and PDF against the local archive hashes. It saves selected fields in `osrecords.json` and renders the top of the original bilingual PDF as `osconfirmation.png`.
- **People & replies → Check receipt evidence** opens a different order, 4500318680/1. Acme received 40,823 of 44,000 units. The resulting 3,177-unit difference needs reconciliation. Dongguan's profile counts 96 of 122 lines on time and 93 of 122 on time and in full. Those measures cover all its parts. **Negotiation** pairs a supporting document with an editable response and a local text-similarity example.
- **Commercial record → Impeller → Model** runs a separate scenario for Dongguan. It tests a move from 60% to 80% of 1,752,000 annual units. **See math** shows the assumed CNY 0.50 per unit per day of delay. **Apply target terms** models CNY 6.00 and 95% on time, with 19 of 20 promises to test over at least eight weeks. The script stops before proposing a trial. Pune's conditional qualification and insufficient history block its separate housing scenario.
- **Evidence → Learning model** reports a single-machine simulation using five supplier groups. The model trained on 321 settled lines and evaluated 122 later order lines. The Brier scores are 0.18833 for the model and 0.197552 for the constant late-rate baseline. Sixty-three lines straddling the cutoff were excluded. This tests that historical sample only.

## Reproduce the private screens

Run from the root with Chrome, Poppler's `pdftoppm` and the repository dependencies installed. Set the destination to the same working directory as the film renderer. The disposable copy keeps other frontend work and the team journal untouched. The only substitutions in the temporary source tree change two loopback ports. FastAPI stays in mock mode. The local UI server uses the later bundled archive by selecting an absent history path and leaving its separate recording override unset. The script serves the generated private `Walter.html` inside the browser for the standalone views. Keep the HTML and source ZIP in the disposable directory.

```sh
(
  set -e
  root="$PWD"
  cut="$root/launch/build/media"
  studio="$(mktemp -d)"
  git fetch origin frontend-integration
  git archive a021ab770a780a62d617343dccf1b839fdaa9380 | tar -xf - -C "$studio"
  cd "$studio"
  ln -s "$root/frontend/node_modules" frontend/node_modules
  ln -s "$root/frontend/node_modules" walter/node_modules
  python3 - <<'PY'
from pathlib import Path
for name, old, new in (("backend/tests/studio_server.py", "port=8019", "port=8621"),
                       ("walter/server.py", "'127.0.0.1', 8017", "'127.0.0.1', 8621")):
    p = Path(name)
    assert p.read_text().count(old) == 1
    p.write_text(p.read_text().replace(old, new))
PY
  npm --prefix walter run build
  py="$root/backend/.venv/bin/python"
  "$py" walter/make_release.py "$studio/private"
  MOCK_MODE=true CHASER_SEND=false LANGFUSE_ENABLED=false "$py" -m backend.tests.studio_server &
  api=$!
  env -u MOCK_MODE WALTER_HISTORY="$studio/empty.sqlite3" CHASER_SEND=false "$py" walter/server.py 5623 &
  os=$!
  trap 'kill "$api" "$os" 2>/dev/null || true' EXIT
  until curl -fs http://127.0.0.1:8621/api/health >/dev/null; do
    kill -0 "$api" "$os"
    sleep 1
  done
  node "$root/frontend/film/product.mjs" "$cut" http://127.0.0.1:5623 "$studio/private/Walter.html"
)
```
