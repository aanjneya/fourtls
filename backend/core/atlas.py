"""A read model over Ingest's tables. Keep order lines, promises and receipts distinct."""
from __future__ import annotations

from collections import defaultdict
from datetime import date
from math import isfinite

from sqlmodel import select

from . import models as m
from .config import get_settings
from .policy import setup
from .store import session
from .versions import current_lots


def price_notices(documents, parts):
    """Keep the most recent supplier list change. A list price is never a quote."""
    prices = {}
    names = defaultdict(list)
    for code, part in parts.items():
        names[part["name"].strip().casefold()].append(code)
    for doc in documents:
        for row in doc.extracted.get("rows", []):
            if not isinstance(row, dict):
                continue
            code = row.get("material")
            if code not in parts:
                ids = names.get(str(row.get("description")).strip().casefold(), [])
                if len(ids) != 1:
                    continue
                code = ids[0]
            key = (doc.supplier_id, code)
            try:
                previous, price = float(row["current_price"]), float(row["new_price"])
                start = date.fromisoformat(str(row["valid_from"])[:10]).isoformat()
            except (TypeError, KeyError, ValueError):
                continue
            if (not row.get("currency") or not all(isfinite(x) and x > 0 for x in (previous, price))
                    or start <= prices.get(key, {}).get("from", "")):
                continue
            prices[key] = {"previous": previous, "price": price, "from": start,
                           "currency": row["currency"], "source": doc.source}
    return prices


def snapshot():
    from ..app.assignments import synchronize
    synchronize()
    with session() as db:
        def rows(model):
            return db.exec(select(model).order_by(model.id)).all()

        versions = rows(m.SourceVersion)
        changes = rows(m.FieldChange)
        last = {(x.table_name, x.row_id, x.field): x.source for x in changes}

        def origin(row, field):
            return last.get((row.__tablename__, row.id, field), row.source)

        suppliers = rows(m.Supplier)
        vendors = {x.supplier_id: x.name for x in suppliers}
        profiles = [dict(id=x.supplier_id, name=x.name, legal=x.legal_name, category=x.category,
                         city=x.city, country=x.country, qualification=x.qualification_status,
                         terms=x.payment_terms, incoterm=x.incoterm, contact=x.contact_name,
                         email=x.contact_email, source=origin(x, "name")) for x in suppliers]
        employees, locations = {}, {}
        directory = db.exec(select(m.Document).where(m.Document.kind.in_(["contact", "site", "port"]))
                            .order_by(m.Document.id))
        for doc in directory:
            for r in doc.extracted.get("rows", []):
                if doc.kind == "contact":
                    name = r.get("name", "").strip()
                    if name:
                        employees[name] = dict(name=name, role=r.get("role", ""), site=r.get("site", ""),
                            department=r.get("department", ""), email=r.get("email", ""), source=doc.source,
                            quote=(setup().interviews or {}).get(name))
                    continue
                code = r.get("locode") or r.get("site_id")
                try:
                    lat, lon = float(r["lat"]), float(r["lon"])
                except (KeyError, ValueError, TypeError):
                    continue
                if code and -90 <= lat <= 90 and -180 <= lon <= 180:
                    locations[code] = dict(id=code, name=r.get("name", code), lat=lat, lon=lon, source=doc.source)
        parts = {x.component_id: dict(id=x.component_id, name=x.description, category=x.category,
                                     rev=x.drawing_rev, source=origin(x, "description"),
                                     suppliers=[], lots=[], orders=[], inbound=[]) for x in rows(m.Material)}
        notices = price_notices(db.exec(select(m.Document).where(m.Document.kind == "price_notice")), parts)
        for x in rows(m.SupplierPartMap):
            if x.component_id in parts:
                parts[x.component_id]["suppliers"].append(dict(
                    id=x.supplier_id, name=vendors.get(x.supplier_id, x.supplier_id), share=x.share,
                    days=x.lead_time_days, note=x.note, notice=notices.get((x.supplier_id, x.component_id)), source=origin(x, "share")))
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
                        reference=x.reference, mode=x.mode, origin=x.origin, note=x.note, supplier_id=x.supplier_id,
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
                         supplier_id=x.supplier_id, buyer=x.buyer, unit_price=x.unit_price,
                         currency=x.currency, order_date=x.order_date,
                         source=origin(x, "promised_date"), confirmations=[], receipts=[])
            for obs in matches[x.po_number, x.po_line, x.material_id]:
                if obs.supplier_id and obs.supplier_id != x.supplier_id:
                    continue
                if isinstance(obs, m.OrderConfirmation):
                    order["confirmations"].append(dict(quantity=obs.quantity, date=obs.delivery_date,
                                                       supplier_id=obs.supplier_id, id=obs.confirmation_id, note=obs.note,
                                                       source=origin(obs, "delivery_date")))
                else:
                    order["receipts"].append(dict(quantity=obs.qty_received, date=obs.gr_date,
                                                  supplier_id=obs.supplier_id, id=obs.gr_number,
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
            ["drop_ingested", "reconciled", "forecast", "resolve_issue", "scan_read", "error", "update_row", "dock_plan", "dock_review"]
        )).order_by(m.AgentLog.id.desc()).limit(30)).all()
        return dict(customer=setup().customer, buyer=setup().demo_buyer, site=setup().site,
                    employees=list(employees.values()), vendors=profiles, locations=list(locations.values()),
                    brand="Walter", offline=get_settings().mock_mode, products=products,
                    parts=list(parts.values()), counts=counts, issues=rows(m.Issue),
                    drafts=[dict(issue_id=x.issue_id, body=x.body_en or x.body) for x in rows(m.OutboxMessage)],
                    conflicts=[c for c in rows(m.Conflict) if c.status in {"open", "asked"}],
                    sources=versions[::-1], changes=changes[-80:][::-1],
                    activity=[dict(id=x.id, ts=x.ts, run_id=x.run_id, agent=x.agent, action=x.action,
                                   detail=x.detail[:500], data={}) for x in activity])
