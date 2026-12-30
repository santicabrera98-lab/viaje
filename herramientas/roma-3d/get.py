import urllib.request,sys
from concurrent.futures import ThreadPoolExecutor as T
W,S,E,N=12.4755,41.88,12.4985,41.898;n=5
def g(a):
    i,j=a;b=f"{W+(E-W)*i/n:.5f},{S+(N-S)*j/n:.5f},{W+(E-W)*(i+1)/n:.5f},{S+(N-S)*(j+1)/n:.5f}"
    for t in range(4):
        try:
            r=urllib.request.Request("https://api.openstreetmap.org/api/0.6/map.json?bbox="+b,headers={"User-Agent":"map-export/1.0"})
            d=urllib.request.urlopen(r,timeout=60).read();open(f"dl/m{i}{j}.json","wb").write(d);return len(d)
        except Exception as e: x=str(e)
    return x
print(list(T(4).map(g,[(i,j) for i in range(n) for j in range(n)])))
