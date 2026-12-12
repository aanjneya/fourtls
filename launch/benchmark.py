"""Reproduce the Walter OS delay study from purchase orders and later delivery dates."""
import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile

REV = "a021ab770a780a62d617343dccf1b839fdaa9380"
ROOT = Path(__file__).resolve().parents[1]
ORDERS = ROOT / "challenge/acme-data/acme/erp/purchase_orders_2025H2-2026.csv"


def source(name):
    return subprocess.check_output(["git", "show", f"{REV}:walter/{name}"], cwd=ROOT)


def main():
    archived = json.loads(source("src/current.json"))
    with ORDERS.open(encoding="utf-8-sig", newline="") as stream:
        orders = {(r["po_number"], r["po_line"]): r for r in csv.DictReader(stream)}
    if len(orders) != archived["stats"]["rows"]:
        raise ValueError("Purchase order population changed")
    checked = {}
    updates = {}
    for supplier in archived["suppliers"]:
        for item in supplier["trail"]:
            key = (item["po"], str(item["line"]))
            row = orders[key]
            if (key in checked or row["supplier_id"] != supplier["id"] or row["material_id"] != item["mid"]
                    or float(row["quantity"]) != item["qty"] or row["promised_date"] != item["due"]):
                raise ValueError(f"Delivery join mismatch on {key}")
            if row["actual_delivery_date"] != item["date"]:
                updates[key] = (item["date"], item["qty"])
            checked[key] = dict(row, quantity=item["qty"], actual_delivery_date=item["date"])
    if len(checked) != archived["stats"]["delivered"]:
        raise ValueError("Delivery population changed")
    for po, qty in (("4500318944", 42000), ("4500318981", 20000)):
        if updates.get((po, "1")) != ("2026-12-12", qty):
            raise ValueError(f"Check the 12 December archive update for PO {po}")
    delivered = sorted(checked.values(), key=lambda r: (r["order_date"], r["po_number"], r["po_line"]))
    ids = sorted(s["id"] for s in archived["suppliers"])
    with tempfile.TemporaryDirectory() as work:
        for name in ("engine.py", "workflow.py", "documents.py"):
            (Path(work) / name).write_bytes(source(name))
        sys.path.insert(0, work)
        try:
            from engine import fedavg
            model = fedavg(delivered, ids)
        finally:
            sys.path.pop(0)
    if model != archived["model"]:
        raise ValueError("FedAvg no longer matches the recorded study")
    print(f"Matched {len(delivered)} deliveries, including {len(updates)} newer dates.")
    print(f"Later lines {model['test']}. Brier scores {model['brier']:.6f} model, {model['base']:.6f} baseline.")


if __name__ == "__main__":
    main()
