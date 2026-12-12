# Walter · Keep the line running

**3:58 · English · 24 fps** · [Portable film with subtitles](Walter-V9.mp4) · [English captions](Walter-V9.vtt) · [Timed narration](lines.json)

Screen `launch/build/Walter-V9-Captioned-1080p.mp4` from the editing Mac. It includes the subtitles in the picture. The portable copy also keeps the subtitles visible offline. For optional captions, use `launch/build/Walter-V9-1080p.mp4`. Keep the Acme footage within the team and the authorized judging channel.

## Should we switch suppliers?

A line with 82,627 wheels can stop on day twelve. The buyer has just received a 6% price request. Walter uses the supplier’s record, both suppliers’ routes and the part drawing to test whether a cheaper offer could actually keep the factory running.

| Time | What to watch | What it demonstrates |
|---|---|---|
| 0:00–0:25 | One wheel comes out of the pump. The order, intelligence and agent layers separate. | One part links all three pump models to the same decision. |
| 0:25–0:36 | Contract Guard highlights the 6% letter and PO 4500319000/2. The recorded run leaves the order at CNY 6.46 and drafts a reply. | **Real product.** The [agent run](../../frontend/src/launch/proof.json) processed 913 order lines. No reply was sent. |
| 0:36–1:18 | A delivery met the promise but missed the factory’s need by 19 days. The two supplier profiles compare 13/32 with 24/34. The warehouse finds the missing 200. | **Technical depth.** [The archive](../PROFILING.md) distinguishes requested dates from promises. The warehouse illustration shows how a correction can clear a supplier. |
| 1:18–1:49 | Three successful attempts light up the negotiator. Suppliers see how they compare. Shipping sooner can win them more orders. That indirect competition helps Acme get better deals. | [The learning test](../../backend/tests/test_learning.py) supplies five outcomes. In the product the agent prioritizes the same supplier and part. The reply is simulated. Negative comparisons need review and two eligible peers, beyond this two-source pilot. |
| 1:49–2:30 | A 32,000-wheel order leads to a 20.6% historical delay estimate. Radar brings in tracking, weather, news and prediction markets. | [Radar](../INTELLIGENCE.md) assigns 44 points out of 100 to the supplier. The 68% Polymarket input is simulated. Each number answers a different question. |
| 2:30–3:06 | Seven shipments converge on Yantian. The app checks available stock. A flight changes the stock curve before day twelve. | **Taste and clarity.** [The simulation](../v8/recovery.json) diverts 20,000 wheels from a 29,000-wheel booking, available by day eleven. At 7,300 per production day the balance reaches 427 on day fourteen. No flight was booked. |
| 3:06–3:22 | The cheaper supplier shares the same port. The old drawing meets the new requirement. Walter holds the switch. | [The 70% scenario](../v4/SCOUT.md) suggests 4.2 days saved, with eight weeks to move production. The quote covers B, while new orders need C. The final crop shows the common revision rule and the need for a fresh quote. The app’s separate 60% price tier stays outside the shot. |
| 3:22–3:58 | The impeller turns into a truck tyre. One order book leads to the market and subscription model. | **Business case.** A 1% reduction at unchanged volume could save CNY 1.06m gross before costs. The withdrawn sourcing estimate contributes nothing to this illustration. |

**Pricing.** The proposed subscription is €490 per client per month. Suppliers can reply for free. At €5,880 a year, [about 2.2m EU manufacturers and 67,281 German companies with 10+ employees](../v5/README.md#who-pays) imply €12.9bn TAM and €395.6m SAM. The year-three target of 200 clients implies €1.176m in annual subscription revenue. The target and gross savings are projections. The [category growth research](../STRATEGY.md#category-context-and-growth) uses wider industry definitions.

**Authority.** [Client policy](../../backend/core/policy.py) can preapprove routine work. Acme uses control mode. The draft stays unsent and the buyer decides whether to approve a switch. The [agent inventory](../COVERAGE.md#agent-modules-behind-v2-and-the-replay-checks) and [brief](../../challenge/Lio%20Challenge%20Keep%20the%20Line%20Running%20-%20CSEE%202026%20%281%29.pdf) support follow-up questions.

## Reproduce the edit

The final Walter OS capture uses the `walter/` tree at `051b04966208435160f36a11ff9a66f35ee665b7`, identical on `frontend-integration` at `4cfc5d0`, `walter-e2e-fixes` at `d9b43b6` and the editing checkout at `1b24aa6`. The white panels are native screen crops with focus marks. The dark close-ups are labeled recordings of the backend run. The two sources have [different data snapshots](../PRODUCT.md).

Use the [V7 prerequisites](../v7/README.md#rebuild-on-the-editing-mac) and a Python environment with NumPy, SciPy and Pillow. For the new captures follow [the disposable setup](../PRODUCT.md#reproduce-the-private-screens), omit its fetch and archive `1b24aa610dd91b92a267edafbf125e36c58d9cbe`. Replace its last Node invocation with the following command inside the subshell.

```sh
node "$root/launch/v9/capture.mjs" "$root/launch/build/v9-media" http://127.0.0.1:5623 "$studio/private/Walter.html"
```

The [renderer](../../frontend/film/v9/render.mjs) binds the new screens only in this edition. The [mix](master.py) keeps V9’s music at 90% of the V8 level and preserves its effects, timing and gain curve. Only the supplier passage at 1:34–1:49 changes. The three replacement Ryan takes in `vo/` use seeds 6119, 6120 and 2324 with the [local generator](../v7/voice.py). The supplier’s reply and all other lines use V8 audio. The two 1080p editions encode directly from the original frames and 48 kHz stereo mix.

```sh
python3 launch/v8/evidence.py
frontend/node_modules/.bin/tsc --project frontend/film/v9 --noUnusedParameters --noUnusedLocals
work=launch/build/v9-work
mkdir -p "$work"
python3 -m launch.v6.score "$work/score238.wav"
python3 -m launch.v9.master "$work"
node frontend/film/v9/render.mjs "$work" 1
node frontend/film/v9/caption.mjs "$work" --check
python3 launch/v9/export.py "$work"
sh launch/v9/previews.sh
python3 launch/v9/review.py
python3 -m launch.v9.subtitles "$work"
```

The review checks 5,712 frames per edition, the audio stream, motion, all 53 takes and 96 cues. The subtitle check compares the actual letters and backing in every captioned frame of both burned-in editions. The four excerpts in `launch/build/` isolate the app, profile, negotiation and recovery for quick review.
