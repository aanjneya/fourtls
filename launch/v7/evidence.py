"""Reconcile Walter V7's numeric claims offline. Run python3 launch/v7/evidence.py."""

import json
import re
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
FRONT = HERE.parents[1] / "frontend"
DATA = FRONT / "src/launch"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"), parse_float=Decimal)


def profiles():
    profiles = load(DATA / "profiles.json")
    first, second = profiles["impellers"]
    for row, counts in zip([first, second], [(32, 21, 13), (34, 28, 24)]):
        lines = row["lines"]
        promised = sum(r["actual"] <= r["promised"] for r in lines)
        needed = sum(r["actual"] <= r["requested"] for r in lines)
        assert (len(lines), promised, needed) == counts, row["city"]
        assert (row["total"], row["byPromise"], row["byRequest"]) == counts
    (late,) = [r for r in first["lines"] if r["po"] == "4500318907" and r["line"] == 1]
    assert late["actual"] == late["promised"] == "2026-11-11"
    delay = date.fromisoformat(late["actual"]) - date.fromisoformat(late["requested"])
    assert delay.days == 19

    study = profiles["study"]
    assert study["train"] == 321 and second["id"] == "SUP-0029"
    example = next(r for r in second["lines"] if r["ordered"] == study["split"])
    assert example["po"] == "4500318875" and example["qty"] == 32000
    assert example["promised"] == "2026-09-01"
    predictions = {(r["po"], r["line"]): r for r in study["predictions"]}
    result = predictions[example["po"], example["line"]]
    assert result["supplier"] == second["id"]
    estimate = result["withSupplier"]
    assert round(100 * estimate, 1) == Decimal("20.6") and round(1 / estimate) == 5


def radar():
    feeds = load(DATA / "intelligence.json")
    proof = load(DATA / "proof.json")
    assert proof["letter"]["increase"] == 6 and proof["order"]["unchanged"]
    assert proof["sharedPort"] == "CNYTN" and len(proof["part"]["products"]) == 3
    shipments = {s["id"]: s["shipments"] for s in proof["suppliers"]}
    assert shipments == {"SUP-0019": 3, "SUP-0029": 4}
    assert feeds["mode"] == "offline" and feeds["weather"]["gustKmh"] == 66
    assert [m["yes"] for m in feeds["markets"] if "Red Sea" in m["question"]] == [68]
    risk = feeds["supplier"]
    assert risk["id"] == "SUP-0029" and risk["withoutMarkets"] == Decimal("38.1")
    external = min(risk["external_cap"], risk["external_raw"])
    assert risk["internal"] + external == risk["total"] == 44
    stock = feeds["impeller"]
    scenario = load(HERE.parent / "v4/scout.json")["radar"]
    assert stock["on_hand"] == scenario["startUnits"] == 82627
    assert stock["daily_demand"] == scenario["dailyUse"] == 7300
    cover = stock["on_hand"] // stock["daily_demand"]
    assert cover + 1 == scenario["firstShortDay"] == 12
    assert stock["closure"] == scenario["zeroArrivals"]
    for row in stock["closure"]:
        assert stock["on_hand"] - row["days"] * stock["daily_demand"] == row["balance"]


def money():
    scout = load(HERE.parent / "v4/scout.json")
    plan = scout["reference"]
    assert plan["rampWeeks"] == 8 and plan["weightedDaysSaved"] == Decimal("4.2")
    difference = plan["before"]["annualCny"] - plan["scenario"]["annualCny"]
    assert difference == plan["grossAnnualCny"] == 194472
    assert plan["toolingEur"] + plan["buyerHours"] * plan["buyerHourlyEur"] == 3940
    assert scout["revision"]["grossAnnualCny"] is None
    ledger = load(HERE.parent / "v4/value.json")["portal"]
    total = sum(ledger["lines"])
    assert total == ledger["orderCny"] == Decimal("106466998.50")
    assert ledger["scenarioPercent"] == 1
    saving = (total / 100).quantize(Decimal(".01"), ROUND_HALF_UP)
    assert saving == ledger["grossSavingCny"] == Decimal("1064669.99")
    market = (FRONT / "film/v5/market.ts").read_text()
    inputs = re.findall(
        r"^const (eu|german|price|goal) = ([\d_ +]+)$", market, re.MULTILINE
    )
    amounts = {key: sum(map(int, expr.split("+"))) for key, expr in inputs}
    annual = amounts["price"] * 12
    assert annual == 5880 and amounts["goal"] * annual == 1176000
    assert amounts["eu"] * annual == 12_936_000_000
    assert amounts["german"] * annual == 395_612_280


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without -O so assertions are enabled.")
    profiles()
    radar()
    money()
    print("V7 profiles, forecast, radar, shipments, inventory and money checks passed.")
