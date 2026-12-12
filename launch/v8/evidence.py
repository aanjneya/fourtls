"""Verify the V8 screening figures offline with python3 launch/v8/evidence.py."""

import csv
import re
import sys
from pathlib import Path

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from launch.v7 import evidence as previous

HERE = Path(__file__).resolve().parent
ERP = HERE.parents[1] / "challenge/acme-data/acme/erp"
FILM = previous.FRONT / "film"


def record(filename, **keys):
    with (ERP / filename).open(encoding="utf-8-sig", newline="") as stream:
        rows = [r for r in csv.DictReader(stream) if keys.items() <= r.items()]
    assert len(rows) == 1, (filename, keys, len(rows))
    return rows[0]


def recovery():
    plan = previous.load(HERE / "recovery.json")
    feeds = previous.load(previous.DATA / "intelligence.json")
    booking, wheel = feeds["stale"], feeds["impeller"]
    ship = record("open_shipments.csv", shipment_id=plan["shipment"])
    order = record(
        "purchase_orders_2025H2-2026.csv",
        po_number=plan["order"],
        po_line=plan["line"],
    )
    assert ship["shipment_id"] == booking["shipment"]
    assert ship["status"] == booking["status"] == "booked"
    assert ship["mode"] == "sea" and ship["origin"] == "CNYTN"
    assert order["po_number"] == booking["order"] == ship["po_numbers"]
    assert order["supplier_id"] == ship["supplier_id"] == "SUP-0029"
    assert order["material_id"] == wheel["part"] == "CMP-ECP-003"
    assert wheel["part"] in ship["material_ids"].split("|")
    assert order["status"] == "open" and int(order["quantity"]) == 29_000

    # Release the split once, after day 11 consumption. A positive final
    # balance alone cannot establish uninterrupted coverage on earlier days.
    units, day, end = plan["quantity"], plan["day"], plan["horizon"]
    assert (units, day, end) == (20_000, 11, 14)
    assert int(order["quantity"]) - units == 9_000
    base = [wheel["on_hand"] - d * wheel["daily_demand"] for d in range(end + 1)]
    assert base[day] == 2_327 and base[day + 1] == -4_973
    assert -base[end] == 19_573  # Minimum usable split to cover all 14 days.
    recovered = [n + (units if d >= day else 0) for d, n in enumerate(base)]
    assert recovered[day:] == [22_327, 15_027, 7_727, 427]
    assert min(recovered) == 427
    print("Simulated day 11 release of 20,000 wheels leaves 427 after day 14.")


def story():
    script = " ".join(line[2] for line in previous.load(HERE / "lines.json")).lower()
    assert "end to end" in script and "negotiator" in script
    assert "twenty thousand wheels" in script and "day eleven" in script
    assert "day fourteen" in script and "plant" not in script
    assert "each client four hundred and ninety euros a month" in script
    assert "two hundred clients" in script
    market = (FILM / "v5/market.ts").read_text()
    cut = (FILM / "v8/cut.ts").read_text()
    prices = dict(re.findall(r"^const (goal|price) = (\d+)$", market, re.MULTILINE))
    price, clients = int(prices["price"]), int(prices["goal"])
    assert f"€{price} per client per month" in cut
    assert f"{clients} paying clients" in cut
    assert price * clients * 12 == 1_176_000
    print(f"€{price} per client per month at {clients} clients gives €1,176,000/year.")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O so assertions are enabled.")
    previous.profiles()
    previous.radar()
    previous.money()
    recovery()
    story()
