"""Render high fidelity masters and a portable screening copy without writing any previous asset."""

import subprocess as sp
import sys
from pathlib import Path

work = Path(sys.argv[1]).resolve()
here = Path(__file__).parent.resolve()
out = here.parent / "build"
out.mkdir(exist_ok=True)
master = out / "Walter-V9-1080p.mp4"
captions = here / "Walter-V9.vtt"
ff = ["ffmpeg", "-v", "error", "-y"]
video = [
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-profile:v",
    "high",
    "-level",
    "4.1",
    "-pix_fmt",
    "yuv420p",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-g",
    "48",
    "-force_key_frames",
    "6.5,10,15.2,19.5,25.5,30,33,36.5,46.5,55,61,65,78,84,94,98,103,109,119,124,130,135,140.5,145,150,156.5,160,167,176,178,181,183,186,190.5,193.5,198,202,205,210,218.25,234",
]
meta = [
    "-movflags",
    "+faststart",
    "-metadata",
    "title=Walter | Keep the line running",
    "-metadata:s:a:0",
    "language=eng",
    "-t",
    "238",
]
mode = sys.argv[2] if len(sys.argv) > 2 else "all"
if mode not in {"all", "master", "audio", "captions", "compact"}:
    raise SystemExit(f"Unknown export mode {mode!r}")
if mode in ("all", "captions"):
    # The primary edition uses the same JPEG originals and WAV as the clean print.
    sp.run(["node", here.parents[1] / "frontend/film/v9/caption.mjs", work], check=True)
if mode in ("all", "master", "audio"):
    pending = out / "Walter-V9-new.mp4"
    if mode == "audio":
        src = ["-i", master]
        encode = ["-c:v", "copy"]
    else:
        frames = work / "frames"
        assert all((frames / f"{i:04}.jpg").exists() for i in range(5712))
        src = ["-framerate", "24", "-i", frames / "%04d.jpg"]
        encode = (
            [
                "-vf",
                "scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709",
            ]
            + video
            + ["-crf", "15", "-maxrate", "30M", "-bufsize", "44M"]
        )
    sp.run(
        ff
        + src
        + [
            "-i",
            work / "master.wav",
            "-i",
            captions,
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-map",
            "2:s",
        ]
        + encode
        + [
            "-c:a",
            "aac",
            "-b:a",
            "288k",
            "-c:s",
            "mov_text",
            "-metadata:s:s:0",
            "language=eng",
            "-disposition:s:0",
            "0",
        ]
        + meta
        + [pending],
        check=True,
    )
    pending.replace(master)
    print(master, master.stat().st_size, flush=True)
if mode in ("all", "compact"):
    # Portable playback must keep the captions even when a player drops
    # every subtitle stream. The clean full edition carries selectable text.
    subtitled = out / "Walter-V9-Captioned-1080p.mp4"
    tmp = work / "portable.mp4"
    rate = [
        "-b:v",
        "688k",
        "-passlogfile",
        work / "compact",
        "-vf",
        "scale=-2:810:flags=lanczos",
    ]
    sp.run(
        ff
        + ["-i", subtitled, "-map", "0:v"]
        + video
        + rate
        + ["-pass", "1", "-an", "-f", "null", "-"],
        check=True,
    )
    sp.run(
        ff
        + [
            "-i",
            subtitled,
            "-i",
            work / "master.wav",
            "-map",
            "0:v",
            "-map",
            "1:a",
        ]
        + video
        + rate
        + ["-pass", "2", "-c:a", "aac", "-b:a", "128k"]
        + meta
        + [tmp],
        check=True,
    )
    assert tmp.stat().st_size < 25 * 1024**2
    destination = here / "Walter-V9.mp4"
    tmp.replace(destination)
    print(destination, destination.stat().st_size)
