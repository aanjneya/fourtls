"""Reproduce the film's risk, receiving and stock scenarios from the local Acme letter run."""
import argparse
import json
import os
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "frontend/src/launch/intelligence.json"
SUPPLIER = "SUP-0029"
PUMP = "FG-ECP-48"


def take(row, *keys):
    return {key: row[key] for key in keys}


def calculate():
    from launch.proof import SOURCE, replay, require
    from backend.agents import handoff, risk_playbook as risk
    from backend.core import models as m
    from backend.core.atlas import snapshot
    from backend.core.store import all_rows

    # Same held-out letter as the opening, before the later revision-B quote.
    proof = replay(False)
    ctx = risk.build_context()
    issues = [i for i in all_rows(m.Issue) if i.status != "resolved" and i.raised_by != "risk"]
    signals, counts, errors = risk.collect_external_signals(
        countries={s.country.upper() for s in ctx.suppliers.values() if s.country},
        shipments=ctx.shipments, documents=ctx.documents, reference_now=ctx.reference_now, data_root=SOURCE,
    )
    require(not errors and sum(counts.values()) == len(signals), "Missing risk inputs")
    suppliers = risk.rate_suppliers(ctx, issues, signals)
    parts = risk.rate_parts(ctx, suppliers, issues, signals)
    products = risk.rate_products(ctx, parts)
    alerts = {a["supplier_id"]: a for a in risk.build_preemptive_alerts(
        ctx, suppliers, signals, all_rows(m.OutboxMessage))}
    supplier = suppliers[SUPPLIER]
    inputs = supplier.signal_inputs
    markets = [dict(question=i["title"], yes=i["market"]["yes_pct"]) for i in inputs["external_politics"]]
    require(all(i["provider"] == "polymarket" and not i["live"] for i in inputs["external_politics"]),
            "Review the market sample")
    weather, = inputs["weather"]
    require(not weather["live"] and "DEHAM" in weather["scope"], "Review the weather sample")
    gust = float(weather["evidence"]["quote"].split("gusts=")[1].split("km/h")[0])
    telemetry, = inputs["telemetry"]
    shipment, = telemetry["shipment_ids"]
    observation, = [s for s in ctx.shipments if s.shipment_id == shipment and s.updated_at]
    stale_order, = [row.po_number for row in all_rows(m.ShipmentPO) if row.shipment_id == shipment]
    lines = sorted((p for p in ctx.pos if p.po_number == stale_order and p.supplier_id == SUPPLIER),
                   key=lambda row: row.po_line)
    require({p.material_id for p in lines} == {row.material_id for row in all_rows(m.ShipmentMaterial)
                                               if row.shipment_id == shipment},
            "The booking and the order list different parts")
    newest = max(s.updated_at for s in ctx.shipments if s.updated_at)
    lag = round((newest - observation.updated_at).total_seconds() / 3600)
    require(f"{lag} hours" in telemetry["summary"], "The selected shipment alert has changed")
    without_market = risk.rate_suppliers(ctx, issues, [s for s in signals if s.provider != "polymarket"])
    watched = alerts[SUPPLIER]
    # The playbook selects an order and shipment independently. Check the actual join.
    plan = handoff.build(snapshot(), "NHSU4471921")
    rotor, cartons = plan["focus"], plan["priority"]
    require(rotor["shipment"] == watched["shipment_id"] and rotor["order"] == watched["po_number"]
            and rotor["part"] == watched["part_id"], "The supplier alert refers to a different delivery")
    approval, = [p for p in ctx.pos if p.material_id == rotor["part"] and p.supplier_id == SUPPLIER
                 and p.status == "awaiting_approval"]
    need = next(i for i in issues if i.type == "po_stuck_approval" and i.po_number == approval.po_number)
    require(need.part_id == rotor["part"], "Approval is for a different part")
    # Keep only the question, excluding the offline template's unqualified 'live' introduction.
    question = watched["draft_body_en"].split(", could you ")[1].split("?")[0]
    chinese, = re.findall(r"请紧急[^\n()]+", watched["draft_body"])

    def delivery(item):
        return dict(**take(item, "part", "shipment", "order", "line", "confirmed", "posted",
                           "stock", "need", "gap", "due", "action", "missing_tracker"),
                    statuses=[o["status"] for o in item["observations"]])

    def grade(row):
        return dict(score=row.score_0_100, rating=row.rating, factors=row.breakdown)

    forecast = next(f for f in reversed(list(all_rows(m.Forecast))) if f.product_id == PUMP)
    stock = {p["part"]: p for p in forecast.details["parts"]}
    wheel = proof["part"]["id"]
    cover = stock[wheel]
    require(proof["sharedPort"] == "CNYTN" and sum(p.share for p in ctx.spm_by_part[wheel]) == 1,
            "Review the common-port assumption")
    # Walter OS twin() where all impeller sources are exposed and nothing arrives.
    closure = []
    for days in (7, 14, 21):
        balance = cover["on_hand"] - days * cover["daily_demand"]
        closure.append(dict(days=days, balance=balance, shortage=max(0, -balance)))
    # Same conditional coverage calculation as the product's 'Simulate' control.
    limiting = forecast.limiting_part
    require(limiting == cartons["part"] and cartons["gap"] <= cartons["confirmed"] - cartons["posted"],
            "Check the inbound carton evidence")
    fraction = min(1, min((r["on_hand"] + (cartons["gap"] if part == limiting else 0))
                          / (r["daily_demand"] * 5) for part, r in stock.items()))
    return dict(
        mode="offline", after="letter", counts=counts, markets=markets,
        weather=dict(port="DEHAM", gustKmh=gust),
        stale=dict(shipment=shipment, lagHours=lag, status=observation.status, origin=observation.origin,
                   destination=observation.destination, departure=str(observation.etd), order=stale_order,
                   orderLines=[dict(part=p.material_id, line=p.po_line, units=p.quantity) for p in lines]),
        supplier=dict(id=SUPPLIER, **supplier.score_basis, factors=supplier.breakdown, rating=supplier.rating,
                      withoutMarkets=without_market[SUPPLIER].score_0_100),
        alert=dict(status=watched["status"], source=watched["category"], title=watched["signal_title"],
                   score=watched["signal_score"], language=watched["language"],
                   templateHours=watched["lead_time_advantage_hours"],
                   english="could you " + question + "?", chinese=chinese.strip(),
                   dongguanStatus=alerts["SUP-0019"]["status"]),
        rotor=dict(**delivery(rotor), reference=rotor["reference"], alias=rotor["alias"],
                   **grade(parts[rotor["part"]]), days=stock[rotor["part"]]["days_of_cover"]),
        approval=dict(order=approval.po_number, units=approval.quantity, status=approval.status),
        impeller=dict(**cover, **grade(parts[wheel]), closure=closure),
        cartons=dict(**delivery(cartons), eta=cartons["eta"], **grade(parts[limiting]),
                     days=stock[limiting]["days_of_cover"], daily=stock[limiting]["daily_demand"]),
        pump=dict(id=PUMP, **grade(products[PUMP]), plan=forecast.still_to_pack, asOf=plan["as_of"],
                  covered=forecast.projected_packed, gap=forecast.shortfall,
                  ifCartonsUsable=round(forecast.still_to_pack * fraction)),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify against the recorded data")
    mode.add_argument("--write", action="store_true", help="Replace the recorded data after review")
    args = parser.parse_args()
    sys.path.insert(0, str(ROOT))
    with TemporaryDirectory() as work:
        os.environ.update(DB_PATH=str(Path(work) / "risk.db"), REPLAY_DB_PATH="",
                          DATA_ROOT=str(ROOT / "challenge/acme-data"), CUSTOMER_SETUP="acme",
                          MOCK_MODE="true", CHASER_SEND="false", LANGFUSE_ENABLED="false")
        from backend.core import store
        try:
            result = calculate()
        finally:
            store.dispose_engine()
    if args.check:
        saved = json.loads(TARGET.read_text(encoding="utf-8"))
        changed = [key for key in sorted(result.keys() | saved.keys()) if result.get(key) != saved.get(key)]
        if changed:
            raise SystemExit("Check changed film inputs in " + ", ".join(changed))
        print("Matched the offline supplier rating, receiving evidence and stock scenarios.")
    elif args.write:
        TARGET.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    else:
        print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
