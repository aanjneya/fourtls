# Walter · Keep the line running · V8

**3:58 · English · 24 fps** · [Portable film](Walter-V8.mp4) · [Subtitles](Walter-V8.vtt) · [Timed narration](lines.json)

Use `launch/build/Walter-V8-1080p.mp4` full screen for judging. The master and portable edition have selectable English subtitles. `Walter-V8-Captioned-1080p.mp4` displays captions in every player. Keep the Acme material within the team and authorized judging channel. All three files work offline.

## One wheel. Should you switch suppliers?

At **0:15**, Walter introduces end-to-end supply chain management. The recorded app close-ups, order history, forecast and Radar evidence come from [the V7 run](../v7/README.md). The factory needs one wheel for each pump. A supplier wants 6% more. To decide whether to switch, the buyer needs to understand both suppliers and the route they share.

At **1:18**, the example buyer asked for a volume discount five times. Three attempts worked. The three amber lights travel from the profile to the negotiator as it considers the next round. The [example outcomes](../../backend/tests/test_learning.py#L64) illustrate [how Walter learns](../../backend/agents/learning.py#L38). The [negotiation agent](../../backend/agents/rounds.py#L264) uses the supplier’s history with that part first, then its wider history with that supplier. A buyer’s positive review alone cannot establish financial savings.

At **2:58**, a cargo flight follows the simulated stockout. Watch the stock line jump on day 11 and reach day 14 with 427 wheels. The [source booking](../../challenge/acme-data/acme/erp/open_shipments.csv) is SHP-2026-04294. Its open purchase order 4500318978, line 1, covers 29,000 impellers. In this [what-if scenario](recovery.json), the supplier sends 20,000 ahead by air, leaving 9,000 on the original booking. The factory can use the split by the end of day 11. All other impeller arrivals remain at zero.

| Production day | Zero arrivals | With the simulated flight |
|---|---:|---:|
| Start | 82,627 | 82,627 |
| 11 | 2,327 | 22,327 |
| 12 | 4,973 short | 15,027 |
| 13 | 12,273 short | 7,727 |
| 14 | 19,573 short | 427 |

This test covers impellers at 7,300 per production day. Other parts and capacity have separate limits. The film models the split from the recorded order. A real flight requires a valid quote, timing, clearance, client approval and a usable receipt. [The planner](../../backend/agents/planner_options.py#L195) checks alternatives against usable delivery dates. The film made no booking or supplier contact.

At **3:06**, the opening question returns. Moving more volume to the other supplier seems cheaper and 4.2 days faster. The change would take eight weeks. The quote is for revision B and new orders require C. Walter withdraws the estimate and holds the switch for the buyer. That comparison excludes the hypothetical air shipment.

## Who pays?

One client company pays one proposed **€490 monthly subscription** across its sites. The order example concerns one client and two suppliers. A 1% reduction at unchanged volume and mix would save CNY 1.06 million gross before costs. The pilot has no verified saving.

| Annual estimate | Client basis | Revenue |
|---|---|---:|
| TAM | About 2.2 million EU manufacturers | €12.94bn |
| SAM | 67,281 German manufacturing businesses with 10+ employees | €395.61m |
| Year-three SOM | Target of 200 paying clients at €5,880 each | €1.176m |

The [Eurostat and Destatis counts](../v5/README.md#who-pays) are market sizing inputs. The subscription and customer target are proposals. The year-three figure is annualized revenue at target adoption.

## Rebuild on the editing Mac

Use the [V7 prerequisites](../v7/README.md#rebuild-on-the-editing-mac), including the authorized app captures and cached Earth texture. The new [cut](../../frontend/film/v8/cut.ts) draws upon the approved V7 shots. The [freighter](../../frontend/film/v8/freighter.ts), [stock trace](../../frontend/film/v8/recovery.ts) and [flight sound](foley.py) render locally. The selected stock Ryan takes are included in `vo/`. Use the editing environment with NumPy and SciPy.

```sh
python3 launch/v8/evidence.py
frontend/node_modules/.bin/tsc --project frontend/film/v8 --noUnusedParameters --noUnusedLocals
work=launch/build/v8-media
mkdir -p "$work"
python3 -m launch.v6.score "$work/score238.wav"
python3 -m launch.v8.master "$work"
node frontend/film/v8/render.mjs "$work" 1
python3 launch/v8/export.py "$work"
sh launch/v8/previews.sh
python3 launch/v8/review.py
```

The two local excerpts are `Walter-V8-Negotiation.mp4` (31.25s) and `Walter-V8-Recovery.mp4` (36.75s). [Review checks](review.py) cover decoding, frame cadence, captions, audio and motion.
