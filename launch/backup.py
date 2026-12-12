"""Make the short, captioned stage fallback from the finished long cut."""
from pathlib import Path
import subprocess as sp

build = Path(__file__).resolve().parent / "build"
source = build / "Walter-V3-Captioned-1080p.mp4"
dest = build / "Walter-V3-90s.mp4"
# One receipt, the three planes, the letter, two supplier profiles,
# the paired prediction test and the buyer's request. Exactly 2160 frames.
cuts = [(0, 294), (396, 510), (648, 2088), (3324, 3564), (4104, 4176)]
assert sum(b - a for a, b in cuts) == 90 * 24
if sp.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                    "stream=nb_frames", "-of", "csv=p=0", source]).strip() != b"4176":
    raise ValueError("Rebuild the captioned film first")
filters = []
for i, (start, end) in enumerate(cuts):
    duration = (end - start) / 24
    filters.append(f"[0:v]trim=start_frame={start}:end_frame={end},setpts=PTS-STARTPTS[v{i}]")
    filters.append(f"[0:a]atrim=start_sample={start * 2000}:end_sample={end * 2000},"
                   f"asetpts=PTS-STARTPTS,afade=in:d=0.045,afade=out:st={duration - .085}:d=0.085[a{i}]")
filters.append("".join(f"[v{i}][a{i}]" for i in range(len(cuts))) +
               f"concat=n={len(cuts)}:v=1:a=1[v][a]")
sp.run(["ffmpeg", "-y", "-v", "error", "-i", source, "-filter_complex", ";".join(filters),
        "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "17", "-preset", "fast",
        "-pix_fmt", "yuv420p", "-r", "24", "-g", "48", "-colorspace", "bt709",
        "-color_trc", "bt709", "-color_primaries", "bt709", "-c:a", "aac", "-b:a", "224k",
        "-metadata", "title=Walter | Supplier intelligence", "-movflags", "+faststart", dest], check=True)
print(dest, dest.stat().st_size)
