# Второстепенные улицы — набросок (Друг 30.11): асфальт на своих местах из данных 1-й игры, без машин, тротуаров и ПДД.
# Подключается из make_v4.py: exec(open('v4/tools/sketch_patch.py').read())

rep("    zoomMax: 15,", "    sketch: {w:7.5, wService:4.5, types:['residential', 'unclassified', 'living_street', 'service_named', 'service']},   /* набросок второстепенных улиц: ширина (ед.), какие типы OSM */\n    zoomMax: 15,")
rep("const START = {x:0, z:0}, OSMB = [], AREAS = [];", "const START = {x:0, z:0}, OSMB = [], AREAS = [], SKETCH = [];")
rep("  for (const [k, p] of osm.a){ const pts = [];",
    """  /* второстепенные улицы (набросок) */
  for (const [t, name, br, p] of osm.r){
    const tt = t === 'service' && name ? 'service_named' : t;
    if (!M.sketch.types.includes(tt)) continue;
    const pts = []; for (let i = 0; i < p.length; i += 2) pts.push(tp(p[i], p[i + 1]));
    if (pts.length > 1) SKETCH.push({pts, name, w:tt === 'service' ? M.sketch.wService : M.sketch.w});
  }
  for (const [k, p] of osm.a){ const pts = [];""")
# деревья — не на набросках улиц
rep("    if (roadDist(x, z)[0] < H2 + WALK + 2 || nearHouse(x, z, 2)",
    "    if (nearSketch(x, z, M.sketch.w / 2 + 2) || roadDist(x, z)[0] < H2 + WALK + 2 || nearHouse(x, z, 2)")
rep("function genCurbs(){}", """function genCurbs(){}
const SKG = new Map();
function nearSketch(x, z, r){
  if (!SKG.size) for (const S of SKETCH) for (let i = 1; i < S.pts.length; i++){ const a = S.pts[i - 1], b = S.pts[i];
    for (let gx = Math.floor((Math.min(a[0], b[0]) - 10) / 32); gx <= Math.floor((Math.max(a[0], b[0]) + 10) / 32); gx++) for (let gz = Math.floor((Math.min(a[1], b[1]) - 10) / 32); gz <= Math.floor((Math.max(a[1], b[1]) + 10) / 32); gz++){ const k = gx * 100000 + gz; if (!SKG.has(k)) SKG.set(k, []); SKG.get(k).push([a, b]); } }
  const l = SKG.get(Math.floor(x / 32) * 100000 + Math.floor(z / 32)); if (!l) return false;
  for (const [a, b] of l){ const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / L2, 0, 1); if (Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < r) return true; }
  return false;
}""")
# рисуем: полосы асфальта чуть ниже главных улиц (главные и тротуары ложатся сверху)
rep("  /* асфальт */\n  const road = [];", """  /* второстепенные улицы — набросок */
  const sk = [];
  for (const S of SKETCH){ const p = dpS(S.pts, .4); if (p.length < 2) continue; strip(sk, offset(p, -S.w / 2), offset(p, S.w / 2), -.02);
    for (const q of [p[0], p[p.length - 1]]){ const N = 8; for (let i = 0; i < N; i++){ const a0 = i / N * 2 * Math.PI, a1 = (i + 1) / N * 2 * Math.PI, r = S.w / 2; sk.push(q[0], -.02, q[1], q[0] + Math.cos(a1) * r, -.02, q[1] + Math.sin(a1) * r, q[0] + Math.cos(a0) * r, -.02, q[1] + Math.sin(a0) * r); } } }
  mesh(sk, 0x858B9D);
  /* асфальт */
  const road = [];""")
