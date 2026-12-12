from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from backend import system
from backend.agents.profiler import ProfilerAgent
from backend.app.main import app
from backend.core import events, observability, store, trace
from backend.core.benchmarks import BenchmarkStore
from backend.core.config import REPO_ROOT
from backend.core.coordinator import Coordinator
from backend.core.models import (
    DiscrepancyRootCause, GoodsReceipt, InboxMessage, OrderConfirmation, OutboxMessage,
    PurchaseOrder, Supplier, SupplierProfile,
)


def test_anonymous_cohorts_are_replaceable_and_ignore_missing_observations():
    store = BenchmarkStore()
    store.ingest_tenant_metrics("Alpha", [{"category": "Boards", "reply_hours": 7}])
    store.ingest_tenant_metrics("Alpha", [{"category": "Boards", "reply_hours": 1, "email": "private"}])
    store.ingest_tenant_metrics("Beta", [
        {"category": "Boards", "reply_hours": 3, "on_time_pct": 85, "supplier_id": "SUP-TEST"},
        {"category": "Packaging", "reply_hours": 18},
    ])
    boards = store.market_average("Boards")
    assert boards["reply_hours"] == 2 and boards["suppliers"] == 2
    assert boards["sample_sizes"]["on_time_pct"] == 1 and boards["on_time_pct"] == 85
    assert boards["avg_slip_days"] is None
    assert store.market_average()["reply_hours"] == 3
    for private in ("SUP-TEST", "private", "Alpha", "Beta"):
        assert private not in str(vars(store))


def test_split_receipts_ambiguous_confirmations_first_replies_and_fault_gate():
    bus = Coordinator()
    ProfilerAgent(bus)
    updates = []
    bus.subscribe(events.PROFILE_UPDATED, "test", updates.append)
    day = date(2026, 12, 4)
    line = dict(supplier_id="S", po_number="P", po_line=1, material_id="M")
    late = dict(line, po_line=2)
    sent = datetime(2026, 12, 1, tzinfo=timezone.utc)
    store.add_all([
        Supplier(supplier_id="S", contact_email="main@test", contact_name="Pat"),
        PurchaseOrder(**line, quantity=10),
        OrderConfirmation(**line, delivery_date=day),
        GoodsReceipt(**line, gr_number="1", gr_date=day, qty_received=6),
        GoodsReceipt(**line, gr_number="2", gr_date=day + timedelta(days=2), qty_received=4),
        GoodsReceipt(**dict(line, supplier_id="Other"), gr_number="X", gr_date=day, qty_received=4),
        PurchaseOrder(**late, quantity=5),
        OrderConfirmation(**late, delivery_date=day),
        OrderConfirmation(**late, delivery_date=day + timedelta(days=5)),
        GoodsReceipt(**late, gr_number="3", gr_date=day, qty_received=5),
        OutboxMessage(id=1, supplier_id="S", sent_at=sent),
        InboxMessage(supplier_id="S", received_at=sent + timedelta(hours=5), outbox_id=1),
        InboxMessage(supplier_id="S", received_at=sent + timedelta(hours=2), outbox_id=1),
        InboxMessage(supplier_id="S", received_at=sent - timedelta(hours=1), outbox_id=1),
        DiscrepancyRootCause(key="carrier", supplier_id="S", root_cause="carrier_delay"),
        DiscrepancyRootCause(key="stale", supplier_id="S", root_cause="acme_stale_po", impacts_profile=True),
    ])
    bus.emit(events.REPLY_RECEIVED)
    bus.emit(events.TRUTH_UPDATED)
    bus.run_until_idle()
    assert len(updates) == 1
    profile, = store.all_rows(SupplierProfile)
    assert profile.avg_slip_days == 2 and profile.metrics["timed_lines"] == 1
    assert profile.on_time_pct == 0 and profile.quantity_accuracy_pct == 100
    assert profile.reply_hours == 2 and profile.metrics["threads"] == 1
    assert profile.discrepancy_count == 2 and profile.fault_count == 0
    assert profile.reliability_score is None
    store.add_all([DiscrepancyRootCause(key="fault", supplier_id="S", root_cause="supplier_fault",
                                        impacts_profile=True)])
    bus.emit(events.ROOT_CAUSE_ATTRIBUTED)
    bus.run_until_idle()
    profile, = store.all_rows(SupplierProfile)
    assert profile.fault_count == 1 and profile.reliability_score < 50
    assert len(updates) == 2


def test_acme_profiles_and_reviewed_tactics_survive_recomputation():
    result = system.run_full(data_root=REPO_ROOT / "challenge/acme-data")
    assert result["failures"] == []
    client = TestClient(app)
    prefix = "/api/profiles"
    profiles = client.get(prefix + "/suppliers").json()["data"]
    assert len(profiles) == 6 and all(p["reply_hours"] is None for p in profiles)
    assert sum(p["metrics"]["confirmations"] for p in profiles) >= 500
    assert sum(p["metrics"]["receipts"] for p in profiles) >= 800
    path = prefix + "/suppliers/SUP-0019"
    profile = client.get(path).json()["data"]
    assert profile["contacts"][0]["name"] == "Chen Jie"
    assert profile["contacts"][0]["tone"] == "deadline-driven"
    assert profile["metrics"]["benchmark_metric"] == "avg_slip_days"
    assert profile["metrics"]["benchmark_sample_size"] > 50
    assert 0 < profile["on_time_pct"] < 100
    cohorts = client.get(prefix + "/benchmarks").json()["data"]
    assert cohorts["global"]["suppliers"] == 6
    assert cohorts["categories"]["Electronics"]["suppliers"] == 2
    assert "SUP-0019" not in repr(cohorts)
    customer = client.get(prefix + "/customer").json()["data"]
    assert "Felix Brunner" in customer["preferences"]
    assert "Category Lead Castings" in customer["guardrails"]["vacant_roles"]
    tactic = {"strategy": "Request cost breakdown", "worked": True}
    assert client.post(path + "/strategy", json={**tactic, "contact_email": "wrong"}).status_code == 404
    assert client.post(path + "/strategy", json={**tactic, "strategy": "  "}).status_code == 422
    assert client.post(path + "/strategy", json=tactic).json()["data"]["worked_strategies"] == [tactic["strategy"]]
    assert client.post(path + "/strategy", json={**tactic, "worked": False}).status_code == 200
    assert any(s["name"] == "tactic_outcome" and s["value"] == 0 for s in observability.recent_scores())
    assert any(log.detail == "negotiation-tactics" for log in trace.recent(agent="observability"))
    assert system.emit(events.ROOT_CAUSE_ATTRIBUTED, {})["failures"] == []
    updated = client.get(path).json()["data"]
    assert updated["contacts"][0]["worked_strategies"] == []
    assert updated["contacts"][0]["avoid_strategies"] == [tactic["strategy"]]
    assert updated["negotiation_difficulty"] == 100
