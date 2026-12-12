"""Render high fidelity masters and a portable screening copy without writing any V3 asset."""

import subprocess as sp
import sys
from pathlib import Path

work = Path(sys.argv[1]).resolve()
here = Path(__file__).parent.resolve()
out = here.parent / "build"
out.mkdir(exist_ok=True)
master = out / "Walter-V4-1080p.mp4"
captioned = out / "Walter-V4-Captioned-1080p.mp4"
captions = here / "Walter-V4.vtt"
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
    "5.2,12.4,16.48,21.5,27,31.4,35.34,37.13,40.32,44,59.5,77.5,94.5,98.8,110.5,119.5,125,130.5,135.5,140.58,145.9,153,163,181,190,197.47,203,206.8,213,218.2,226.56,235",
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
if mode in ("all", "master", "audio"):
    pending = out / "Walter-V4-new.mp4"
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
if mode in ("all", "captions"):
    sp.run(["node", here.parents[1] / "frontend/film/v4/caption.mjs"], check=True)
if mode in ("all", "compact"):
    tmp = work / "portable.mp4"
    rate = [
        "-b:v",
        "692k",
        "-passlogfile",
        work / "compact",
        "-vf",
        "scale=-2:810:flags=lanczos",
    ]
    sp.run(
        ff
        + ["-i", master, "-map", "0:v"]
        + video
        + rate
        + ["-pass", "1", "-an", "-f", "null", "-"],
        check=True,
    )
    sp.run(
        ff
        + [
            "-i",
            master,
            "-i",
            work / "master.wav",
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-map",
            "0:s:0",
        ]
        + video
        + rate
        + ["-pass", "2", "-c:a", "aac", "-b:a", "128k", "-c:s", "copy"]
        + meta
        + [tmp],
        check=True,
    )
    assert tmp.stat().st_size < 25 * 1024**2
    destination = here / "Walter-V4.mp4"
    tmp.replace(destination)
    print(destination, destination.stat().st_size)
