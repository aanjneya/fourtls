# Decisions

> Lightweight Architecture Decision Record (ADR) log for **csee-hack**.
> Append a short entry only when it saves teammates >15 minutes or settles a real trade-off.

## Template

```markdown
### [HH:MM] <Decision Title> (by <aanjneya|leo|devansh|shaurya>)
- **Context**: Why this decision was needed.
- **Decision**: What we chose.
- **Trade-offs**: What we gave up or need to watch out for.
```

---

## Log

### Initial Setup
- **Context**: 4-person hackathon team (`aanjneya`, `leo`, `devansh`, `shaurya`) collaborating with multiple coding agents.
- **Decision**: Use `.brain/` pushed automatically to `main` via `scripts/brain-push.sh` (temporary worktree) with 2-tier context loading, `.brain/TASKS.md` lightweight ownership, `API_CONTRACT.ts`, and `MOCK_MODE=true`.
- **Trade-offs**: Dropping lock files relies on `.brain/TASKS.md` + feature-folder isolation + table communication instead of hard locks.

### Pre-Kickoff Infrastructure Hardening (by aanjneya)
- **Context**: SWOT review identified silent-clobber risk in `brain-push.sh`, prompt-only guardrails, Windows symlink risk, doc tax, and Hour-18 branch divergence risk.
- **Decision**:
  1. Upgraded `scripts/brain-push.sh` to 3-way `git merge-file` + safe post-push local snapshot restore + auto-ID detection (`git config hackathon.teammate`).
  2. Added `.githooks/pre-push` (fast-passes `.brain/` & `challenge/`, verifies code on `main`, blocks `.env` & >25MB, has `ALLOW_MAIN_PUSH=1` escape hatch), stack-agnostic `scripts/verify.sh`, and `scripts/setup.sh`.
  3. Replaced `CLAUDE.md` symlink with `@AGENTS.md`, added `.claude/settings.json` allowlist for zero-intervention brain sync, collapsed live docs to 3-file core + 3h staleness guard, and added 2–3h rolling merge cadence.
- **Trade-offs**: `.githooks/pre-push` requires each teammate to run `./scripts/setup.sh <id>` once; Antigravity/Codex users click "Always allow `./scripts/brain-push.sh`" once for zero-prompt auto-sync.

### LineGuard local workspace (shaurya)
- Keep the team's FastAPI agents as the only supply-chain writer. The assembly and evidence views use a common read model in `backend/core/atlas.py`. The new `source_versions` table points to private, content-addressed files beside the local SQLite database.
- Use `./scripts/lineguard.sh` to run a private offline pilot. The UI polls activity and refreshes after a change. The local folder watcher runs every 15 seconds. External API calls and email delivery are off.

### Procurement projections and review (shaurya)
- Reprocess the mirror with `POST /api/run` after upgrading an existing database. New tables are created automatically. Ingest owns the source records, while the six modules maintain separate projections and review history. See `backend/README.md` for the demo.
- Use a separate offline database for rehearsals. Mock planner mail can appear as sent and block another open thread. The two scanned agreements use verified excerpts keyed by file digest. A changed scan needs review.
- Langfuse v3 exports redacted measurements in live mode only. Local scores remain available at `/api/observability/scores`. Use the API run ID to look up evidence and feedback.

### Sourcing case handoff (shaurya)
- `sourcing_rounds` tracks private RFQs, counters and buyer decisions. `negotiation_outcomes` stores repeatable tactic evidence. Use separate offline and live DB files. Commercial mail does not update orders.
- Start at [the negotiation guide](../backend/NEGOTIATION.md) and `GET /api/profiles/materials/{part_id}/activity`. A submitted offer requires original evidence and buyer verification. Inquiries end with a nonbinding preference.
- Tested at e033e51 with 161 passing, 10 legacy fixture skips, 408 Acme files and local HTTP checks. SMTP/IMAP transport tested with stubs. The supplier indications came through separate challenge correspondence.
