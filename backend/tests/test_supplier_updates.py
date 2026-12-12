"""Supplier notices are buyer evidence. Neither SAP nor acknowledgment rows are revised."""
from datetime import date

import pytest

from backend.agents import supplier_updates
from backend.core import models as m, store


SUPPLIER = "SUP-0100"
ROOT = f"suppliers/{SUPPLIER}_Metal"
SCHEDULE = f"{ROOT}/order_confirmations/revised_schedule_W50.csv"
NOTICE = f"{ROOT}/notices/Lead_time_notice_2026-12-12.pdf"
RULE = ("AA-10 Rotor 63 天 / days 77 天 / days 2027-01-01\n"
        "For purchase orders placed from 2027-01-01 our lead time for AA-10 is\n"
        "therefore 77 days instead of 63. Purchase orders already confirmed keep their confirmed dates.")
OLD, NEW = date(2027, 2, 3), date(2027, 2, 15)
ROW = dict(customer_po="987", item="10", part_no="P-A", qty="45000",
           confirmed_old=str(OLD), confirmed_new=str(NEW), remark="capacity re-planning")
LINE = dict(po_number="987", po_line=1, material_id="P-A", supplier_id=SUPPLIER, quantity=45000)


def sheet(*rows):
    return m.Document(kind="table", path=SCHEDULE, extracted={"rows": rows or [ROW]})


def order(**kwargs):
    return m.PurchaseOrder(**{**LINE, "source": "sap.csv", "promised_date": NEW, "status": "open", **kwargs})


def confirmation(**kwargs):
    return m.OrderConfirmation(**{**LINE, "source": "oa.pdf", "confirmation_id": "OA1",
                                  "delivery_date": OLD, **kwargs})


def notice(text=RULE):
    return m.Document(kind="notice", path=NOTICE, supplier_id=SUPPLIER, text=text)


def mapping(part="P-A", confidence=1.0):
    return [m.Alias(kind="part", alias="AA-10", canonical_id=part, confidence=confidence, source="oa.pdf"),
            m.SupplierPartMap(supplier_id=SUPPLIER, component_id=part, source="map.csv", lead_time_days=77)]


def report():
    with store.session() as db:
        item, = supplier_updates.reports(db)
        assert not db.new and not db.dirty
        return item


def test_new_sap_promise_requires_reissued_confirmation_without_double_slip():
    store.add_all([sheet(), order(), confirmation()])
    result = report()
    assert result["status"] == "confirmation_pending"
    assert result["supplier_item"] == 10 and result["po_line"] == 1 and result["match"] == "scaled"
    assert result["delta_days"] == 12 and result["quantity"] == 45000
    assert result["sap_promised"] == str(NEW) and result["oa_delivery"] == str(OLD)
    assert result["evidence"] == [SCHEDULE, "sap.csv", "oa.pdf"]
    with store.session() as db:
        alert, = supplier_updates.opportunities(db)
        assert alert["reason"] == "revised_schedule" and alert["buyer_approval_required"]
    assert store.all_rows(m.PurchaseOrder)[0].promised_date == NEW
    assert store.all_rows(m.OrderConfirmation)[0].delivery_date == OLD
    store.add_all([confirmation(delivery_date=NEW)])
    assert report()["status"] == "aligned"
    with store.session() as db:
        assert list(supplier_updates.opportunities(db)) == []


def test_exact_line_and_latest_schedule_replace_prior_source():
    store.add_all([sheet(), order(promised_date=OLD), confirmation(),
                   sheet(dict(ROW, item="1", confirmed_new="2027-02-20"))])
    result = report()
    assert result["match"] == "exact" and result["status"] == "sap_pending"
    assert result["delta_days"] == 17 and result["confirmed_new"] == "2027-02-20"
    store.add_all([m.PortalFile(path=SCHEDULE, removed=True)])
    with store.session() as db:
        assert not supplier_updates.reports(db)


@pytest.mark.parametrize("changes", [
    "ambiguous", "no_oa", "conflicting_oa", "wrong_quantity", "wrong_part",
    "wrong_supplier", "wrong_old_date", "cancelled", "invalid_date", "duplicate_item",
])
def test_unresolved_schedule_does_not_assign_a_line(changes):
    rows = [sheet(), order(), confirmation()]
    if changes == "ambiguous":
        rows.extend([order(po_line=10), confirmation(po_line=10)])
    elif changes == "no_oa":
        rows.pop()
    elif changes == "conflicting_oa":
        rows.append(confirmation(confirmation_id="OA2", delivery_date=NEW))
    elif changes == "wrong_quantity":
        rows.append(order(quantity=47000))
    elif changes == "wrong_part":
        rows.append(confirmation(material_id="P-B"))
    elif changes == "wrong_supplier":
        rows.append(order(supplier_id="SUP-0111"))
    elif changes == "wrong_old_date":
        rows.append(confirmation(delivery_date=date(2027, 2, 1)))
    elif changes == "cancelled":
        rows.append(order(status="cancelled"))
    elif changes == "invalid_date":
        rows.append(sheet(dict(ROW, confirmed_new="2027-02-31")))
    elif changes == "duplicate_item":
        rows.append(sheet(ROW, dict(ROW, confirmed_new="2027-02-28")))
    store.add_all(rows)
    result = report()
    assert result["match"] == "unresolved" and result["po_line"] is None
    assert result["status"] == "review" and result["blockers"]


def test_dated_new_order_rule_uses_only_trusted_alias_and_keeps_confirmed_promises():
    store.add_all([notice(), *mapping(), order(), confirmation()])
    result = report()
    assert result["status"] == "planning_change" and result["scope"] == "new_orders_only"
    assert result["part_id"] == "P-A" and result["effective_from"] == "2027-01-01"
    assert (result["old_days"], result["new_days"], result["master_days"]) == (63, 77, 77)
    assert result["delta_days"] == 14 and result["evidence"] == [NOTICE, "map.csv", "oa.pdf"]
    assert store.all_rows(m.OrderConfirmation)[0].delivery_date == OLD
    assert store.all_rows(m.PurchaseOrder)[0].promised_date == NEW
    with store.session() as db:
        item, = supplier_updates.opportunities(db)
        assert item["reason"] == "lead_time_notice"


@pytest.mark.parametrize("case", ["fuzzy_alias", "two_parts", "table_conflict", "no_exception", "two_rules"])
def test_notice_ambiguity_stays_a_buyer_review(case):
    links, text = mapping(), RULE
    if case == "fuzzy_alias":
        links = mapping(confidence=.8)
    elif case == "two_parts":
        links.extend(mapping(part="P-B"))
    elif case == "table_conflict":
        text = text.replace("77 天", "88 天")
    elif case == "no_exception":
        text = text.split("Purchase orders already")[0]
    elif case == "two_rules":
        text += " " + RULE.replace("77 days", "88 days")
    store.add_all([notice(text), *links])
    result = report()
    assert result["status"] == "review" and result["scope"] == "unverified"
    assert result["blockers"]
