import json,math
from PIL import Image,ImageDraw
d=json.load(open('dl/ruta_osrm.json'));C=d['routes'][0]['geometry']['coordinates']
z=17;n=2**z;f=lambda a,b:((a+180)/360*n,(1-math.asinh(math.tan(math.radians(b)))/math.pi)/2*n)
q=[f(*c) for c in C];x0=int(min(p[0] for p in q));y0=int(min(p[1] for p in q))
px=[((p[0]-x0)*256,(p[1]-y0)*256) for p in q]
def inv(a,b):
    X=(a/256+x0)/n;Y=(b/256+y0)/n;return [X*360-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*Y))))]
near=lambda a,b,lo=0:min(range(lo,len(px)),key=lambda i:math.hypot(px[i][0]-a,px[i][1]-b))
wp=[f(*w['location']) for w in d['waypoints']];wp=[((p[0]-x0)*256,(p[1]-y0)*256) for p in wp]
i1=near(*wp[1]);i2=near(*wp[2],i1);i6=near(*wp[6]);i7=near(*wp[7],i6)
arch=(1192,776)
N,W,R={},{},{}
_n,_w,_r=json.load(open('dl/all.json'));N={e['id']:e for e in _n};WW={e['id']:e for e in _w}
gr=[e for e in _r if e['id']==8437974][0];gp=[N[i] for m in gr['members'] if m['role']!='inner' and m['ref'] in WW for i in WW[m['ref']]['nodes'] if i in N]
g=[((lambda t:((t[0]-x0)*256,(t[1]-y0)*256))(f(p['lon'],p['lat']))) for p in gp]
print('jardin x',round(min(a for a,b in g)),round(max(a for a,b in g)),'y',round(min(b for a,b in g)),round(max(b for a,b in g)))
cx=sum(a for a,b in g)/len(g);cy=sum(b for a,b in g)/len(g);print('centro',cx,cy,'puerta',px[i7])
belv=(cx*.45+min(g,key=lambda p:p[0]+p[1])[0]*.55,cy*.45+min(g,key=lambda p:p[0]+p[1])[1]*.55);print('belv',belv)
legs=[px[:i1+1],px[i1:i2-1]+[(1238,783),arch],
 [arch,(1222,768),(1234,722),(1228,668),(1222,622),(1196,592),(1120,543),(1050,497),(985,450)],
 [(985,450),(900,393),(820,335),(740,280),(680,233),(640,206),(622,232),(608,285),(592,330),(563,346),(535,343),(498,360),(497,405),(522,432),(547,460)],
 [(547,460),(522,432),(497,405),(494,362),(470,346),(430,320),(396,297),(412,235),(382,170),(390,115),(418,121),(440,98),(457,93)],
 [(457,93),(440,98),(418,121),(390,115),(382,170),(408,235),(390,297),(345,345),(300,408),(264,466),(252,520),(262,600),(276,667),(303,780),(328,872),(340,936),(314,1006),(440,1120),(520,1025),(745,1200),(728,1228)],
 [(728,1228)]+px[i6+1:i7+1]+[(cx,cy),belv],[belv,(cx,cy)]+px[i7:]]
L=[[inv(*p) for p in l] for l in legs]
dist=lambda a,b:math.hypot((a[0]-b[0])*111320*math.cos(math.radians(41.89)),(a[1]-b[1])*111132)
D=[sum(dist(a,b) for a,b in zip(l,l[1:])) for l in L];print([round(v) for v in D],round(sum(D)),[round(v/75) for v in D])
co=[]
for l in L: co+=l[bool(co):]
json.dump({'routes':[{'legs':[{'distance':v} for v in D],'geometry':{'coordinates':co}}],'waypoints':[{'location':L[0][0]}]+[{'location':l[-1]} for l in L]},open('dl/ruta.json','w'))
W=Image.open('dl/r.jpg')
