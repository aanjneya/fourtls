"""A read model over Ingest's tables. Keep order lines, promises and receipts distinct."""
from __future__ import annotations

from collections import defaultdict

from sqlmodel import select

from . import models as m
from .config import get_settings
from .policy import setup
from .store import session
from .versions import current_lots


def snapshot():
    with session() as db:
        def rows(model):
            return db.exec(select(model).order_by(model.id)).all()

        versions = rows(m.SourceVersion)
        changes = rows(m.FieldChange)
        last = {(x.table_name, x.row_id, x.field): x.source for x in changes}

        def origin(row, field):
            return last.get((row.__tablename__, row.id, field), row.source)

        vendors = {x.supplier_id: x.name for x in rows(m.Supplier)}
        parts = {x.component_id: dict(id=x.component_id, name=x.description, category=x.category,
                                     rev=x.drawing_rev, source=origin(x, "description"),
                                     suppliers=[], lots=[], orders=[], inbound=[]) for x in rows(m.Material)}
        for x in rows(m.SupplierPartMap):
            if x.component_id in parts:
                parts[x.component_id]["suppliers"].append(dict(
                    id=x.supplier_id, name=vendors.get(x.supplier_id, x.supplier_id), share=x.share,
                    days=x.lead_time_days, note=x.note, source=origin(x, "share")))
        for x in current_lots(rows(m.StockLot)):
            if x.material_id in parts:
                parts[x.material_id]["lots"].append(dict(batch=x.batch, quantity=x.quantity,
                    as_of=x.snapshot_date, source=origin(x, "quantity")))

        linked = defaultdict(set)
        references = defaultdict(set)
        for link in rows(m.ShipmentMaterial):
            linked[link.shipment_id].add(link.material_id)
        for link in rows(m.ShipmentPO):
            references[link.shipment_id].add(link.po_number)
        # Multiple observations can describe a single shipment. Keep tracker differences visible.
        shipments = rows(m.Shipment)
        for x in shipments:
            for part in linked[x.shipment_id]:
                if part in parts:
                    parts[part]["inbound"].append(dict(id=x.shipment_id, eta=x.eta, status=x.status,
                        supplier=vendors.get(x.supplier_id, x.supplier_id), source=origin(x, "status"),
                        orders=sorted(references[x.shipment_id])))

        orders = rows(m.PurchaseOrder)
        confirmed = rows(m.OrderConfirmation)
        received = rows(m.GoodsReceipt)
        matches = defaultdict(list)
        for x in confirmed + received:
            if x.po_line is not None:
                matches[x.po_number, x.po_line, x.material_id].append(x)
        for x in sorted(orders, key=lambda x: str(x.order_date or ""), reverse=True):
            if x.material_id not in parts:
                continue
            order = dict(number=x.po_number, line=x.po_line, quantity=x.quantity, status=x.status,
                         supplier=vendors.get(x.supplier_id, x.supplier_id), date=x.promised_date,
                         source=origin(x, "promised_date"), confirmations=[], receipts=[])
            for obs in matches[x.po_number, x.po_line, x.material_id]:
                if obs.supplier_id and obs.supplier_id != x.supplier_id:
                    continue
                if isinstance(obs, m.OrderConfirmation):
                    order["confirmations"].append(dict(quantity=obs.quantity, date=obs.delivery_date,
                                                       source=origin(obs, "delivery_date")))
                else:
                    order["receipts"].append(dict(quantity=obs.qty_received, date=obs.gr_date,
                                                  source=origin(obs, "qty_received")))
            parts[x.material_id]["orders"].append(order)
        bom = defaultdict(list)
        for line in rows(m.BomLine):
            bom[line.parent_id].append(dict(part=line.child_id, quantity=line.qty_per, source=origin(line, "qty_per")))
        forecasts = {f.product_id: f for f in rows(m.Forecast) if f.details.get("mode") == "steady_state"}
        products = [dict(id=p.product_id, name=p.name, plan=p.weekly_plan_qty,
                         source=origin(p, "weekly_plan_qty"), bom=bom[p.product_id],
                         forecast=forecasts.get(p.product_id)) for p in rows(m.Product)]
        counts = dict(suppliers=len(vendors), materials=len(parts), products=len(products),
                      orders=len(orders), confirmations=len(confirmed), receipts=len(received),
                      shipments=len({s.shipment_id for s in shipments}))
        activity = db.exec(select(m.AgentLog).where(m.AgentLog.action.in_(
            ["drop_ingested", "reconciled", "forecast", "resolve_issue", "scan_read", "error", "update_row"]
        )).order_by(m.AgentLog.id.desc()).limit(30)).all()
        return dict(customer=setup().customer, buyer=setup().demo_buyer, site=setup().site,
                    brand="LineGuard", offline=get_settings().mock_mode, products=products,
                    parts=list(parts.values()), counts=counts, issues=rows(m.Issue),
                    drafts=[dict(issue_id=x.issue_id, body=x.body_en or x.body) for x in rows(m.OutboxMessage)],
                    conflicts=[c for c in rows(m.Conflict) if c.status in {"open", "asked"}],
                    sources=versions[::-1], changes=changes[-80:][::-1],
                    activity=[dict(id=x.id, ts=x.ts, run_id=x.run_id, agent=x.agent, action=x.action,
                                   detail=x.detail[:500], data={}) for x in activity])
