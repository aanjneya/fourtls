"""Reproduce the V4 impeller comparison from Acme in a throwaway offline database."""

import argparse
import json
import os
import sqlite3
from contextlib import closing
from dataclasses import replace
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from launch.intelligence import calculate
from launch.proof import PORTAL, QUOTE, SOURCE, digest, require

HERE = Path(__file__).parent
TARGET = HERE / "scout.json"
PART = "CMP-ECP-003"
DONGGUAN = "SUP-0019"
GUANGZHOU = "SUP-0029"


def allocation():
    """Find the built-in scenario that raises Guangzhou's share from 40 to 70 percent."""
    from backend.agents import portfolio
    from backend.core import store

    args = portfolio.PortfolioInputs(change_parts=[PART])
    with (
        store.session() as db,
        patch.object(portfolio.verified, "today", return_value=date(2026, 12, 12)),
    ):
        report = portfolio.optimize(db, args)
    (item,) = (r for r in report["options"] if r["part_id"] == PART)
    (proposal,) = (
        p
        for p in item["proposals"]
        if p["allocation"][GUANGZHOU] * 10 == 7 * item["annual_units"]
    )
    require(
        proposal["blockers"] and proposal["net_12m_eur"] is None,
        "A new offer may now be valid.",
    )
    require(proposal["basis"] == "reference", "Review the pricing basis.")
    return item, proposal, args


def radar(data, target):
    """Run the same risk engine twice, changing only the impeller shares on an in-memory copy."""
    from backend.agents import risk_playbook as risk
    from backend.core import models as m
    from backend.core import store

    ctx = risk.build_context()
    issues = [
        i
        for i in store.all_rows(m.Issue)
        if i.status != "resolved" and i.raised_by != "risk"
    ]
    signals, counts, errors = risk.collect_external_signals(
        countries={s.country.upper() for s in ctx.suppliers.values() if s.country},
        shipments=ctx.shipments,
        documents=ctx.documents,
        reference_now=ctx.reference_now,
        data_root=SOURCE,
    )
    require(not errors and counts == data["counts"], "The offline inputs changed.")
    suppliers = risk.rate_suppliers(ctx, issues, signals)
    links = [
        row.model_copy(update={"share": target[row.supplier_id] / sum(target.values())})
        for row in ctx.spm_by_part[PART]
    ]
    scenario = replace(ctx, spm_by_part={**ctx.spm_by_part, PART: links})
    adjusted = risk.rate_parts(scenario, suppliers, issues, signals)[PART]
    base = data["impeller"]
    return {
        "supplierPoints": {sid: suppliers[sid].score_0_100 for sid in target},
        "guangzhouWithoutMarkets": data["supplier"]["withoutMarkets"],
        "externalCap": data["supplier"]["external_cap"],
        "partPoints": base["score"],
        "partGrade": base["rating"],
        "modeledPartPoints": adjusted.score_0_100,
        "modeledGrade": adjusted.rating,
        "startUnits": base["on_hand"],
        "dailyUse": base["daily_demand"],
        "firstShortDay": int(base["on_hand"] // base["daily_demand"]) + 1,
        "zeroArrivals": base["closure"],
    }


def terms(rows):
    require(
        all(
            r["currency"] == "CNY" and r["delivery_term"] == "FOB Yantian" for r in rows
        ),
        "Check currencies and ports before comparing.",
    )
    total = sum(r["units"] for r in rows)
    return {
        "units": {r["supplier_id"]: r["units"] for r in rows},
        "annualCny": int(sum(Decimal(str(r["unit_price"])) * r["units"] for r in rows)),
        "weightedLeadDays": sum(r["lead_days"] * r["units"] for r in rows) / total,
    }


def estimate(proposal, inputs):
    old, new = terms(proposal["current_terms"]), terms(proposal["target_terms"])
    gross = old["annualCny"] - new["annualCny"]
    days = round(old["weightedLeadDays"] - new["weightedLeadDays"], 3)
    require(
        proposal["annual_savings_native"] == {"currency": "CNY", "amount": gross}
        and proposal["lead_days_saved"] == days,
        "The two estimates differ from the optimizer.",
    )
    require(old["units"].keys() == new["units"].keys(), "Recheck administrative work.")
    return {
        "before": old,
        "scenario": new,
        "unitsMoved": proposal["units_moved"],
        "grossAnnualCny": gross,
        "weightedDaysSaved": days,
        "suppliersRemoved": 0,
        "rampWeeks": proposal["ramp_weeks"],
        "buyerHours": proposal["buyer_hours"],
        "buyerHourlyEur": inputs.buyer_hour_eur,
        "toolingEur": proposal["tooling_eur"],
        "bufferWeeks": proposal["buffer_weeks"],
        "netFirstYearEur": proposal["net_12m_eur"],
    }


def quote():
    from backend import system

    saved = json.loads((HERE.parents[1] / "frontend/src/launch/proof.json").read_text())
    require(
        digest(PORTAL / QUOTE) == saved["portal"]["sha256"],
        "Review the new portal document.",
    )
    result = system.process_drop(
        added=[QUOTE], data_root=PORTAL, label="Later portal quotation"
    )
    require(
        result["status"] == "completed" and not result["failures"],
        "Quotation run failed.",
    )
    item, new, _ = allocation()
    require(
        item["revision_checks"]
        and new["lead_days_saved"] is None
        and new["annual_savings_native"] is None,
        "The drawing conflict no longer blocks both estimates.",
    )
    return {
        "quoted": saved["portal"]["quoted"],
        "required": saved["change"]["required"],
        "effective": saved["change"]["from"],
        "grossAnnualCny": None,
        "weightedDaysSaved": None,
    }


def tooling(snapshot):
    """Extract the proposed insert and duration without retaining any mail or contact details."""
    from backend.agents import reply_review

    with closing(
        sqlite3.connect(snapshot.resolve().as_uri() + "?mode=ro", uri=True)
    ) as db:
        (row,) = db.execute(
            "SELECT body, received_at FROM inbox WHERE supplier_id=?", (GUANGZHOU,)
        )
    facts = reply_review.interpret(
        row[0], "Rev C", datetime.fromisoformat(row[1]).date()
    )
    require(facts["tooling"] and facts["quoted_revision"] == "B", "Recheck the reply.")
    return facts["tooling"]


def run():
    data = (
        calculate()
    )  # Ingest Acme, withhold the notice, then drop it. No quotation yet.
    _, plan, inputs = allocation()
    results = {
        "radar": radar(data, plan["allocation"]),
        "reference": estimate(plan, inputs),
    }
    if (PORTAL / QUOTE).is_file():
        results["revision"] = quote()
    snapshot = PORTAL.parent / "acme.db"
    if snapshot.is_file():
        results["toolingProposal"] = tooling(snapshot)
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write",
        action="store_true",
        help="Refresh only with all private inputs present.",
    )
    args = parser.parse_args()
    with TemporaryDirectory() as work:
        os.environ.update(
            DB_PATH=str(Path(work) / "scout.db"),
            REPLAY_DB_PATH="",
            DATA_ROOT=str(SOURCE),
            CUSTOMER_SETUP="acme",
            MOCK_MODE="true",
            CHASER_SEND="false",
            LANGFUSE_ENABLED="false",
        )
        from backend.core import store

        try:
            actual = run()
        finally:
            store.dispose_engine()
    if args.write:
        require(
            {"revision", "toolingProposal"} <= actual.keys(),
            "Both private sources are required.",
        )
        TARGET.write_text(json.dumps(actual, indent=2) + "\n")
    saved = json.loads(TARGET.read_text())
    for key, result in actual.items():
        require(result == saved[key], "Film evidence changed in " + key)
        print("Matched", key)
    for key in sorted(saved.keys() - actual.keys()):
        print("Skipped", key, "because its private source is unavailable.")


if __name__ == "__main__":
    main()
