"""Surface high-risk single-source parts and offer a buyer-initiated discovery request."""
from __future__ import annotations

from typing import Any

from ..core.config import get_settings
from .public_directory import suggestions
from .reconciler_rules import CheckContext
from .risk_scoring import ComputedRisk, score_to_grade
from .risk_signals import ExternalSignal, collect_external_signals

SAFE_CANDIDATE_COUNTRIES = ("DE", "PL", "CZ", "JP", "MX", "VN")


def _corridor_score(country: str, signals: list[ExternalSignal]) -> tuple[float, str] | None:
    matching = [s.score_0_100 for s in signals if country in (s.countries or ())]
    if not matching:
        return None
    score = round(min(95.0, 0.65 * max(matching) + 0.35 * sum(matching) / len(matching)), 1)
    return score, score_to_grade(score)[1]


def _replay_examples(countries):
    """Only legacy replay workspaces use the comparison fixture. No claims about real firms."""
    return [
        dict(name=f"Simulated supplier {i + 1}", country=cc, city="", corridor_rating="Simulated",
             corridor_score=20 + i, lead_time_days=21 + i, est_unit_price_eur=None,
             qualification_weeks=4 + i, certifications=[], why_decorrelated="Offline exercise only.")
        for i, cc in enumerate(countries[:3])
    ]


def build_second_source_scouts(
    ctx: CheckContext,
    part_risks: dict[str, ComputedRisk],
    existing_signals: list[ExternalSignal],
) -> list[dict[str, Any]]:
    """Suggest capability searches without contacting external companies or crediting risk savings."""
    targets = sorted(
        [pr for pr in part_risks.values() if pr.is_single_source and pr.grade >= 4],
        key=lambda x: (-x.grade, -x.score_0_100, x.entity_id),
    )[:5]
    if not targets:
        return []

    missing = {c for c in SAFE_CANDIDATE_COUNTRIES if not any(c in (s.countries or ()) for s in existing_signals)}
    signals = list(existing_signals)
    if missing:
        extra, *_ = collect_external_signals(
            countries=missing, shipments=[], documents=[], reference_now=ctx.reference_now,
        )
        signals.extend(extra)

    scored = {cc: score for cc in SAFE_CANDIDATE_COUNTRIES if (score := _corridor_score(cc, signals))}
    settings = get_settings()
    simulated = settings.mock_mode and settings.replay_db_path is not None
    scouts = []
    for pr in targets:
        sup = ctx.suppliers.get(pr.supplier_id)
        mat = ctx.materials.get(pr.entity_id)
        blocked_cc = (sup.country or "").upper() if sup else ""
        capabilities = suggestions(mat.description, mat.category) if mat else []
        drawing = mat.drawing_rev if mat and mat.drawing_rev else "confirm with Engineering"
        alternatives = [cc for cc in SAFE_CANDIDATE_COUNTRIES if cc != blocked_cc]
        corridors = sorted(
            [dict(country=cc, score=scored[cc][0], rating=scored[cc][1])
             for cc in alternatives if cc in scored], key=lambda row: row["score"],
        )[:4]
        projected, grade, rating = pr.score_0_100, pr.grade, pr.rating
        if simulated:
            projected = max(0, projected - float(pr.breakdown.get("single_source") or 14))
            grade, rating = score_to_grade(projected)
        scouts.append({
            "part_id": pr.entity_id,
            "part_name": pr.entity_name,
            "current_supplier_id": pr.supplier_id,
            "current_supplier_name": sup.name if sup else pr.supplier_id,
            "blocked_country": blocked_cc or "N/A",
            "current_score": pr.score_0_100,
            "current_grade": pr.grade,
            "current_rating": pr.rating,
            "projected_dual_score": projected,
            "projected_dual_grade": grade,
            "projected_dual_rating": rating,
            "safe_corridors": corridors,
            "simulated": simulated,
            "candidates": _replay_examples(alternatives) if simulated else [],
            "discovery": {"part_id": pr.entity_id, "public_capability": capabilities[0] if capabilities else None},
            "rfq_subject": f"Second-source review for {pr.entity_id}",
            "rfq_body": (f"Buyer review only. Check the released specification for {pr.entity_id} "
                         f"({pr.entity_name}, revision {drawing}). Confirm demand before sharing volumes. "
                         "Check plant location, outbound routes and common dependencies. Request samples, "
                         "quality evidence, tooling costs, written capacity and comparable landed prices."),
            "evidence": [e.model_dump() for r in pr.reasons for e in r.evidence][:3],
        })
    return scouts
