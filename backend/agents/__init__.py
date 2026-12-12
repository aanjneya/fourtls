"""All agents. Importing this package registers every agent class in base.REGISTRY."""
from . import chaser, ingest, reconciler, risk, planner, watcher, handoff  # noqa: F401
from .base import REGISTRY, Agent, register  # noqa: F401

from .planner_delivery import PlanningReplyIngest

# Extend the existing Ingest subscription in place so each file and reply is processed once.
REGISTRY[REGISTRY.index(ingest.IngestNormalizer)] = PlanningReplyIngest


# Each feature branch can boot on its own. Never swallow a missing dependency
# or an import error inside a module that is present.
from importlib import import_module
from importlib.util import find_spec

FEATURES = {
    "contract_guard": "contracts",
    "detective": "detective",
    "profiler": "profiles",
    "sourcing_paths": "sourcing",
    "negotiation_prep": "negotiation",
    "chaser_autonomy": "chaser_api",
    "rounds": "rounds",
    "discovery": "discovery",
    "savings": "savings",
    "opportunities": "opportunities",
    "watch_plan": "watch_plan",
}


def optional_module(package: str, name: str):
    qualified = f"{package}.{name}"
    return import_module(qualified) if find_spec(qualified) is not None else None


for _module in FEATURES:
    optional_module(__name__, _module)
