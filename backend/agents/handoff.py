"""Turn a logistics reference into a receiving checklist. No dispatch or stock writes."""
from __future__ import annotations

import re
from collections import defaultdict

from sqlmodel import select

from ..core import events, trace
from ..core.atlas import snapshot
from ..core.models import AgentLog
from ..core.store import session
from .base import Agent, register


def receipts(order):
    """Match the PO item, material (joined by Atlas), vendor and receipt ID. Never infer acceptance."""
    seen = set()
    for entry in sorted(order["receipts"], key=lambda r: str(r["date"])):
        if (entry["supplier_id"] == order["supplier_id"] and entry["id"] and entry["id"] not in seen
                and entry["quantity"] is not None and entry["date"]):
            seen.add(entry["id"])
            yield entry


def replay(part, order):
    """Find a completed, split delivery from this vendor and replay its actual postings."""
    for old in part["orders"]:
        qty = old["quantity"]
        if (not qty or old["supplier_id"] != order["supplier_id"] or old["number"] == order["number"]
                or old["line"] is None or not old["order_date"] or not order["order_date"]
                or old["order_date"] >= order["order_date"]):
            continue
        steps, left = [], qty
        for r in receipts(old):
            left -= r["quantity"]
            steps.append(dict(date=str(r["date"]), id=r["id"], quantity=r["quantity"],
                              remaining=left, source=r["source"]))
        if (len(steps) > 1 and left == 0 and 0 < steps[0]["remaining"] < qty
                and steps[-1]["date"] < str(order["order_date"])):
            return dict(order=old["number"], line=old["line"], quantity=qty, steps=steps)
    return None


def build(data, reference):
    need, due, supply = defaultdict(float), {}, {}
    stamp = ""
    for product in data["products"]:
        for line in product["bom"]:
            need[line["part"]] += (product["plan"] or 0) * (line["quantity"] or 0)
        f = product["forecast"]
        if f:
            stamp = max(stamp, str(f.details.get("as_of") or ""))
            for entry in f.details.get("parts", []):
                supply[entry["part"]] = entry["on_hand"]
            if f.shortfall and f.details.get("first_shortage_date"):
                due[f.limiting_part] = str(f.details["first_shortage_date"])

    focus, options, later = [], [], []
    for part in data["parts"]:
        code = part["id"]
        shipments = defaultdict(list)
        for row in part["inbound"]:
            shipments[row["id"]].append(row)
        for sid, observations in shipments.items():
            anchor = any(x["reference"] == reference for x in observations)
            if not anchor and code not in due:
                continue
            manifest = [x for x in observations if ".csv" in x["source"].lower()]
            if len(manifest) != 1 or code not in supply:
                continue
            ship = manifest[0]
            # Shipment -> PO is header-level. Do not guess if two items could match.
            matches = [o for o in part["orders"] if o["number"] in ship["orders"]
                       and o["supplier_id"] and o["supplier_id"] == ship["supplier_id"]]
            if len(matches) != 1 or matches[0]["line"] is None:
                continue
            order = matches[0]
            proofs = [x for x in order["confirmations"] if x["supplier_id"] == ship["supplier_id"]]
            if (not order["quantity"] or len(proofs) != 1 or not proofs[0]["quantity"]
                    or proofs[0]["quantity"] != order["quantity"]):
                continue
            proof = proofs[0]
            alias = re.search(r"supplier part\s+([\w.-]+)", proof["note"], re.I)
            slot = re.search(r"truck slot\s+(\d{4}-\d\d-\d\d \d\d:\d\d)", ship["note"], re.I)
            posted = list(receipts(order))
            count = sum(x["quantity"] for x in posted)
            gap = max(0, need[code] - supply[code])
            remaining = max(0, order["quantity"] - count)
            if count > 0:
                action = ("Check usable stock and reconcile the remaining {:,g} units.".format(remaining)
                          if remaining else "Verify accepted quantity against updated stock before closing.")
            elif slot:
                action = "Keep the slot. Verify release, collection reference and paperwork. Count at the gate."
            elif gap:
                action = f"Confirm arrival. Count and inspect at least {gap:,.0f} usable units before any rush buy."
            else:
                action = "Check paperwork and count against the purchase order."
            item = dict(part=code, name=part["name"], shipment=sid, reference=ship["reference"],
                        supplier=order["supplier"], mode=ship["mode"], owner=order["buyer"],
                        order=order["number"], line=order["line"], alias=alias[1] if alias else "",
                        eta=str(ship["eta"]) if ship["eta"] else None, slot=slot[1] if slot else "",
                        observations=[dict(status=x["status"], source=x["source"], note=x["note"])
                                      for x in [ship, *(o for o in observations if o is not ship)]],
                        confirmation=proof["id"], ordered=order["quantity"], confirmed=proof["quantity"],
                        posted=count, remaining=remaining, need=need[code], stock=supply[code],
                        gap=gap, due=due.get(code), action=action,
                        missing_tracker=not any(".xlsx" in o["source"].lower() for o in observations),
                        evidence=list(dict.fromkeys([*(o["source"] for o in observations), order["source"],
                                                     proof["source"], *(lot["source"] for lot in part["lots"]),
                                                     *(r["source"] for r in posted)])))
            if anchor:
                focus.append(item)
            elif (gap and ship["status"] not in {"cancelled", "canceled", "delivered"}
                  and order["status"] not in {"cancelled", "canceled", "closed"}
                  and item["eta"] and proof["date"]):
                arrival = max(item["eta"], str(proof["date"]))
                if arrival <= due[code]:
                    options.append((item, part, order))
                else:
                    later.append((code, arrival))
    if len(focus) != 1:
        return None
    # Prefer the earliest shortage, then a confirmed order large enough, then the earliest ETA.
    options.sort(key=lambda t: (t[0]["due"], t[0]["confirmed"] < t[0]["gap"], t[0]["eta"]))
    priority, history, late = None, None, None
    if options:
        priority, part, order = options[0]
        history = replay(part, order)
        late = min((eta for code, eta in later if code == priority["part"]), default=None)
    return dict(as_of=stamp, products=len(data["products"]), focus=focus[0], priority=priority,
                late=late, precedent=history)


def latest_watch():
    with session() as db:
        last = db.exec(select(AgentLog).where(AgentLog.agent == DockAgent.name,
                       AgentLog.action.in_(["dock_plan", "dock_review"])).order_by(AgentLog.id.desc())).first()
        return last.data if last else {}


def prepare(intake, previous=None):
    reference = intake["reference"]
    plan = build(snapshot(), reference)
    if plan:
        plan["intake"] = intake
    data = {"reference": reference, "intake": intake, "plan": plan}
    if data != previous and (plan or previous):
        passes = [p for p in (plan["focus"], plan["priority"]) if p] if plan else []
        detail = " • ".join(f'{p["reference"]} → {p["part"]} · PO {p["order"]}/{p["line"]} · '
                            f'{p["posted"]:,.0f} received' for p in passes)
        trace.log(DockAgent.name, "dock_plan" if plan else "dock_review",
                  detail or f"{reference} needs manual matching", data=data)
    return plan


@register
class DockAgent(Agent):
    name = "Receiving"
    subscriptions = {events.TRUTH_UPDATED: "recheck"}

    def recheck(self, event):
        # A buyer opts in by preparing a handoff. Only a change to that plan writes a new record.
        watch = latest_watch()
        if watch.get("intake"):
            prepare(watch["intake"], watch)
