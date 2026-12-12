# Walter | Should we switch suppliers?

A supplier wants 6% more for a part used in three pumps. The alternative looks faster. Walter finds a common port, then discovers that the competing quote covers the wrong drawing. The buyer has a reason to challenge the increase, a reason to pause the switch and a request each supplier can answer.

**Private CSEE Hack demonstration.** The film uses the fictional Acme pilot. Keep the product build, evidence and recordings within the team and the authorized judging channel. The browser build contains the film. Exclude these assets and the launch entry from any public build.

## Present the film

The 4:58 [browser copy](../frontend/public/launch/Walter.mp4) ships with [English WebVTT](../frontend/public/launch/Walter.vtt). It can play offline without the backend. The local master at `launch/build/Walter-Launch-1080p.mp4` has selectable English captions. Both are 1,920 × 1,080, 24 fps, H.264 and 48 kHz stereo AAC. Use the master for projection or an authorized upload that accepts its size. It exceeds the team’s Git limit and stays on the editing machine.

Use `launch/build/Walter-Captioned-1080p.mp4` for muted playback or judging platforms that drop subtitle tracks. It includes the full soundtrack and burns all 116 cues into the picture. The compact copy is the fallback where file size is constrained. For a stage interruption, the separate captioned **Walter-Port-90s.mp4** in the build directory keeps the Acme interview, letter run, simulated inputs and route deadline. Use the full version for judging because it also covers the supplier response, delivery outcomes, historical test and business case.

With backend and frontend dependencies installed, run the following from the repository root. This serves the production build on loopback with a temporary Acme database. Closing it discards the rehearsal workspace.

```sh
npm --prefix frontend run build
backend/.venv/bin/python -m launch.preview
```

Open [the launch player](http://127.0.0.1:5197/?launch=1). During development, `./scripts/walter.sh` also provides [the player on the normal studio port](http://127.0.0.1:5177/?launch=1). The clapperboard beside **Play demo** opens it from the workspace. The two existing guided tours are separate. On the editing machine, the loopback player prefers the local high-bitrate master if it is newer than the subtitle track.

1. Choose **Play full film** for the opening line. **Trace the decision** starts on the click at four seconds. Use the video controls for fullscreen, captions, volume and seeking. Space pauses or resumes. Left and right move five seconds. Escape leaves fullscreen or closes the film. The end returns to **Decision**.
2. For a judge who wants to see execution, choose **Agent run → Run agents again**. Walter starts with 407 files, ingests the held-out letter, confirms that the order was untouched and checks the later quote when available. It uses a fresh offline database, local rules and no live mail, model or portal requests.
3. In **Signals**, toggle the simulated Polymarket inputs. The score changes from 44 to 38.1 after the cap. Test the 7-, 14- and 21-day closures. Both controls use saved results, so they also work when the API is disconnected.
4. Choose **Compare** to switch between two buyer priorities and the supplier’s perspective. **Decision → Review draft** shows an unsent excerpt. The buyer keeps control. The pricing scenario represents exposure. The factory stoppage, footage and supplier response are illustrations.
5. If the studio is unavailable, the player keeps the saved evidence. If the local portal copy is absent, a fresh run explicitly stops at the letter. The film always shows the original recorded run with both files. Use the master directly if a browser or server fails.

## Where to look

| Time | What to watch |
|---|---|
| 0:04 | The buyer’s click separates the product into physical supply, intelligence and agent actions. |
| 0:35 | Add an actual withheld letter. Follow the audit back to an unchanged order for 44,000 impellers. |
| 0:48 | See the five kinds of risk signals and the limits on how much they can change the decision. |
| 1:28 | Resolve a conflict between two shipment records. Read the Chinese and English clearance draft. |
| 1:48 | Follow two suppliers through one port. See when the plant would exhaust its stock. |
| 2:22 | Test the carton gap. Compare the next day’s receipts and the rotor inspection. |
| 2:43 | Compare cost drivers, avoid allocating the same volume twice and challenge a quote for the wrong drawing. |
| 3:31 | Review the decision, the supplier’s request and the information the supplier cannot see. |
| 3:58 | Check the local prediction experiment against 122 later order lines. |
| 4:21 | Test the buying case for a second plant, then size the German market. |

## Evidence and pitch notes

- [Technical assessment and agent matrix](EVIDENCE.md) traces the inputs, workflow, exclusions and reproducible checks.
- [Scene and code index](COVERAGE.md) maps all 56 agent modules. [Statement report](STATEMENTS.md) records the exact lines exercised and the remaining gaps in three backend packages.
- [Signal calculations and prevention tests](INTELLIGENCE.md) trace the supplier risk, shipment conflict and two different shortage scenarios. [Walter OS](PRODUCT.md) documents the separate frontend snapshot, connected checks and the model evaluation.
- [Business case and jury checklist](STRATEGY.md) gives the interviews, official criteria, addressable market, growth estimates, pilot, alternatives and economics. Subscription price, conversion, margins and network effects remain hypotheses.
- [Storyboard and timecoded narration](STORYBOARD.md) covers camera moves, sound, claims and alternative treatments. [The spoken text](lines.json) also drives the captions.
- [Astra shot study](REFERENCE.md) describes the visual review and [all 3,106 frame measurements](reference-frames.csv).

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
backend/.venv/bin/python -m launch.citations
"$py" launch/assets.py "$cut"
"$py" launch/source.py "$cut"
mkdir -p "$cut/vo"
cp launch/vo/*.wav "$cut/vo/"
"$py" launch/score.py "$cut/score.wav"
"$py" launch/mix.py "$cut"
node frontend/film/capture.mjs "$cut" http://127.0.0.1:5197
node frontend/film/actions.mjs "$cut" http://127.0.0.1:5197
node frontend/film/render.mjs "$cut" 24
node frontend/film/render.mjs "$cut" 1
"$py" launch/export.py "$cut"
node frontend/film/open-captions.mjs
"$py" launch/backup.py
npm --prefix frontend run build
frontend/node_modules/.bin/tsc --project frontend/film
npm --prefix frontend run test:ui
./scripts/verify.sh
```

[Asset preparation](assets.py) reads the local cache first. Missing source masters require a network connection. [Checksums](masters.sha256) detect source changes. The first render produces one frame per second in `check/`. Inspect those frames before the full 7,152-frame render. [Capture](../frontend/film/capture.mjs) compares the actual replay to the saved proof. [The edit](../frontend/film/cut.ts) uses one timeline across the screen, documents, 3D geometry and industrial footage. [Export](export.py) creates the master and replaces the compact browser copy after stream and size checks. Restart the preview after rebuilding the frontend. GPU, browser, font and encoder versions can affect individual pixels.

## Media credits

The original score, sound effects and procedural animation were created for Walter. The 60 English voice takes use the Ryan preset from [Qwen3-TTS via MLX](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit). Reuse the included takes for consistent timing. [Voice generation](voice.py) is optional and requires MLX Audio on Apple silicon. The reference film contributed no audio, frames or branding.

Industrial inserts use [Pexels footage under its license](https://www.pexels.com/license/). They illustrate the work. People and locations depicted have no claimed association with Acme, Walter or the named suppliers.

| Shot | Original clip |
|---|---|
| 00:09 and 04:53.5 | [Harbor at sunset](https://www.pexels.com/video/aerial-view-of-busy-industrial-port-at-sunset-35907888/) |
| 00:30 | [Buyer reviewing paperwork](https://www.pexels.com/video/a-woman-reviewing-the-paperwork-on-her-table-5716883/) |
| 01:44 | [Container ship](https://www.pexels.com/video/aerial-view-of-a-container-ship-in-the-ocean-26893777/) |
| 02:38 | [Tablet close-up](https://www.pexels.com/video/close-up-footage-of-a-woman-using-tablet-8963676/) |
| 03:42 | [Industrial robot](https://www.pexels.com/video/industrial-robot-arm-in-high-tech-factory-32386532/) |
| 04:21 | [Freight truck](https://www.pexels.com/video/semi-truck-climbing-a-mountain-on-west-coast-in-oregon-18749847/) |
| 04:49 | [Manufacturing facility](https://www.pexels.com/video/modern-high-tech-manufacturing-facility-overview-32386617/) |
| 04:50.5 | [Metal grinding](https://www.pexels.com/video/industrial-metal-grinding-process-in-workshop-898979/) |
| 04:52 | [City roads](https://www.pexels.com/video/aerial-view-hyperlapse-of-city-at-night-9731129/) |

The globe uses [NASA Earth Observatory’s 2016 Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), by Joshua Stevens using Suomi NPP VIIRS data. The arcs illustrate the business hypothesis. NASA has no affiliation with Walter.
