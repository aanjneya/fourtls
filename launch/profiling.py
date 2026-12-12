"""Reproduce the two impeller profiles and the paired Walter OS delay study offline."""
import argparse
import csv
from collections import defaultdict
from datetime import date
import json
from pathlib import Path
from statistics import mean
import sys
import tempfile

if __package__:
    from .benchmark import ORDERS, REV, ROOT, source
else:
    from benchmark import ORDERS, REV, ROOT, source

OUTPUT = ROOT / "frontend/src/launch/profiles.json"
IMPELLER = "CMP-ECP-003"


def records(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def deliveries(archive):
    orders = {(r["po_number"], r["po_line"]): r for r in records(ORDERS)}
    result = {}
    for supplier in archive["suppliers"]:
        for item in supplier["trail"]:
            key = item["po"], str(item["line"])
            row = orders[key]
            if (key in result or row["supplier_id"] != supplier["id"] or row["material_id"] != item["mid"]
                    or int(row["quantity"]) != item["qty"] or row["promised_date"] != item["due"]):
                raise ValueError(f"Mismatched PO line {key}")
            # Three Dec 12 deliveries postdate the provided export. Use the same archive as Walter OS.
            result[key] = dict(row, actual_delivery_date=item["date"], quantity=item["qty"])
    if len(orders) != archive["stats"]["rows"] or len(result) != archive["stats"]["delivered"]:
        raise ValueError("The archived order population has changed")
    return sorted(result.values(), key=lambda r: (r["order_date"], r["po_number"], r["po_line"]))


def profiles(archive, rows):
    receipts = defaultdict(list)
    for r in records(ORDERS.with_name("goods_receipts.csv")):
        if r["material_id"] == IMPELLER:
            receipts[r["supplier_id"], r["po_number"], r["po_line"]].append(r)
    result = []
    for supplier in sorted(archive["suppliers"], key=lambda s: s["id"]):
        lines = []
        for row in rows:
            if row["supplier_id"] != supplier["id"] or row["material_id"] != IMPELLER:
                continue
            po, line = row["po_number"], row["po_line"]
            hits = sorted(receipts[supplier["id"], po, line], key=lambda r: (r["gr_date"], r["gr_number"]))
            if not hits or hits[-1]["gr_date"] != row["actual_delivery_date"]:
                raise ValueError(f"Unmatched receipt date for {po}/{line}")
            actual = date.fromisoformat(row["actual_delivery_date"])
            lines.append(dict(
                po=po, line=int(line), qty=row["quantity"], ordered=row["order_date"],
                requested=row["requested_date"], promised=row["promised_date"], actual=actual.isoformat(),
                daysVsRequest=(actual - date.fromisoformat(row["requested_date"])).days,
                daysVsPromise=(actual - date.fromisoformat(row["promised_date"])).days,
                receipts=[r["gr_number"] for r in hits], received=sum(int(r["qty_received"]) for r in hits),
            ))
        if not lines:
            continue
        lines.sort(key=lambda r: (r["actual"], r["po"], r["line"]))
        samples = next(p["samples"] for p in supplier["parts"] if p["mid"] == IMPELLER)
        on_time = sum(r["daysVsPromise"] <= 0 for r in lines)
        if (len(lines), on_time) != (samples["n"], samples["on"]):
            raise ValueError(f"Profile differs from Walter OS for {supplier['id']}")
        result.append(dict(
            id=supplier["id"], name=supplier["name"], city=supplier["city"], total=len(lines),
            byPromise=on_time, byRequest=sum(r["daysVsRequest"] <= 0 for r in lines), lines=lines,
        ))
    return result


def read_predictions(fedavg, rows, ids, outcomes):
    # The pinned engine returns aggregate scores only. Read its final probabilities on return
    # without editing the model, replicating optimizer code or training on the test labels.
    predictions = []

    def observe(frame, event, result):
        if event == "return" and frame.f_code is fedavg.__code__ and result:
            state = frame.f_locals
            for x, label in state["test"]:
                predictions.append((state["prob"](state["w"], x), label))

    previous = sys.getprofile()
    try:
        sys.setprofile(observe)
        model = fedavg(rows, ids)
    finally:
        sys.setprofile(previous)
    if [y for _, y in predictions] != outcomes:
        raise ValueError("Unexpected validation split")
    if round(mean((p - y) ** 2 for p, y in predictions), 6) != model["brier"]:
        raise ValueError("Line predictions do not match the model score")
    return model, [p for p, _ in predictions]


def late(r):
    return int(r["actual_delivery_date"] > r["promised_date"])


def study(archive, rows):
    split = archive["model"]["split"]
    ids = sorted(s["id"] for s in archive["suppliers"])
    test = [r for r in rows if r["order_date"] >= split]
    outcomes = list(map(late, test))
    groups = defaultdict(list)
    for r in rows:
        if r["order_date"] < split and r["actual_delivery_date"] < split:
            groups[r["supplier_id"]].append(late(r))
    with tempfile.TemporaryDirectory() as work:
        for name in ("engine.py", "workflow.py", "documents.py"):
            (Path(work) / name).write_bytes(source(name))
        sys.path.insert(0, work)
        try:
            from engine import fedavg
            full, with_id = read_predictions(fedavg, rows, ids, outcomes)
            blind, without_id = read_predictions(fedavg, rows, [], outcomes)
        finally:
            sys.path.pop(0)
    if full != archive["model"] or full["partitions"] != {k: len(v) for k, v in groups.items()}:
        raise ValueError("Cannot reproduce the archived model")
    for key in ("split", "train", "test", "excluded", "partitions", "rounds", "base"):
        if full[key] != blind[key]:
            raise ValueError(f"Unpaired experiment on {key}")
    rates = {k: mean(v) for k, v in groups.items()}
    for_supplier = [rates.get(r["supplier_id"], full["rate"]) for r in test]
    return dict(
        split=split, train=full["train"], test=len(test), excluded=full["excluded"],
        withSupplier=full["brier"], withoutSupplier=blind["brier"], pooled=full["base"],
        supplierRate=round(mean((p - y) ** 2 for p, y in zip(for_supplier, outcomes, strict=True)), 6),
        rounds=[dict(round=i * 4, withSupplier=a, withoutSupplier=b)
                for i, (a, b) in enumerate(zip(full["history"], blind["history"], strict=True), 1)],
        predictions=[dict(po=r["po_number"], line=int(r["po_line"]), supplier=r["supplier_id"],
                          part=r["material_id"], late=late(r), withSupplier=round(a, 9), withoutSupplier=round(b, 9))
                     for r, a, b in zip(test, with_id, without_id, strict=True)],
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--check", action="store_true")
    modes.add_argument("--write", action="store_true")
    args = parser.parse_args()
    archive = json.loads(source("src/current.json"))
    rows = deliveries(archive)
    data = dict(revision=REV, impellers=profiles(archive, rows), study=study(archive, rows))
    encoded = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if OUTPUT.read_text() != encoded:
            raise SystemExit("profiles.json differs from the pinned study")
        print("Verified both profiles, all receipt dates and both arms of the delay study.")
    elif args.write:
        OUTPUT.write_text(encoded)
    else:
        print(encoded, end="")


if __name__ == "__main__":
    main()
