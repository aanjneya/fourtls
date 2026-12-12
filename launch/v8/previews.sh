#!/bin/sh
# From the repository root, make two self-contained review excerpts.
set -eu
film=launch/build/Walter-V8
excerpt() {
  ffmpeg -v error -y -ss "$2" -i "$film-1080p.mp4" -t "$3" \
    -map 0:v:0 -map 0:a:0 -c:v libx264 -preset fast -threads 5 -crf 15 \
    -pix_fmt yuv420p -vf "fade=t=in:st=0:d=0.28,fade=t=out:st=$4:d=$5" \
    -c:a aac -b:a 256k -af "afade=t=in:st=0:d=0.22,afade=t=out:st=$6:d=$7" \
    -movflags +faststart "$film-$1.mp4"
  ffmpeg -v error -xerror -i "$film-$1.mp4" -f null -
  ffprobe -v error -show_entries stream=codec_name,duration,nb_frames -of csv "$film-$1.mp4"
}
excerpt Negotiation 77.625 31.25 30.58 0.67 30.69 0.56
excerpt Recovery 149.125 36.75 36.33 0.42 36.56 0.19
