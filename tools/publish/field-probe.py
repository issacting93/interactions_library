"""Build a publishable copy of a Field Probe page (maze.html or garden.html) with the packages it loads beside it.

    python3 tools/publish/field-probe.py games/field-probe/garden.html games/field-probe/.publish-garden
    cd <out> && python3 -m http.server 8744     # look at it, then publish every file in the folder to the artifact

The page keeps its own lib/ (drone kit, drone mass, tower mass, the 3D layer) and every file it reads from ../../packages/ is copied to
packages/ at the same relative path. The Delaunator vendor copy is read from a CDN instead, and the tank's eco-engine.js (not used by the page)
is dropped. Only text the page itself names is rewritten."""
import os, re, shutil, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if len(sys.argv) < 3: sys.exit(__doc__)
PAGE, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
base = os.path.dirname(PAGE)
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
s = open(PAGE).read()
s = s.replace('<script src="../../packages/ecology/eco-engine.js"></script>\n', "")
s = s.replace('<script src="../../packages/core/vendor/delaunator.min.js"></script>', '<script src="https://cdn.jsdelivr.net/npm/delaunator@5.0.1/delaunator.min.js"></script>')
for m in sorted(set(re.findall(r'\.\./\.\./packages/([^"\'\s)`]+)', s))):
    src = os.path.join(ROOT, "packages", m)
    if m.endswith("delaunator.min.js"): continue
    assert os.path.exists(src), "missing packages/" + m
    dst = os.path.join(out, "packages", m); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(src, dst)
s = s.replace("../../packages/", "packages/").replace('"three":"packages/', '"three":"./packages/').replace('from "packages/', 'from "./packages/')   # an import map value must start with ./
lib = os.path.join(base, "lib")
if os.path.isdir(lib): shutil.copytree(lib, os.path.join(out, "lib"))
open(os.path.join(out, "index.html"), "w").write(s)
n = sum(len(f) for _, _, f in os.walk(out)); print("wrote", n, "files to", out)
