"""Launch Planner and Decision Copilot. Only new evidence changes the baseline."""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import text, update
from sqlmodel import select

from ..core import events, llm, trace
from ..core.coordinator import Event
from ..core.models import (
    BomLine, DecisionCard, Forecast, Issue, IssueKind, OutboxMessage, Product, RiskScore, Shipment,
    ShipmentMaterial, StockLot, SupplierPartMap, utcnow,
)
from ..core.parsing import parse_datetime
from ..core.store import all_rows, session
from ..core.versions import current_lots
from .base import Agent, register
from .planner_delivery import already_requested, review_key
from .planner_forecast import simulate
from .planner_inputs import load_plan
from .planner_options import options_for, paid_window_open
from .planner_regulatory import regulatory_option, relevant
from .planner_sample import sample_inquiry
from .planner_risk import same_review_option

llm.register_mock("planner.wording", lambda prompt, **_: prompt.splitlines()[0])
DISPATCH_CHECK = "planner.dispatch.checked"


@register
class LaunchPlanner(Agent):
    name = "planner"
    subscriptions = {events.TRUTH_UPDATED: "on_truth_updated", events.ISSUE_RAISED: "on_issue",
                     events.RISK_UPDATED: "on_risk", events.PLANNER_RECHECK: "on_risk", events.DECISION_APPROVED: "on_decision_approved",
                     events.DECISION_REJECTED: "on_decision_rejected", DISPATCH_CHECK: "on_dispatch_checked"}

    def __init__(self, bus):
        super().__init__(bus)
        self._refreshed = {}
        # Restore approvals committed immediately before a process interruption.
        with session() as db:
            active = db.exec(select(DecisionCard).where(DecisionCard.created_by == self.name,
                             DecisionCard.status.in_(["approved", "proposed"]))).all()
            reviews = db.exec(select(Issue.id).where(Issue.type == "recovery_review",
                              Issue.raised_by == self.name, Issue.status != "resolved").limit(1)).first()
        for card in active:
            if card.status == "approved":
                self.emit(events.DECISION_APPROVED, {"decision_id": card.id, "option": card.chosen_option})
        # Rebuild outdated proposals from the persisted evidence without replaying a drop.
        if reviews or any(c.status == "proposed" and c.issue_ids for c in active):
            plan = load_plan()
            self._refresh(plan, simulate(plan) if plan else {})

    def on_truth_updated(self, event: Event) -> None:
        plan = load_plan()
        if not plan:
            if self._steady_state_forecast():
                return
            self._refresh(None, {})
            self.log("awaiting_inputs", "Waiting for a dated edition snapshot, launch date and shift calendar.")
            return
        forecasts = simulate(plan)
        changed = []
        with session() as s:
            for pid, forecast in forecasts.items():
                previous = s.exec(select(Forecast).where(Forecast.product_id == pid).order_by(Forecast.id.desc())).first()
                ignore = {"id", "computed_at", "deadline"}  # Compare instants separately from JSON payloads.
                if previous and previous.model_dump(exclude=ignore) == forecast.model_dump(exclude=ignore) and (
                    parse_datetime(previous.deadline) == forecast.deadline
                ):
                    continue
                s.add(forecast)
                s.flush()
                changed.append(forecast.id)
            s.commit()
        if changed:
            self.log("forecast", "Recomputed line-ready packing capacity", plan.evidence, {"forecast_ids": changed})
            self.emit(events.FORECAST_UPDATED, {"forecast_ids": changed})
        self._forecast_findings(plan, forecasts)
        self._refresh(plan, forecasts)

    def _forecast_findings(self, plan, forecasts):
        """Report projected shortages in Finding v1; prefer an existing Reconciler finding."""
        active = set()
        current = list(all_rows(Issue))
        for row in plan.editions:
            pid = row.product_id
            f = forecasts[pid]
            if not f.shortfall:
                continue
            parts = {x["part"] for x in f.details["lots"] if x["status"] == "revision blocked"
                     and plan.stock[x["part"]] < row.still_to_pack * plan.bom[pid][x["part"]]}
            if f.limiting_part:
                parts.add(f.limiting_part)
            for part in sorted(parts):
                if any(i.kind == IssueKind.COPIES_AT_RISK and i.raised_by != self.name and i.part_id == part
                       and i.product_id in ("", pid) and i.status != "resolved" for i in current):
                    continue
                proof = [e for x in f.details["lots"] if x["part"] == part for e in x["evidence"]]
                nearby = [x for x in f.details["inbound"] if x["part"] == part and x["eta"]
                          and x["eta"][:10] <= plan.deadline.date().isoformat() and not x["revision_blocked"]]
                inbound = min(nearby, key=lambda x: (x["eta"], x["shipment_id"])) if nearby else {}
                msg = f"{row.edition} projects {f.shortfall:,} copies short; verify coverage for {part}."
                issue = self.raise_issue(type="forecast_exposure", key=f"{pid}/{part}", kind=IssueKind.COPIES_AT_RISK,
                                         severity=4, summary=msg, part_id=part, product_id=pid,
                                         supplier_id=inbound.get("supplier_id", ""), po_number=inbound.get("po_number", ""),
                                         shipment_id=inbound.get("shipment_id", ""),
                                         reason="The edition shortfall includes constraints from other parts.",
                                         impact={"product_id": pid, "copies_at_risk": f.shortfall},
                                         suggested_actions=[{"type": "email" if inbound else "human_review",
                                                             "owner": "chaser" if inbound else "human",
                                                             "label": "Verify line-ready availability"}],
                                         evidence=proof + inbound.get("evidence", []) or plan.evidence)
                active.add(issue.id)
        for issue in current:
            if issue.raised_by == self.name and issue.type == "recovery_review" and not issue.impact.get("horizon") and issue.status != "resolved":
                current_forecast = forecasts.get(issue.product_id)
                if current_forecast and current_forecast.shortfall == 0:
                    self.resolve_issue(issue.id, "Current evidence covers the edition's outstanding demand.")
            if issue.raised_by == self.name and issue.type == "forecast_exposure" and issue.id not in active:
                self.resolve_issue(issue.id, "The current projection supersedes this exposure.")

    def _steady_state_forecast(self) -> bool:
        """Continuous-production Days-of-Cover forecast when no single LaunchStatus cutoff exists (ACME-03)."""
        products = [p for p in all_rows(Product) if (p.weekly_plan_qty or 0) > 0]
        boms = list(all_rows(BomLine))
        if not products or not boms:
            return False
        stock_lots = current_lots(all_rows(StockLot))
        latest_snap = max((s.snapshot_date for s in stock_lots if s.snapshot_date), default=date.today())
        stock_by_part: dict[str, int] = defaultdict(int)
        evidence = defaultdict(set)
        embedded = {x.component_id for x in all_rows(SupplierPartMap)
                    if "not ordered" in x.note.lower() and "fitted" in x.note.lower()}
        for lot in stock_lots:
            if lot.quantity is not None:
                stock_by_part[lot.material_id] += int(lot.quantity)
                evidence[lot.material_id].add(lot.source)
        bom_by_parent: dict[str, list[BomLine]] = defaultdict(list)
        total_weekly_demand: dict[str, float] = defaultdict(float)
        for line in boms:
            bom_by_parent[line.parent_id].append(line)
        for prod in products:
            for line in bom_by_parent.get(prod.product_id, []):
                total_weekly_demand[line.child_id] += (prod.weekly_plan_qty or 0) * float(line.qty_per or 1)

        horizon_days = 5.0  # 1 production week (Mon-Fri)
        horizon_dt = datetime.combine(latest_snap + timedelta(days=7), datetime.min.time(), tzinfo=timezone.utc)
        changed = []
        pending_issues: list[dict] = []
        active = set()
        with session() as s:
            for prod in products:
                pid = prod.product_id
                weekly_units = int(prod.weekly_plan_qty or 0)
                part_rows = []
                missing = []
                min_cover = float("inf")
                limiting_part = ""
                for line in bom_by_parent.get(pid, []):
                    cid = line.child_id
                    on_hand = stock_by_part.get(cid, 0)
                    if cid in embedded:
                        continue
                    if cid not in stock_by_part:
                        missing.append(cid)
                        continue
                    daily_use = total_weekly_demand.get(cid, 0.0) / 5.0
                    doc = on_hand / daily_use if daily_use > 0 else 999.0
                    part_rows.append({"part": cid, "on_hand": on_hand, "daily_demand": round(daily_use, 1), "days_of_cover": round(doc, 2)})
                    if doc < min_cover:
                        min_cover = doc
                        limiting_part = cid
                if not part_rows or missing:
                    # Do not publish a precise forecast when stock evidence is incomplete.
                    self.log("awaiting_stock", f"{pid} missing stock evidence for {missing}")
                    continue
                cover_ratio = min(1.0, min_cover / horizon_days) if horizon_days > 0 else 1.0
                projected = int(round(weekly_units * cover_ratio))
                shortfall = max(0, weekly_units - projected)
                # End-of-day inventory. Count only the following production weekdays.
                day, remaining = latest_snap, int(min_cover) + 1
                while shortfall and remaining:
                    day += timedelta(days=1)
                    remaining -= int(day.weekday() < 5)
                first_shortage = day.isoformat() if shortfall else ""
                if shortfall:
                    active.add((pid, limiting_part))
                forecast = Forecast(
                    product_id=pid,
                    edition=prod.name or pid,
                    deadline=horizon_dt,
                    still_to_pack=weekly_units,
                    projected_packed=projected,
                    shortfall=shortfall,
                    limiting_part=limiting_part,
                    details={
                        "mode": "steady_state",
                        "as_of": latest_snap.isoformat(),
                        "days_of_cover": round(min_cover, 2),
                        "first_shortage_date": first_shortage,
                        "recovery_state": "open" if shortfall > 0 else "covered",
                        "parts": sorted(part_rows, key=lambda x: x["days_of_cover"]),
                    },
                )
                previous = s.exec(select(Forecast).where(Forecast.product_id == pid).order_by(Forecast.id.desc())).first()
                ignore = {"id", "computed_at", "deadline"}
                if previous and previous.model_dump(exclude=ignore) == forecast.model_dump(exclude=ignore):
                    continue
                s.add(forecast)
                s.flush()
                changed.append(forecast.id)
                if shortfall > 0:
                    pending_issues.append({
                        "pid": pid,
                        "name": prod.name or pid,
                        "limiting_part": limiting_part,
                        "min_cover": min_cover,
                        "shortfall": shortfall,
                        "first_shortage": first_shortage,
                    })
            s.commit()
        for item in pending_issues:
            msg = (
                f"{item['name']}: {item['min_cover']:.1f} days of cover on {item['limiting_part']} "
                f"({item['shortfall']:,} pumps at risk in weekly plan; first shortage {item['first_shortage']})."
            )
            self.raise_issue(
                type="forecast_exposure",
                key=f"{item['pid']}/{item['limiting_part']}",
                kind=IssueKind.COPIES_AT_RISK,
                severity=5 if item["min_cover"] <= 2.0 else 4,
                summary=msg,
                part_id=item["limiting_part"],
                product_id=item["pid"],
                reason="Continuous production Days-of-Cover falls below 5-day weekly build plan.",
                impact={"product_id": item["pid"], "copies_at_risk": item["shortfall"], "note": f"days_of_cover={item['min_cover']}, first_shortage={item['first_shortage']}"},
                suggested_actions=[{"type": "human_review", "owner": "buyer", "label": "Open recovery case & draft supplier inquiry"}],
                evidence=[{"path": path, "locator": item["limiting_part"]}
                          for path in sorted(evidence[item["limiting_part"]])],
            )
        for issue in all_rows(Issue):
            if (issue.raised_by == self.name and issue.type == "forecast_exposure"
                    and issue.status != "resolved" and (issue.product_id, issue.part_id) not in active):
                self.resolve_issue(issue.id, "Superseded by the latest book-stock scenario.")
        if changed:
            self.log("forecast", f"Recomputed steady-state Days-of-Cover for {len(products)} products",
                     data={"forecast_ids": changed, "mode": "steady_state"})
            self.emit(events.FORECAST_UPDATED, {"forecast_ids": changed})
        return True

    def on_risk(self, event):
        plan = load_plan()
        self._refresh(plan, simulate(plan) if plan else {})

    def _refresh(self, plan, forecasts):
        issues = list(all_rows(Issue))
        self._refreshed = {}
        followups = set()
        for issue in issues:
            if issue.type == "recovery_review" and self._sample_followup(issue, plan):
                followups.add(issue.id)
            if issue.status != "resolved" and (relevant(issue) or (plan and issue.kind == IssueKind.COPIES_AT_RISK)):
                self._card(issue, plan, forecasts)
                self._refreshed[issue.id] = (trace.current_run_id(), issue.updated_at)
        closed = {i.id for i in issues if i.status == "resolved"}
        future_issues = {i.id for i in issues if relevant(i)} | followups
        withdrawn = []
        with session() as s:
            for card in s.exec(select(DecisionCard).where(DecisionCard.status == "proposed",
                                                         DecisionCard.created_by == self.name)).all():
                obsolete_review = (any(o.get("horizon") == "future" for o in card.options)
                                   and not future_issues.intersection(card.issue_ids))
                if closed.intersection(card.issue_ids) or obsolete_review:
                    card.status = "outdated"
                    s.add(card)
                    selected = card.options[card.recommended] if card.recommended is not None else {}
                    exposure = selected.get("exposure")
                    if exposure:
                        supplier = selected["actions"][0].get("supplier_id")
                        latest = s.exec(select(RiskScore).where(RiskScore.entity_type == "supplier",
                            RiskScore.entity_id == supplier).order_by(RiskScore.id.desc()).limit(1)).first()
                        detail = f"The supporting finding for {exposure['supplier']} closed or changed."
                        prior = exposure.get("supplier_rating")
                        if prior and latest and latest.rating != prior:
                            detail = f"{exposure['supplier']} moved from {prior} to {latest.rating}."
                        withdrawn.append((card.id, detail + " The pending supply review was withdrawn."))
            s.commit()
        for card_id, detail in withdrawn:
            self.log("review_withdrawn", detail, data={"decision_id": card_id})

    def on_issue(self, event):
        if event.payload.get("kind") not in (IssueKind.COPIES_AT_RISK, IssueKind.HUMAN_CHECK):
            return
        with session() as s:
            issue = s.get(Issue, event.payload["issue_id"])
        if issue and self._refreshed.get(issue.id) == (trace.current_run_id(), issue.updated_at):
            return
        plan = load_plan()
        if issue and issue.type == "recovery_review":
            self._sample_followup(issue, plan)
            return
        if issue and issue.status != "resolved" and (relevant(issue) or (plan and issue.kind == IssueKind.COPIES_AT_RISK)):
            self._card(issue, plan, simulate(plan) if plan else {})

    def _sample_followup(self, issue, plan):
        with session() as db:
            option = sample_inquiry(db, issue, plan)
        if not option:
            return False
        self._save_card(issue, "Sample inquiry · " + issue.fingerprint, [option], 0, None, option["risk_note"],
                        option["evidence"], option["label"], option["label"])
        return True

    def _card(self, issue, plan, forecasts):
        if relevant(issue):
            option = regulatory_option(issue, plan)
            self._save_card(issue, "Future supply · " + issue.fingerprint, [option], 0, None,
                            option["risk_note"], option["evidence"], option["label"], option["label"])
            if issue.kind != IssueKind.COPIES_AT_RISK or not plan:
                return
        product = issue.product_id or (issue.impact or {}).get("product_id")
        parts = {issue.part_id} if issue.part_id else {p.component_id for p in all_rows(SupplierPartMap)
                                                       if issue.supplier_id and p.supplier_id == issue.supplier_id}
        products = [r for r in plan.editions if (r.product_id == product if product else
                    bool(parts.intersection(plan.bom.get(r.product_id, {}))))]
        for row in products:
            f = forecasts[row.product_id]
            options, recommended, due = options_for(issue, plan, f, row)
            selected = options[recommended]
            grades = {r.entity_id: r.grade for r in sorted(all_rows(RiskScore), key=lambda r: r.id)
                      if r.entity_id in {issue.supplier_id, issue.part_id}}
            reasoning = f"{issue.reason} Projected total: {f.projected_packed}; shortfall: {f.shortfall}. " + selected["risk_note"]
            reported = (issue.impact or {}).get("copies_at_risk")
            if reported is not None:
                reasoning += f" The originating finding estimates {reported} copies exposed."
            if grades:
                reasoning += " Risk grades: " + ", ".join(f"{key} {grades[key]}/6" for key in sorted(grades)) + "."
            title = f"{row.edition} · {issue.type.replace('_', ' ')} · {issue.part_id or issue.subject_id}"
            proof = issue.evidence + plan.evidence + [e for o in options for e in o["evidence"]]
            proof = list({(e["path"], e.get("locator", "")): e for e in proof}.values())
            headline = f"{row.edition}: {f.shortfall} copies short. {selected['label']}."
            alternate = f"{selected['label']}. {row.edition} projects a shortfall of {f.shortfall} copies."
            self._save_card(issue, title, options, recommended, due, reasoning, proof, headline, alternate)

    def _save_card(self, issue, title, options, recommended, due, reasoning, proof, headline, alternate):
        selected = options[recommended]
        with session() as s:
            previous = next((c for c in s.exec(select(DecisionCard).where(DecisionCard.created_by == self.name)
                            .order_by(DecisionCard.id.desc())) if issue.id in c.issue_ids and c.title == title), None)
            if previous and previous.status == "rejected" and previous.recommended is not None:
                old = previous.options[previous.recommended]
                if (previous.evidence == proof and previous.reasoning == reasoning and
                        all(old.get(k) == selected.get(k) for k in ("actions", "cost_eur", "copies_gained"))):
                    return
            if (previous and previous.status != "outdated" and len(previous.options) == len(options)
                    and all(same_review_option(a, b) for a, b in zip(previous.options, options))
                    and previous.reasoning == reasoning and previous.evidence == proof
                    and previous.recommended == recommended and parse_datetime(previous.decide_by) == due):
                return
            wording = [headline, alternate]
            try:
                choice = llm.complete("\n".join(wording), system="Return the clearest of these two headlines verbatim.",
                                      agent=self.name, task="planner.wording")
                summary = choice if choice in wording else headline
            except llm.LLMError:
                summary = headline
            card = DecisionCard(issue_ids=[issue.id], title=title, summary=summary,
                                problem=issue.summary, reasoning=reasoning, evidence=proof, options=options,
                                recommended=recommended, approver=" + ".join(selected["approvers"]),
                                approver_reason=f"Customer approval matrix on {selected.get('currency', 'EUR')} {selected['approval_value_eur']} "
                                                f"for the selected action.",
                                needs_approval=selected["needs_approval"], decide_by=due, created_by=self.name)
            # Wording logs through a separate connection. Claim only after that call returns.
            s.execute(text("BEGIN IMMEDIATE"))
            if previous:
                s.execute(update(DecisionCard).where(
                    DecisionCard.id == previous.id, DecisionCard.status == "proposed").values(status="outdated"))
            auto = (not card.needs_approval and selected["available"] and bool(selected["actions"])
                    and not already_requested(s, selected, card))
            if auto:
                card.status, card.chosen_option, card.decided_by, card.decided_at = "approved", recommended, "policy", utcnow()
            s.add(card)
            s.commit()
            s.refresh(card)
        self.log("decision_created", summary, proof, {"decision_id": card.id, "issue_id": issue.id})
        self.emit(events.DECISION_CREATED, {"decision_id": card.id})
        if auto:
            self.emit(events.DECISION_APPROVED, {"decision_id": card.id, "option": recommended, "by": "policy"})

    def on_decision_approved(self, event):
        from .planner_queue import current_option

        with session() as s:
            card = s.get(DecisionCard, event.payload["decision_id"])
            if not card or card.created_by != self.name or card.status != "approved":
                return
            selected = card.options[card.chosen_option]
            if not selected["actions"]:
                card.status = "executed"
                s.add(card)
                s.commit()
                return
            exists = s.exec(select(OutboxMessage).where(OutboxMessage.decision_id == card.id)).first()
            expired = not exists and not paid_window_open(selected)
            managed = bool(selected.get("product_id") or selected.get("horizon") == "future")
            changed = not exists and not expired and managed and current_option(s, card, card.chosen_option) is None
            if expired or changed:
                card.status = "outdated"
                s.add(card)
                s.commit()
        if expired:
            self.log("authorization_expired", "The quoted service expired before dispatch. Request current terms.",
                     data={"decision_id": card.id})
            return
        if changed:
            self.log("authorization_changed", "The supporting evidence or assigned signer changed before dispatch.",
                     data={"decision_id": card.id})
            self.emit(events.PLANNER_RECHECK, {"decision_id": card.id})
            return
        review = next((a for a in selected["actions"] if a["type"] == "human_review"), None)
        if review:
            self.raise_issue(type="recovery_review", key=review_key(review),
                             kind=IssueKind.HUMAN_CHECK, severity=4, summary=selected["label"][:160],
                             product_id=review["product_id"], part_id=review["part"],
                             reason=f"{card.approver}: {selected['risk_note']}",
                             supplier_id=review.get("supplier_id", ""),
                             impact={**({"horizon": "future", "owner": card.approver, "note": selected.get("review_brief", "")} if selected.get("horizon") else {}),
                                     "product_id": review["product_id"], "copies_at_risk": review["copies_at_risk"],
                                     "due_by": card.decide_by.isoformat() if card.decide_by else None},
                             evidence=[{"path": f"decisions/{card.id}", "locator": f"approved option {card.chosen_option}"},
                                       *selected["evidence"]])
            with session() as s:
                dispatched = s.get(DecisionCard, card.id)
                dispatched.status = "executed"
                s.add(dispatched)
                s.commit()
            return
        if not exists:
            for action in selected["actions"]:
                if action["type"] == "email":
                    self.emit(events.EMAIL_REQUESTED, {**action, "issue_id": card.issue_ids[0], "decision_id": card.id})
            self.log("handoff", "Requested Chaser dispatch; awaiting supplier evidence.", data={"decision_id": card.id})
        self.emit(DISPATCH_CHECK, {"decision_id": card.id})

    def on_dispatch_checked(self, event):
        with session() as s:
            card = s.get(DecisionCard, event.payload["decision_id"])
            sent = s.exec(select(OutboxMessage).where(OutboxMessage.decision_id == card.id,
                          OutboxMessage.status.in_(["sent", "replied"]))).first()
            if sent and card.status == "approved":
                card.status = "executed"
                s.add(card)
                s.commit()

    def on_decision_rejected(self, event):
        self.log("decision_rejected", "Closed without dispatch.", data={"decision_id": event.payload["decision_id"]})
