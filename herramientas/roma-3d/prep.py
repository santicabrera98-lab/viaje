import json,math,random,base64,re
import numpy as np
from PIL import Image
from shapely.geometry import Polygon,MultiPolygon,Point,LineString
from shapely.ops import unary_union,polygonize
from shapely.strtree import STRtree
random.seed(7)
W_,S_,E_,N_=12.4755,41.88,12.4985,41.898
LA,LO=(S_+N_)/2,(W_+E_)/2;KX=111320*math.cos(math.radians(LA));KY=111132
def P(lo,la): return ((lo-LO)*KX,-(la-LA)*KY)   # x este, z sur
X0,Z1=P(W_,S_);X1,Z0=P(E_,N_)
n,w,r=json.load(open('dl/all.json'));N={e['id']:e for e in n};W={e['id']:e for e in w}
def line(e): return [P(N[i]['lon'],N[i]['lat']) for i in e['nodes'] if i in N]
def poly(e):
    if e['type']=='way':
        l=line(e);
        if len(l)<4 or e['nodes'][0]!=e['nodes'][-1]: return None
        g=Polygon(l)
    else:
        o=[LineString(line(W[m['ref']])) for m in e['members'] if m['type']=='way' and m['ref'] in W and m['role']!='inner' and len(line(W[m['ref']]))>1]
        i=[LineString(line(W[m['ref']])) for m in e['members'] if m['type']=='way' and m['ref'] in W and m['role']=='inner' and len(line(W[m['ref']]))>1]
        O=list(polygonize(unary_union(o))) if o else []
        if not O: return None
        g=unary_union(O);I=list(polygonize(unary_union(i))) if i else []
        if I: g=g.difference(unary_union(I))
    g=g.buffer(0);return None if g.is_empty else g
# --- relieve
z=15;s=2**z*256
def pix(la,lo): return (lo+180)/360*s,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*s
xs=range(17519,17522);ys=range(12176,12179)
D=np.vstack([np.hstack([(lambda a:a[...,0]*256+a[...,1]+a[...,2]/256-32768)(np.array(Image.open(f'dl/t15_{x}_{y}.png').convert('RGB')).astype(float)) for x in xs]) for y in ys])
def dem(x,zz):
    la,lo=LA-zz/KY,LO+x/KX;a,b=pix(la,lo);a=a-17519*256-.5;b=b-12176*256-.5
    a=min(max(a,0),D.shape[1]-2);b=min(max(b,0),D.shape[0]-2);i,j=int(a),int(b);f,g=a-i,b-j
    return (D[j,i]*(1-f)+D[j,i+1]*f)*(1-g)+(D[j+1,i]*(1-f)+D[j+1,i+1]*f)*g
STEP=8;nx=int((X1-X0)/STEP)+1;nz=int((Z1-Z0)/STEP)+1
H=np.array([[dem(X0+i*STEP,Z0+j*STEP) for i in range(nx)] for j in range(nz)])
def limpiar():
    from scipy.ndimage import gaussian_filter
    global H
    G=[g for e in w+r for t in[e.get('tags',{})] if 'building' in t for g in[poly(e)] if g is not None and g.area>60];TT=STRtree(G)
    M=np.zeros(H.shape,bool)
    for j in range(nz):
        for i in range(nx):
            p=Point(X0+i*STEP,Z0+j*STEP);M[j,i]=any(G[q].distance(p)<4 for q in TT.query(p.buffer(4)))
    A=H.copy();A[M]=np.nan;v=np.where(M,0,H);k=(~M).astype(float)
    F=H.copy();done=~M
    for sg in(1.2,2.5,5,10):
        a=gaussian_filter(v,sg);b=gaussian_filter(k,sg);q=(~done)&(b>.12);F[q]=a[q]/b[q];done|=q
    H=gaussian_filter(F,1.1)
def h(x,zz):
    a=min(max((x-X0)/STEP,0),nx-1.001);b=min(max((zz-Z0)/STEP,0),nz-1.001);i,j=int(a),int(b);f,g=a-i,b-j
    return (H[j,i]*(1-f)+H[j,i+1]*f)*(1-g)+(H[j+1,i]*(1-f)+H[j+1,i+1]*f)*g
def flat(g,y,margin=14):
    for j in range(nz):
        for i in range(nx):
            p=Point(X0+i*STEP,Z0+j*STEP);d=g.distance(p)
            if d<margin: k=1-max(0,d-6)/(margin-6) if d>6 else 1; H[j,i]=H[j,i]*(1-k)+y*k
limpiar()
# --- edificios
_r=json.load(open('dl/ruta.json'));_L=LineString([P(*c) for c in _r['routes'][0]['geometry']['coordinates']]);MIR=Point(*P(*_r['waypoints'][4]['location']))
B=[]
for e in w+r:
    t=e.get('tags',{})
    if not('building' in t or 'building:part' in t) or t.get('building') in('no',) or t.get('location')=='underground' or t.get('layer','0').startswith('-'): continue
    g=poly(e)
    if g is None or g.area<4: continue
    c=g.centroid
    if not(X0+5<c.x<X1-5 and Z0+5<c.y<Z1-5): continue
    B.append((e,t,g,'building' not in t or t.get('building:part','no')!='no' and 'building' not in t))
parts=[b for b in B if b[3]];tr=STRtree([b[2] for b in parts])
def num(v):
    m=re.match(r'-?[\d.]+',str(v or ''));return float(m.group()) if m else None
col=[b for b in B if b[0]['id']==1834818][0][2]
cg=col.minimum_rotated_rectangle
print('coliseo base',h(col.centroid.x,col.centroid.y),cg.wkt[:200])
flat(col,h(*P(12.4905,41.8902))-3 if False else 23.5,30)
arch=[g for e in w+r for t in[e.get('tags',{})] if t.get('historic') in('archaeological_site',) for g in[poly(e)] if g is not None]
park=[g for e in r if e['id'] in(13427117,17759647) for g in[poly(e)] if g is not None];print('parque',[round(g.area) for g in park])
archU=unary_union(arch+park)
vit=[b for b in B if 'Vittoriano' in b[1].get('name','') or 'Vittorio Emanuele' in b[1].get('name','') or 'Altare' in b[1].get('name','')]
print('vit',[(b[0]['id'],b[1].get('name'),b[1].get('building'),b[1].get('height'),round(b[2].area)) for b in vit])
vparts=[b for b in parts if b[1].get('min_height')=='35']
vh=unary_union([b[2] for b in vparts]).convex_hull;print('columnas',vh.area,vh.centroid)
vout=[b for b in B if not b[3] and b[2].contains(vh.centroid)];print('contorno',[(b[0]['id'],b[1],round(b[2].area)) for b in vout])
VO=vout[0][2] if vout else vh.buffer(20)
cs=[h(*p) for p in VO.exterior.coords] if VO.geom_type=='Polygon' else [20];print('suelo vit',min(cs),max(cs))
VB=min(cs)+1;flat(VO.buffer(-8),VB,14)
out=[];domes=[]
CI={1834818,1834825,1834826,1834829,1834831,3371742,19666834,19666835,19666836}
skip={23590989,23913953,1834827,1834828,1834830}
pal_n=9
for e,t,g,isp in B:
    if e['id'] in skip: continue
    c=g.centroid;nm=t.get('name','');bt=t.get('building',t.get('building:part'))
    colp=e['id'] in CI;vitp=VO.buffer(1).contains(c)
    if e['id']==1834818: continue
    if not isp:
        ov=[parts[i][2] for i in tr.query(g)];a=sum(g.intersection(q).area for q in ov) if ov else 0
        if a>.55*g.area: continue
    hh=num(t.get('height'));mn=num(t.get('min_height')) or 0;lv=num(t.get('building:levels'))
    ruin=t.get('ruins')=='yes' or bt=='ruins'
    k=0
    if ruin: k=1
    if bt in('church','cathedral','basilica','chapel') or re.search('Chiesa|Basilica|San |Santa |Sant',nm): k=2
    if vitp: k=3
    if colp: k=4
    if e['id']==709011412: hh=1.2
    if e['id']==1841079: hh=21
    if hh is None:
        if lv: hh=lv*3.7+1.5
        elif ruin: hh=random.uniform(2,5)
        elif bt=='bridge': continue
        elif k==2: hh=19 if g.area>300 else 11
        elif vitp: hh=20
        elif bt=='roof': hh=4.5
        elif g.area<35: hh=4
        elif archU.contains(c) and not lv: hh=random.uniform(3.5,6.5)
        elif g.area<90: hh=random.uniform(6,10)
        elif archU.contains(c): hh=random.uniform(4,8)
        elif c.y>150+P(0,41.886)[1] or (c.x<P(12.4835,0)[0] and c.y>P(0,41.8862)[1]): hh=random.uniform(9,14)
        else: hh=random.uniform(15,21.5)
        if bt=='roof' : mn=hh-.6
    if hh<=mn: continue
    if t.get('roof:shape')=='dome' or 'cupola' in nm.lower(): k=2
    gs=g.simplify(.25);gg=gs.geoms if gs.geom_type=='MultiPolygon' else [gs]
    for q in gg:
        if q.is_empty or q.area<3: continue
        hs=[h(*p) for p in q.exterior.coords]
        if colp: base=23.5;lo=base
        elif vitp: base=VB;lo=base
        else: base=(min(hs)+sum(hs)/len(hs))/2;lo=min(hs)-1
        if MIR.distance(q)<130 and not colp and not vitp and num(t.get('height')) is None and (k==1 or archU.contains(c)) and q.centroid.x>MIR.x-8: hh=max(1,min(hh,h(MIR.x,MIR.y)-1.5-base))
        if base+hh-min(hs)<9 and k!=2 and not colp and not vitp and _L.distance(q)<1.2: continue
        y1=base+hh;y0=base+mn if mn else lo
        rs=[[round(v*10) for p in list(R.coords)[:-1] for v in p] for R in [q.exterior]+list(q.interiors) if len(R.coords)>3]
        
        if t.get('roof:shape')=='dome' or 'cupola' in nm.lower(): domes.append([round(q.centroid.x,1),round(q.centroid.y,1),round(y1,1),round(math.sqrt(q.area/math.pi),1)])
        out.append([k,round(y0*10),round(y1*10),random.randrange(pal_n),e['id'] if colp else 0]+[rs])
print('edificios',len(out))
for o in out:
    g=Polygon([(a/10,b/10) for a,b in zip(o[5][0][::2],o[5][0][1::2])]).buffer(0);i=_L.intersection(g).length
    if i>1: print('cruza',o[0],o[1:3],round(i),[round(v) for v in g.centroid.coords[0]])
# --- arboles
U=STRtree([b[2] for b in B]);BG=[b[2] for b in B]
road=[LineString(line(e)).buffer(3) for e in w if e.get('tags',{}).get('highway') in('primary','secondary','tertiary','residential','pedestrian','service','unclassified') and len(line(e))>1 and e.get('tags',{}).get('area')!='yes'];RT=STRtree(road)
def free(p,b=2): return not any(BG[i].distance(p)<b for i in U.query(p.buffer(b))) and not any(road[i].contains(p) for i in RT.query(p))
T=[]
def add(x,zz,k,s): T.append([round(x*10),round(zz*10),k,round(s*10)])
for q in n:
    t=q.get('tags',{})
    if t.get('natural')=='tree':
        x,zz=P(q['lon'],q['lat']);g=(t.get('genus','')+t.get('species',''))
        if X0<x<X1 and Z0<zz<Z1: add(x,zz,1 if 'Cupress' in g else 0 if 'Pin' in g else random.choice([0,2,2]),random.uniform(.85,1.15))
for e in w+r:
    t=e.get('tags',{})
    if t.get('natural')=='tree_row' and e['type']=='way':
        l=LineString(line(e));d=0
        while d<l.length: p=l.interpolate(d);add(p.x,p.y,0 if random.random()<.5 else 2,random.uniform(.85,1.1));d+=9
    dens=None;ks=[2]
    if t.get('landuse')=='forest' or t.get('natural')=='wood': dens=75;ks=[2,2,2,0,1]
    elif t.get('leisure') in('garden','park') and 'Circo' not in t.get('name','') : dens=330;ks=[0,2,2,1]
    if 'Aranci' in t.get('name',''): dens=110;ks=[3,3,3,3,0]
    if dens:
        g=poly(e)
        if g is None or g.area<60: continue
        x0,y0,x1,y1=g.bounds
        for _ in range(int((x1-x0)*(y1-y0)/dens)):
            p=Point(random.uniform(x0,x1),random.uniform(y0,y1))
            if g.contains(p) and X0+5<p.x<X1-5 and Z0+5<p.y<Z1-5 and free(p): add(p.x,p.y,random.choice(ks),random.uniform(.75,1.15))
rt=json.load(open('dl/ruta.json'));L=[P(*c) for c in rt['routes'][0]['geometry']['coordinates']];RL=LineString(L)
T=[t for t in T if RL.distance(Point(t[0]/10,t[1]/10))>3.2]
print('arboles',len(T))
way=[P(*q['location']) for q in rt['waypoints']]
legs=[l['distance'] for l in rt['routes'][0]['legs']]
def rect(i):
    q=[b for b in B if b[0]['id']==i][0][2].minimum_rotated_rectangle.exterior.coords;return [[round(v,2) for v in p] for p in q[:4]]
for nm in['Tempio di Saturno','Tempio dei Castori','Tempio di Castore','Tempio di Antonino','Tempio di Vespasiano','Basilica di Massenzio','Tempio di Venere','Colonna di Foca','Colonna Tra','Basilica Ulpia','Curia']:
    for e in w+r:
        if nm in e.get('tags',{}).get('name',''):
            g=poly(e)
            if g is not None: m=g.minimum_rotated_rectangle.exterior.coords;print(nm,e['id'],e['tags'].get('building'),round(g.area),[tuple(round(v) for v in p) for p in m[:4]])
for e in n:
    if re.search('Foca|Traiana',e.get('tags',{}).get('name','')) and 'historic' in e['tags']: print(e['tags']['name'],P(e['lon'],e['lat']))
Hq=np.round(H*20).astype('<u2')
o48=[ (p[0]-col.centroid.x,p[1]-col.centroid.y) for b in B if b[0]['id'] in(1834827,1834830) for g in([b[2]] if b[2].geom_type=='Polygon' else b[2].geoms) for p in g.exterior.coords]

from scipy.optimize import least_squares
def res(v):
    cx,cy,a,b,t=v;return [math.hypot(((x-cx)*math.cos(t)+(y-cy)*math.sin(t))/a,(-(x-cx)*math.sin(t)+(y-cy)*math.cos(t))/b)-1 for x,y in o48]
hull=MultiPolygon([b[2] if b[2].geom_type=='Polygon' else b[2].geoms[0] for b in B if b[0]['id']==1834827]).convex_hull
o48=[p for p in o48 if hull.exterior.distance(Point(p[0]+col.centroid.x,p[1]+col.centroid.y))<.8]
an=[math.degrees(math.atan2(y,x)) for x,y in o48]
o48f=[p for p in o48];f=least_squares(res,[0,5,94,78,-.12],loss='soft_l1',f_scale=.01);print('elipse',f.x,'err',np.abs(res(f.x)).max(),min(an),max(an))
EL=[f.x[0]+col.centroid.x,f.x[1]+col.centroid.y]+list(f.x[2:])
d=dict(elipse=[round(float(v),3) for v in EL],cup=domes,X0=X0,Z0=Z0,X1=X1,Z1=Z1,step=STEP,nx=nx,nz=nz,LA=LA,LO=LO,KX=KX,KY=KY,H=base64.b64encode(Hq.tobytes()).decode(),b=out,t=T,ruta=[round(v*10) for p in L for v in p],par=[[round(v,1) for v in p] for p in way],legs=legs,colRect=[[round(v,2) for v in p] for p in cg.exterior.coords[:4]],constantino=rect(23590989),tito=rect(23913953))
json.dump(o48,open('dl/o48.json','w'))
json.dump(d,open('app/escena.json','w'),separators=(',',':'));import os;print(os.path.getsize('app/escena.json')/1e3,'KB')
c=col.centroid;print('ang48',sorted({round(math.degrees(math.atan2(y,x))/10)*10 for x,y in o48}),c)
