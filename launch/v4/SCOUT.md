# The impeller decision

Run `backend/.venv/bin/python -m launch.v4.scoutproof` from the repository root to reproduce [the film values](scout.json). The script uses a temporary offline database. It reports skipped checks when the later portal quote or private reply archive is absent. Only `--write` replaces the evidence, and requires both.

## One route

[Shortage Radar](../INTELLIGENCE.md) scores Guangzhou at 38.1 without the simulated Polymarket inputs and 44 with them. External contributions are capped at 24 points. Higher means riskier. The internal part grade is AAA at 19.2 points. Changing only supplier shares in a copy of the same [risk model](../../backend/agents/risk_scoring.py) produces 19.5, still AAA. These are prioritization scores. Both routes use Yantian. If arrivals stop, 82,627 units at 7,300 per production day run out during day 12. By day 14 the gap reaches 19,573. Ask for a confirmed alternate route and delivery slot before relying on additional volume.

## One proposed shift

The [optimizer](../../backend/agents/portfolio.py) tests moving 525,600 of 1,752,000 annual units to Guangzhou. Its share rises from 40% to 70%. Dongguan stays above the 20% minimum. At the supplier mappings of CNY 6.09 versus 5.72 FOB, annual spend falls from CNY 10,410,384 to 10,215,912. The gross difference is CNY 194,472. Weighting 70 and 56 days by volume reduces average lead time from 64.4 to 60.2 days. Actual PO prices differ. The comparison excludes freight, insurance, duty and transition costs.

Both relationships remain, so the model removes no supplier administration. The [planning assumptions](../../backend/agents/sourcing_paths.py) allow eight weeks, 24 buyer hours at €60 and €2,500 for tooling or samples. That is €3,940 before funding a week of buffer stock. The first-year net result is unknown.

## Why the estimate disappears

The later Guangzhou quote covers revision B. New orders require C from 14 December 2026. Reprocessing that quote removes both estimates. The [supplier reply](../../backend/agents/reply_review.py) proposes an insert at USD 18,000 and about four extra weeks. How much overlaps with the planning allowance is unknown. Keep those figures separate. Retain the current order, obtain matching written C terms, capacity, freight and release evidence, then put the decision to the buyer. No change was awarded and no saving was booked.
