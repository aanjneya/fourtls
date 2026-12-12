"""Encode the master with selectable subtitles and a compact 1080p browser copy."""
import json
from pathlib import Path
import subprocess as sp
import sys

cache = Path(sys.argv[1]).resolve()
output = Path(__file__).resolve().parent/'build'
output.mkdir(exist_ok=True)
web = output.parents[1] / 'frontend/public/launch'
master = output/'Walter-V3-1080p.mp4'
pending = output/'Walter-pending.mp4'
caption = web/'Walter.vtt'
stream = web/'Walter.mp4'
frames = cache/'frames'
if not all((frames/f'{i:04}.jpg').exists() for i in range(4176)):
    raise SystemExit("Full render required. Expected 4,176 frames.")
common = ['ffmpeg','-hide_banner','-loglevel','error','-y']
video = ['-c:v','libx264','-preset','medium','-profile:v','high','-level','4.1',
         '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-g','48','-force_key_frames','5.2,12.4,16.48,21.5,27,31.4,32.3,33.36,35.34,37.13,40.32,44,62,68,73,78,84,87,91,96,101,107.05,112.4,114.2,117.7,119.5,129.5,138.5,142.29,148.5,151.15,153.8,162.36,171']
metadata = ['-movflags','+faststart','-metadata','title=Walter | On time for whom?',
            '-metadata:s:a:0','language=eng','-t','174']
sp.run(common + ['-framerate','24','-i',frames/'%04d.jpg','-i',cache/'master.wav',
         '-i',caption,'-map','0:v','-map','1:a','-map','2:s',
         '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709'] +
         video+['-crf','16','-maxrate','28M','-bufsize','40M','-c:a','aac','-b:a','256k',
                '-c:s','mov_text','-metadata:s:s:0','language=eng','-disposition:s:0','0']+
         metadata+[pending],check=True)
pending.replace(master)
print(master,master.stat().st_size,flush=True)
# Two passes protect sharp type while staying below the team's 25 MiB limit.
rate = ['-b:v','995k','-passlogfile',cache/'webpass']
sp.run(common+['-i',master,'-map','0:v']+video+rate+['-pass','1','-an','-f','null','-'],check=True)
tmp=output/'Walter-web.mp4'
sp.run(common+['-i',master,'-i',cache/'master.wav','-map','0:v','-map','1:a']+
       video+rate+['-pass','2','-c:a','aac','-b:a','119k']+metadata+[tmp],check=True)
for path in [master,tmp]:
    result=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',path]))
    v,a,*subs=result['streams']
    assert (v['width'],v['height'],v['r_frame_rate'],v['nb_frames'])==(1920,1080,'24/1','4176')
    assert (a['sample_rate'],a['channels'])==('48000',2) and abs(float(a['duration'])-174)<.05
    assert bool(subs)==(path==master)
assert tmp.stat().st_size < 25*1024**2
tmp.replace(stream)
print(stream,stream.stat().st_size)
