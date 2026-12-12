"""Small independent receiving examples with a decoy line and two product plans."""
from copy import deepcopy
from types import SimpleNamespace
import pytest

from backend.agents import handoff
from backend.core import intake
from backend.core.atlas import price_notices
from backend import system


def order(number, qty, *, line=1, vendor="V", receipts=None):
    return dict(supplier_id=vendor, supplier="Supplier", number=number, buyer="Buyer", line=line,
        quantity=qty, source="orders.csv", order_date="2026-03-01", status="open",
        receipts=receipts or [], confirmations=[dict(supplier_id=vendor, quantity=qty, id="ack",
        date="2026-03-08", note="supplier part A-1", source="ack.pdf")])


def part(code, qty, ref):
    return dict(id=code, name=code, lots=[dict(source="stock.csv")], orders=[order(code, qty)],
        inbound=[dict(id="SHIP-"+code, reference=ref, mode="road", supplier_id="V", note="",
                      eta="2026-03-07", orders=[code], source="open.csv", status="in_transit")])


def receipt(key, qty, vendor="V"):
    return dict(id=key, date="2026-02-11", quantity=qty, supplier_id=vendor, source="receipt.csv")


@pytest.fixture
def pilot():
    details = dict(as_of="2026-03-05", first_shortage_date="2026-03-10",
                   parts=[dict(part="R", on_hand=200), dict(part="C", on_hand=82)])
    fc = SimpleNamespace(details=details, shortfall=18, limiting_part="C")
    bom = [dict(part="R", quantity=1), dict(part="C", quantity=1)]
    parts = [part("R", 42, "AAAA1234567"), part("C", 30, "truck")]
    parts[1]["orders"].append({**order("old", 41, receipts=[receipt("a",30),receipt("b",11)]),
                                "order_date":"2026-01-10"})
    return dict(parts=parts, products=[dict(bom=bom, plan=plan, forecast=fc) for plan in [30,70]])


def test_handoff_late_or_ambiguous_orders_are_not_proof(pilot):
    f = handoff.build(pilot, "AAAA1234567")
    assert f["focus"]["alias"] == "A-1" and f["focus"]["gap"] == 0
    assert f["priority"]["gap"] == 18 and f["priority"]["posted"] == 0
    assert [s["remaining"] for s in f["precedent"]["steps"]] == [11,0]
    invalid = deepcopy(pilot)
    invalid["parts"][1]["orders"][0]["confirmations"][0]["date"] = "2026-04-04"
    assert handoff.build(invalid, "AAAA1234567")["priority"] is None
    invalid = deepcopy(pilot)
    invalid["parts"][1]["orders"][0]["confirmations"][0]["supplier_id"] = "OTHER"
    assert handoff.build(invalid, "AAAA1234567")["priority"] is None
    pilot["parts"][0]["orders"].append(order("R", 100, line=2))
    assert handoff.build(pilot,"AAAA1234567") is None


def test_rechecks_on_change_without_granting_stock_credit(monkeypatch, pilot):
    monkeypatch.setattr(handoff, "snapshot", lambda: pilot)
    handoff.prepare(dict(reference="AAAA1234567"))
    pilot["parts"][1]["orders"][0]["receipts"] = [receipt("r", 5),receipt("r", 5),receipt("x",14,"OTHER")]
    # Use the registered handler without invoking unrelated agents.
    agent = next(agent for agent in system._agents if isinstance(agent,handoff.DockAgent))
    agent.recheck(None)
    priority = handoff.latest_watch()["plan"]["priority"]
    assert priority["posted"] == 5 and priority["remaining"] == 25
    assert priority["gap"] == 18
    pilot["products"][0]["forecast"].details["parts"][1]["on_hand"]=101
    agent.recheck(None)
    assert handoff.latest_watch()["plan"]["priority"] is None


def test_intake_never_trusts_a_model_identifier(monkeypatch, tmp_path):
    monkeypatch.setattr(intake,"BACKEND_ROOT",tmp_path)
    (tmp_path/"data").mkdir()
    (tmp_path/"data"/"walter-intake").touch()
    monkeypatch.setattr(intake.subprocess, "run", lambda *a, **kw: SimpleNamespace(
        stdout='{"reference":"FAKE2222222","checks":["paperwork"]}'))
    assert intake.extract("ABCD1234567 or ABCD1234568") is None
    result = intake.extract("Your paperwork for ABCD1234567")
    assert result == dict(reference="ABCD1234567",engine="Local rules",checks=["paperwork"])


def test_price_notices_respect_vendor_material_and_date():
    def notice(amount, stamp):
        return SimpleNamespace(supplier_id='V', source="list.xlsx", extracted={"rows":[dict(
            material="R", current_price="2.95", new_price=amount,valid_from=stamp,currency="EUR")]})
    prices=price_notices([notice(4,"2026-03-01"),notice(3,"2026-01-01"),notice("nan","2026-05-01")],
                         {"R":{"name":"Rotor"}})
    assert prices["V","R"]["price"]==4
