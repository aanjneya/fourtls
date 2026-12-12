# Walter | Keep the line running

**3:58 · 24 fps · English** · [Portable film](Walter-V4.mp4) · [Caption track](Walter-V4.vtt) · [Timecoded script](lines.json)

Use the 1080p judging copy with captions at `launch/build/Walter-V4-Captioned-1080p.mp4` on the editing Mac. The higher-bitrate `Walter-V4-1080p.mp4` beside it has selectable English captions. The portable 1440 × 810 copy includes a selectable track and fits the repository limit. Keep the fictional Acme pilot within the team and the authorized judging channel. The [V3 player and previous exports](../README.md) remain unchanged.

## One decision

| Film time | What changes for the buyer |
|---|---|
| 0:00 | A receipt for 43,500 impellers meets the supplier’s promise, 19 days after the factory wanted them. A click on the part reveals the physical, intelligence and agent layers. |
| 0:27 | An actual offline agent run ingests the 6% letter and leaves the PO price alone. The film pairs the recorded result with the independently calculated four-part exposure below. |
| 0:37 | [Supplier history](../PROFILING.md) compares the same 66 impeller lines against two dates. [Profiles](PROFILE.md) then compare full delivery delay across parts with five other Acme suppliers. The two reply times come from one pilot thread each. The design is confirmed. Price and capacity remain open. |
| 1:17 | The [receiving test](profileproof.py) animates ten pallets of 100. Receiving checks a gap of 200 before a verified fault enters the profile. A second receipt clears it. |
| 1:34 | On 122 later lines, supplier identity lowered probability error by 4.6% overall. It raised error by 2.6% on the 14 impeller lines. A simple supplier mean was slightly stronger overall. |
| 1:50 | [Shortage Radar](../INTELLIGENCE.md) shows a separate risk score. Weather, trade rules and Polymarket readings are simulated. The closed-port scenario exhausts stock on day 12 and leaves a 19,573-unit gap on day 14. |
| 2:43 | [Sourcing Scout](SCOUT.md) tests 70% Guangzhou. It models CNY 194,472 lower annual spend and 4.2 fewer weighted lead days at reference prices. The part risk rises from 19.2 to 19.5. Both routes still use Yantian. |
| 3:01 | Guangzhou’s quotation is for B. New orders require C. Both projections are withdrawn. The planning allowance and supplier’s proposed insert may overlap. The app asks about the smaller 60% price tier first. No award or email went out. |
| 3:33 | The scope widens to the two suppliers’ entire Hamburg order book. The buyer’s gross savings scenario and Walter’s German subscription model use different currencies and different bases. |

## Three amounts a judge may ask about

- **CNY 842,063.50 at stake.** The 11 December run has 24 open lines across four parts promised from 1 January. Multiply each quantity by the difference between the letter’s rounded offer and its PO price. Five impeller lines account for CNY 87,945 of this figure. The later snapshot adds one line, raising potential exposure to CNY 886,283.50. The proposed increase was disputed.
- **CNY 1,064,669.99 potential gross savings.** In the later snapshot 180 positive 2026 Hamburg order lines across Dongguan and Guangzhou total CNY 107,312,458.50 through 11 December. Deduct one signed cancellation of CNY 845,460. A 1% improvement on CNY 106,466,998.50 at the same volume and mix would yield CNY 1.06 million before costs. The 1% is a sensitivity assumption. There is no settled gain. Keep it separate from the letter and the withdrawn sourcing projection. The [audit](value.py) reproduces the [signed series](value.json) shown in the animation.
- **€122.1 million annual TAM.** [Destatis 2025, section C](https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/Unternehmensregister/Tabellen/unternehmen-beschaeftigtengroessenklassen-wz08.html?view=main%5BPrint%5D) counts 200,623 manufacturing legal units. Of these, 20,766 have 50+ employees. Assume one paying plant per qualifying entity at €490 per month with suppliers replying free. SAM assumes 10% fit among 16,175 midsize firms, or €9.51 million annually. SOM targets 30 paying plants by year three, or €176,400 in annual recurring revenue. See [market sensitivity, interviews and sales plan](../STRATEGY.md#german-annual-subscription-opportunity). The 20-hour monthly time-saving target remains a separate pilot test.

## Production and checks

The [V4 edit](../../frontend/film/v4/cut.ts) calls the previous camera sequence for retained shots. It adds original moving delivery clocks, a receiving dock, a scored impeller, converging routes, a supplier allocation model, the order ledger and a German market animation. [The reference study](../REFERENCE.md) informed changes of scale and match cuts. The separate circuit film was reviewed for moving route and audio cues. No third-party footage, voice recordings or music were copied.

The 53 [selected takes](vo/) use the stock Ryan voice in Qwen3-TTS CustomVoice, directed for a stronger projected low register. [Casting](voice.py) and [conforming](conform.py) are optional. The [score](score.py) is original synthesis. Eight pallet contacts, the late delivery pair, the scanner pass and the stopped machinery are timed to picture. [The mix](master.py) controls speech presence and individual sharp consonants. The decoded master measured −15.5 LUFS and −1.7 dB true peak. Across 5,712 frames, only the end mark held below the review threshold for over 0.6 seconds.

From the repo root, use the backend virtual environment for the evidence and Python 3.12 with NumPy and SciPy for rendering. The complete rebuild uses the [existing private product captures](../README.md) in `launch/build/media`, the installed frontend packages, local Chrome and FFmpeg. Specify a separate working directory. Rebuilding replaces the V4 outputs.

```sh
python3 -m launch.v4.value
backend/.venv/bin/python -m launch.v4.profileproof
backend/.venv/bin/python -m launch.v4.scoutproof
frontend/node_modules/.bin/tsc --project frontend/film/v4
work=launch/build/v4-media
mkdir -p "$work"
python3 launch/v4/score.py "$work/score.wav"
python3 -m launch.v4.master "$work"
node frontend/film/v4/render.mjs "$work" 24
node frontend/film/v4/render.mjs "$work" 1
python3 launch/v4/export.py "$work"
python3 launch/v4/review.py
```
