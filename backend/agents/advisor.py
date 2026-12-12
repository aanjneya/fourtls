"""Buyer follow-through. A reading of current evidence never sends or awards anything."""
from sqlmodel import select

from ..core import models as m
from ..core.config import get_settings
from . import amendments, capacity, reply_review, savings, supplier_updates
from .portfolio import PortfolioInputs, optimize
from .roadmap import build_roadmap


def active_reviews(db, part=None):
    stmt = select(m.SourcingRound).where(m.SourcingRound.mock == get_settings().mock_mode,
                                          m.SourcingRound.status == "open")
    if part is not None:
        stmt = stmt.where(m.SourcingRound.part_id == part)
    for case in db.exec(stmt.order_by(m.SourcingRound.created_at, m.SourcingRound.id)):
        if case.terms.get("supplier_ids"):
            yield reply_review.review(db, case)


def _action(reason, owner, action, *, supplier=None, case=None, due=None, evidence=(), missing=()):
    return dict(reason=reason, owner=owner, action=action, supplier_id=supplier, case_id=case,
                due_on=due, evidence=list(evidence), missing=list(missing))


def case_actions(review):
    for row in review["suppliers"]:
        sid, move = row["supplier_id"], row["move"]
        evidence = [f"cases/{review['case_id']}"]
        if row["inbox_id"]:
            evidence.append(f"inbox/{row['inbox_id']}")
        elif row["outbox_id"]:
            evidence.append(f"outbox/{row['outbox_id']}")
        due = review["deadline"]
        if move == "wait" and row["promised_reply_by"]:
            due = min(due, row["promised_reply_by"])
        ref = dict(supplier=sid, case=review["case_id"], due=due, evidence=evidence)
        owner = "Engineering and Supplier Quality" if move == "engineering" else "Procurement"
        yield _action(move, owner, row["next"], missing=row["missing_terms"], **ref)
        if move == "stop":
            continue
        if row["tooling"]:
            tool = row["tooling"]
            cost = (f" {tool['currency'] or 'currency unconfirmed'} {tool['amount']:,}"
                    if tool["amount"] is not None else "")
            delay = f" and {tool['additional_weeks']} extra weeks" if tool["additional_weeks"] else ""
            yield _action("tooling", "Engineering and Finance",
                          f"Check proposed tooling{cost}{delay}. Confirm scope, payer, approval and ramp "
                          "before costing any switch.", missing=["tooling_approval", "ramp_weeks"], **ref)
        if "logistics_costs" in row["missing_terms"]:
            yield _action("logistics", "Logistics",
                          f"Match the {row['delivery_term'] or 'quoted'} delivery point to the receiving plant. "
                          "Obtain freight, insurance, duty, clearance and transit time for each tier.",
                          missing=["freight", "insurance", "duty", "clearance", "transit_days"], **ref)


def quality_actions(option):
    for check in option["release_checks"]:
        if check["status"] == "released":
            continue
        reviewer = check["reviewer"] or "Supplier Quality Lead"
        missing = ["drawing_ref", "supplier_confirmation_ref", "engineering_ref", "ppap_ref", "quality_ref"]
        if check["status"] == "drawing_issued":
            missing = ["supplier_confirmation_ref", "ppap_ref", "quality_ref"]
        if check["tooling"]:
            missing.append("tooling_ref")
        task = _action("quality", f"Engineering and {reviewer}",
                      f"Check {check['change_id']} rev. {check['revision']} for new orders from "
                      f"{check['effective_from']}. Release is {check['status']}. Verify the supplier's "
                      "written confirmation and obtain signed Engineering, PPAP and Quality records.",
                      supplier=check["supplier_id"], evidence=check["evidence"], missing=missing)
        yield dict(task, change_id=check["change_id"])


def _actions(option, roadmap, reviews, ledger, args):
    part = option["part_id"]
    plan = args.parts.get(part)
    for review in reviews:
        yield from case_actions(review)
    for check in option["revision_checks"]:
        sid = check["supplier_id"]
        if any(r["supplier_id"] == sid and r["move"] == "engineering"
               for review in reviews for r in review["suppliers"]):
            continue
        if option["proposals"] and all(check["warning"] not in p["blockers"] for p in option["proposals"]):
            continue
        yield _action("revision", "Engineering and Supplier Quality", check["warning"], supplier=sid,
                      evidence=[check["quote"], check["change"]], missing=["released_revision"])
    yield from quality_actions(option)
    reference = option["sources"]
    ready = any(p["status"] == "buyer_review" for p in roadmap["alternatives"])
    if option["blockers"]:
        for blocker in option["blockers"]:
            yield _action("planning", "Procurement", blocker, evidence=reference)
    if not reviews and not ready and option["inquiry"]:
        request = roadmap["requests"][0]
        yield _action("inquiry", "Procurement", request["action"], due=request["review_by"],
                      evidence=reference, missing=["landed_tiers", "capacity"])
    for alt in roadmap["alternatives"]:
        if alt["status"] == "buyer_review":
            yield _action("approval", "Procurement", alt["next_action"], due=alt["review_by"],
                          evidence=alt["changes"][0]["evidence"])
    for sid, units in option["current"].items():
        if not units or (plan and sid in plan.current_landed):
            continue
        if any(r["basis"] == "landed" and r["supplier_id"] == sid
               for p in option["proposals"] for r in p["current_terms"]):
            continue
        yield _action("baseline", "Finance and Logistics",
                      f"Confirm the current delivered unit cost for {units:,} units with invoice and freight references.",
                      supplier=sid, missing=["current_landed"], evidence=reference)
    currencies = {t["currency"] for p in option["proposals"] for t in p["current_terms"] + p["target_terms"]}
    currencies.update(t["currency"] for review in reviews for r in review["suppliers"]
                      if (t := r["tooling"]) and t["currency"])
    for currency in sorted(currencies - {"EUR", "", *args.fx}):
        yield _action("fx", "Finance", f"Supply a dated, approved {currency} to EUR rate with its source.",
                      missing=[f"fx.{currency}"], evidence=reference)
    if not args.annual_revenue_eur:
        yield _action("margin", "Finance", "Match annual EUR revenue to the proposed scope before projecting margin.",
                      missing=["annual_revenue_eur"])
    for report in ledger:
        basis = report["basis"]
        if report["status"] != "reconciled":
            number = f"{basis['po_number']}/{basis['po_line']}"
            yield _action("settlement", "Finance and Supplier Quality",
                          f"Reconcile PO {number} against posted receipts, accepted units, invoice lines, "
                          "landed charges and matched revenue.", supplier=basis["supplier_id"],
                          evidence=[basis["baseline_ref"], basis["projection_ref"]],
                          missing=report["blockers"] or ["receipt_settlement"])


def supplier_actions(db):
    yield from amendments.opportunities(db)
    yield from capacity.opportunities(db)
    yield from supplier_updates.opportunities(db)


def assess(db, part, inputs: PortfolioInputs, watch=None):
    if inputs.change_parts and inputs.change_parts != [part]:
        raise ValueError("This review allows changes to the requested part only.")
    args = inputs.model_copy(update={"change_parts": [part]})
    report = optimize(db, args)
    option = next(o for o in report["options"] if o["part_id"] == part)
    roadmap = build_roadmap(report)
    reviews = list(active_reviews(db, part))
    ledger = [r for r in savings.reports(db) if r["basis"]["part_id"] == part]
    if reviews:
        # Never suggest opening a duplicate round from the planning recommendations.
        for request in roadmap["requests"]:
            request.update(inquiry=None, action="Review the existing supplier threads before opening another request.",
                           review_by=min(r["deadline"] for r in reviews))
    counts = dict(review=0, needs_baseline=0, needs_settlement=0, settled=0)
    for gr in savings.receipt_matches(db, part):
        counts[gr["status"]] += 1
    actions = list(_actions(option, roadmap, reviews, ledger, args))
    for row in supplier_actions(db):
        if part == row["part_id"] or part in row.get("part_ids", ()):
            actions.append(_action(row["reason"], row.get("owner", "Procurement and Planning"),
                                   row["action"], supplier=row["supplier_id"], due=row.get("due_on"),
                                   evidence=row["evidence"], missing=row["blockers"]))
    if counts["review"]:
        actions.append(_action("receipt_review", "Receiving and Finance",
                               f"Reconcile exceptions on {counts['review']} posted receipts before claiming savings.",
                               evidence=[f"/api/sourcing/receipts/{part}"], missing=["matched_receipt"]))
    if counts["needs_baseline"]:
        actions.append(_action("reconciliation", "Finance",
                               f"Review {counts['needs_baseline']} unmatched receipts. Only link an approved "
                               "baseline to eligible orders. Older receipts can support a cost comparison.",
                               evidence=[f"/api/sourcing/receipts/{part}"], missing=["approved_baseline"]))
    priority = {"engineering": 0, "revision": 0, "escalate": 0, "stop": 0, "unsigned_amendment": 0,
                "revised_schedule": 0, "wait": 2}
    actions.sort(key=lambda a: (priority.get(a["reason"], 1), a["due_on"] or "9999-12-31"))
    return dict(as_of=report["as_of"], part_id=part, watch=watch, assumptions=report["assumptions"], option=option,
                roadmap=roadmap, reviews=reviews, next_actions=actions, savings=ledger, receipt_counts=counts,
                buyer_approval_required=True)
