"""Small-sample decision support. Alternatives stay within the evidence for this component."""

from collections import Counter

TACTICS = {
    "named": (
        "Ask about named orders",
        "Which open lines can move first without displacing another commitment?",
    ),
    "separate": (
        "Separate price and capacity",
        "Can you confirm capacity independently of the price discussion?",
    ),
    "forecast": (
        "Trade forecast for capacity",
        "Would a rolling forecast help you identify a firm weekly slot?",
    ),
    "packages": (
        "Offer multiple packages",
        "Could you give separate options for standard and expedited delivery, including the total cost of each?",
    ),
    "cost": (
        "Ask for a cost breakdown",
        "Could you separate the unit price, freight and any one-off costs?",
    ),
}
BY_CASE = {
    "drawing": ["separate", "cost", "forecast"],
    "dispatch": ["named", "separate"],
    "schedule": ["named", "forecast", "packages"],
    "contract": ["cost", "separate", "packages"],
    "capacity": ["forecast", "separate"],
}


def options(action, events):
    kinds = BY_CASE.get(action["kind"], [])
    memory = {}
    for k in kinds:
        counts = Counter(
            p.get("result")
            for e in events
            for p in [e["payload"]]
            if p.get("supplier") == action["supplier"]
            and p.get("actor") == "Buyer"
            and p.get("type") == "strategy"
            and p.get("method") == TACTICS[k][0]
            and p.get("result") in ("Accepted", "Declined")
        )
        n = counts["Accepted"] + counts["Declined"]
        memory[k] = {"n": n, "accepted": counts["Accepted"], "mean": (counts["Accepted"] + 1) / (n + 2)}
    # Sparse observations do not displace the evidence-led suggestion.
    proven = [k for k in kinds if memory[k]["n"] >= 3 and memory[k]["mean"] > 0.5]
    eligible = [k for k in kinds if memory[k]["n"] < 3 or memory[k]["mean"] >= 0.5]
    if proven:
        best = max(memory[k]["mean"] for k in proven)
        eligible = [k for k in proven if memory[k]["mean"] == best]
    return eligible, memory


def suggestion(key, memory):
    if not key:
        return None
    method, text = TACTICS[key]
    rec = memory[key]
    return {
        "method": method,
        "text": text,
        "accepted": rec["accepted"],
        "closed": rec["n"],
        "basis": "Supplier history" if rec["n"] >= 3 else "Suggested question",
    }
