"""Audit the V4 letter exposure and one-percent sensitivity. No FX or booked savings.

Run from the root with python3 -m launch.v4.value. Pass --write only for a
reviewed refresh with both the dated challenge and private portal snapshots.
"""

import argparse
import csv
import hashlib
import json
from decimal import ROUND_HALF_UP
from decimal import Decimal as D
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = HERE / "value.json"
INITIAL = ROOT / "challenge/acme-data"
PORTAL = ROOT / "backend/data/portal-check/files"
ORDER_FILE = "acme/erp/purchase_orders_2025H2-2026.csv"
SUPPLIERS = {"SUP-0019": "Dongguan", "SUP-0029": "Guangzhou"}
# Transcribed CNY unit-price columns from page 1 of the pinned 11 Dec PDF.
# Use the proposed price minus the actual PO price, not 6% of extended value.
QUOTE = {
    "CMP-ECP-003": ("6.46", "6.85"),
    "CMP-ECP-005": ("22.29", "23.63"),
    "CMP-ECP-006": ("3.53", "3.74"),
    "CMP-ECP-007": ("88.38", "93.69"),
}


def cents(value):
    return float(value.quantize(D("0.01"), rounding=ROUND_HALF_UP))


def load(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def key(row):
    return row["po_number"], row["po_line"]


def calculate(base):
    letter = json.loads((ROOT / "frontend/src/launch/proof.json").read_text())["letter"]
    (notice,) = (base / "suppliers").glob("SUP-0019*/notices/" + letter["file"])
    assert hashlib.sha256(notice.read_bytes()).hexdigest() == letter["sha256"]
    assert letter["effective"] == "2027-01-01"
    assert (
        "one plant in Hamburg (PLT-HAM)"
        in (base / "acme/context/company_profile.md").read_text()
    )
    orders = load(base / ORDER_FILE)
    assert len({key(row) for row in orders}) == len(orders)
    receipts = {}
    for entry in load(base / "acme/erp/goods_receipts.csv"):
        k = key(entry)
        receipts[k] = receipts.get(k, D(0)) + D(entry["qty_received"])

    rows = sorted(
        (
            r
            for r in orders
            if r["supplier_id"] in SUPPLIERS
            and r["order_date"].startswith("2026-")
            and r["status"] != "awaiting_approval"
        ),
        key=lambda r: (r["order_date"], key(r)),
    )
    amounts, exposure = [], {part: [] for part in QUOTE}
    supplier_value = {name: D(0) for name in SUPPLIERS.values()}
    for line in rows:
        assert line["plant"] == "PLT-HAM" and line["currency"] == "CNY"
        assert line["status"] in {"delivered", "open", "cancelled"}
        qty, price = D(line["quantity"]), D(line["unit_price"])
        # The signed cancellation is deducted once. This order-value basis is
        # conservative even though the original positive line has a receipt.
        assert (qty < 0) == (line["status"] == "cancelled")
        amounts.append(qty * price)
        supplier_value[SUPPLIERS[line["supplier_id"]]] += amounts[-1]
        if (
            line["supplier_id"] == "SUP-0019"
            and line["status"] == "open"
            and line["promised_date"] >= letter["effective"]
        ):
            part = line["material_id"]
            old, claimed = map(D, QUOTE[part])
            assert price == old and not receipts.get(key(line))
            exposure[part].append((int(qty), qty * (claimed - price)))

    changes = {}
    for part, affected in exposure.items():
        changes[part] = {
            "lines": len(affected),
            "units": sum(q for q, _ in affected),
            "deltaCny": cents(D(QUOTE[part][1]) - D(QUOTE[part][0])),
            "exposureCny": cents(sum(amount for _, amount in affected)),
        }
    total = sum(amounts)
    return {
        "lastOrderDate": rows[-1]["order_date"],
        "plant": "PLT-HAM",
        "positiveLines": sum(x > 0 for x in amounts),
        "cancellationCny": cents(sum(x for x in amounts if x < 0)),
        "orderCny": cents(total),
        "supplierOrderCny": {k: cents(v) for k, v in supplier_value.items()},
        "scenarioPercent": 1,
        "grossSavingCny": cents(total * D("0.01")),
        "noticeLines": sum(map(len, exposure.values())),
        "noticeExposureCny": cents(
            sum(n for group in exposure.values() for _, n in group)
        ),
        "impellerExposureCny": changes["CMP-ECP-003"]["exposureCny"],
        "parts": changes,
        "lines": [cents(x) for x in amounts],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--portal", type=Path, default=PORTAL)
    args = parser.parse_args()
    values = {"initial": calculate(INITIAL)}
    if (args.portal / ORDER_FILE).is_file() or args.write:
        values["portal"] = calculate(args.portal)
    else:
        print(
            "Private portal snapshot unavailable. Checking initial letter and order book only."
        )
    if args.write:
        OUT.write_text(json.dumps(values, indent=2) + "\n")
    expected = json.loads(OUT.read_text())
    for name, result in values.items():
        assert expected[name] == result, f"V4 {name} has changed"
        print(
            f"{name} · {len(result['lines'])} rows · CNY {result['orderCny']:,.2f} signed value · "
            f"CNY {result['grossSavingCny']:,.2f} at 1% · "
            f"CNY {result['noticeExposureCny']:,.2f} conditional exposure"
        )
