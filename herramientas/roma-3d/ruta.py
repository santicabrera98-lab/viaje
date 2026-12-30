import json,urllib.request
from concurrent.futures import ThreadPoolExecutor as T
# (lng,lat); los tramos llevan puntos de paso para no meterse en la zona paga del Foro
P=[(12.49300,41.89375),(12.49235,41.89130),(12.49068,41.88985),(12.48815,41.89255),(12.48372,41.89262),(12.48262,41.89545),(12.48560,41.88620),(12.48010,41.88470),(12.47855,41.88315)]
V={2:[(12.4903,41.8907),(12.4896,41.8913)],3:[(12.4868,41.8933),(12.4851,41.8940),(12.4841,41.8935),(12.4830,41.8934)],4:[(12.4830,41.8934),(12.4822,41.8936),(12.4818,41.8947)],5:[(12.4818,41.8947),(12.4817,41.8922),(12.4816,41.8900),(12.4822,41.8882)]}
def leg(i):
    q=[P[i]]+V.get(i,[])+[P[i+1]]
    u="https://routing.openstreetmap.de/routed-foot/route/v1/foot/"+";".join(f"{a},{b}" for a,b in q)+"?overview=full&geometries=geojson&continue_straight=false"
    r=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"map-export/1.0"}),timeout=40));return r
L=list(T(4).map(leg,range(8)));co=[]
for r in L: co+=r['routes'][0]['geometry']['coordinates'][bool(co):]
legs=[{'distance':r['routes'][0]['distance'],'duration':r['routes'][0]['duration']} for r in L]
way=[{'location':L[0]['waypoints'][0]['location'],'name':''}]+[{'location':r['waypoints'][-1]['location']} for r in L]
json.dump({'routes':[{'legs':legs,'geometry':{'coordinates':co}}],'waypoints':way},open('dl/ruta.json','w'))
print([round(l['distance']) for l in legs],sum(l['distance'] for l in legs))
for i,r in enumerate(L): print(i,[w['name']+':'+str(round(w['distance'])) for w in r['waypoints']])
