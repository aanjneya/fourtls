"""Reproduce the two Walter decisions offline. Only --write changes a workspace file."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "challenge/acme-data"
PORTAL = ROOT / "backend/data/portal-check/files"
TARGET = ROOT / "frontend/src/launch/proof.json"
QUOTE = "suppliers/SUP-0029_Guangzhou_ProRotor/notices/Quotation_2027_volumes.pdf"
SUPPLIER = "SUP-0019"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def replay(include_quote):
    from backend import system
    from backend.agents import negotiation, opportunities
    from backend.agents.negotiation_prep import prepare_brief
    from backend.agents.revisions import QUOTE as QUOTED_REVISION
    from backend.app.profiles import material_peers
    from backend.core import models as m
    from backend.core.store import all_rows

    def drop(root, paths, label):
        run = system.process_drop(added=paths, data_root=root, label=label)
        require(run["status"] == "completed" and not run["failures"], f"{label} failed")
        log = [entry for entry in all_rows(m.AgentLog) if entry.run_id == run["run_id"]]
        handlers = [entry.agent for entry in log if entry.action.startswith("handle:")]
        require(len(handlers) == run["steps"], "Incomplete agent trace")
        return {"handlers": len(handlers), "agents": list(dict.fromkeys(handlers))}

    def orders():
        return {p.id: p.model_dump() for p in all_rows(m.PurchaseOrder)}

    files = system.list_data_files(SOURCE)
    notice, = [f for f in files if f.endswith("Price_adjustment_notice_2026-12-11.pdf")]
    files.remove(notice)
    drop(SOURCE, files, "Acme initial batch")
    before = orders()
    baseline = dict(files=len(files), notice=bool(prepare_brief(SUPPLIER)["notice"]),
                    orders=len(before), suppliers=len(all_rows(m.Supplier)))
    require(not baseline["notice"], "Baseline already contained the held-out letter")

    trace = drop(SOURCE, [notice], "Dongguan notice")
    brief = prepare_brief(SUPPLIER)
    letter = brief["notice"]
    require(letter and letter["letter"] == notice, "Notice missing from brief")
    require(any(a.details.get("blocked") and a.details.get("notice", {}).get("source") == notice
                for a in brief["audits"]), "No blocked audit pointing to the letter")
    require(brief["requires_approval"], "Expected buyer control")
    # Keep only the template's two sentences, excluding addresses, names and signatures.
    body = brief["draft"].split("\n\n")[1]
    question = body[body.index("Please share"):body.index("?") + 1]
    require("\n" not in question and "@" not in question, "Unexpected draft structure")
    case = negotiation.prepare()
    part = brief["part_id"]
    require(case["focus"] == part and case["letter"] == notice, "Negotiation focus changed")
    item, = [row for row in case["components"] if row["id"] == part]
    change, = [r for r in all_rows(m.EngineeringChange) if r.child_id == part]
    po = brief["price_history"][0]
    line, = [r for r in before.values() if r["po_number"] == po["po_number"]
             and r["po_line"] == po["po_line"] and r["material_id"] == part]
    require(f"PO {po['po_number']}/{po['po_line']}" in body, "Draft points to a different line")
    require(orders() == before, "Letter changed an order")
    rows = material_peers(part)["data"]["suppliers"]
    require(len(rows) == 2 and not any(r["hint"] for r in rows), "Review benchmark eligibility")
    routes = case["routes"]
    ports = {r["origin"] for r in routes}
    require(len(ports) == 1 and None not in ports and
            {r["supplier"] for r in routes} == {r["supplier_id"] for r in rows},
            "The two sources no longer have a single common origin")
    peers = [dict(id=r["supplier_id"], name=r["name"], onTime=r["on_time_pct"],
                  matched=r["timed_lines"], posted=r["posted_units"],
                  leadDays=r["mapping"]["lead_days"],
                  shipments=sum(route["supplier"] == r["supplier_id"] for route in routes))
             for r in rows]

    def actions():
        return {r["reason"]: r["action"] for r in opportunities.latest()["opportunities"]
                if r["part_id"] == part}

    portal = None
    if include_quote:
        prior = actions()
        delta = drop(PORTAL, [QUOTE], "Later portal quotation")
        current = actions()
        require("revision" in current and "revision" not in prior, "Expected new revision warning")
        withdrawn = sorted(prior.keys() - current.keys())
        require({"time", "cost"} <= set(withdrawn), "Expected cost and time suggestions to be withdrawn")
        doc, = [r for r in all_rows(m.Document) if r.path == QUOTE]
        quoted, = [rev for _, rev in QUOTED_REVISION.findall(" ".join(doc.text.split()))
                   if rev != change.rev_new]
        portal = dict(file=Path(QUOTE).name, sha256=digest(PORTAL / QUOTE),
                      supplier=doc.supplier_id, quoted=quoted, **delta,
                      withdrawn=withdrawn, action=current["revision"])

    after = orders()
    require(after == before, "An order changed during the proof")
    # Initial indexing can set sent_at for unrelated *simulated* Chaser messages.
    simulated = {r.data["outbox_id"] for r in all_rows(m.AgentLog)
                 if r.action == "mock_send" and r.data["mocked"]}
    require(all(row.id in simulated for row in all_rows(m.OutboxMessage) if row.sent_at),
            "Unexpected delivery")
    return dict(
        mode="offline", baseline=baseline,
        letter=dict(file=Path(notice).name, sha256=digest(SOURCE / notice), **trace,
                    requested=item["requested"], **{key: letter[key] for key in
                    ("issued", "effective", "respond", "drivers", "increase")}),
        part=dict(id=part, name=item["name"], products=sorted(item["products"]), volume=case["volume"]),
        order=dict(number=line["po_number"], line=line["po_line"], quantity=line["quantity"],
                   currency=line["currency"], before=line["unit_price"],
                   after=after[line["id"]]["unit_price"], unchanged=True),
        draft=question, suppliers=peers, sharedPort=ports.pop(),
        change={"id": change.change_id, "previous": change.rev_old, "required": change.rev_new,
                "from": str(change.effective_from)}, portal=portal,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    cmd = parser.add_mutually_exclusive_group()
    cmd.add_argument("--check", action="store_true", help="Compare the run with the saved film evidence")
    cmd.add_argument("--write", action="store_true", help="Regenerate proof.json using both original PDFs")
    parser.add_argument("--snapshot-only", action="store_true", help="Use only the original challenge files")
    args = parser.parse_args()
    available = (PORTAL / QUOTE).is_file() and not args.snapshot_only
    if args.write and not available:
        parser.error("Rebuilding the film evidence requires the later portal quotation. Use --check --snapshot-only for the challenge alone.")
    if args.check and not available and not args.snapshot_only:
        parser.error("Portal quotation absent. Use --check --snapshot-only to verify just the challenge batch.")

    sys.path.insert(0, str(ROOT))
    with TemporaryDirectory() as work:
        os.environ.update(DB_PATH=str(Path(work) / "proof.db"), REPLAY_DB_PATH="",
                          DATA_ROOT=str(SOURCE), CUSTOMER_SETUP="acme", MOCK_MODE="true",
                          CHASER_SEND="false", LANGFUSE_ENABLED="false")
        from backend.core import store
        try:
            data = replay(available)
        finally:
            store.dispose_engine()
    if args.check:
        saved = json.loads(TARGET.read_text(encoding="utf-8"))
        if args.snapshot_only:
            saved["portal"] = None
        diff = [k for k in sorted(saved.keys() | data.keys()) if saved.get(k) != data.get(k)]
        if diff:
            raise SystemExit("Film evidence differs in " + ", ".join(diff))
        print("Matched the saved evidence for", "both drops." if available else "the letter only. Portal skipped.")
        return
    output = json.dumps(data, ensure_ascii=False, indent=2)
    if args.write:
        TARGET.parent.mkdir(parents=True, exist_ok=True)
        TARGET.write_text(output + "\n", encoding="utf-8")
    else:
        print(output)


if __name__ == "__main__":
    main()
