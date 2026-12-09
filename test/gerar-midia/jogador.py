import numpy as np, subprocess, json, math
W,H,FPS,DUR=1280,720,30,8
rng=np.random.default_rng(1)
bg=(rng.random((H,W+800,3))*90+40).astype(np.uint8)
# quadra: linhas e manchas
for x in range(0,W+800,160): bg[:,x:x+4]=200
bg=np.clip(bg.astype(int)+ (np.sin(np.arange(W+800)/37.0)*25).astype(int)[None,:,None],0,255).astype(np.uint8)
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','veryfast','-crf','20','-g','30','-pix_fmt','yuv420p','jogador.mp4'],stdin=subprocess.PIPE)
truth=[]
for i in range(FPS*DUR):
    t=i/FPS; pan=int(40*t)
    fr=bg[:,pan:pan+W].copy()
    fr=np.clip(fr.astype(int)+rng.integers(-6,7,fr.shape),0,255).astype(np.uint8)
    cx=int(260+90*t); cy=int(380+70*math.sin(t*1.3))
    # "jogador": camisa vermelha com número branco e bermuda escura
    fr[cy-34:cy+6, cx-16:cx+16]=[200,30,40]; fr[cy-24:cy-8, cx-5:cx+5]=[240,240,240]
    fr[cy+6:cy+30, cx-14:cx+14]=[25,25,60]; fr[cy-48:cy-34, cx-8:cx+8]=[220,170,130]
    # outro jogador parecido cruzando
    ox=int(1000-110*t); oy=int(330)
    if 0<ox<W-20: fr[oy-34:oy+6, ox-16:ox+16]=[40,60,200]; fr[oy+6:oy+30, ox-14:ox+14]=[25,25,60]
    truth.append([t,cx,cy-12])
    p.stdin.write(fr.tobytes())
p.stdin.close(); p.wait()
json.dump(truth,open('jogador.json','w'))
print('ok')
