# Why Walter asks for an update before placing another order

The [reproduction script](intelligence.py) runs [the same Acme letter experiment](proof.py) in a temporary database, before adding the later revision B quotation. It passes the resulting records through the actual provider, scoring, pre-emptive alert, receiving and stock calculations. The [saved outputs](../frontend/src/launch/intelligence.json) omit personal contact details. All runs disable delivery, online services and remote tracing.

From the repo root, run `backend/.venv/bin/python launch/intelligence.py --check`. Without a flag the script prints the result. Use `--write` only after reviewing changes to the pilot and film.

## Which signals count?

The [provider adapters](../backend/agents/risk_signals.py) supply 21 observations in five groups. The public market, weather and regulation inputs are **offline test scenarios**. The news item and shipment observations come from Acme's own export. Connected mode can query Polymarket Gamma, Open-Meteo, Google News and official regulatory sources. This run made no such requests. The score is a prioritization rule. The separate [delay study](PRODUCT.md) evaluates a model on historical deliveries. No time saving has been measured.

| Group | Observations across Acme | Contribution to Guangzhou ProRotor |
|---|---:|---|
| Prediction markets | 5 | The two highest China-linked readings are 72% on further rare-earth or critical technology export controls and 68% on continued Red Sea rerouting. The mean times 0.16 gives 11.2 risk points. Neither reading predicts a specific delivery. |
| Weather | 3 | Hamburg gusts of 66 km/h contribute to weather severity 56. This yields 4.5 points for a supplier with shipments through Hamburg. |
| Shipment feed | 6 | The SHP-2026-04294 booking update trails the newest shipment record by approximately 30 hours. That adds 5.6 points. No delay is established. PO 4500318978 lists 29,000 impellers and 33,500 rotors on different lines. |
| Regulation | 6 | The China licensing watch scores 82 on a severity scale and contributes 8 points. It identifies a country exposure. Whether the rule covers the part still requires review. |
| News | 1 | The EU demand item does not match the supplier's country. It contributes zero points. |

The [risk calculator](../backend/agents/risk_scoring.py) assigns 15 points to approval and operational issues and 5 to transport exposure. The external inputs total 29.3 points. With no matching portal news the external cap is 24. Guangzhou therefore scores **44 out of 100**, internal grade A. Recalculating the same supplier without market inputs gives 38.1 points. The cap explains why removing an 11.2-point input changes the total by only 5.9. Higher scores indicate more risk. These grades are internal and have no credit-rating meaning.

## From supplier to pump

- The impeller has two sources, 60% Dongguan and 40% Guangzhou. Their weighted risk feeds the part score of 19.2. Both ship through Yantian. A second supplier alone cannot bypass a shared port.
- The magnetic rotor has only Guangzhou. Its 55.8 points combine 19.8 from supplier exposure, 16 from concentration and 20 from an approval issue and a conflicting tracker record. The ECP-48 pump scores 58.3 from the highest component score plus 2.5 for another high-risk component.
- [The pre-emptive playbook](../backend/agents/risk_playbook.py) chooses the highest matching signal above its threshold. The China licensing watch triggers a Chinese and English clearance question for Guangzhou. The script separately checks the shipment and PO pairing against [the receiving handoff](../backend/agents/handoff.py). The draft remains unsent. An existing simulated message blocks a duplicate request to Dongguan. The playbook's lead hours are template settings. The current regulation provider emits `regulations`, so this branch returns the 24-hour default. No elapsed advantage was measured.
- SHP-2026-04234, container NHSU4471921, matches PO 4500318944 line 1 and supplier code PR-RA-2207. Acme's ERP says arrived at port. The spreadsheet says in transit. All 42,000 rotors are confirmed and zero receipts are posted. Verify release and count before using them. A different PO, 4500319005, needs internal approval for 37,000 rotors. The risk engine recommends resolving that approval and qualifying a second source.

## Two separate prevention tests

**Port closure.** The Walter OS [route view](https://github.com/aanjneya/fourtls/blob/a021ab77/walter/src/Routes.jsx) and [twin calculation](https://github.com/aanjneya/fourtls/blob/a021ab77/walter/src/logic.mjs) model zero arrivals from affected sources. Both impeller suppliers use Yantian. With 82,627 units on the books and 7,300 consumed per production day, the modeled balance after 7 days is +31,527. After 14 and 21 days the shortfalls are 19,573 and 70,673. Stock runs out during production day 12 under that assumption. The scenario assigns no probability to a closure.

**This week's constraint.** The [planner](../backend/agents/planner.py) starts with 11 December 2026 book stock. It counts 11.32 production days of impellers, 8.85 of rotors and 4.06 of cartons. Across all three models the five-day plan requires 36,500 cartons. The 29,627 on hand leave a 6,873-unit gap on Friday 18 December. The receiving agent identifies PO 4500318981 for 20,000 cartons due 12 December, missing from the manual tracker with no receipt posted. Verify arrival before ordering more.

The [coverage simulation](../frontend/src/Detail.tsx) adds 6,873 usable cartons once across the shared plan. ECP-48 coverage rises from 19,481 to 24,000, covering its 4,519-unit gap. Each product projection rounds independently. Never infer the plant-wide carton gap by summing rounded pump shortfalls. The forecast assumes steady demand. The scenario requires timely arrival, count and quality release and makes no claim about actual line capacity or orders saved.


## The following day

On **12 December**, two more receipts appear in the [later archive](PRODUCT.md). Receipt 5000413592 records the 20,000 cartons. Receipt 5000413594 records all 42,000 rotors. The inspector checked 500 rotors and released that lot. The carton receipt establishes arrival. Quality release is a separate question. These records close the receiving check on the two incoming shipments. They do not prove that the earlier draft was sent or caused either delivery.
