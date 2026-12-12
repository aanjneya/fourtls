# Acme impeller award exercise

**Historical scenario only.** The newer portal quotation applies to revision B. New orders from 14 December 2026 require C under ECN-2026-118. The supplier requested a drawing and formal change order, with a possible USD 18,000 insert and about four additional weeks. Requote the released revision and check landed costs and written capacity before relying on any example below.

After loading the Acme data with `POST /api/run`, run this read-only scenario from the repo root. It uses buyer-entered price indications from the December 12, 2026 challenge simulation. It sends no messages and writes no bids.

```sh
curl -fsS -H 'Content-Type: application/json' --data-binary @backend/examples/impeller.json \
  'http://127.0.0.1:8000/api/sourcing/optimize?mock=1' |
  jq '.data.options[] | select(.part_id == "CMP-ECP-003") | .proposals[] |
      {allocation, lead_days_saved, negotiation_target, blockers}'
```

The 2027 memo allocates 1,752,000 units. The baseline uses Dongguan's mapped CNY 6.09 at 60% and Guangzhou's CNY 5.95 indication at 40%, totaling CNY 10,571,568. Dongguan still needs to reconfirm today's rate. Guangzhou indicated CNY 5.80 at 60% or higher through January 31, 2027. Dongguan's CNY 6.33 applies only to its own 80% tier and still needs written validity.

**Reconcile the baseline before acting.** In [the PO extract](../../challenge/acme-data/acme/erp/purchase_orders_2025H2-2026.csv), Dongguan PO 4500319000 line 2 from December 11, 2026 records CNY 6.46 versus [CNY 6.09 mapped](../../challenge/acme-data/suppliers/SUP-0019_Dongguan_Precision_Housings/components.csv). Guangzhou PO 4500318988 line 1 from December 1, 2026 records CNY 5.95 versus [CNY 5.72 mapped](../../challenge/acme-data/suppliers/SUP-0029_Guangzhou_ProRotor/components.csv). The scenario uses the lower Dongguan reference while a signed basis remains unresolved. A PO alone cannot establish the valid 2027 price.

The [allocation memo](../../challenge/acme-data/acme/context/memo_2027_volume_round.docx) covers the four dual-source materials for the 2027 award round and requires at least 20% per source. Only impeller changes are in scope here. The other parts stay fixed for supplier counts. Once 2027 ends the optimizer blocks new proposals against this memo until refreshed.

| Guangzhou share | Dongguan units to price | Dongguan gross parity per unit | Annual gross gain if Dongguan agrees to CNY 6.09 | Weighted lead days saved |
|---|---:|---:|---:|---:|
| 60% | 700,800 | CNY 6.385 | CNY 206,736 | 2.8 |
| 70% | 525,600 | CNY 6.58 | CNY 257,544 | 4.2 |
| 80% | 350,400 | CNY 6.97 | CNY 308,352 | 5.6 |

The internal parity price equals baseline spend less Guangzhou's proposed cost, divided by Dongguan's remaining units. Keep this ceiling internal. The gain column assumes a successful negotiation at the old price. The API leaves actual savings unpriced while any target tier is missing. Both suppliers use FOB Yantian. Transit of roughly 32 days is shared. The weighted gains model the 70 versus 56 day lead difference and provide no assurance of earlier plant delivery.

Start with the 60% Guangzhou threshold. Request a matching written 40% Dongguan offer, then request the next two tiers to test the price of further concentration. Confirm the drawing revision, written capacity at each volume, freight, insurance, duty, historic delay costs and PP-07 release. Submit the result for Dr. Maren Vogt's review. A supplier message cannot award volume.

The optimizer returns an `inquiry` template for each eligible part. Supply the buyer, released specification and deadline before opening the round. The `investigate` section can include blocked options. Only `proposals` ranks fully priced, unblocked alternatives. To calculate first-year margin impact, include year-matched revenue in EUR, Finance-approved exchange rates, landed baseline costs and actual switching assumptions. The example deliberately supplies none of those inputs. After expiry, collect refreshed terms or replay the dated example through the isolated test in `backend/tests/test_portfolio.py`.
