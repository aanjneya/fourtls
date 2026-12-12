# Walter | On time for whom?

**2 minutes 54 seconds · 1080p24 · English · Version 3**

A truck brings Acme 43,500 impellers. The supplier met its promise. Acme had asked for the parts 19 days earlier. When that same supplier asks for 6% more, should the buyer switch? The answer depends on which deadline matters, what the delivery history predicts, and whether a second supplier actually offers another way in.

**Private CSEE Hack demonstration.** The film uses the fictional Acme pilot. Keep the product build, evidence and recordings within the team and the authorized judging channel. The browser build contains the film. Exclude these assets and the launch entry from any public build.

## Present the film

| Copy | Use |
|---|---|
| `launch/build/Walter-V3-Captioned-1080p.mp4` | Judging copy. All 61 captions are in the picture. The audio includes the full lower-register narration, score and effects. |
| `launch/build/Walter-V3-1080p.mp4` | Highest-quality local master with selectable English captions. |
| [Browser version](../frontend/public/launch/Walter.mp4) and [WebVTT](../frontend/public/launch/Walter.vtt) | Compact full film in Git, playable with the backend offline. |
| `launch/build/Walter-V3-90s.mp4` | Stage backup. Preserves the receipt, three planes, letter run, comparison, prediction test and buyer decision. Use the full version for the shared port, revision check and business case. |

All copies use H.264 and 48 kHz stereo AAC. The three large exports stay on the editing machine. The previous long edit is preserved under `launch/build/v2/` and in [the earlier revision](https://github.com/aanjneya/fourtls/tree/c60db1b/launch).

With backend and frontend dependencies installed, run the following from the repository root. This serves the production build on loopback with a temporary Acme database. Closing it discards the rehearsal workspace.

```sh
npm --prefix frontend run build
backend/.venv/bin/python -m launch.preview
```

Open [the launch player](http://127.0.0.1:5197/?launch=1). During development, `./scripts/walter.sh` also provides [the player on the normal studio port](http://127.0.0.1:5177/?launch=1). The clapperboard beside **Play demo** opens it from the workspace. The two existing guided tours are separate. On the editing machine, the loopback player prefers the local high-bitrate master if it is newer than the subtitle track.

1. Choose **Play full film** or **Trace the decision** to start with the truck. Use the video controls for fullscreen, captions, volume and seeking. Space pauses or resumes. Left and right move five seconds. Escape leaves fullscreen or closes the film. The end returns to **Decision**.
2. For a judge who wants to see execution, choose **Agent run → Run agents again**. Walter starts with 407 files, ingests the held-out letter, confirms that the order was untouched and checks the later quote when available. It uses a fresh offline database, local rules and no live mail, model or portal requests.
3. In **Profiles**, switch between the supplier’s promise and Acme’s request. Pick a mark, use the arrows to inspect each receipt, then compare the prediction results for all parts and impellers alone. The examples use the pinned December archive.
4. In **Signals**, toggle the simulated Polymarket inputs. The score changes from 44 to 38.1 after the cap. Test the 7-, 14- and 21-day closures. Both controls use saved results, so they also work when the API is disconnected.
5. Choose **Compare** to switch between two buyer priorities and the supplier’s perspective. **Decision → Review draft** shows an unsent excerpt. The buyer keeps control. The pricing scenario represents exposure. The closure and volume tests are scenarios. The draft stays unsent.
6. If the studio is unavailable, the player keeps the saved evidence. If the local portal copy is absent, a fresh run explicitly stops at the letter. The film always shows the original recorded run with both files. Use the master directly if a browser or server fails.

## Where to look

| Time | What to watch |
|---|---|
| 0:00 | The truck, the original confirmation, and a timeline exposing the 19-day gap. |
| 0:16 | A click on the impeller separates physical supply, intelligence and agent actions. |
| 0:27 | A 6% letter enters an offline agent run. A different order for 44,000 remains at CNY 6.46. |
| 0:37 | Open the delivery history. Each of the 66 impeller lines becomes one mark. |
| 1:02 | Compare two predictions for each of 122 later lines. Knowing the supplier lowers error 4.6% overall. The impeller subset has 2.6% higher error. |
| 1:27 | Check shipments, weather, trade rules, news and prediction markets in the separate risk score. |
| 1:47 | Both suppliers use Yantian. Simulate a closure and see when the plant would exhaust its stock. |
| 2:09 | The revision mismatch rules out a price comparison. Review the supplier request. |
| 2:28 | A receipt improves the next record. The proposed pilot tests whether enough time comes back to the buyer. |

## Evidence and pitch notes

- [Technical assessment and agent matrix](EVIDENCE.md) traces the inputs, workflow, exclusions and reproducible checks.
- [Scene and code index](COVERAGE.md) maps all 56 agent modules. [Statement report](STATEMENTS.md) records the exact lines exercised and the remaining gaps in three backend packages.
- [Receipt matching and model comparison](PROFILING.md) distinguishes a supplier’s promised date from the buyer’s request, with the exact training split, paired predictions and limitations.
- [Signal calculations and prevention tests](INTELLIGENCE.md) trace the supplier risk, shipment conflict and two different shortage scenarios. [Walter OS](PRODUCT.md) documents the separate frontend snapshot, connected checks and the model evaluation.
- [Business case and jury checklist](STRATEGY.md) gives the interviews, official criteria, addressable market, growth estimates, pilot, alternatives and economics. Subscription price, conversion, margins and network effects remain hypotheses.
- [Storyboard and timecoded narration](STORYBOARD.md) covers camera moves, sound, claims and the reason for each shot. [The spoken text](lines.json) also drives the captions.
- [Astra shot study](REFERENCE.md) describes the visual review and [all 3,106 Astra frame measurements](reference-frames.csv), plus the cross-check of all 16,786 reference records.

## Rebuild from source

Use the repository dependencies, installed Google Chrome with WebGL 2, curl, a Python 3.12 environment and FFmpeg with libx264 and ffprobe. The edit was built with FFmpeg 9.1 on Apple silicon. Rendering uses the project’s existing Playwright, Three.js and fonts. Keep the local studio running in a separate terminal.

The full capture needs the original challenge directory and the later private quotation at the [runner's configured location](proof.py). A checkout without that quotation can still play the entire film and run `backend/.venv/bin/python launch/proof.py --check --snapshot-only`. Leave the saved evidence unchanged when a document differs. Follow [the isolated Walter OS capture instructions](PRODUCT.md) once before the commands below to populate the <code>os*.png</code> images and layout file. Review the script, drawing revision and dates before changing it.

```sh
set -e
cut=launch/build/media
mkdir -p "$cut"
uv venv --python 3.12 "$cut/py"
py="$cut/py/bin/python"
uv pip install --python "$py" numpy==2.5.5 scipy==1.18.1 pillow==13.0.0 pypdfium2==5.15.2
backend/.venv/bin/python launch/proof.py --check
backend/.venv/bin/python launch/intelligence.py --check
backend/.venv/bin/python launch/benchmark.py
backend/.venv/bin/python launch/profiling.py --check
backend/.venv/bin/python -m launch.citations
"$py" launch/source.py "$cut"
mkdir -p "$cut/vo"
cp launch/vo/*.wav "$cut/vo/"
"$py" launch/score.py "$cut/score.wav"
"$py" launch/mix.py "$cut"
node frontend/film/capture.mjs "$cut" http://127.0.0.1:5197
node frontend/film/render.mjs "$cut" 24
node frontend/film/render.mjs "$cut" 1
"$py" launch/export.py "$cut"
node frontend/film/open-captions.mjs
"$py" launch/backup.py
"$py" launch/review.py
npm --prefix frontend run build
frontend/node_modules/.bin/tsc --project frontend/film
npm --prefix frontend run test:ui
./scripts/verify.sh
```

[Capture](../frontend/film/capture.mjs) compares the actual replay to its saved proof. Inspect the first pass under `check/` before the full 4,176-frame render. [The timeline](../frontend/film/cut.ts) coordinates the physical scenes, source documents, original product captures and diagrams. [Export](export.py) creates the master and replaces the browser copy after stream and size checks. Restart the preview after rebuilding the frontend. The legacy asset fetcher, market scene and orbit belong to the previous edit. They are unused by V3.

## Media credits

The 38 English takes use the Ryan preset from [Qwen3-TTS via MLX](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit), with lower-register direction and individual timing edits. Use the checked-in WAVs to reproduce the mix. [Regenerating takes](voice.py) requires MLX Audio on Apple silicon and can vary with software versions. The [score and effects](score.py) are original synthesis.

All industrial shots are procedural. The [plant, inspection robot and port](../frontend/film/industrial.js) adapt the team’s Walter One Letter scenes. The [pump](../frontend/src/launch/physical/pump.ts) uses the product’s parts model. The [globe](../frontend/film/signals.ts) uses world-atlas geography. The named locations and equipment are visualizations. No stock footage, reference film frames, reference voices or third-party music enter this edit.
