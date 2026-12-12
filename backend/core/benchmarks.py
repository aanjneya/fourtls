"""Supplier-weighted cohort medians. One replaceable, de-identified snapshot per tenant."""
from __future__ import annotations

import math
from hashlib import sha256
from statistics import median
from typing import Iterable

METRICS = ("reply_hours", "avg_slip_days", "on_time_pct", "quantity_accuracy_pct")


class BenchmarkStore:
    """Accept aggregate measurements only. No raw source rows, contact or supplier IDs.

    The pilot reconstructs one tenant from SQLite. A host combining multiple
    workspaces can call ingest_tenant_metrics for each snapshot before querying.
    """
    def __init__(self):
        self._snapshots: dict[str, list[dict]] = {}

    def ingest_tenant_metrics(self, tenant_id: str, metrics: Iterable[dict]) -> None:
        snapshot = []
        for source in metrics:
            row = {"category": source.get("category") or ""}
            for key in METRICS:
                value = source.get(key)
                if value is not None:
                    if not math.isfinite(value) or value < 0 or (key.endswith("_pct") and value > 100):
                        raise ValueError(f"Invalid {key}")
                    row[key] = value
            snapshot.append(row)
        self._snapshots[sha256(tenant_id.encode()).hexdigest()] = snapshot

    def market_average(self, category: str | None = None) -> dict:
        rows = [r for snapshot in self._snapshots.values() for r in snapshot
                if category is None or r["category"] == category]
        result = {"category": category, "suppliers": len(rows), "sample_sizes": {}}
        for key in METRICS:
            values = [r[key] for r in rows if key in r]
            result["sample_sizes"][key] = len(values)
            result[key] = round(median(values), 2) if values else None
        return result


def compare_peers(profile, profiles) -> None:
    """Compare first replies or completed delivery slip, excluding the subject.

    Require at least two other measured suppliers and three observations for
    the subject. Fall back to the wider workspace before changing the metric.
    """
    store = BenchmarkStore()
    store.ingest_tenant_metrics("peers", (p.model_dump() for p in profiles if p.supplier_id != profile.supplier_id))
    cohorts = [("category", store.market_average(profile.category)), ("global", store.market_average())]
    for metric, count in (("reply_hours", "threads"), ("avg_slip_days", "timed_lines")):
        actual = getattr(profile, metric)
        if actual is None or profile.metrics[count] < 3:
            continue
        for scope, cohort in cohorts:
            n = cohort["sample_sizes"][metric]
            if n < 2:
                continue
            reference = cohort[metric]
            # Treat differences of up to 10% as comparable.
            profile.benchmark = ("faster" if actual < reference * .9 else
                                 "slower" if actual > reference * 1.1 else "average")
            profile.metrics.update(benchmark_metric=metric, benchmark_scope=scope, benchmark_n=n,
                                   benchmark_median=reference, benchmark_sample_size=profile.metrics[count])
            return
