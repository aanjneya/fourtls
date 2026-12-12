"""Conform licensed stock to the 24 fps edit. Source masters stay outside git."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import file_digest
from pathlib import Path
import subprocess as sp
import sys

cache = Path(sys.argv[1]).resolve()
(cache/'stills').mkdir(exist_ok=True,parents=True)
root = Path(__file__).resolve().parents[1]
manifest = Path(__file__).with_name('masters.sha256')
expected = {name: digest for digest, name in (line.split() for line in manifest.read_text().splitlines())}
nasa = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg'
# master id, cut in, source in, shot length, speed
clips = [
    (35907888,9,5,4,2.4), (5716883,30,3,5,1.3),
    (26893777,65,2,4,1.25),(8963676,69,.65,5,1),
    (32386532,100,.65,5,1.45),(18749847,125,8,5,1.5),
    (32386617,141,4,1.5,2.1),(898979,142.5,6,1.5,1),
    (9731129,144,0,1.5,1.65),(35907888,145.5,30,1.5,2.2)
]

def get(url, path):
    if not path.exists():
        part = path.with_suffix('.partial')
        sp.run(['curl','-Lf','--retry','2',url,'-o',part],check=True)
        part.rename(path)
    with path.open('rb') as stream:
        if file_digest(stream, "sha256").hexdigest() != expected[path.name]:
            raise ValueError(f"{path.name} differs from the original. Check the source before rendering.")

def ff(file,output,filters,frames=1,start=0):
    sp.run(['ffmpeg','-loglevel','error','-y','-threads','3',*(['-ss',str(start)] if start else []),'-i',file,
            '-filter_threads','3','-vf',filters,'-frames:v',str(frames),'-q:v','2', *(['-update','1'] if frames==1 else []),output],check=True)

def cut(spec):
    mid,sec,src,seconds,speed=spec
    path = cache/f'{mid}.mp4'
    if sec==9:
        ff(path,root/'frontend/public/launch/harbour.jpg','scale=1920:1080',start=src)
    dst = cache / 'stills'/str(int(sec*24))
    dst.mkdir(exist_ok=True)
    total = int(24*seconds)
    ff(path,dst/'%03d.jpg',f'setpts=(PTS-STARTPTS)/{speed},fps=24,scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,eq=contrast=1.09:saturation=0.93,colorbalance=rs=-.025:gs=.012:bs=.055:rh=.02:bh=-.02',total,src)
    assert (dst/f'{total:03d}.jpg').exists(), path
    print(mid,sec,total,flush=True)

get(nasa,cache/'nasa.jpg')
ff(cache/'nasa.jpg',cache/'earth.jpg','scale=6144:3072')
with ThreadPoolExecutor(3) as pool:
    # The opening and the closing montage use different sections of the same file.
    ids = list(dict.fromkeys(clip[0] for clip in clips))
    list(pool.map(get, [f'https://www.pexels.com/download/video/{mid}/' for mid in ids],
                  [cache/f'{mid}.mp4' for mid in ids]))
    list(pool.map(cut,clips))
