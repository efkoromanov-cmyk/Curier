# Кольцо по правилам (образцы Cities: Skylines, Друг 30.11): ровный круг, подходы по радиусу и разведены,
# тротуар сплошным кольцом снаружи, «зебры» на подходах, остров без людей, разметка «уступи», знаки 4.3 + 2.4.
# Подключается из make_v4.py после вставки city.js: exec(open('v4/tools/ring_patch.py').read())

rep("    bendR: 14,        /* мягкие изгибы — дугой такого радиуса */",
    "    bendR: 14,        /* мягкие изгибы — дугой такого радиуса */\n    ring: {r:42, app:30, minSep:.85, island:4},   /* кольцо: радиус по оси, длина прямого подхода, наименьший угол между подходами (рад), деревьев на острове */")

# ---------- построение кольца ----------
rep("  smoothNet();\n", "  buildRoundabout();\n  smoothNet();\n")
rep("/* крутой изгиб улицы (> bendNode)", r"""/* кольцо: вместо кривых кусков OSM — ровный круг; подходы обрезаются у кольца и входят по радиусу */
const RING = {on:false, x:0, z:0, r:0};
function buildRoundabout(){
  const V = NET.v, ringE = NET.e.filter(e => e.ring); if (!ringE.length) return;
  const RC = M.ring, rn = new Set(); ringE.forEach(e => { rn.add(e.a); rn.add(e.b); });
  let cx = 0, cz = 0, n = 0;
  for (const e of ringE) for (const p of [V[e.a], ...e.mid]){ cx += p[0]; cz += p[1]; n++; }
  cx /= n; cz /= n;
  let rot = 0;   /* направление движения по кольцу — как в OSM */
  for (const e of ringE){ const P = [V[e.a], ...e.mid, V[e.b]]; for (let i = 1; i < P.length; i++) rot += (P[i - 1][0] - cx) * (P[i][1] - cz) - (P[i - 1][1] - cz) * (P[i][0] - cx); }
  const sgn = rot >= 0 ? 1 : -1, R = RC.r, far0 = R + RC.app;
  Object.assign(RING, {on:true, x:cx, z:cz, r:R, sgn});
  const keep = [], arms = [];
  for (const e of NET.e){
    if (e.ring) continue;
    const ia = rn.has(e.a), ib = rn.has(e.b);
    if (ia && ib) continue;                                   /* хорда через остров — не нужна */
    if (!ia && !ib){ keep.push(e); continue; }
    let P = [V[e.a], ...e.mid, V[e.b]], far = e.b; if (ib){ P = P.reverse(); far = e.a; }
    let k = 0; while (k < P.length - 1 && Math.hypot(P[k][0] - cx, P[k][1] - cz) < far0 + 2) k++;
    const rest = P.slice(k), q = rest[0];
    arms.push({e, far, rest, th:Math.atan2(q[1] - cz, q[0] - cx)});
  }
  /* развести подходы: не ближе minSep */
  arms.sort((a, b) => a.th - b.th);
  for (let it = 0; it < 60 && arms.length > 1; it++){
    let moved = false;
    for (let i = 0; i < arms.length; i++){
      const a = arms[i], b = arms[(i + 1) % arms.length]; let d = b.th - a.th; if (i === arms.length - 1) d += 2 * Math.PI;
      if (d < RC.minSep){ const f = (RC.minSep - d) / 2 + .001; a.th -= f; b.th += f; moved = true; }
    }
    if (!moved) break;
  }
  const out = [...keep];
  for (const a of arms){
    const dir = [Math.cos(a.th), Math.sin(a.th)];
    V.push([cx + dir[0] * R, cz + dir[1] * R]); a.node = V.length - 1;
    const rad = [cx + dir[0] * far0, cz + dir[1] * far0];
    const tail = a.rest.slice(0, -1);
    const farD = Math.hypot(V[a.far][0] - cx, V[a.far][1] - cz);
    out.push({...a.e, a:a.node, b:a.far, mid:farD > far0 + 8 ? [rad, ...tail] : [], ring:false});
  }
  /* дуги кольца между подходами — по направлению движения */
  for (let i = 0; i < arms.length; i++){
    const A = arms[i], B = arms[(i + 1) % arms.length];
    let t0 = A.th, t1 = B.th; if (t1 <= t0) t1 += 2 * Math.PI;
    const mid = []; const N = Math.max(2, Math.ceil((t1 - t0) / .09));
    for (let k = 1; k < N; k++){ const t = t0 + (t1 - t0) * k / N; mid.push([cx + Math.cos(t) * R, cz + Math.sin(t) * R]); }
    if (sgn > 0) out.push({a:A.node, b:B.node, r:3, name:'кольцо', br:0, mid, ring:true});
    else out.push({a:B.node, b:A.node, r:3, name:'кольцо', br:0, mid:mid.reverse(), ring:true});
  }
  NET.e = out;
}
/* крутой изгиб улицы (> bendNode)""")

# сторона тротуара на кольце — снаружи круга
rep("    const E = {id:EDGES.length, a:A, b:B, r:e.r, name:e.name, ring:e.ring, pts, cum:cumOf(pts)}; E.len = E.cum[E.cum.length - 1];",
    "    const E = {id:EDGES.length, a:A, b:B, r:e.r, name:e.name, ring:e.ring, pts, cum:cumOf(pts)}; E.len = E.cum[E.cum.length - 1];\n"
    "    if (E.ring){ const m = ptAt(pts, E.cum, E.len / 2), rt = RT(dirAt(pts, E.cum, E.len / 2)); E.rs = Math.hypot(m[0] + rt[0] - RING.x, m[1] + rt[1] - RING.z) > Math.hypot(m[0] - RING.x, m[1] - RING.z) ? 1 : -1; }")
rep("    for (const side of E.ring ? [1] : [1, -1]){", "    for (const side of E.ring ? [E.rs] : [1, -1]){")
rep("      if (E.ring){ const cb = offsetClean(c, -H2); CURBS.push(cb); addPoly(cb, {curb:1}); ISLAND.push(cb); }",
    "      if (E.ring){ const cb = offsetClean(c, -E.rs * H2); CURBS.push(cb); addPoly(cb, {curb:1}); }")
# угол острова: бордюр и асфальт, без тротуара (ISLAND — потом ровным кругом)
rep("const ci = cornerPts(n, k, H2, n.r); addPoly(ci, {curb:1}); CURBS.push(ci); ISLAND.push(ci);",
    "const ci = cornerPts(n, k, H2, n.r); addPoly(ci, {curb:1}); CURBS.push(ci);")
# остров — ровный круг, бордюр по кругу, деревья
rep("function genCurbs(){}", """function genCurbs(){}
function genIsland(R){
  if (!RING.on) return;
  const ri = RING.r - H2, pts = [];
  for (let i = 0; i <= 72; i++){ const t = i / 72 * 2 * Math.PI; pts.push([RING.x + Math.cos(t) * ri, RING.z + Math.sin(t) * ri]); }
  ISLAND.push(pts);
  for (let i = 0; i < M.ring.island; i++){ const t = R() * 2 * Math.PI, d = R() * ri * .55; YARDS.push({x:RING.x + Math.cos(t) * d, z:RING.z + Math.sin(t) * d, items:[{k:'tree', x:RING.x + Math.cos(t) * d, z:RING.z + Math.sin(t) * d, s:1.8 + R() * .8}], d:0}); }
}""")
rep("  /* деревья во дворах — рядом с улицами, не на домах и не на дороге */", "  genIsland(R);\n  /* деревья во дворах — рядом с улицами, не на домах и не на дороге, не на острове кольца */")
rep("    if (roadDist(x, z)[0] < H2 + WALK + 2 || nearHouse(x, z, 2) || x < 0 || z < 0 || x > WX || z > WZ) continue;",
    "    if (roadDist(x, z)[0] < H2 + WALK + 2 || nearHouse(x, z, 2) || x < 0 || z < 0 || x > WX || z > WZ || (RING.on && Math.hypot(x - RING.x, z - RING.z) < RING.r + H2 + WALK + 3)) continue;")
# знаки: на каждом въезде на кольцо — 4.3 «Круговое движение» и 2.4 «Уступите дорогу»
rep("      if (n.kind === 'ring' && !a.e.ring) postAt(P[0], P[1]).signs.push({type:'yield', ry, d, one:1});",
    "      if (n.kind === 'ring' && !a.e.ring){ const pp = postAt(P[0], P[1]); pp.signs.push({type:'ring', ry, d, one:1}, {type:'yield', ry, d, one:1}); }")
rep("  const byType = {zebra:[], main:[], yield:[]}, backs = [];", "  const byType = {zebra:[], main:[], yield:[], ring:[]}, backs = [];")
rep("    } else {                       /* 2.4 «Уступите дорогу» */",
    """    } else if (type === 'ring'){   /* 4.3 «Круговое движение» */
      g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
      g.fillStyle = '#1F5FC8'; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 9;
      for (let i = 0; i < 3; i++){ const a0 = i * 2.094 - 1.2, a1 = a0 + 1.35;
        g.beginPath(); g.arc(64, 64, 30, a0, a1); g.stroke();
        const hx = 64 + Math.cos(a1) * 30, hy = 64 + Math.sin(a1) * 30, tx = -Math.sin(a1), ty = Math.cos(a1);
        g.beginPath(); g.moveTo(hx + tx * 14, hy + ty * 14); g.lineTo(hx - ty * 11 - tx * 2, hy + tx * 11 - ty * 2); g.lineTo(hx + ty * 11 - tx * 2, hy - tx * 11 - ty * 2); g.closePath(); g.fill(); }
    } else {                       /* 2.4 «Уступите дорогу» */""")
# разметка: на въезде на кольцо — прерывистая линия «уступи» вместо стоп-линии; на самом кольце стоп-линий нет
rep("""  for (const L of LANES){
    if (L.b.deg < 2 || L.len < 1) continue;
    const e = L.pts[L.pts.length - 1], d0 = V2.dir(L.pts[L.pts.length - 2], e), q = [e[0] + d0[0] * .4, e[1] + d0[1] * .4];""",
"""  for (const L of LANES){
    if (L.b.deg < 2 || L.len < 1 || L.e.ring) continue;
    const e = L.pts[L.pts.length - 1], d0 = V2.dir(L.pts[L.pts.length - 2], e), q = [e[0] + d0[0] * .4, e[1] + d0[1] * .4];
    if (L.b.kind === 'ring'){ const rr = RT(d0); for (let s = -2; s <= 2; s++) add({k:'zebra', x:q[0] + rr[0] * s * 1.15, z:q[1] + rr[1] * s * 1.15, y:0, w:.7, h:.04, dd:.35, c:0xffffff, d:-1, ry:Math.atan2(d0[0], d0[1])}); continue; }""")
# фонари на кольце — только снаружи (не на острове)
rep("    for (let k = 0; k < n; k++) for (const sd of [1, -1]){", "    for (let k = 0; k < n; k++) for (const sd of E.ring ? [E.rs] : [1, -1]){")
# скруглённые углы бордюров и тротуаров (как в образцах), вместо прямой фаски
rep("""  const P = armPt(n, k, s, dd), Q = armPt(n, (k + 1) % n.deg, s, -dd);
  if (g < Math.PI - .05) return [P, Q];""", """  const P = armPt(n, k, s, dd), Q = armPt(n, (k + 1) % n.deg, s, -dd);
  if (g < Math.PI - .05){
    const bis = a.ang + g / 2, L = dd / Math.sin(g / 2), O = [n.x + Math.cos(bis) * L, n.z + Math.sin(bis) * L], out = [], N = 8;
    for (let i = 0; i <= N; i++){ const t = i / N, u = 1 - t; out.push([u * u * P[0] + 2 * u * t * O[0] + t * t * Q[0], u * u * P[1] + 2 * u * t * O[1] + t * t * Q[1]]); }
    return out;
  }""")
# пешеходы не идут сплошной цепочкой: если машина ждёт у этой «зебры» дольше pedYield — новые люди её пропускают
rep("  for (const c of n.inside) if (c.ki === Z.arm || c.kout === Z.arm) return false;\n  const Lin = n.in[Z.arm];",
    "  for (const c of n.inside) if (c.ki === Z.arm || c.kout === Z.arm) return false;\n  if (n.kind !== 'sig') for (const c of n.app) if (c.wait > TR.pedYield && (c.ln.bi === Z.arm || c.kout === Z.arm)) return false;\n  const Lin = n.in[Z.arm];")
rep("  traffic: {cars:80,", "  traffic: {pedYield:5, cars:80,")
# водитель ждёт пешехода, только пока тот на его полосе или подходит к ней (а не весь переход целиком)
rep("        n.zeb[k] = Z; ZEB.push(Z); addPE(w.l, w.r, Z);", "        n.zeb[k] = Z; ZEB.push(Z); Z.e = addPE(w.l, w.r, Z);")
rep("  const zin = n.zeb[ai], zout = n.zeb[ao];\n  if ((zin && zin.busy) || (zout && zout.busy)) return false;                            /* 14.1 */",
    """  const zin = n.zeb[ai], zout = n.zeb[ao];
  if (zin && zin.busy){ const e = L.pts[L.pts.length - 1], d = V2.dir(L.pts[L.pts.length - 2], e), k = WALK / 2 + .8; if (zebBlock(zin, [e[0] + d[0] * k, e[1] + d[1] * k])) return false; }   /* 14.1 */
  if (zout && zout.busy){ const o = n.out[ao], s = o.pts[0], d = V2.dir(s, o.pts[1]), k = WALK / 2 + .8; if (zebBlock(zout, [s[0] - d[0] * k, s[1] - d[1] * k])) return false; }""")
rep("function doCommit(c){", """/* пешеход на «зебре» мешает, если он на полосе машины (точка X) или идёт к ней */
function zebBlock(Z, X){
  if (!Z.e) return Z.busy > 0;
  for (const p of Z.e.peds){
    if (!p.onZ) continue;
    const dx = X[0] - p.x, dz = X[1] - p.z, d = Math.hypot(dx, dz);
    if (d < TR.zebLane) return true;
    if (d < TR.zebLane + 7 && (Z.e.ux * p.dir * dx + Z.e.uz * p.dir * dz) > 0) return true;
  }
  return false;
}
function doCommit(c){""")
rep("  traffic: {pedYield:5, cars:80,", "  traffic: {pedYield:4, zebLane:3.6, cars:80,")
