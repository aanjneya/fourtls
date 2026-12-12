# Walter | Should we switch suppliers?

A supplier wants 6% more for a part used in three pumps. The alternative looks faster. Walter finds a common port, then discovers that the competing quote covers the wrong drawing. The buyer has a reason to challenge the increase, a reason to pause the switch and a request each supplier can answer.

**Private CSEE Hack demonstration.** The film uses the fictional Acme pilot. Keep the product build, evidence and recordings within the team and the authorized judging channel. The browser build contains the film. Exclude these assets and the launch entry from any public build.

## Present the film

The 2:30 [browser copy](../frontend/public/launch/Walter.mp4) ships with [English WebVTT](../frontend/public/launch/Walter.vtt). It can play offline without the backend. The local master at `launch/build/Walter-Launch-1080p.mp4` has selectable English captions. Both are 1,920 × 1,080, 24 fps, H.264 and 48 kHz stereo AAC. Use the master for projection or an authorized upload that accepts its size. It exceeds the team’s Git limit and stays on the editing machine.

Use `launch/build/Walter-Captioned-1080p.mp4` for muted playback or judging platforms that drop subtitle tracks. It includes the full soundtrack and burns all 53 cues into the picture. The compact copy is the fallback where file size is constrained.

With backend and frontend dependencies installed, run the following from the repository root. This serves the production build on loopback with a temporary Acme database. Closing it discards the rehearsal workspace.

```sh
npm --prefix frontend run build
backend/.venv/bin/python -m launch.preview
```

Open [the launch player](http://127.0.0.1:5197/?launch=1). During development, `./scripts/walter.sh` also provides [the player on the normal studio port](http://127.0.0.1:5177/?launch=1). The clapperboard beside **Play demo** opens it from the workspace. The two existing guided tours are separate.

1. Choose **Play full film** for the opening line. **Trace the decision** starts on the click at four seconds. Use the video controls for fullscreen, captions, volume and seeking. Space pauses or resumes. Left and right move five seconds. Escape leaves fullscreen or closes the film. The end returns to **Decision**.
2. For a judge who wants to see execution, choose **Agent run → Run agents again**. Walter starts with 407 files, ingests the held-out letter, confirms that the order was untouched and checks the later quote when available. It uses a fresh offline database, local rules and no live mail, model or portal requests.
3. Choose **Compare** to switch between two buyer priorities and the supplier’s perspective. **Decision → Review draft** shows an unsent excerpt. The buyer keeps control. The pricing scenario represents exposure. The factory stoppage, footage and supplier response are illustrations.
4. If the studio is unavailable, the player keeps the saved evidence. If the local portal copy is absent, a fresh run explicitly stops at the letter. The film always shows the original recorded run with both files. Use the master directly if a browser or server fails.

## Evidence and pitch notes

- [Technical assessment and agent matrix](EVIDENCE.md) traces the inputs, workflow, exclusions and reproducible checks.
- [Business case and jury checklist](STRATEGY.md) gives the interviews, official criteria, addressable market, growth estimates, pilot, alternatives and economics. Subscription price, conversion, margins and network effects remain hypotheses.
- [Storyboard and timecoded narration](STORYBOARD.md) covers camera moves, sound, claims and alternative treatments. [The spoken text](lines.json) also drives the captions.
- [Astra shot study](REFERENCE.md) describes the visual review and [all 3,106 frame measurements](reference-frames.csv).

## Rebuild from source

Use the repository dependencies, installed Google Chrome with WebGL 2, curl, a Python 3.12 environment and FFmpeg with libx264 and ffprobe. The edit was built with FFmpeg 9.1 on Apple silicon. Rendering uses the project’s existing Playwright, Three.js and fonts. Keep the local studio running in a separate terminal.

The full capture needs the original challenge directory and the later private quotation at the [runner's configured location](proof.py). A checkout without that quotation can still play the entire film and run `backend/.venv/bin/python launch/proof.py --check --snapshot-only`. Leave the saved evidence unchanged when a document differs. Review the script, drawing revision and dates before changing it.

```sh
set -e
cut=launch/build/media
mkdir -p "$cut"
uv venv --python 3.12 "$cut/py"
py="$cut/py/bin/python"
uv pip install --python "$py" numpy==2.5.5 scipy==1.18.1 pillow==13.0.0 pypdfium2==5.15.2
backend/.venv/bin/python launch/proof.py --check
"$py" launch/assets.py "$cut"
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
frontend/node_modules/.bin/tsc --project frontend/film
npm --prefix frontend run test:ui
./scripts/verify.sh
```

[Asset preparation](assets.py) reads the local cache first. Missing source masters require a network connection. [Checksums](masters.sha256) detect source changes. The first render produces one frame per second in `check/`. Inspect those frames before the full 3,600-frame render. [Capture](../frontend/film/capture.mjs) compares the actual replay to the saved proof. [The edit](../frontend/film/cut.ts) uses one timeline across the screen, documents, 3D geometry and industrial footage. [Export](export.py) creates the master and replaces the compact browser copy after stream and size checks. Restart the preview after rebuilding the frontend. GPU, browser, font and encoder versions can affect individual pixels.

## Media credits

The original score, sound effects and procedural animation were created for Walter. The 29 English voice takes use the Ryan preset from [Qwen3-TTS via MLX](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit). Reuse the included takes for consistent timing. [Voice generation](voice.py) is optional and requires MLX Audio on Apple silicon. The reference film contributed no audio, frames or branding.

Industrial inserts use [Pexels footage under its license](https://www.pexels.com/license/). They illustrate the work. People and locations depicted have no claimed association with Acme, Walter or the named suppliers.

| Shot | Original clip |
|---|---|
| 00:09 and 02:25.5 | [Harbor at sunset](https://www.pexels.com/video/aerial-view-of-busy-industrial-port-at-sunset-35907888/) |
| 00:30 | [Buyer reviewing paperwork](https://www.pexels.com/video/a-woman-reviewing-the-paperwork-on-her-table-5716883/) |
| 01:05 | [Container ship](https://www.pexels.com/video/aerial-view-of-a-container-ship-in-the-ocean-26893777/) |
| 01:09 | [Tablet close-up](https://www.pexels.com/video/close-up-footage-of-a-woman-using-tablet-8963676/) |
| 01:40 | [Industrial robot](https://www.pexels.com/video/industrial-robot-arm-in-high-tech-factory-32386532/) |
| 02:05 | [Freight truck](https://www.pexels.com/video/semi-truck-climbing-a-mountain-on-west-coast-in-oregon-18749847/) |
| 02:21 | [Manufacturing facility](https://www.pexels.com/video/modern-high-tech-manufacturing-facility-overview-32386617/) |
| 02:22.5 | [Metal grinding](https://www.pexels.com/video/industrial-metal-grinding-process-in-workshop-898979/) |
| 02:24 | [City roads](https://www.pexels.com/video/aerial-view-hyperlapse-of-city-at-night-9731129/) |

The globe uses [NASA Earth Observatory’s 2016 Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), by Joshua Stevens using Suomi NPP VIIRS data. The arcs illustrate the business hypothesis. NASA has no affiliation with Walter.
