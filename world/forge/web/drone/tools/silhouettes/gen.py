import json,sys
from playwright.sync_api import sync_playwright
N=int(sys.argv[1]) if len(sys.argv)>1 else 300
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1200,'height':800}); errs=[]
    pg.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', lambda r: r.fulfill(path='/home/claude/t160/node_modules/three/'+r.request.url.split('three@0.160.0/')[1]))
    pg.route('https://cdn.jsdelivr.net/npm/delaunator@5.0.0/**', lambda r: r.fulfill(path='/home/claude/drone/node_modules/delaunator/delaunator.min.js'))
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(5000)
    out=pg.evaluate("""async (N)=>{const KIT=await (await fetch('kit-plan.json')).json(); const WK=window.DronePlan; const res=[];
      for(let s=1;s<=N;s++){ try{ const r=WK.balance(WK.roll(s*7+3,'watcher',KIT.pool),KIT.parts); const t=WK.thumb(r,KIT.parts); const C=WK.compose(r,KIT.parts); res.push({seed:r.seed,recipe:r,svg:t,checks:C.checks.map(c=>c[0]),areas:C.areas}); }catch(e){} }
      return res;}""",N)
    json.dump(out,open('plan_rolls.json','w')); print(len(out),errs[:3]); b.close()
