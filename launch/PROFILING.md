# When “on time” still leaves a gap

Acme [ordered 43,500 impellers](../challenge/acme-data/acme/erp/purchase_orders_2025H2-2026.csv#L435) from Dongguan on 10 August 2026. On PO 4500318907, line 1, Acme asked for 23 October and the supplier promised 11 November. [Receipt 5000413552](../challenge/acme-data/acme/erp/goods_receipts.csv#L849) records all 43,500 on 11 November. The supplier met its promise. Acme had asked for the parts **19 calendar days earlier**. The records establish a date gap. They leave the plant's actual production impact unknown.

## Two ways to read the same supplier history

Each mark in the film represents one delivered impeller order line. Walter OS stores each promise and delivery in its supplier history. The [film calculation](profiling.py) joins the buyer’s requested dates to that history using PO and line, verifies material, supplier and quantity, then matches posted receipts. Repeated receipts on the same line count once, on the last posted date.

| Supplier | Delivered lines | By promised date | By requested date |
| --- | ---: | ---: | ---: |
| Dongguan Precision Housings | 32 | 21 (65.6%) | 13 (40.6%) |
| Guangzhou ProRotor | 34 | 28 (82.4%) | 24 (70.6%) |

The table includes all 66 delivered impeller lines from [Walter OS snapshot 3](PRODUCT.md). Three show differences between ordered and received quantities. These measures describe **timing only**. Checking full quantity and quality release requires the underlying receipts. The connected app's comparison of written confirmations to receipts uses a different population.

## What supplier identity adds to the prediction

The [pinned Walter model](https://github.com/aanjneya/fourtls/blob/a021ab770a780a62d617343dccf1b839fdaa9380/walter/engine.py#L24-L64) predicts whether actual delivery will fall **after the promised date**. It learns from requested lead time, quantity, order month, part and supplier. The experiment reruns the same model with supplier identity removed from the inputs. Both runs keep the same supplier training groups, 48 rounds and held-out orders. The grouping simulates federated averaging locally on one machine.

Both runs train on 321 lines ordered and delivered before 1 July 2026. They skip 63 orders placed before that date and delivered on or after it. The test covers all 122 delivered lines across parts ordered on or after 1 July, including 33 late lines. The supplier profile above spans the full archive. Only earlier settled outcomes enter model training. The [market and shipping signals](INTELLIGENCE.md) inform a separate operational risk score.

| Estimate | Brier score across 122 later lines |
| --- | ---: |
| One pooled historical late rate | 0.197552 |
| Walter model without supplier identity | 0.197388 |
| Walter model with supplier identity | 0.188330 |
| Each supplier’s historical late rate, pooled rate for a new supplier | 0.186755 |

The Brier score averages squared differences between predicted probabilities and observed outcomes (late = 1, otherwise 0). Lower is better. Including supplier identity lowered the model's mean squared error **4.59%** relative to the otherwise identical run. The existing Walter OS Evidence screen compares the full model with the pooled rate. The film adds the paired model comparison.

A simple supplier rate scored best here. On the 14 impeller lines alone, the full model scored 0.212353 versus 0.207014 without supplier identity. This is one retrospective test of already delivered orders. It cannot establish future accuracy or gains for every part. The archive uses recorded promises and supplies no independent proof of what each supplier first promised at order time.

## Reproducibility

Run these commands from the repository root with Python 3.10+ and the pinned Git object available locally.

```sh
backend/.venv/bin/python launch/benchmark.py
backend/.venv/bin/python launch/profiling.py --check
```

The [output](../frontend/src/launch/profiles.json) stores ordered receipt histories, the two runs’ scores every four rounds and paired probabilities in order-date order. The script observes the pinned optimizer's return to extract predictions, verifies both scores against the line outcomes, and checks the full run against the archived model. Three deliveries on 12 December postdate the original export. Their dates come from the same archive used in Walter OS. Only `--write` replaces the saved data.
