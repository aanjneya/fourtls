"""Plan one case against a specific read-only snapshot and journal head."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from .followup import assess, correction
from .model import select
from .signals import PORTS
from .strategy import options, suggestion
from .telemetry import Run


def reconcile(ctx):
    orders = ctx["cases"]
    moved = [l for c in orders if c["kind"] == "schedule" for l in c["lines"]]
    n = sum(r["qty"] for r in moved)
    gaps = [c for c in orders if c["kind"] == "receipt"]
    unreviewed = [c for c in gaps if ctx["last"].get(c["id"], {}).get("type") != "resolve"]
    evidence = next((p["evidence"] for _, p in ctx["sources"] if p.get("evidence")), None)
    ctx["moved"] = n
    first = moved[0] if moved else None
    outcome = (
        f"{n:,} rescheduled" if n else (evidence or {}).get("title", f"{len(unreviewed)} receipt checks")
    )
    detail = (
        (
            f"{len(moved)} revised lines · up to {max(r['days'] for r in moved)} days later. "
            + (
                f"PO {first['po']} · buyer line {first['line']} matches supplier item {first['vendor']}."
                if first.get("vendor")
                else "Supplier line needs review."
            )
        )
        if moved
        else (
            evidence["detail"]
            if evidence
            else f"{len(unreviewed)} open quantity differences. Check split receipts before assigning fault."
        )
    )
    return (
        "Order matching",
        outcome,
        detail,
        "inbox",
        next((c["id"] for c in orders if c["kind"] == "schedule"), orders[0]["id"] if orders else "all"),
    )


def price(ctx):
    amounts = defaultdict(Decimal)
    seen = set()
    for c in ctx["cases"]:
        if c["kind"] != "contract":
            continue
        for line in c["lines"]:
            key = (c["supplier"], line["po"], line["line"])
            if (
                key in seen
                or not line["notice"]
                or line["delta"] is None
                or line["currency"] != line["referenceCurrency"]
            ):
                continue
            if line["delta"] > 0:
                amounts[line["currency"]] += Decimal(str(line["delta"])) * line["qty"]
                seen.add(key)
    ctx["risk"] = {k: float(v) for k, v in amounts.items()}
    text = " + ".join(f"{k} {v:,.0f}" for k, v in amounts.items())
    items = [c for c in ctx["cases"] if c["kind"] == "contract"]
    return (
        "Contract review",
        text + " proposed" if text else f"{len(items)} price checks",
        f"{len(seen)} proposed increases across {len(items)} reviewed lines. Hold existing prices pending applicable amendments. Escalate mixed currencies.",
        "inbox",
        items[0]["id"] if items else "contract",
    )


def route(ctx):
    mid = ctx["part"]
    feeds = [s for s in ctx["feeds"] if s["state"] == "checked" and "ports" in s]
    routes = []
    watch = []
    maps = []
    for s, p in ctx["sources"]:
        loads = [l for l in s["transit"] if mid in l["material_ids"].split("|")]
        origins = {l["origin"] for l in loads}
        maps.append(origins)
        for l in loads:
            routes.append(l)
            for code, field in [(l["origin"], "etd"), (l["destination"], "eta")]:
                if field == "etd" and l["status"] != "booked":
                    continue
                if field == "eta" and l["status"] == "arrived_port":
                    continue
                for feed in feeds:
                    detail = feed["ports"].get(code)
                    if not detail or not detail["review"] or not l.get(field):
                        continue
                    start = date.fromisoformat(feed["asof"][:10])
                    end = (
                        date.fromisoformat(detail["until"][:10])
                        if detail.get("until")
                        else start + timedelta(days=2)
                    )
                    if start <= date.fromisoformat(l[field]) <= end:
                        watch.append(
                            {
                                "supplier": s["id"],
                                "name": s["person"],
                                "reference": l["reference"],
                                "origin": code,
                                "when": l[field],
                                "feed": feed["name"],
                                "activity": field,
                            }
                        )
    shared = sorted(set.intersection(*maps)) if len(maps) > 1 else []
    hubs = set.union(*maps) if maps else set()
    hubs.update(l["destination"] for l in routes if l["destination"] in PORTS)
    weather = next((s["ports"] for s in feeds if s["name"] == "Open-Meteo"), {})
    ctx["ports"] = [
        dict(code=k, label=PORTS.get(k, (k,))[0], common=k in shared, **weather.get(k, {}))
        for k in sorted(hubs)
    ]
    ctx["watch"] = watch
    ctx["shared"] = shared
    label = PORTS.get(shared[0], (shared[0],))[0] if shared else ""
    result = (
        "Check " + watch[0]["reference"]
        if watch
        else ("Both use " + label if shared else f"{len(routes)} loads linked")
    )
    return (
        "Route watch",
        result,
        f"{len(routes)} shipments · {len(feeds)} usable public feeds. "
        + (
            "Verify the booking with the carrier. Weather alone cannot establish a delay."
            if watch
            else "A switch still depends on the same origin. Ask for a separate booking."
            if shared
            else "No current overlap identified. Verify actual dispatch and dock arrival."
        ),
        "home",
        mid,
    )


def profile(ctx):
    criteria = []
    reasons = []
    for s, p in ctx["sources"]:
        scores = s["reliability"]
        attrib = sum(
            1
            for c in ctx["cases"]
            if c["supplier"] == s["id"]
            and c["kind"] == "receipt"
            and ctx["last"].get(c["id"], {}).get("type") == "resolve"
            and ctx["last"][c["id"]].get("cause") == "Supplier"
        )
        criteria.append(
            {
                "id": s["id"],
                "person": s["person"],
                "full": scores["on"],
                "matched": scores["n"],
                "rate": scores["rate"],
                "assigned": attrib,
            }
        )
        if s["qualification"] != "qualified" or p["samples"]["n"] < 5:
            reasons.append(s["id"])
    ctx["profiles"] = criteria
    ctx["uncertain"] = reasons
    return (
        "Supplier evidence",
        f"{len(criteria)} sources" if len(criteria) > 1 else "Single source",
        " · ".join(
            f"{r['person']} · {r['full']}/{r['matched']} on time in full across this supplier, {r['assigned']} discrepancies attributed here"
            for r in criteria
        ),
        "profiles",
        "contact",
    )


def integrity(ctx):
    incompatible = next(
        ((s, p["quoteReview"]) for s, p in ctx["sources"] if p.get("quoteReview", {}).get("held")), None
    )
    ctx["quote"] = incompatible[1] if incompatible else None
    ctx["candidate"] = incompatible[0]["id"] if incompatible else None
    source = ctx["quote"]
    if source:
        msg = (
            "Rev " + source["quoted"] + " → " + source["required"]
            if source["reviewed"]
            else "Recheck quotation"
        )
        return (
            "Drawing check",
            msg,
            source["reason"]
            + " Keep previous orders intact. Request written terms before changing volume.",
            "paths",
            ctx["part"],
        )
    return (
        "Drawing check",
        "Review release" if ctx["uncertain"] else "Verify before award",
        "Require a current drawing, release status and written capacity. Public identity checks never qualify a supplier.",
        "paths",
        ctx["part"],
    )


def shortage(ctx):
    p = ctx["sources"][0][1]
    d = p["daily"]
    affected = (
        sum(item["share"] for s, item in ctx["sources"])
        if ctx["shared"]
        else max(item["share"] for s, item in ctx["sources"])
    )
    gap = max(0, round(d * affected * 14 - p["stock"]))
    ctx["gap"] = gap
    ctx["cover"] = round(p["stock"] / d, 1) if d else None
    return (
        "Shortage radar",
        f"{ctx['cover']} days on books" if d else "Demand unknown",
        ("Shared origin" if ctx["shared"] else "Largest source")
        + f" unavailable for 14 production days · {gap:,} pieces short in this scenario. Verify usable inventory and arrivals.",
        "home",
        ctx["part"],
    )


def draft(ctx):
    choices = {}
    for c in ctx["cases"]:
        prior = ctx["last"].get(c["id"], {}).get("type")
        if prior == "resolve":
            continue
        code = {"request": "waiting", "reply": "reply"}.get(prior, c["kind"])
        if code not in choices:
            choices[code] = {
                "supplier": c["supplier"],
                "topic": c["id"],
                "owner": c["owner"],
                "view": "inbox",
                "tab": c["id"],
                "title": {"waiting": "Check the open request", "reply": "Review supplier reply"}.get(
                    code, c["title"]
                ),
                "text": "" if code in ("reply", "waiting") else c["draft"],
                "reason": c["message"],
            }
            if code == "reply":
                choices[code]["assessment"] = assess(ctx["last"][c["id"]], c["kind"])
    # Replies can arrive after a forecast expires. Look up the shipment in the journal independently.
    for s, p in ctx["sources"]:
        previous = ctx["threads"].get((s["id"], "quote-" + ctx["part"]))
        if previous:
            key = "reply" if previous.get("actor") == "Supplier" else "waiting"
            task = {
                "supplier": s["id"],
                "topic": "quote-" + ctx["part"],
                "owner": "Clara Weiss",
                "view": "desk",
                "tab": "quote-" + ctx["part"],
                "text": "",
                "title": "Review the quotation thread",
            }
            if key == "reply":
                task["assessment"] = assess(previous, "quote")
            choices.setdefault(key, task)
        for k, last in ctx["transport"].items():
            if k[0] != s["id"] or k[1] != ctx["part"]:
                continue
            key = "reply" if last.get("actor") == "Supplier" else "waiting"
            task = {
                "supplier": s["id"],
                "topic": "route",
                "owner": "Raj Patel",
                "view": "desk",
                "tab": "route",
                "title": "Review the dispatch thread",
                "text": "",
            }
            if key == "reply":
                task["assessment"] = assess(last, "route")
            choices.setdefault(key, task)
    for item in ctx["watch"]:
        ref = item["reference"]
        k = "check-" + ref
        if (item["supplier"], k) in ctx["dispatched"]:
            continue
        choices["dispatch"] = {
            "supplier": item["supplier"],
            "topic": k,
            "owner": "Raj Patel",
            "view": "desk",
            "tab": "route",
            "title": "Confirm transport status",
            "text": f"Hi {item['name']}, please confirm actual dispatch, current carrier status and the latest arrival estimate for {ref}. If the slot moved, which alternatives are available? No change is authorized.",
        }
        break
    if ctx["quote"] and (ctx["candidate"], "quote-" + ctx["part"]) not in ctx["threads"]:
        supplier = next(s for s, _ in ctx["sources"] if s["id"] == ctx["candidate"])
        choices["drawing"] = {
            "supplier": ctx["candidate"],
            "topic": "quote-" + ctx["part"],
            "owner": "Clara Weiss",
            "view": "paths",
            "tab": ctx["part"],
            "title": "Request a corrected quote",
            "text": correction(supplier, ctx["part"], ctx["quote"]),
        }
    choices["capacity"] = {
        "supplier": ctx["sources"][0][0]["id"],
        "topic": "route",
        "owner": "Raj Patel",
        "view": "home",
        "tab": ctx["part"],
        "title": "Check fallback capacity",
        "text": "Request written capacity, route independence and delivery timing before committing volume.",
    }
    ctx["choices"] = choices
    if "reply" in choices:
        reply = choices["reply"]
        return ("Follow-up", "Reply to verify", reply["assessment"]["detail"], reply["view"], reply["tab"])
    return (
        "Follow-up",
        f"{len(choices)} review paths",
        "A reply takes priority. Open requests stay in their thread. Commercial changes require buyer review.",
        "inbox",
        "all",
    )


TOOLS = [reconcile, price, profile, route, shortage, integrity, draft]
ORDER = [
    "reply",
    "dispatch",
    "drawing",
    "schedule",
    "approval",
    "contract",
    "receipt",
    "waiting",
    "capacity",
]


def plan(data, mid, events, feeds, *, use_model=False, predict=select, trace=None):
    rows = [(s, p) for s in data["suppliers"] for p in s["parts"] if p["mid"] == mid]
    if not rows:
        raise ValueError("Unknown component")
    last = {e["payload"]["topic"]: e["payload"] for e in events}
    threads = {(p["supplier"], p["topic"]): p for p in (e["payload"] for e in events) if p.get("supplier")}
    transport = {}
    for e in events:
        p = e["payload"]
        if p.get("topic") != "route":
            continue
        if p.get("checkRef"):
            transport[(p["supplier"], p["mid"], p["checkRef"])] = p
        if p.get("replyTo"):
            key = (p["supplier"], p.get("mid"), p["replyTo"])
            if key in transport:
                transport[key] = p
    sent = {
        (p["supplier"], p["checkRef"])
        for e in events
        for p in [e["payload"]]
        if p.get("checkRef") and p.get("actor") == "Buyer"
    }
    cases = [c for c in data["cases"] if c["lines"][0]["mid"] == mid]
    ctx = {
        "sources": rows,
        "cases": cases,
        "part": mid,
        "last": last,
        "feeds": feeds,
        "dispatched": sent,
        "threads": threads,
        "transport": transport,
    }
    run = trace or Run()
    steps = []
    mode = "Policy"
    with run.span("procurement.review", "chain"):
        for tool in TOOLS:
            with run.span(tool.__name__):
                name, title, detail, view, tab = tool(ctx)
                steps.append({"name": name, "title": title, "detail": detail, "view": view, "tab": tab})
        allowed = [k for k in ORDER if k in ctx["choices"]]
        choice = allowed[0]
        facts = {
            "reply": "reply" in allowed,
            "near_term_signal": bool(ctx["watch"]),
            "drawing_mismatch": bool(ctx["quote"]),
            "dates_moved": bool(ctx["moved"]),
            "qualification_uncertain": bool(ctx["uncertain"]),
            "shared_origin": bool(ctx["shared"]),
            "capacity_verified": False,
        }
        model_ok = 0
        votes = {}
        eligible, memory = options(dict(kind=choice, **ctx["choices"][choice]), events)
        tactic = eligible[0] if eligible else None
        if use_model:
            try:
                with run.span("planner", "generation"):
                    # Capacity exploration is a fallback. Pending cases outrank speculative work.
                    candidates = [k for k in allowed if k not in ("waiting", "capacity")] or [choice]
                    picked = predict(facts, sorted(candidates), "plan")
                    if picked in allowed:
                        votes["plan"] = picked
                with run.span("independent-review", "generation"):
                    verdict = predict(facts, ["hold", "review"], "check")
                    if verdict in ("hold", "review"):
                        votes["check"] = verdict
                if verdict != "hold" or picked != choice:
                    mode = "Policy override"
                else:
                    choice = picked
                    mode = "Local model + policy"
                    model_ok = 1
                    if len(eligible) > 1:
                        with run.span("strategy-selection", "generation"):
                            pick = predict(
                                {
                                    "task": choice,
                                    "shared_origin": facts["shared_origin"],
                                    "unverified_capacity": True,
                                },
                                eligible,
                                "strategy",
                            )
                            if pick not in eligible:
                                raise ValueError("Unknown strategy")
                            tactic = pick
                            votes["strategy"] = pick
            except (OSError, ValueError, TypeError, IndexError, KeyError, RuntimeError, ArithmeticError):
                mode = "Policy fallback"
                model_ok = 0
        with run.span("buyer-approval-gate"):
            strategy = suggestion(tactic, memory)
            ordered = [choice] + [k for k in allowed if k != choice]
            actions = [dict(kind=k, **ctx["choices"][k]) for k in ordered]
            if any(a["supplier"] not in {s["id"] for s, _ in rows} for a in actions):
                raise ValueError("Mismatched action")
            decision = {
                "reply": "Review the reply",
                "dispatch": "Confirm dispatch",
                "drawing": "Hold the switch",
                "schedule": "Recover delivery dates",
                "waiting": "Check the open request",
                "approval": "Verify approval",
                "contract": "Check the terms",
                "receipt": "Reconcile the receipt",
                "capacity": "Verify capacity",
            }[choice]
    scores = {
        "checks_completed": len(steps),
        "public_feeds_checked": sum(1 for f in feeds if f["state"] == "checked"),
        "model_requested": int(use_model),
        "planner_agreement": int(votes.get("plan") == allowed[0]),
        "model_accepted": model_ok,
        "review_required": 1,
        "live_sends": 0,
    }
    report = run.save(scores)
    return dict(
        part=mid,
        root=data["root"],
        snapshot=data["id"],
        strategy=strategy,
        votes=votes,
        mode=mode,
        decision=decision,
        steps=steps,
        actions=actions,
        feeds=feeds,
        trace=report,
        head=events[-1]["hash"] if events else None,
        **{
            k: ctx[k]
            for k in ("moved", "risk", "watch", "gap", "shared", "profiles", "quote", "ports", "cover")
        },
    )
