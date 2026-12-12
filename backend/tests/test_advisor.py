"""One buyer workflow across mail, review, allocations, receipts and the next cycle."""
from datetime import timedelta
from unittest.mock import Mock, patch

from backend import system
from backend.app import main
from backend.core import bids, config, events, models as m, store
from backend.tests.test_rounds import BUYER, S1, S2, client, _open, _post, _reply, _send, _verify

ADVISOR = "/api/sourcing/advisor/X"
MONITOR = "/api/sourcing/opportunities"
RELEASE = "/api/sourcing/releases"
SCENARIO = dict(parts={"X": {"annual_units": 52000, "current_landed": {
    S1: dict(unit_price=10, currency="EUR", source="accounting")}}}, annual_revenue_eur=1000000)


def test_integrated_advisor_to_settled_receipt_and_next_cycle(client):
    initial = _post(client, ADVISOR, **SCENARIO)
    assert not initial["savings"] and not initial["reviews"]
    assert initial["option"]["inquiry"]["part_id"] == "X"
    url = _open(client)
    _verify(client, url, _send(client, url, S1), 10)
    _verify(client, url, _send(client, url, S2), 9)
    now = _post(client, ADVISOR, **SCENARIO)
    assert now["roadmap"]["requests"][0]["inquiry"] is None
    second = next(s for s in now["reviews"][0]["suppliers"] if s["supplier_id"] == S2)
    assert second["move"] == "counter"
    counter = second["counter"]
    checked = _verify(client, url, _send(client, url, S2, counter), 8)
    _post(client, url + "/close", **BUYER, reason="Review release before allocation",
          preferred_inbox_id=checked["recommendation"]["inbox_id"],
          outcomes=[dict(supplier_id=S2, strategy=counter["strategy"], worked=True)])
    ready = _post(client, ADVISOR, **SCENARIO)
    assert not ready["reviews"]
    plan = next(p for p in ready["roadmap"]["alternatives"] if p["status"] == "buyer_review")
    assert [c["months"] for c in plan["checkpoints"]] == [3, 6, 12]
    assert plan["checkpoints"][-1]["projected_margin_delta_pp"] > 0
    assert ready["savings"] == [] and not store.all_rows(m.GoodsReceipt)
    assert len(store.all_rows(m.PurchaseOrder)) == 1

    # A separate posted order and Quality/Finance settlement arrive after buyer review.
    ids = dict(po_number="N", po_line=2, supplier_id=S2, material_id="X")
    store.add_all([m.PurchaseOrder(**ids, quantity=100),
                   m.GoodsReceipt(**ids, gr_number="GR", gr_date=bids.today(), qty_received=100)])
    basis = dict(po_number="N", po_line=2, supplier_id=S2, part_id="X", baseline_landed_unit_eur=10,
                 projected_landed_unit_eur=8, projected_transition_eur=0, baseline_ref="accounting",
                 projection_ref="approved order", approved_by="Finance", approved_on=str(bids.today()),
                 capacity_units=100, capacity_ref="capacity certificate")
    _post(client, "/api/sourcing/savings", **basis)
    assert client.get(ADVISOR).json()["data"]["receipt_counts"]["needs_settlement"] == 1
    entry = dict(gr_number="GR", received_units=100, accepted_units=99, invoice_line_ref="I",
                 goods_eur=740, freight_eur=35, duty_insurance_eur=25, quality_cost_eur=10, transition_eur=0,
                 freight_ref="F", quality_release_ref="Q", finance_ref="booked EUR",
                 reviewed_by="Controller", reviewed_on=str(bids.today()), matched_revenue_eur=2000, revenue_ref="R")
    _post(client, "/api/sourcing/savings", **basis, settlement=entry)
    store.dispose_engine()
    system._bus = None
    after = _post(client, ADVISOR, **SCENARIO)
    assert after["receipt_counts"]["settled"] == 1
    row, = after["savings"]
    assert row["realized_eur"] == 180 and row["variance_eur"] == -20 and row["margin_delta_pp"] == 9
    assert counter["strategy"] in _post(client, _open(client) + "/advice", supplier_id=S2)["playbook"][0]


def test_promised_date_rollover_replaces_action_once_no_duplicate_mail(client, monkeypatch):
    today = bids.today()
    promised = today + timedelta(days=3)
    url = _open(client)
    row = _send(client, url, S1)
    _reply(client, row, 0, custom=f"We will reply by {promised}. FOB only.")
    scan = _post(client, MONITOR + "/refresh")
    action, = [a for a in scan["opportunities"] if a["reason"] == "wait"]
    assert action["due_on"] == str(promised) and action["owner"] == "Procurement"
    monkeypatch.setattr(bids, "today", lambda: promised + timedelta(days=1))
    changed = _post(client, MONITOR + "/refresh")
    assert action["id"] in changed["last_change"]["revised"]
    assert any(a["id"] == action["id"] and a["reason"] == "clarify" for a in changed["opportunities"])
    assert _post(client, MONITOR + "/refresh")["last_change"] == changed["last_change"]
    assert len(store.all_rows(m.OutboxMessage)) == 1


def test_timer_recovers_after_outage_and_mock_has_no_clock(client, monkeypatch):
    with patch.object(system, "emit") as emit:
        main._strategy_loop(Mock())
        emit.assert_not_called()
        monkeypatch.setenv("MOCK_MODE", "false")
        monkeypatch.setenv("STRATEGY_REFRESH_INTERVAL_MIN", "2")
        config.reset_settings()
        stop = Mock()
        stop.is_set.return_value = False
        stop.wait.side_effect = [False, True]
        emit.side_effect = [RuntimeError("test error"), {}]
        main._strategy_loop(stop)
        assert emit.call_count == 2 and emit.call_args.args[0] == events.STRATEGY_REFRESH_REQUESTED
        assert stop.wait.call_args.args == (120,)
        assert client.get(MONITOR).json()["data"]["state"] == "stale"
        assert client.post(MONITOR + "/refresh?mock=1").status_code == 409
        assert client.get(MONITOR + "?mock=1").json()["data"]["interval_minutes"] == 0


def _change():
    store.add_all([m.EngineeringChange(change_id="ECN-7", child_id="X", rev_new="D", rev_old="C",
                                       effective_from=bids.today(), source="engineering.pdf")])


def _signed():
    return dict(part_id="X", supplier_id=S2, change_id="ECN-7", revision="D", decision="released",
                recorded_by="QA", decision_on=str(bids.today()), record_ref="signed release",
                drawing_ref="drawing", supplier_confirmation_ref="confirm", engineering_ref="approval",
                ppap_ref="part submission", quality_ref="release sheet")


def test_revision_requires_separate_release_and_can_be_held_again(client):
    _change()
    url = _open(client)
    _verify(client, url, _send(client, url, S2), 8)

    def approved():
        review = _post(client, ADVISOR, **SCENARIO)
        return [p for p in review["roadmap"]["alternatives"] if p["status"] == "buyer_review"]

    assert not approved()
    for change in (dict(revision="C"), dict(quality_ref=" "), dict(decision_on=str(bids.today()+timedelta(days=1))),
                   dict(supplier_id="unknown"), dict(ppap_ref=None)):
        _post(client, RELEASE, 422, **{**_signed(), **change})
    first = _post(client, RELEASE, **_signed())
    assert first["id"] == _post(client, RELEASE, **_signed())["id"]
    assert approved()
    _post(client, RELEASE, 422, **dict(_signed(), recorded_by="Other"))
    _post(client, RELEASE, **dict(_signed(), decision="held", record_ref="unresolved defect"))
    assert not approved()
    assert [x["decision"] for x in client.get(RELEASE + "/X").json()["data"]] == ["held", "released"]


def test_tooling_and_supplier_claims_cannot_release_an_allocation(client):
    _change()
    url = _open(client)
    row = _send(client, url, S2)
    inbox = _reply(client, row, 0, custom="Our offer applies to drawing revision C. We have not received the revision D "
           "drawing. A new tool insert will take four weeks. The tool insert cost is USD 18,000.")
    review = _post(client, ADVISOR, **SCENARIO)
    assert review["next_actions"][0]["reason"] == "engineering"
    assert any(a["reason"] == "tooling" and "18,000" in a["action"] for a in review["next_actions"])
    assert any("fx.USD" in a["missing"] for a in review["next_actions"])
    _post(client, RELEASE, 422, **_signed())
    _post(client, RELEASE, **dict(_signed(), tooling_ref="signed disposition", tooling_inbox_id=inbox))
    assert not any(p["status"] == "buyer_review" for p in _post(client, ADVISOR, **SCENARIO)["roadmap"]["alternatives"])
    assert client.get("/api/sourcing/advisor/UNKNOWN").status_code == 404
    assert client.post(ADVISOR, json={"change_parts": ["Z"]}).status_code == 422


def test_engineering_transmittal_allows_request_but_never_releases_tooling(client):
    _change()
    url = _open(client)
    row = _send(client, url, S2)
    inquiry = "Our offer applies to drawing revision C. We have not received the revision D drawing."
    inbox = _reply(client, row, 0, custom=inquiry)
    _post(client, url + "/invite", 409, supplier_id=S2)
    issued = dict(part_id="X", supplier_id=S2, change_id="ECN-7", revision="D", decision="drawing_issued",
                  recorded_by="Engineering", decision_on=str(bids.today()), record_ref="issued",
                  drawing_ref="drawing", engineering_ref="external transmittal", response_to_inbox_id=inbox)
    _post(client, RELEASE, 422, **dict(issued, supplier_id=S1))
    _post(client, RELEASE, 422, **dict(issued, engineering_ref=None))
    record = _post(client, RELEASE, **issued)
    advice = _post(client, ADVISOR, **SCENARIO)
    supplier = next(s for s in advice["reviews"][0]["suppliers"] if s["supplier_id"] == S2)
    assert supplier["drawing_record_id"] == record["id"] and supplier["move"] == "clarify"
    assert any(a["reason"] == "quality" and "ppap_ref" in a["missing"] for a in advice["next_actions"])
    resumed = _send(client, url, S2)
    assert "controlled drawing issued separately" in resumed["body"]
    _reply(client, resumed, 0, custom=inquiry)
    _post(client, url + "/invite", 409, supplier_id=S2)


def test_open_draft_review_and_approval_refresh_opportunities_without_timer(client):
    def move():
        rows = client.get(MONITOR).json()["data"]["opportunities"]
        return next(r["reason"] for r in rows if r.get("case_id") and r["supplier_id"] == S1)

    url = _open(client)
    assert move() == "invite"
    row = _post(client, url + "/invite", supplier_id=S1)
    assert move() == "review_draft"
    _post(client, f"/api/chaser/drafts/{row['id']}/review", **BUYER, action="approve")
    assert move() == "wait"


def test_fresh_engineering_change_blocks_approval_of_stale_draft(client):
    url = _open(client)
    row = _post(client, url + "/invite", supplier_id=S1)
    store.add_all([m.EngineeringChange(change_id="ECN-9", child_id="X", rev_new="E", rev_old="D",
                                       effective_from=bids.today() + timedelta(days=7), source="new.pdf")])
    path = f"/api/chaser/drafts/{row['id']}/review"
    response = client.post(path, json={**BUYER, "action": "approve"})
    assert response.status_code == 409 and "ECN-9" in response.text
    assert store.all_rows(m.OutboxMessage)[0].status == "draft"
    _post(client, path, **BUYER, action="reject")


def test_planning_notice_cutover_respects_quotes_and_existing_orders(client):
    notice = dict(supplier_id=S1, kind="lead_time_notice", status="planning_change", part_id="X",
                  effective_from=str(bids.today() + timedelta(days=1)), old_days=25, new_days=39,
                  evidence=["notice.pdf"])
    with patch("backend.agents.supplier_updates.reports", return_value=[notice]):
        def supplier_lead(weeks):
            part = dict(SCENARIO["parts"]["X"], ramp_weeks=weeks)
            option = _post(client, "/api/sourcing/optimize", parts={"X": part})["options"][0]
            scenario = next(p for p in option["proposals"] if p["allocation"][S2] == 52000)
            return scenario["current_terms"][0]["lead_days"]
        assert supplier_lead(0) == 25
        assert supplier_lead(1) == 39
        assert next(s for s in store.all_rows(m.SupplierPartMap) if s.supplier_id == S1).lead_time_days == 25
        assert store.all_rows(m.PurchaseOrder)[0].promised_date is None


def test_tooling_survives_later_quote_without_ecn_and_requires_matching_ref(client):
    url = _open(client)
    row = _send(client, url, S2)
    inbox = _reply(client, row, 0, custom="The tool insert cost is USD 18,000.")
    _verify(client, url, _send(client, url, S2), 8)
    part = dict(SCENARIO["parts"]["X"], tooling_eur=16000, ramp_weeks=10)
    disposition = dict(inbox_id=inbox, engineering_ref="engineering", finance_ref="fx", quality_ref="PPAP")

    def cleared(proof):
        response = _post(client, ADVISOR, parts={"X": dict(part, tooling_dispositions={S2: proof})})
        return [r for r in response["roadmap"]["alternatives"] if r["status"] == "buyer_review"]

    assert not cleared(dict(disposition, inbox_id=inbox+1))
    assert cleared(disposition)


def test_planned_switch_crosses_engineering_change(client):
    url = _open(client)
    _verify(client, url, _send(client, url, S2), 8)
    store.add_all([m.EngineeringChange(change_id="ECN-9", child_id="X", rev_new="E", rev_old="D",
                                       effective_from=bids.today() + timedelta(days=28), source="new.pdf")])
    result = _post(client, ADVISOR, **SCENARIO)
    assert not any(a["status"] == "buyer_review" for a in result["roadmap"]["alternatives"])
    switched = next(p for p in result["option"]["proposals"] if p["allocation"][S2] == 52000)
    assert switched["net_12m_eur"] is None and switched["lead_days_saved"] is None
    assert any("ECN-9" in b for b in switched["blockers"])


def test_scans_scale_past_joint_allocation_limit_without_losing_watched_part(client):
    store.add_all([m.Product(product_id="FG", weekly_plan_qty=1000)] +
                  [m.BomLine(parent_id="FG", child_id=f"U{i}") for i in range(9)] +
                  [m.SupplierPartMap(component_id=f"U{i}", supplier_id=sid, share=float(sid == S1),
                                     unit_price=price, lead_time_days=15, currency="EUR")
                   for i in range(9) for sid, price in [(S1, 10), (S2, 8)]])
    assert client.get("/api/sourcing/optimize").status_code == 422
    _post(client, "/api/sourcing/watch/X", inputs=SCENARIO, owner="Eva", source="budget",
          valid_until=str(bids.today()))
    scan = _post(client, MONITOR + "/refresh")
    assert scan["state"] == "current"
    assert {"U5/cost", "X/watch/blocked"} <= {r["id"] for r in scan["opportunities"]}
    story = client.get("/api/profiles/materials/X/activity").json()["data"]
    assert any(e["action"] == "watch" for e in story["timeline"])
