"""Rehearse the Acme file arrival and buyer decision in a private, disposable workspace."""
import argparse
from datetime import date, timedelta
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]


def run(client, pause):
    from backend import system

    def request(method, path, body=None):
        response = client.request(method, "/api/" + path, json=body)
        response.raise_for_status()
        payload = response.json()
        if not payload.get("mocked") or not payload["ok"]:
            raise RuntimeError("Demo needs an offline API")
        data = payload["data"]
        if isinstance(data, dict) and data.get("failures"):
            raise RuntimeError(data["failures"])
        return data

    def step(title):
        if pause:
            input("\nPress Return to continue. ")
        print(f"\n{title}\n{'─' * len(title)}", flush=True)

    print("Acme · 2027 impeller review · offline rehearsal · no email delivery", flush=True)
    root = ROOT / "challenge/acme-data"
    files = system.list_data_files(root)
    notice, = [f for f in files if f.endswith("Price_adjustment_notice_2026-12-11.pdf")]
    url = "negotiation/brief/SUP-0019"
    request("POST", "run", {"added": [f for f in files if f != notice]})
    before = request("GET", url)
    print(f"Loaded {len(files)-1} records. Existing notice: {bool(before['notice'])}.")

    step("1   The price letter arrives")
    request("POST", "run", {"added": [notice]})
    after = request("GET", url)
    print(after["notice"]["letter"])
    part = after["part_id"]
    story = f"profiles/materials/{part}"
    activity = request("GET", story + "/activity")
    print(activity["findings"][0]["narrative"])
    print("The order is unchanged. Buyer draft follows.\n")
    print(after["draft"])

    step("2   Protect the next production run")
    window = after["headroom"]
    print(f"As of {window['as_of']}, {window['negotiation_days']} days to negotiate a new standard order.")
    print(window["action"], window["basis"])
    for row in request("GET", story)["suppliers"]:
        print(f"{row['name']}  ·  {row['posted_units']:,} units posted  ·  "
              f"{row['on_time_pct']}% on time across {row['timed_lines']} matched lines")
    print("These comparisons stay with the buyer. Neither supplier sees the other's record.")

    step("3   Price the next year's options separately")
    print("Historical snapshot. The later quotation covers drawing B only. Requote C before relying on any gains.")
    scenario = json.loads(Path(__file__).with_name("impeller.json").read_text())
    plan = request("POST", "sourcing/optimize", scenario)
    option = next(o for o in plan["options"] if o["part_id"] == part)
    for warning in option["cautions"]:
        print(warning)
    print("Indicative volume tiers from supplier replies. Require matching written terms.")
    targets = [p for p in option["proposals"] if p["negotiation_target"] and
               p["negotiation_target"]["supplier_id"] == "SUP-0019"]
    for change in sorted(targets, key=lambda p: p["units_moved"]):
        gap = change["negotiation_target"]
        print(f"Guangzhou {change['allocation']['SUP-0029']/option['annual_units']:.0%}  ·  "
              f"Dongguan {gap['quantity']:,} units at ≤ CNY {gap['break_even_unit_price']:g} for parity  ·  "
              f"CNY {gap['if_current_rate_held']:,.0f} annual gross gain IF the reference rate holds  ·  "
              f"{change['lead_days_saved']} weighted days saved")
    if not targets:
        print("No current comparable indication. Refresh the missing or expired tiers.")
    print("No award. Verify written capacity, PP-07 release, landed cost and the shared port.")

    step("4   Open a nonbinding inquiry and prepare the next message")
    if not option["inquiry"]:
        print("Review the allocation constraints before opening an inquiry.", option["blockers"])
        return
    case = request("POST", "negotiation/cases", {
        **option["inquiry"], "buyer": "Offline reviewer", "specification": "PPS GF40 planning exercise",
        "deadline": str(date.fromisoformat(plan["as_of"]) + timedelta(days=5)),
    })
    for sid in case["supplier_ids"]:
        response = client.post(f"/api/negotiation/cases/{case['id']}/invite", json={"supplier_id": sid})
        if response.status_code in (409, 429):
            print(f"{sid}   {response.json()['detail']}. Resolve the earlier thread first.")
            continue
        response.raise_for_status()
        row = response.json()["data"]
        print(f"{sid}   Buyer approval pending\n{row['body']}")
    print("\nLatest recorded actions")
    for event in request("GET", story + "/activity")["timeline"][-4:]:
        print(f"  {event['agent']}  ·  {event['narrative']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--step", action="store_true", help="Pause before each decision")
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        os.environ.update(DB_PATH=str(Path(tmp) / "demo.db"), REPLAY_DB_PATH="", MOCK_MODE="true",
                          DATA_ROOT=str(ROOT / "challenge/acme-data"), CHASER_SEND="false",
                          LANGFUSE_ENABLED="false", CUSTOMER_SETUP="acme")
        from fastapi.testclient import TestClient
        from backend.app.main import app
        with TestClient(app) as client:
            run(client, args.step)


if __name__ == "__main__":
    main()
