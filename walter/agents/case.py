"""Business case expressed in capacity value. A single event never becomes annual cash savings."""

import math

DEFAULTS = {"monthly": 60, "minutes": 34, "review": 8, "cost": 45, "reuse": 75, "fee": 490, "setup": 1500}
LIMITS = {
    "monthly": 100000,
    "minutes": 480,
    "review": 480,
    "cost": 1000,
    "reuse": 100,
    "fee": 1e6,
    "setup": 1e7,
}


def economics(values):
    if not isinstance(values, dict) or not values.keys() <= DEFAULTS.keys():
        raise ValueError()
    v = {**DEFAULTS, **values}
    if not all(type(a) in (float, int) and 0 <= a <= LIMITS[k] and math.isfinite(a) for k, a in v.items()):
        raise ValueError()
    netMinutes = v["minutes"] - v["review"]
    per = netMinutes / 60 * v["cost"] * (v["reuse"] / 100 if netMinutes >= 0 else 1)
    capacity = per * v["monthly"] * 12
    annual = v["fee"] * 12
    investment = annual + v["setup"]
    margin = capacity / 12 - v["fee"]
    return {
        "inputs": v,
        "hours": round(v["monthly"] * netMinutes / 60, 1),
        "annualCapacity": round(capacity, 2),
        "subscription": annual,
        "firstYear": investment,
        "net": round(capacity - investment, 2),
        "netMinutes": netMinutes,
        "breakEven": math.ceil(investment / (12 * per)) if per > 0 else None,
        "paybackMonths": round(v["setup"] / margin, 1) if margin > 0 else None,
    }
