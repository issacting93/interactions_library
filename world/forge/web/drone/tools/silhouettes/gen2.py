import json
from playwright.sync_api import sync_playwright
P=[d for d in json.load(open('/home/claude/heroes/picks.json')) if d['eng']=='plan']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(); pg.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', lambda r: r.fulfill(path='/home/claude/t160/node_modules/three/'+r.request.url.split('three@0.160.0/')[1]))
    pg.route('https://cdn.jsdelivr.net/npm/delaunator@5.0.0/**', lambda r: r.fulfill(path='/home/claude/drone/node_modules/delaunator/delaunator.min.js'))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(5000)
    out=pg.evaluate("""async (P)=>{const KIT=await (await fetch('kit-plan.json')).json(); const WK=window.DronePlan; return P.map(d=>({name:d.name,recipe:d.recipe,svg:WK.thumb(WK.normalize(JSON.parse(JSON.stringify(d.recipe)),KIT.pool),KIT.parts)}))}""",P)
    json.dump(out,open('plan_heroes.json','w')); print(len(out)); b.close()
