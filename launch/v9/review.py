"""Decode the V9 masters, check timed text and measure motion and the released mix."""

import json
import re
import subprocess as sp
from fractions import Fraction
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent.resolve()
CUT = HERE.parent / "build"
MASTER = CUT / "Walter-V9-1080p.mp4"
BURNED = CUT / "Walter-V9-Captioned-1080p.mp4"
SMALL = HERE / "Walter-V9.mp4"
V8 = HERE.parent / "v8"
SPOKEN = json.loads((HERE / "lines.json").read_text())
END = 238


def cues(vtt):
    def seconds(stamp):
        parts = stamp.split(":")
        return round(
            sum(float(x) * 60**i for i, x in enumerate(reversed(parts))) * 1000
        )

    for block in vtt.strip().split("\n\n"):
        rows = block.strip().splitlines()
        if " --> " not in rows[0]:
            continue
        a, b = rows[0].split(" --> ")
        yield seconds(a), seconds(b), " ".join(" ".join(rows[1:]).split())


def captions():
    reference = list(cues((HERE / "Walter-V9.vtt").read_text()))
    assert " ".join(x[2] for x in reference) == " ".join(x[2] for x in SPOKEN)
    assert len(reference) == 96
    original = json.loads((V8 / "lines.json").read_text())
    assert len(SPOKEN) == len(original) == 53
    changed = {i for i in range(len(SPOKEN)) if SPOKEN[i] != original[i]}
    assert changed == {19, 20, 22}
    for i in range(len(SPOKEN)):
        folder = HERE if i in changed else V8
        assert (folder / "vo" / f"{i:02}.wav").is_file()

    def unchanged(track):
        return [
            cue
            for cue in track
            if cue[0] < 94120 or cue[0] >= 109160 or cue[0] == 102710
        ]

    assert unchanged(reference) == unchanged(cues((V8 / "Walter-V8.vtt").read_text()))
    previous = 0
    for a, b, text in reference:
        assert previous <= a < b <= END * 1000
        assert len(text) * 1000 / (b - a) < 17.2
        previous = b
    embedded = sp.check_output(
        ["ffmpeg", "-v", "error", "-i", MASTER, "-map", "0:s:0", "-f", "webvtt", "-"]
    ).decode()
    assert list(cues(embedded)) == reference
    print(len(reference), "cues for", len(SPOKEN), "takes, text and timings verified")


def clock(path, frames):
    # Check every PTS in presentation order. An average of 24 fps can hide a
    # doubled frame followed by a very short frame at an edit.
    probe = sp.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=time_base,nb_frames:packet=pts,duration",
            "-of",
            "json",
            path,
        ]
    )
    report = json.loads(probe)
    stream = report["streams"][0]
    ticks = Fraction(stream["time_base"]) * 24
    packets = sorted((int(p["pts"]), int(p["duration"])) for p in report["packets"])
    assert len(packets) == frames == int(stream["nb_frames"])
    for index, (pts, duration) in enumerate(packets):
        assert pts * ticks == index and duration * ticks == 1, (path, index)


def check(path):
    probe = sp.check_output(
        ["ffprobe", "-v", "error", "-show_streams", "-of", "json", path]
    )
    video, audio, *subs = json.loads(probe)["streams"]
    assert video["codec_name"] == "h264" and video["pix_fmt"] == "yuv420p"
    assert (video["width"], video["height"]) == (
        (1440, 810) if path == SMALL else (1920, 1080)
    )
    assert video["r_frame_rate"] == "24/1" and int(video["nb_frames"]) == 24 * END
    assert (audio["codec_name"], audio["channels"], audio["sample_rate"]) == (
        "aac",
        2,
        "48000",
    )
    assert all(abs(float(s["duration"]) - END) < 0.04 for s in (video, audio))
    assert len(subs) == int(path == MASTER)
    if subs:
        assert subs[0]["codec_name"] == "mov_text"
        assert subs[0]["tags"]["language"] == "eng"
    sp.run(
        ["ffmpeg", "-v", "error", "-xerror", "-i", path, "-f", "null", "-"], check=True
    )
    clock(path, 24 * END)
    print(path.name, END, "seconds", path.stat().st_size, "bytes", flush=True)


def motion():
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-xerror",
        "-i",
        MASTER,
        "-an",
        "-vf",
        "scale=224:126:flags=area",
        "-fps_mode",
        "passthrough",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "-",
    ]
    delta = []
    prev = None
    with sp.Popen(cmd, stdout=sp.PIPE) as stream:
        while raw := stream.stdout.read(224 * 126 * 3):
            current = np.frombuffer(raw, np.uint8).astype(np.int16)
            delta.append(0 if prev is None else float(np.abs(current - prev).mean()))
            prev = current
        assert stream.wait() == 0
    assert len(delta) == 24 * END
    assert all(v > 0 for v in delta[1:]), "Repeated picture"
    edges = np.diff(np.r_[0, (np.array(delta) < 0.24).astype(int), 0])
    slow = [
        (round(int(a) / 24, 2), round(int(b) / 24, 2))
        for a, b in zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1))
        if b - a > 0.6 * 24
    ]
    print("Low-motion intervals", slow)
    assert all(a >= 234 for a, b in slow)


def audio():
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-nostats",
        "-i",
        MASTER,
        "-vn",
        "-af",
        "ebur128=peak=true:framelog=verbose",
        "-f",
        "null",
        "-",
    ]
    summary = sp.run(cmd, check=True, capture_output=True, text=True).stderr.split(
        "Summary:"
    )[-1]
    integrated = float(re.search(r"I:\s+(-?[.\d]+) LUFS", summary)[1])
    peak = float(re.search(r"Peak:\s+(-?[.\d]+) dBFS", summary)[1])
    print("Encoded master", integrated, "LUFS", peak, "dBTP")
    assert -16.5 < integrated < -14.5 and peak <= -1

    def track(path):
        return sp.check_output(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                path,
                "-vn",
                "-c:a",
                "copy",
                "-f",
                "hash",
                "-",
            ]
        )

    assert track(BURNED) == track(MASTER)


if __name__ == "__main__":
    check(MASTER)
    check(BURNED)
    check(SMALL)
    for tag, frames in [
        ("App", 510),
        ("Profile", 684),
        ("Recovery", 882),
        ("Negotiation", 750),
    ]:
        path = CUT / f"Walter-V9-{tag}.mp4"
        if path.exists():
            clock(path, frames)
            print(path.name, frames, "frames at 24 fps")
    assert SMALL.stat().st_size < 25 * 1024**2
    captions()
    audio()
    motion()
