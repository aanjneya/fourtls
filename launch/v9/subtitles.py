"""Verify caption visibility and timing in both encoded movies, including the portable print."""

import subprocess as sp
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from launch.v9.review import BURNED, END, HERE, SMALL, cues


def reference_masks(folder):
    schedule = {}
    for i, (start, end, _) in enumerate(cues((HERE / "Walter-V9.vtt").read_text())):
        with Image.open(folder / f"{i}.png") as strip:
            ref = np.asarray(strip.resize((960, 48), Image.Resampling.BOX)).reshape(
                (-1, 4)
            )
        white = np.flatnonzero(ref[:, 0] > 195)
        backing = np.flatnonzero((ref[:, 3] > 200) & (ref[:, 0] < 24))
        assert len(white) > 80 and len(backing) > 200
        for frame in range(round(24 * start / 1000) - 1, round(24 * end / 1000) + 1):
            if start / 1000 <= (frame + 0.5) / 24 < end / 1000:
                assert frame not in schedule
                schedule[frame] = (i, white, backing)
    assert len({cue for cue, _, _ in schedule.values()}) == 96
    return schedule


def visible(path, schedule):
    # Compare the decoded luma under the letterforms with the background
    # inside the same caption. Account for the 3/4-size portable encode.
    area = "iw:72:0:712" if path == SMALL else "iw:96:0:950"
    command = [
        "ffmpeg",
        "-v",
        "error",
        "-xerror",
        "-i",
        path,
        "-an",
        "-vf",
        f"crop={area},scale=960:48:flags=area,format=gray",
        "-fps_mode",
        "passthrough",
        "-f",
        "rawvideo",
        "-",
    ]
    contrasts = []
    with sp.Popen(command, stdout=sp.PIPE) as stream:
        for frame in range(24 * END):
            raw = stream.stdout.read(960 * 48)
            assert len(raw) == 960 * 48
            if frame not in schedule:
                continue
            luma = np.frombuffer(raw, np.uint8)
            i, white, backing = schedule[frame]
            contrast = luma[white].mean() - luma[backing].mean()
            contrasts.append(contrast)
            assert contrast > 112, (path.name, i, frame, contrast)
        assert stream.stdout.read(1) == b"" and stream.wait() == 0
    print(
        f"{path.name} · 96 captions, {len(contrasts)} captioned frames, minimum luma difference {min(contrasts):.1f}/255"
    )


if __name__ == "__main__":
    schedule = reference_masks(Path(sys.argv[1]) / "subtitle-reference")
    for movie in (BURNED, SMALL):
        visible(movie, schedule)
