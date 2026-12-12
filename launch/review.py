"""Decode the V3 releases, compare subtitles and check for long stationary passages."""
import json
from pathlib import Path
import subprocess as sp
import numpy as np

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parent / 'frontend/public/launch'
CUT = HERE / 'build'
MASTER = CUT / 'Walter-V3-1080p.mp4'
CAPTIONED = CUT / 'Walter-V3-Captioned-1080p.mp4'
STAGE = CUT / 'Walter-V3-90s.mp4'


def check_captions():
    def cues(text):
        for block in text.strip().split('\n\n'):
            rows = block.strip().splitlines()
            if len(rows) < 2:
                continue
            start, end = rows[0].split(' --> ')
            if start.count(':') == 1:
                start = '00:' + start
            if end.count(':') == 1:
                end = '00:' + end
            yield start, end, ' '.join(' '.join(rows[1:]).split())

    source = list(cues((PUBLIC / 'Walter.vtt').read_text()))
    embedded = sp.check_output(['ffmpeg', '-v', 'error', '-i', MASTER,
                                '-map', '0:s:0', '-f', 'webvtt', '-']).decode()
    assert list(cues(embedded)) == source
    narration = json.loads((HERE / 'lines.json').read_text())
    assert ' '.join(v for _, _, v in source) == ' '.join(v for _, _, v in narration)
    assert all(a < b and (not i or source[i-1][1] <= a) for i, (a, b, _) in enumerate(source))
    print(len(source), 'caption cues match', len(narration), 'voice lines and embedded timing')


def motion():
    # Identical scale and delta definition to the reference study.
    args = ['ffmpeg', '-v', 'error', '-xerror', '-i', MASTER, '-an', '-vf',
            'scale=224:126:flags=area', '-fps_mode', 'passthrough',
            '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']
    delta = []
    previous = None
    with sp.Popen(args, stdout=sp.PIPE) as stream:
        while raw := stream.stdout.read(224 * 126 * 3):
            current = np.frombuffer(raw, np.uint8).astype(np.int16)
            delta.append(0 if previous is None else float(np.abs(current - previous).mean()))
            previous = current
        assert stream.wait() == 0
    assert len(delta) == 4176
    edges = np.diff(np.r_[0, (np.array(delta) < .24).astype(int), 0])
    quiet = [(round(int(a) / 24, 2), round(int(b) / 24, 2))
             for a, b in zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1))
             if b - a > .6 * 24]
    print('Review low-motion intervals in seconds', quiet)
    assert all(a >= 171 for a, _ in quiet), 'Inspect a hold before the closing mark'


def check_copy(path, duration):
    streams = json.loads(sp.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                          '-of', 'json', path]))['streams']
    video, audio, *captions = streams
    assert (video['codec_name'], video['width'], video['height'],
            video['r_frame_rate']) == ('h264', 1920, 1080, '24/1')
    assert int(video['nb_frames']) == duration * 24
    assert (audio['codec_name'], audio['channels'], audio['sample_rate']) == ('aac', 2, '48000')
    assert all(abs(float(s['duration']) - duration) < .04 for s in (video, audio))
    assert bool(captions) == (path == MASTER)
    sp.run(['ffmpeg', '-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'], check=True)
    print(path.name, duration, 'seconds', path.stat().st_size, 'bytes')


if __name__ == '__main__':
    check_captions()
    motion()
    web = PUBLIC / 'Walter.mp4'
    assert web.stat().st_size < 25 * 1024**2
    for copy in (MASTER, CAPTIONED, web, STAGE):
        check_copy(copy, 90 if copy == STAGE else 174)
