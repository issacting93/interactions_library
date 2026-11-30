import json
from playwright.sync_api import sync_playwright
P=json.load(open('/home/claude/heroes/picks.json'))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]
    pg.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', lambda r: r.fulfill(path='/home/claude/t160/node_modules/three/'+r.request.url.split('three@0.160.0/')[1]))
    pg.route('https://cdn.jsdelivr.net/npm/delaunator@5.0.0/**', lambda r: r.fulfill(path='/home/claude/drone/node_modules/delaunator/delaunator.min.js'))
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(6000)
    out=pg.evaluate("""async (P) => {
      const res = [], KIT = await (await fetch('kit-plan.json')).json(), KITC = await (await fetch('drone-parts.json')).json();
      // the kit-first sheet: the front-plan group is the one scaled group right after 'FRONT · THE PLAN'
      for (const d of P) {
        if (d.eng === 'plan') { const s = window.DronePlan.svg(d.recipe, KIT.parts); const host = document.createElement('div'); host.style.position='absolute'; host.style.left='-9999px'; host.innerHTML = s; document.body.appendChild(host);
          const svg = host.querySelector('svg'), style = svg.querySelector('style'), gs = [...svg.querySelectorAll(':scope > g')].filter((g) => /scale\\(/.test(g.getAttribute('transform') || ''));
          const g = gs[0], bb = g.getBBox(); const m = g.getAttribute('transform'); res.push({ name: d.name, style: style ? style.outerHTML : '', g: g.outerHTML, bb: [bb.x, bb.y, bb.width, bb.height] }); host.remove(); }
        else { const s = window.DroneKit.svg(d.recipe, KITC.parts, {}); const host = document.createElement('div'); host.style.position='absolute'; host.style.left='-9999px'; host.innerHTML = s; document.body.appendChild(host);
          const svg = host.querySelector('svg'), style = svg.querySelector('style'), g = svg.querySelector('g.fig-g') || svg.querySelector('g'), bb = g.getBBox();
          res.push({ name: d.name, style: style ? style.outerHTML : '', g: g.outerHTML, bb: [bb.x, bb.y, bb.width, bb.height], vb: svg.getAttribute('viewBox') }); host.remove(); } }
      return res; }""", P)
    json.dump(out, open('/home/claude/heroes/figs.json','w')); print([ (o['name'], [round(v) for v in o['bb']]) for o in out], errs[:3]); b.close()
