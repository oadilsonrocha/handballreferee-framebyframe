import numpy as np, subprocess, json, math, cv2
W,H=1280,720
src=np.float32([[-20,-10],[20,-10],[20,10],[-20,10]]); dst=np.float32([[150,640],[1130,640],[900,250],[380,250]])
Hm=cv2.getPerspectiveTransform(src,dst)
def P(pts): return cv2.perspectiveTransform(np.float32(pts).reshape(-1,1,2),Hm).reshape(-1,2).astype(np.int32)
img=np.full((H,W,3),(60,110,170),np.uint8)
cv2.fillPoly(img,[P(src)],(70,140,200))
lines=[[(-20,-10),(20,-10),(20,10),(-20,10),(-20,-10)],[(0,-10),(0,10)]]
def arc(cx,cy,r,a0,a1): return [(cx+r*math.cos(a0+(a1-a0)*i/24),cy+r*math.sin(a0+(a1-a0)*i/24)) for i in range(25)]
for s in (-1,1):
  gx=20*s
  for r in (6,9):
    lines.append(arc(gx,-1.5,r,-math.pi/2,0)+arc(gx,1.5,r,0,math.pi/2) if s<0 else arc(gx,1.5,r,math.pi/2,math.pi)+arc(gx,-1.5,r,math.pi,3*math.pi/2))
for l in lines: cv2.polylines(img,[P(l)],False,(240,240,240),3,cv2.LINE_AA)
p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-t','3','-c:v','libx264','-pix_fmt','yuv420p','quadra.mp4'],stdin=subprocess.PIPE)
for i in range(90): p.stdin.write(img.tobytes())
p.stdin.close(); p.wait()
pts={}
for nm,(x,y) in {"c0":(-20,-10),"c2":(20,-10),"c3":(20,10),"c1":(-20,10),"m0":(0,-10),"t6":(-14,-1.5),"t7":(14,1.5)}.items(): pts[nm]=P([(x,y)])[0].tolist()
json.dump(pts,open('quadra.json','w')); print(pts)
