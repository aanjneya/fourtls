# Walter · Keep the line running · V6

**3:58 · English · 24 fps** · [Portable film](Walter-V6.mp4) · [Subtitles](Walter-V6.vtt) · [Spoken script](lines.json)

For judging, play `launch/build/Walter-V6-Captioned-1080p.mp4` locally. The 1080p master beside it and the portable film have selectable English subtitles. All three play offline. Keep the Acme pilot within the team and authorized judging channel. The [V5 film and evidence](../v5/README.md) remain available.

## Why would a factory with 82,627 wheels run out on day twelve?

| Time | What to watch |
|---|---|
| 0:00–0:38 | A slow camera move across the stock opens the question. A supplier wants 6% more. Walter’s agents can chase routine updates within the client’s rules. This price increase needs review. |
| 0:38–1:38 | One receipt becomes one light in the supplier profile. Dongguan kept 21 of 32 promises, but only 13 deliveries met the factory’s deadline. Check the missing boxes before changing the record. Then see how reply times and past negotiations help the next buyer. |
| 1:38–1:54 | A supplier sees an anonymous comparison and replies with an offer to ship half tomorrow. This example shows how the buyer could avoid switching. |
| 1:54–2:32 | The profile returns for one order of 32,000 wheels. History gives a chance of delay. Shortage Radar looks outside the factory for a risk that could affect both suppliers. |
| 2:32–2:58 | Seven shipments share Yantian. In the simulation nothing arrives, and the plant uses 7,300 wheels a day. The music drops out when the stock runs out. |
| 2:58–3:30 | A switch looks faster and cheaper until Walter checks the drawing. Ask for the current design and a second route. The buyer decides. The spinning impeller becomes the truck’s front tyre. |
| 3:30–3:58 | A hypothetical 1% saving on one plant’s orders leads into the proposed pricing, market size and target of 200 plants. |

## If a judge asks

* **Delivery dates.** The [profile counts](../PROFILING.md) refer to delivered order lines. The two reply times each come from one conversation. The receiving discrepancy, discount history and supplier offer are examples. Negative comparisons need buyer review and two other eligible suppliers. The two-source pilot alone cannot send that comparison. Acme runs in control mode.
* **Prediction.** The [July replay](../../frontend/src/launch/profiles.json) uses 321 settled order lines. The film calls them past orders for brevity. The model estimated a 20.6% chance of missing the promised date for line 4500318875/1. This is the one-in-five estimate. The order arrived three days late. A single outcome cannot establish accuracy.
* **Outside signals.** [Shortage Radar](../INTELLIGENCE.md) assigns risk points out of 100. Weather, trade and Polymarket inputs are simulated in this offline demonstration. The port interruption is a stress test.
* **Money.** The [old drawing](../v4/SCOUT.md) invalidates the apparent savings on the 70% scenario. The separate 1% example is hypothetical gross savings. See the [market sources and assumptions](../v5/README.md#three-distinctions-for-jury-questions) for the subscription model.

## Rebuild on the editing Mac

Use the [V5 prerequisites](../v5/README.md#rebuild-on-the-editing-mac) and a fresh working directory. V6 uses the original score from 2:32 onward. The selected stock Ryan takes are included. No model download is needed for playback or export.

```sh
frontend/node_modules/.bin/tsc --project frontend/film/v6
work=launch/build/v6-media
mkdir -p "$work"
python3 -m launch.v6.score "$work/score238.wav"
python3 -m launch.v6.master "$work"
node frontend/film/v6/render.mjs "$work" 1
python3 launch/v6/export.py "$work"
python3 launch/v6/review.py
```

The [release check](review.py) decoded all three copies, each with 5,712 frames and 48 kHz stereo AAC. It verified 92 cues against 53 takes. The 1080p master measured −15.3 LUFS and −1.6 dB true peak. Only the closing mark remained below the motion threshold for over 0.6 seconds. The portable copy is 24,509,516 bytes.
