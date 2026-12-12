# How the Astra film informed Walter

I used [OpenAI’s Introducing GPT-6.3 Astra](https://www.youtube.com/watch?v=DqJv5m-Tr6s) as a study in camera movement, editing and sound. No footage, narrator samples, logos, music or effects from that film appear in Walter.

The available source was 1,280 × 720, 24 fps. Its 3,106 video frames span 129.42 seconds. The [frame log](reference-frames.csv) measures every decoded frame, starting at frame zero. Visual review covered one-second samples across the film and finer samples at transitions. Audio review used the soundtrack. The measurements are exhaustive, while the shot descriptions summarize intervals.

## Original shot study

| Source time | Observed choice | What Walter borrows |
|---|---|---|
| 0–10 s | A dark field opens onto city lights. A small sunrise on a curved horizon moves independently of restrained central text. The voice enters above a spare melodic line. | Give the eye one place to land. Walter opens with the buyer’s question. Save the largest change of scale for the investment thesis. |
| 10–22 s | A mesh takes the place of the planet surface. The outline survives. Camera distance first grows and then shrinks rapidly. | Retain the silhouette of the actual truck and wheel through the material change. Preserve the geometry and switch the shading. |
| 22–28 s | The camera dives through cloud, finds a terminal and accelerates along the aisles between cranes. A short gap in speech leaves room for the rush of air. | Match the bottom plane to the opening harbor frame. Cut from that aerial view into the moving freight yard. Let the click and bass impact play in a gap in speech. |
| 28–42.75 s | The harbor turns navy. Human questions stay legible in screen space while the camera passes through files, graphs and route lines in depth. | Keep the responsible agent visible above moving evidence. A real notice becomes one highlighted line. Two prices stay together long enough to compare. |
| 42.75–51 s | A sharp change to white resets the eye. A typed request breaks into a field of symbols. The camera travels across interface surfaces. | Give the document a light face against a dark background. Give the app a real action that leads into its exploded view. |
| 51–68.46 s | A digital surface becomes water. The camera crosses the waterline and continues tracking the same subject below it. A plotted measurement follows motion. | Keep the pump’s shaft and vanes aligned through the separation, blueprint pass and rebuild. Anchor the percentage comparison to actual matched lines. |
| 68.46–85.25 s | The central shape survives changes of medium. A sound at each change makes it feel like a deliberate response. | Use the same impeller when the quote and drawing disagree. Typography changes with the evidence. Keep one scenario throughout. |
| 85.25–97.9 s | A foreground subject supplies scale. The lens accelerates into a new setting and shifts from following the subject to looking down from above. | Travel from a high view to axle height. Interleave people at work with what the agents found. |
| 97.9–110.79 s | A technical overlay interrupts an action, then the original movement continues. The camera turns toward the roads below. | Keep the conceptual layer brief. Return from the engineering check to the pump and then into the actual buyer view. |
| 110.79–124.12 s | The fastest section alternates pursuit, overhead and side angles. The engine is temporarily louder than the narration. | Four 36-frame shots return to the physical world. The final industrial sounds sit below the last sentence. |
| 124.12–129.42 s | One last burst resolves into a simple mark on a dark field. | Leave a short pause. Let the final chord decay over Walter’s own wordmark. |

The reference voice sounds like a close, mid-to-low register British presenter. The opening is measured and fairly dry. The delivery speeds up through the technical material, with short silences for mechanical impacts and changes in scale. Walter uses a separate English preset with a brighter American delivery, 60 directed takes and an original score. Matching the reference speaker’s identity was outside the creative brief.

## How to read the frame measurements

The analysis decodes the video into 224 × 126 RGB frames with FFmpeg. For each adjacent pair it takes the absolute difference of each channel value and averages over all channels and pixels, in the range 0–255. The fourth column is mean RGB level, not perceived luminance. A local maximum above 19 within five frames to either side suggests a fast move, cut or flash. It is not necessarily a scene change.

Examples worth stepping through in the original player are frames 556–668 (clouds to docks), 1,026–1,174 (change to white and UI travel), 1,643–2,046 (changes of medium) and 2,659–3,025 (acceleration and ending). The [Walter storyboard](STORYBOARD.md) gives the separate frame-accurate edit times in seconds for the new film.

## The second edit

I compared six more references with the original Astra analysis. For each of the six, I inspected 32 evenly spaced frames at a larger size and measured brightness across every decoded frame of a 360p review copy. The percentages below count pixels below level 16 and above 225 after FFmpeg conversion to 96 × 54 grayscale. Letterboxing contributes to the black count. These figures describe the pictures, without implying an ideal ratio.

| Reference | Frames | Dark / light | Decision in Walter |
|---|---:|---:|---|
| [Das neue iPhone Duo](https://www.youtube.com/watch?v=a6azCps7QTA) | 5,222 | 6.6% / 44.8% | The opening minutes let gestures and scale explain the device against white. Give the actual Acme controls a full white field. Move toward the switch or slider before its value changes. |
| [Introducing Claude Fable 5.2](https://www.youtube.com/watch?v=6a1QSJlsYpU) | 463 | 13.6% / 2.1% | At roughly 3–13 seconds, the edge of a hill holds its position as the material changes. Keep the circular impeller recognizable through physical assembly, cutaway, signal graph and revision check. |
| [OpenAI’s Come Back](https://www.youtube.com/watch?v=xwD6wliWVGo) | 1,296 | 22.7% / 21.4% | This is Ali Tala’s separate piece. It alternates an instrument with a light plot around 13–21 seconds. Walter switches from an actual port control to a moving stock line using the same quantity and days. |
| [The new BMW iX](https://www.youtube.com/watch?v=473qeidAglU) | 1,500 | 31.3% / 0.2% | Road-level pursuit changes to overhead movement around 20–25 seconds. Walter changes elevation between the harbor, truck and factory. |
| [Keep thinking with Claude](https://www.youtube.com/watch?v=FDNkDBNR7AM) | 2,250 | 31.1% / 0.2% | The return to people and their tools around 24–44 seconds gives the diagrams context. Put the Acme buyer’s interview beside the paperwork and close the shortage with dated receiving evidence. |
| [AirPods Max, Journey into sound](https://www.youtube.com/watch?v=toQJE8i0GW0) | 2,949 | 75.4% / 0.2% | Pinpoint highlights reveal materials at 14–30 seconds. Between 75 and 90 seconds the silhouette and name need very little else. The Walter pump uses a black background, a warm edge light and a white drawing pass. The last shot resolves to a white mark on black. |

### How color carries the story

The viewer moves from bright working records to a black field for analysis. On that field, white carries the main observation. Muted grays keep context visible without competing for the eye. Green identifies the supported value or protected stock. Copper marks a question, constraint or assumption. The forecast also crosses a labeled zero line, so its meaning survives loss of color. The original interface retains its own blue controls. Footage and industrial materials retain natural colors. The camera, click and resulting data change replace full-screen chapter cards.

All seven studies informed the edit. The previous edit paired illustrated stock inserts with the product.

## Third edit · the receipt becomes the profile

The other Walter session’s seven decoded frame logs cover 16,786 frames. An independent FFmpeg pass over every reference matched all seven frame counts. Correlations of successive-frame change between the two analyses, in the order of the user’s links, were 0.998, 0.898, 0.927, 0.997, 0.988, 0.999 and 1.000. The two programs use different thumbnail sizes. Visual review included the 22 contact sheets, ten transition grids and both prior Walter edits. The other edit’s original procedural industrial scenes supplied the truck, the port and the inspection station. Its unrelated supplier tour was cut.

The 4:58 Walter master had 18 extended low-motion passages. Each lasted over 0.6 seconds with mean absolute successive-frame RGB change below 0.24 at 224 × 126. The 2:54 edit retains one such passage, the end mark. This test flags places to review. Motion alone cannot tell us whether a number stays readable.

The main visual rule is to keep the evidence in view while its meaning changes. Follow the original date into the gap, the highlighted receipt into a ring of 32 records, and the same records into a comparison based on Acme’s date. Carry the rotating shape into the prediction study. The route joins both suppliers at one port. A stock line intersects zero and becomes a deadline. Use white for original records and black for the analysis. Jade and copper have text and position cues so the result survives without color.

The [storyboard](STORYBOARD.md) and [credits](README.md#media-credits) describe the current edit.
