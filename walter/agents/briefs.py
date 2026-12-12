"""Generate read-only, signal-free walkthroughs for the standalone HTML export."""

from .case import economics
from .planning import plan
from .telemetry import Run


def previews(state):
    mids = sorted({p["mid"] for s in state["suppliers"] for p in s["parts"]})
    return {
        mid: dict(
            plan(state, mid, [], [], trace=Run(preview=True)),
            business=economics({}),
            runs=[],
            alerts=[],
            mock=True,
        )
        for mid in mids
    }
