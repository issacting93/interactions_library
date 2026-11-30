import json,re,cairosvg
R=json.load(open('plan_rolls.json')); S=json.load(open('sel.json'))['sel']
C=120; cols=10; rows=10; W=cols*C+20; Hh=rows*C+60
o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {Hh}" width="{W}" height="{Hh}"><rect width="{W}" height="{Hh}" fill="#14161b"/>',
 f'<text x="10" y="24" font-family="monospace" font-size="13" fill="#d9b25a">DRONE SILHOUETTES · 100 · 1–60 NEAR YOUR KEEPS · 61–100 FOR RANGE</text>']
for n,i in enumerate(S):
    x=10+(n%cols)*C; y=40+(n//cols)*C
    s=R[i]['svg']; s=re.sub(r'fill="[^"]*"','fill="#e9e4d6"',s)
    s=re.sub(r'<svg ','<svg x="%d" y="%d" width="%d" height="%d" '%(x+6,y+6,C-12,C-12),s,1)
    o.append(f'<rect x="{x+2}" y="{y+2}" width="{C-4}" height="{C-4}" fill="#1c1f26"/>'+s+f'<text x="{x+8}" y="{y+16}" font-family="monospace" font-size="10" fill="{"#d9b25a" if n<60 else "#7d8ea8"}">{n+1:02d}</text>')
o.append('</svg>'); open('/home/claude/silhouettes-100.svg','w').write(''.join(o))
cairosvg.svg2png(url='/home/claude/silhouettes-100.svg',write_to='sheet.png',output_width=1200)
