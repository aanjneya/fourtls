# Supplier profile evidence

Run `backend/.venv/bin/python -m launch.v4.profileproof` at the repository root. This checks [the animation data](profile.json) against the offline agents and, when available, the private 12 December pilot snapshot. Use `--portal PATH` for another local copy or `--write` to regenerate the JSON. The script opens the portal database read-only and writes the example to a temporary database with mail and tracing disabled.

## What the pilot measured

- [Supplier Profiler](../../backend/agents/profiler.py) matches one written promise to the date cumulative posted receipts cover the order. Across parts, Dongguan met 85 of 108 such promises (78.7%). Early receipts count as zero days late. Mean delay was 0.51 day. The [comparison](../../backend/core/benchmarks.py) uses the median of the five other Acme suppliers’ mean delays, 0.39 day. This mixed-category pilot cannot establish an industry average. The [66 impeller lines](../PROFILING.md) use a different timing definition and population.
- Wall-clock time from sending to the first linked reply was 2 minutes 48 seconds for Dongguan and 3 minutes 47 seconds for Guangzhou. Each has one pilot thread. Neither supports a typical response time. Dongguan confirmed revision C, with prices and capacity pending a promised reply by 18 December. The proposal to increase price by 6% remains open. Walter can [learn which tactics worked](../../backend/agents/learning.py) from buyer reviews, but this snapshot has no reviewed negotiation outcomes.

## Why the missing 200 matter

An isolated [Data Detective](../../backend/agents/detective.py) and Profiler run extends the [existing scenario test](../../backend/tests/test_detective.py). The supplier is fictional. With 1,000 ordered and confirmed, an open receipt for 800 prompts a check of the remaining deliveries. When Receiving closes the line and explicitly records a short delivery, the supported fault enters the supplier profile. The playbook calls for written split quantities and reconciliation before closure. A second posted receipt of 200 clears the fault. The check sends no email.
