#!/bin/sh
# Gera os vídeos usados pelos testes automáticos numa pasta (padrão: /tmp/claude-0/srv).
set -e
OUT="${1:-/tmp/claude-0/srv}"; mkdir -p "$OUT"; DIR=$(cd "$(dirname "$0")" && pwd); cd "$OUT"
ffmpeg -v error -y -f lavfi -i "testsrc2=size=1280x720:rate=30" -f lavfi -i "sine=f=440:sample_rate=48000" -t 60 -c:v libx264 -preset veryfast -g 30 -c:a aac jogo.mp4
ffmpeg -v error -y -i jogo.mp4 -t 90 -c copy -f mpegts jogo.ts
ffmpeg -v error -y -f lavfi -i "testsrc2=size=640x360:rate=25" -f lavfi -i "sine=f=660" -t 12 -c:v mpeg4 -q:v 5 -c:a mp3 jogo.avi
ffmpeg -v error -y -f lavfi -i "testsrc2=size=640x360:rate=25" -f lavfi -i "anoisesrc=color=pink:amplitude=0.08:d=30" -f lavfi -i "sine=f=3150:d=30" -filter_complex "[2:a]volume='if(between(t,5,5.6)+between(t,12,12.4)+between(t,20,20.8),0.6,0)':eval=frame[w];[1:a][w]amix=inputs=2:normalize=0[a]" -map 0:v -map "[a]" -t 30 -c:v libx264 -preset veryfast -c:a aac apitos.mp4
python3 "$DIR/jogador.py"; python3 "$DIR/quadra.py"
echo "vídeos de teste em $OUT"
