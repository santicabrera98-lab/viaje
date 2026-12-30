import json,glob,collections
N={};W={};R={}
for f in glob.glob('dl/m*.json'):
    for e in json.load(open(f))['elements']: {'node':N,'way':W,'relation':R}[e['type']][e['id']]=e
print(len(N),len(W),len(R))
json.dump([list(N.values()),list(W.values()),list(R.values())],open('dl/all.json','w'))
c=collections.Counter()
for k,D in('w',W),('r',R):
  for e in D.values():
    t=e.get('tags',{})
    b='part' if 'building:part' in t else 'bld' if 'building' in t else None
    if b: c[k,b]+=1; c[k,b,'h']+='height' in t; c[k,b,'lev']+='building:levels' in t; c[k,b,'roof']+='roof:shape' in t
    n=t.get('name','')
    if any(s in n for s in['Colosseo','Anfiteatro Flavio','Vittorio Emanuele II','Costantino','San Pietro in Vincoli','Circo Mass','Aranci','Savello','Massenzio','Aracoeli','Senatorio','Tito','Vittoriano','Venere','Alessio','Sabina','Cosmedin','Palatin']): print(k,e['id'],{a:b for a,b in t.items() if a in('name','building','building:part','height','historic','building:levels','leisure','type','ruins','landuse','man_made','tourism','highway')})
print(c)
trees=[n for n in N.values() if n.get('tags',{}).get('natural')=='tree'];print('trees',len(trees),collections.Counter(n['tags'].get('genus',n['tags'].get('species')) for n in trees).most_common(8))
print(collections.Counter((k,t[k]) for e in list(W.values())+list(R.values()) for t in[e.get('tags',{})] for k in('natural','leisure','landuse','historic') if k in t).most_common(50))
# tiles parts near colosseum
cx,cy=12.49223,41.89021
for e in W.values():
    t=e.get('tags',{})
    if 'building:part' in t or 'building' in t:
        p=[N[i] for i in e['nodes'] if i in N]
        if p:
            x=sum(q['lon'] for q in p)/len(p);y=sum(q['lat'] for q in p)/len(p)
            if abs(x-cx)<.0012 and abs(y-cy)<.0009: print('COL',e['id'],len(p),t)
