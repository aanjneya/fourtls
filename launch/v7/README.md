# Walter · Keep the line running · V7

**3:58 · English · 24 fps** · [Portable film](Walter-V7.mp4) · [English subtitles](Walter-V7.vtt) · [Timed narration](lines.json)

Play `launch/build/Walter-V7-1080p.mp4` locally for the cleanest view of the app. Both the master and the portable film have selectable subtitles. Use `Walter-V7-Captioned-1080p.mp4` beside the master if the player strips subtitle tracks. All three play offline. Keep the Acme pilot within the team and authorized judging channel.

## Should the buyer switch suppliers?

One impeller goes into three pump models. When the supplier asks for 6% more, Walter checks the order, the supplier’s record and the journey to the factory. A cheaper offer looks attractive until Walter checks the engineering drawing.

| Time | What the evidence tells us |
|---|---|
| 0:25 | The [recorded run](../../frontend/src/launch/proof.json) adds one price letter to 407 Acme files. Eleven agents handle 18 calls. The supplier requests CNY 6.85 per wheel. The 44,000 units on order 4500319000, line 2, stay at CNY 6.46. Walter drafts a reply for review. |
| 0:37 | A [different order](../PROFILING.md) arrived on 11 November as promised. The factory needed it on 23 October, 19 days earlier. Dongguan met 21 of 32 promised dates and 13 factory deadlines. Each light represents one delivered order line. |
| 1:05 | In the [warehouse example](../v4/PROFILE.md), recording the missing 200 wheels clears the supplier’s fault. Delivery, follow-up and negotiation agents draw on the shared profile. The [first reply time](../v4/profile.json) measures one conversation. The discount and offer to ship half tomorrow are examples. |
| 1:49 | The [historical replay](../../frontend/src/launch/profiles.json) uses 321 settled order lines. Walter estimates a 20.6% chance that Guangzhou will miss its promise for 32,000 wheels on order 4500318875, line 1. This is the one-in-five estimate. |
| 2:10 | [Shortage Radar](../INTELLIGENCE.md) combines shipment records and news with simulated weather, trade and Polymarket signals. Adding market inputs raises Guangzhou’s priority score from 38.1 to 44 out of 100. The separate 68% figure concerns Red Sea detours. The [map](../../frontend/film/v7/radar.ts) illustrates routes and vessel movement. |
| 2:30 | Three Dongguan shipments and four Guangzhou shipments share Yantian. In the [port closure test](../INTELLIGENCE.md#two-separate-prevention-tests), 82,627 wheels at 7,300 per production day last 11.32 days with zero arrivals. Both suppliers face the same interruption. |
| 2:58 | [Sourcing Scout](../v4/SCOUT.md) tests moving Guangzhou’s share to 70%. The apparent annual saving of CNY 194,472 and 4.2-day lead time advantage fall away when Walter finds the quote covers revision B. New orders require C. The buyer can request comparable terms and a backup route before approving any switch. |

**What runs automatically?** [Client rules](../../backend/core/policy.py) can preapprove routine follow-ups. Acme uses control mode. The [anonymous comparison](../../backend/core/benchmarks.py) requires two other eligible suppliers and buyer review for negative feedback. The two-source pilot alone cannot send that comparison. No message or order went out.

**What could the plant save?** At unchanged volume and mix, 1% off the [two suppliers’ CNY 106.47m order book](../v4/value.json) would save CNY 1.06m gross before costs. This is a separate hypothetical saving. At a proposed €490 per plant per month, the year-three target of 200 plants would bring €1.176m annually. See the [market sources and assumptions](../v5/README.md#who-pays).

## Rebuild on the editing Mac

Use the [V5 prerequisites](../v5/README.md#rebuild-on-the-editing-mac), private captures in `launch/build/media` and the [NASA Black Marble 2016 texture](../assets.py#L13) cached at `launch/build/v2/media/earth.jpg`. The [edit](../../frontend/film/v7/cut.ts) uses the V6 score and the included V7 narration takes. Run from the repository root.

```sh
frontend/node_modules/.bin/tsc --project frontend/film/v7
work=launch/build/v7-media
mkdir -p "$work"
python3 -m launch.v6.score "$work/score238.wav"
python3 -m launch.v7.master "$work"
node frontend/film/v7/render.mjs "$work" 1
python3 launch/v7/export.py "$work"
python3 launch/v7/review.py
```

## Screening checks

The [offline figure check](evidence.py) recalculates both suppliers’ delivery counts, the historical order estimate, the shared port, the shortage and the financial scenarios. The two backend checks use temporary databases with sending disabled. Reproducing the second drop requires the private portal quotation on the editing Mac.

```sh
python3 launch/v7/evidence.py
backend/.venv/bin/python launch/proof.py --check
backend/.venv/bin/python launch/intelligence.py --check
```

All three files decoded through 5,712 frames with 48 kHz stereo AAC. The master measured −15.3 LUFS and −1.7 dB true peak. The caption check matched 96 cues to the 53 spoken takes. Only the closing mark remained below the motion threshold for over 0.6 seconds.

The app shots use close-ups of recorded screens with a moving camera, highlights and cursor animation. For a quick review on the editing Mac, `launch/build/Walter-V7-App.mp4` follows the price notice into the profile for 21 seconds. `launch/build/Walter-V7-Intelligence.mp4` runs from the prediction through the simulated stockout for 69 seconds.
