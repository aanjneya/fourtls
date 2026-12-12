# How the Astra film informed Walter

I used [OpenAI’s Introducing GPT-6.3 Astra](https://www.youtube.com/watch?v=DqJv5m-Tr6s) as a study in camera movement, editing and sound. No footage, narrator samples, logos, music or effects from that film appear in Walter.

The available source was 1,280 × 720, 24 fps. Its 3,106 video frames span 129.42 seconds. The [frame log](reference-frames.csv) measures every decoded frame, starting at frame zero. Visual review covered one-second samples across the film and finer samples at transitions. Audio review used the soundtrack. The measurements are exhaustive, while the shot descriptions summarize intervals.

## Shot study

| Source time | Observed choice | What Walter borrows |
|---|---|---|
| 0–10 s | A dark field opens onto city lights. A small sunrise on a curved horizon moves independently of restrained central text. The voice enters above a spare melodic line. | Give the eye one place to land. Walter opens with the buyer’s question. Save the largest change of scale for the investment thesis. |
| 10–22 s | A mesh takes the place of the planet surface. The outline survives. Camera distance first grows and then shrinks rapidly. | Retain the silhouette of the actual truck and wheel through the material change. Preserve the geometry and switch the shading. |
| 22–28 s | The camera dives through cloud, finds a terminal and accelerates along the aisles between cranes. A short gap in speech leaves room for the rush of air. | Match the bottom plane to the opening harbor frame. Cut from that aerial view into the moving freight yard. Let the click and bass impact play in a gap in speech. |
| 28–42.75 s | The harbor turns navy. Human questions stay legible in screen space while the camera passes through files, graphs and route lines in depth. | Keep agent names fixed above moving evidence. A real notice becomes one highlighted line. Two prices stay together long enough to compare. |
| 42.75–51 s | A sharp change to white resets the eye. A typed request breaks into a field of symbols. The camera travels across interface surfaces. | Give the document a light face against a dark background. Give the app a real action that leads into its exploded view. |
| 51–68.46 s | A digital surface becomes water. The camera crosses the waterline and continues tracking the same subject below it. A plotted measurement follows motion. | Keep the pump’s shaft and vanes aligned through the separation, blueprint pass and rebuild. Anchor the percentage comparison to actual matched lines. |
| 68.46–85.25 s | The central shape survives changes of medium. A sound at each change makes it feel like a deliberate response. | Use the same impeller when the quote and drawing disagree. Typography changes with the evidence. Keep one scenario throughout. |
| 85.25–97.9 s | A foreground subject supplies scale. The lens accelerates into a new setting and shifts from following the subject to looking down from above. | Travel from a high view to axle height. Interleave people at work with what the agents found. |
| 97.9–110.79 s | A technical overlay interrupts an action, then the original movement continues. The camera turns toward the roads below. | Keep the conceptual layer brief. Return from the engineering check to the pump and then into the actual buyer view. |
| 110.79–124.12 s | The fastest section alternates pursuit, overhead and side angles. The engine is temporarily louder than the narration. | Four 36-frame shots return to the physical world. The final industrial sounds sit below the last sentence. |
| 124.12–129.42 s | One last burst resolves into a simple mark on a dark field. | Leave a short pause. Let the final chord decay over Walter’s own wordmark. |

The reference voice sounds like a close, mid-to-low register British presenter. The opening is measured and fairly dry. The delivery speeds up through the technical material, with short silences for mechanical impacts and changes in scale. Walter uses a separate English preset with a brighter American delivery, 29 directed takes and an original score. Matching the reference speaker’s identity was outside the creative brief.

## How to read the frame measurements

The analysis decodes the video into 224 × 126 RGB frames with FFmpeg. For each adjacent pair it takes the absolute difference of each channel value and averages over all channels and pixels, in the range 0–255. The fourth column is mean RGB level, not perceived luminance. A local maximum above 19 within five frames to either side suggests a fast move, cut or flash. It is not necessarily a scene change.

Examples worth stepping through in the original player are frames 556–668 (clouds to docks), 1,026–1,174 (change to white and UI travel), 1,643–2,046 (changes of medium) and 2,659–3,025 (acceleration and ending). The [Walter storyboard](STORYBOARD.md) gives the separate frame-accurate edit times in seconds for the new film.
