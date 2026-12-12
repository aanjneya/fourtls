"""Authenticated sync into a dedicated local workspace with email, LLM and tracing disabled."""
import os


def main():
    from backend.core import config
    root = config.BACKEND_ROOT / "data" / "portal-check"
    os.environ.update(DB_PATH=str(root / "acme.db"), REPLAY_DB_PATH="", PORTAL_MIRROR=str(root / "files"),
                      CHASER_SEND="false", LANGFUSE_ENABLED="false", WATCH_INTERVAL_MIN="0",
                      RISK_REFRESH_INTERVAL_MIN="0", CHASER_POLL_MIN="0")
    config.reset_settings()
    settings = config.get_settings()
    if settings.mock_mode or not settings.portal_api_token or not settings.portal_base_url.startswith("https://"):
        raise SystemExit("Set MOCK_MODE=false for this command and configure the HTTPS portal and team token.")
    from backend import system
    from backend.agents.opportunities import latest
    from backend.core import events, llm, models as m, store
    from backend.examples.check_integrations import compare_manifest
    token = llm.local_analysis.set(True)
    try:
        system.bus()
        watcher = next(a for a in system._agents if a.name == "watcher")
        print("Portal vs local snapshot", compare_manifest(settings.data_root, watcher.list_portal()), flush=True)
        for _ in range(2):
            run = system.watch_once()
            print("Live portal, local analysis", run, flush=True)
            if run.get("failures") or run.get("skipped"):
                raise SystemExit("Incomplete sync. Check the local run log.")
        files = watcher.list_portal()
        counts = compare_manifest(settings.portal_mirror, files)
        print("Portal vs mirror", counts)
        if counts["added"] or counts["changed"] or counts["only_local"]:
            raise SystemExit("Mirror differs from latest listing. Recheck before relying on it.")
        print("Rows", {cls.__name__: len(store.all_rows(cls)) for cls in
                       (m.Supplier, m.PurchaseOrder, m.GoodsReceipt, m.ContractAudit, m.SupplierProfile)})
        refreshed = system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="integration_check")
        if refreshed["failures"] or latest()["state"] != "current":
            raise SystemExit("Sourcing monitor could not refresh the synchronized evidence.")
        print("Opportunity monitor", latest()["state"], len(latest()["opportunities"]))
    finally:
        llm.local_analysis.reset(token)


if __name__ == "__main__":
    main()
