"""Encode the master with selectable subtitles and a compact 1080p browser copy."""
import json
from pathlib import Path
import subprocess as sp
import sys

cache = Path(sys.argv[1]).resolve()
output = Path(__file__).resolve().parent/'build'
output.mkdir(exist_ok=True)
web = output.parents[1] / 'frontend/public/launch'
master = output/'Walter-Launch-1080p.mp4'
pending = output/'Walter-pending.mp4'
caption = web/'Walter.vtt'
stream = web/'Walter.mp4'
frames = cache/'frames'
if not all((frames/f'{i:04}.jpg').exists() for i in range(7152)):
    raise SystemExit("Full render required. Expected 7,152 frames.")
common = ['ffmpeg','-hide_banner','-loglevel','error','-y']
video = ['-c:v','libx264','-preset','medium','-profile:v','high','-level','4.1',
         '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-g','48','-force_key_frames','4,9,13,18,25,30,35,39.47,43.65,48,57,62,70,78,88,93,98.6,104,108,111,117,121.35,126,139.58,142,150.68,158,163,166.2,173,177.2,187,194,202,207,211,217.1,222,227,229.88,232.75,238,240,251,261,266,277,289,290.5,292,293.5,295']
metadata = ['-movflags','+faststart','-metadata','title=Walter | Should we switch suppliers?',
            '-metadata:s:a:0','language=eng','-t','298']
sp.run(common + ['-framerate','24','-i',frames/'%04d.jpg','-i',cache/'master.wav',
         '-i',caption,'-map','0:v','-map','1:a','-map','2:s',
         '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709'] +
         video+['-crf','16','-maxrate','28M','-bufsize','40M','-c:a','aac','-b:a','256k',
                '-c:s','mov_text','-metadata:s:s:0','language=eng','-disposition:s:0','0']+
         metadata+[pending],check=True)
pending.replace(master)
print(master,master.stat().st_size,flush=True)
# Two passes protect sharp type while staying below the team's 25 MiB limit.
rate = ['-b:v','535k','-passlogfile',cache/'webpass']
sp.run(common+['-i',master,'-map','0:v']+video+rate+['-pass','1','-an','-f','null','-'],check=True)
tmp=output/'Walter-web.mp4'
sp.run(common+['-i',master,'-i',cache/'master.wav','-map','0:v','-map','1:a']+
       video+rate+['-pass','2','-c:a','aac','-b:a','119k']+metadata+[tmp],check=True)
for path in [master,tmp]:
    result=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',path]))
    v,a,*subs=result['streams']
    assert (v['width'],v['height'],v['r_frame_rate'],v['nb_frames'])==(1920,1080,'24/1','7152')
    assert (a['sample_rate'],a['channels'])==('48000',2) and abs(float(a['duration'])-298)<.05
    assert bool(subs)==(path==master)
assert tmp.stat().st_size < 25*1024**2
tmp.replace(stream)
print(stream,stream.stat().st_size)
