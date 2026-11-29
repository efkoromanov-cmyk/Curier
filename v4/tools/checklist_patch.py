# Чек-лист docs/cities_roads_rules.md (Друг 30.11): 6 пунктов.
# Подключается из make_v4.py после ring_patch.py: exec(open('v4/tools/checklist_patch.py').read())

# ---------- числа ----------
rep("    ring: {r:42, app:30, minSep:.85, island:4},",
    "    ring: {r:42, app:30, minSep:.85, island:4, zoff:6},   /* zoff — «зебра» отодвинута от кольца на одну машину */\n"
    "    solidLen: 20,     /* перед стоп-линией ось сплошная на столько ед. (≈ 27 м) */\n"
    "    minAngle: 1.22,   /* угол между улицами на перекрёстке не меньше 70° */\n"
    "    angD: 28,         /* на каком куске улицы у перекрёстка выправляется угол */")

# ---------- 4. углы перекрёстков ≥ 70° ----------
rep("  buildRoundabout();\n  smoothNet();\n", "  buildRoundabout();\n  fixAngles();\n  smoothNet();\n")
rep("/* крутой изгиб улицы (> bendNode)", r"""/* острый угол между улицами на перекрёстке (< minAngle) — начало улицы с меньшим рангом поворачивается */
function fixAngles(){
  const V = NET.v;
  for (let pass = 0; pass < 6; pass++){
    const at = new Map();
    NET.e.forEach(e => { if (e.ring) return; for (const end of ['a', 'b']){ const v = e[end]; if (!at.has(v)) at.set(v, []); at.get(v).push({e, end}); } });
    let changed = false;
    for (const [v, list] of at){
      const deg = NET.e.filter(e => e.a === v || e.b === v).length; if (deg < 3 || list.length < 2) continue;
      const P = V[v];
      const arms = list.map(o => { const pts = o.end === 'a' ? [V[o.e.a], ...o.e.mid, V[o.e.b]] : [V[o.e.b], ...o.e.mid.slice().reverse(), V[o.e.a]]; const d = V2.dir(pts[0], pts[1]); return {...o, pts, ang:angOf(d)}; })
        .concat(NET.e.filter(e => e.ring && (e.a === v || e.b === v)).map(e => { const pts = e.a === v ? [V[e.a], ...e.mid, V[e.b]] : [V[e.b], ...e.mid.slice().reverse(), V[e.a]]; return {e, ring:1, pts, ang:angOf(V2.dir(pts[0], pts[1]))}; }))
        .sort((p, q) => p.ang - q.ang);
      for (let i = 0; i < arms.length; i++){
        const A = arms[i], B = arms[(i + 1) % arms.length]; let g = B.ang - A.ang; if (i === arms.length - 1) g += 2 * Math.PI;
        if (g >= M.minAngle - .01) continue;
        const mv = (A.ring || (!B.ring && B.e.r < A.e.r)) ? B : A, sign = mv === B ? 1 : -1;
        if (mv.ring) continue;
        const na = mv.ang + sign * (M.minAngle - g + .02), L = cumOf(mv.pts), len = L[L.length - 1], D = Math.min(M.angD, len * .35);
        const nd = [Math.cos(na), Math.sin(na)], P1 = [P[0] + nd[0] * D, P[1] + nd[1] * D];
        const rest = mv.pts.filter((q, j) => j > 0 && L[j] > 2 * D);
        const pts = [P, P1, ...(rest.length ? rest : [mv.pts[mv.pts.length - 1]])];
        const mid = pts.slice(1, -1);
        mv.e.mid = mv.end === 'a' ? mid : mid.slice().reverse();
        changed = true; break;
      }
    }
    if (!changed) break;
  }
}
/* крутой изгиб улицы (> bendNode)""")

# ---------- 2. светофоры только где сходятся большие улицы; иначе — главная / второстепенная ----------
rep("    n.kind = n.ring ? 'ring' : n.deg >= 3 ? 'sig' : 'eq';",
    """    /* сквозная улица — самая «прямая» пара выездов; светофор — если большие улицы пересекаются (а не большая с малой) */
    const thr = best && best.d > Math.PI * .6 ? [best.i, best.j] : [];
    const big = i => n.arms[i].e.r >= 3, thrBig = thr.length === 2 && big(thr[0]) && big(thr[1]);
    const sideBig = n.arms.some((a, i) => !thr.includes(i) && big(i)), nBig = n.arms.filter((a, i) => big(i)).length;
    n.kind = n.ring ? 'ring' : n.deg < 3 ? 'eq' : ((thrBig && sideBig) || (!thrBig && nBig >= 3)) ? 'sig' : 'pri';
    const maxR = Math.max(...n.arms.map(a => a.e.r)), thrTop = thr.length === 2 && n.arms[thr[0]].e.r >= maxR && n.arms[thr[1]].e.r >= maxR;
    n.mainA = n.arms.map((a, i) => thrTop ? thr.includes(i) : a.e.r >= maxR);   /* 2.1 «Главная дорога» */""")
rep("    } else if (n.kind === 'ring'){",
    """    } else if (n.kind === 'pri'){
      const myMain = n.mainA[ai], aMain = n.mainA[a.ln.bi];
      y = myMain !== aMain ? aMain : (fromRight(n, ai, a.ln.bi) || (mv.left && opp && !amv.left));   /* 13.9; равные — 13.11, 13.12 */
    } else if (n.kind === 'ring'){""")
rep("      if (n.kind === 'ring' && !a.e.ring){",
    "      if (n.kind === 'pri') postAt(P[0], P[1]).signs.push({type:n.mainA[k] ? 'main' : 'yield', ry, d, one:1});\n      if (n.kind === 'ring' && !a.e.ring){")

# ---------- 1 и 3. разметка: ось прерывистая; перед стоп-линией — сплошная; стрелки полос ----------
rep("    if (!E.ring) for (let i = 1; i < c.length; i++) (E.r >= 3 ? solid : dash).push(new T.Vector3(c[i - 1][0], .03, c[i - 1][1]), new T.Vector3(c[i][0], .03, c[i][1]));",
    """    if (!E.ring){
      const push = (arr, p) => { for (let i = 1; i < p.length; i++) arr.push(new T.Vector3(p[i - 1][0], .03, p[i - 1][1]), new T.Vector3(p[i][0], .03, p[i][1])); };
      const la = E.a.deg >= 3 ? Math.min(M.solidLen, (s1 - s0) / 2) : 0, lb = E.b.deg >= 3 ? Math.min(M.solidLen, (s1 - s0) / 2) : 0;   /* перед перекрёстком — сплошная */
      if (la > .5) push(solid, clip(E.pts, E.cum, s0, s0 + la));
      if (s1 - lb - (s0 + la) > .5) push(dash, clip(E.pts, E.cum, s0 + la, s1 - lb));
      if (lb > .5) push(solid, clip(E.pts, E.cum, s1 - lb, s1));
    }""")
rep("  const dl = new T.LineSegments(new T.BufferGeometry().setFromPoints(dash), new T.LineDashedMaterial({color:0xFFF3C4, dashSize:2.4, gapSize:2}));",
    "  const dl = new T.LineSegments(new T.BufferGeometry().setFromPoints(dash), new T.LineDashedMaterial({color:0xF4F6FA, dashSize:2.4, gapSize:2}));")
rep("  sc.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(solid), new T.LineBasicMaterial({color:0xFFF3C4})));",
    "  sc.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(solid), new T.LineBasicMaterial({color:0xF4F6FA})));")
rep("  /* отбойники: стойки через 2 ед. + две ленты */", r"""  /* стрелки полос перед перекрёстком: куда можно ехать из этой полосы */
  const arrowTex = {};
  const drawArrow = key => canvasTex(256, 128, (g, w, h) => {
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 13; g.lineCap = 'butt';
    const head = (x, y, a) => { g.beginPath(); g.moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); g.lineTo(x + Math.cos(a + 2.3) * 22, y + Math.sin(a + 2.3) * 22); g.lineTo(x + Math.cos(a - 2.3) * 22, y + Math.sin(a - 2.3) * 22); g.closePath(); g.fill(); };
    g.beginPath(); g.moveTo(14, h / 2); g.lineTo(130, h / 2); g.stroke();
    if (key.includes('S')){ g.beginPath(); g.moveTo(130, h / 2); g.lineTo(212, h / 2); g.stroke(); head(214, h / 2, 0); }
    if (key.includes('L')){ g.beginPath(); g.moveTo(120, h / 2); g.quadraticCurveTo(170, h / 2, 170, 26); g.stroke(); head(170, 22, -Math.PI / 2); }
    if (key.includes('R')){ g.beginPath(); g.moveTo(120, h / 2); g.quadraticCurveTo(170, h / 2, 170, h - 26); g.stroke(); head(170, h - 22, Math.PI / 2); }
  });
  for (const L of LANES){
    const n = L.b; if (L.e.ring || n.deg < 3 || L.len < 9) continue;
    let key = '';
    for (let ao = 0; ao < n.deg; ao++){ const mv = n.mov[L.bi * n.deg + ao]; if (!mv || ao === L.bi) continue; key += mv.left ? 'L' : mv.right ? 'R' : 'S'; }
    key = ['S', 'L', 'R'].filter(k => key.includes(k)).join(''); if (!key) continue;
    const mat = arrowTex[key] || (arrowTex[key] = new T.MeshBasicMaterial({map:drawArrow(key), transparent:true, depthWrite:false}));
    const s = L.len - 7, p = ptAt(L.pts, L.cum, s), u = dirAt(L.pts, L.cum, s);
    const g = new T.Group(), m = new T.Mesh(new T.PlaneGeometry(5.2, 2.6), mat);
    m.rotation.x = -Math.PI / 2; m.renderOrder = 2; g.add(m); g.rotation.y = -Math.atan2(u[1], u[0]); g.position.set(p[0], .05, p[1]); sc.add(g);
  }
  /* островки-разделители на въездах в кольцо (приподняты, с бордюром) */
  const isl = [], islW = [];
  for (const poly of SPLIT){ for (let i = 1; i < poly.length - 1; i++) isl.push(poly[0][0], TOP, poly[0][1], poly[i][0], TOP, poly[i][1], poly[i + 1][0], TOP, poly[i + 1][1]); wall(islW, [...poly, poly[0]], 0, TOP); }
  if (isl.length){ mesh(isl, 0xEFEAF4); mesh(islW, 0xC9C4D6); }
  /* отбойники: стойки через 2 ед. + две ленты */""")
# стоп-линия: сплошная только у светофора; у второстепенной без светофора и на въезде на кольцо — «уступи» (пунктир); у главной — нет
rep("    if (L.b.kind === 'ring'){ const rr = RT(d0);", "    if (L.b.kind === 'pri' && L.b.mainA[L.bi]) continue;\n    if (L.b.kind === 'ring' || L.b.kind === 'pri'){ const rr = RT(d0);")

# ---------- 5. «зебра» у кольца — на полосе, в одной машине от кольца ----------
rep("    n.arms.forEach(a => { a.zeb = n.deg !== 2 && !a.e.ring; a.ein = n.r + (a.zeb ? WALK : 0) + .8; });",
    "    n.arms.forEach(a => { a.zeb = n.deg !== 2 && !a.e.ring; a.zoff = n.arms.some(b => b.e.ring) && !a.e.ring ? M.ring.zoff : 0; a.ein = n.r + (a.zeb && !a.zoff ? WALK : 0) + .8; });")
rep("const PN = [], PE = [], ZEB = [], WALKS = [], CURBS = [], CORNERS = [], ISLAND = [];", "const PN = [], PE = [], ZEB = [], WALKS = [], CURBS = [], CORNERS = [], ISLAND = [], SPLIT = [];")
# тротуар: точка у угла и отдельная точка у «зебры»; бордюр — с разрывом под пандус на месте «зебры»
rep("""      const mid = dpS(offsetClean(cp, side * (H2 + HW)), .45), ids = mid.map(pnAdd);
      for (let i = 1; i < ids.length; i++) addPE(ids[i - 1], ids[i], null);""",
"""      const za = A.arms[E.ia].zoff || 0, zb = B.arms[E.ib].zoff || 0;
      const cuts = [s0 + HW, ...(za ? [s0 + za + HW] : []), ...(zb ? [s1 - zb - HW] : []), s1 - HW].filter((v, i, a) => i === 0 || v > a[i - 1] + .5);
      let mid = [];
      for (let i = 1; i < cuts.length; i++){ const part = dpS(offsetClean(clip(E.pts, E.cum, cuts[i - 1], cuts[i]), side * (H2 + HW)), .45); mid = mid.length ? mid.concat(part.slice(1)) : part; }
      const ids = mid.map(pnAdd);
      for (let i = 1; i < ids.length; i++) addPE(ids[i - 1], ids[i], null);
      const near = s => { const p = ptAt(E.pts, E.cum, s); let bi = 0, bd = 1e9; ids.forEach((id, i) => { const d = Math.hypot(PN[id].x - p[0], PN[id].z - p[1]); if (d < bd){ bd = d; bi = i; } }); return ids[bi]; };""")
rep("      if (side > 0){ A.wp[ka].r = ids[0]; B.wp[kb].l = ids[ids.length - 1]; } else { A.wp[ka].l = ids[0]; B.wp[kb].r = ids[ids.length - 1]; }",
    """      if (side > 0){ A.wp[ka].r = ids[0]; B.wp[kb].l = ids[ids.length - 1]; } else { A.wp[ka].l = ids[0]; B.wp[kb].r = ids[ids.length - 1]; }
      if (za){ if (side > 0) A.wp[ka].zr = near(s0 + za + HW); else A.wp[ka].zl = near(s0 + za + HW); }
      if (zb){ if (side > 0) B.wp[kb].zl = near(s1 - zb - HW); else B.wp[kb].zr = near(s1 - zb - HW); }""")
rep("""      const r0 = s0 + ramp(A, E.ia), r1 = s1 - ramp(B, E.ib);
      if (r1 - r0 > .5){ const cb = offsetClean(clip(E.pts, E.cum, r0, r1), side * H2); CURBS.push(cb); addPoly(cb, {curb:1}); }""",
"""      /* бордюр с разрывами под пандусы «зебр» */
      const gaps = []; if (ramp(A, E.ia)) gaps.push([s0 + za, s0 + za + WALK]); if (ramp(B, E.ib)) gaps.push([s1 - zb - WALK, s1 - zb]);
      let cur = s0; const curbPart = (p0, p1) => { if (p1 - p0 > .5){ const cb = offsetClean(clip(E.pts, E.cum, p0, p1), side * H2); CURBS.push(cb); addPoly(cb, {curb:1}); } };
      for (const [g0, g1] of gaps.sort((p, q) => p[0] - q[0])){ curbPart(cur, g0); cur = Math.max(cur, g1); }
      curbPart(cur, s1);""")
rep("        const F = M.fence, f0 = s0 + ramp(A, E.ia) + F.gap, f1 = s1 - ramp(B, E.ib) - F.gap;",
    "        const F = M.fence, f0 = s0 + za + ramp(A, E.ia) + F.gap, f1 = s1 - zb - ramp(B, E.ib) - F.gap;")
# сама «зебра» на полосе + островок-разделитель
rep("""      if (n.arms[k].zeb && w.l != null && w.r != null){
        const Z = {n, arm:k, a:w.l, b:w.r, busy:0, axis:n.ph[k]};
        n.zeb[k] = Z; ZEB.push(Z); Z.e = addPE(w.l, w.r, Z);
      }""",
"""      if (n.arms[k].zeb && n.arms[k].zoff && w.zl != null && w.zr != null){
        const a = n.arms[k], Z = {n, arm:k, a:w.zl, b:w.zr, busy:0, axis:n.ph[k], lane:true, dist:n.r + a.zoff + HW};
        (n.lz = n.lz || [])[k] = Z; ZEB.push(Z); Z.e = addPE(w.zl, w.zr, Z);
        /* где «зебра» на полосах этого выезда (въезд и выезд) */
        const Lin = n.in[k], Lout = n.out[k];
        if (Lin){ const s = Lin.len - (Z.dist - a.ein); Lin.zeb = {Z, s, stop:s - HW - 1.2}; }
        if (Lout){ const s = Z.dist - a.ein; Lout.zeb = {Z, s, stop:s - HW - 1.2}; }
        /* островок-разделитель между полосами: до «зебры» и после неё */
        const piece = (s0, s1, h0, h1) => { const P = [armPt(n, k, s0, -h0), armPt(n, k, s1, -h1), armPt(n, k, s1, h1), armPt(n, k, s0, h0)]; SPLIT.push(P); addPoly([...P, P[0]], {curb:1}); };
        piece(n.r + 1.5, n.r + a.zoff - .6, 1.3, 1.0);
        piece(n.r + a.zoff + WALK + .6, n.r + a.zoff + WALK + 9, .9, .25);
      } else if (n.arms[k].zeb && w.l != null && w.r != null){
        const Z = {n, arm:k, a:w.l, b:w.r, busy:0, axis:n.ph[k]};
        n.zeb[k] = Z; ZEB.push(Z); Z.e = addPE(w.l, w.r, Z);
      }""")
# знаки «Пешеходный переход» у «зебры» на полосе
rep("      if (n.zeb[k]){ postAt(P[0], P[1]).signs.push({type:'zebra', ry, d}); const Q = armPt(n, k, n.r + WALK + .6, H2 + .3); postAt(Q[0], Q[1]).signs.push({type:'zebra', ry:ry + Math.PI, d}); }",
    """      if (n.zeb[k]){ postAt(P[0], P[1]).signs.push({type:'zebra', ry, d}); const Q = armPt(n, k, n.r + WALK + .6, H2 + .3); postAt(Q[0], Q[1]).signs.push({type:'zebra', ry:ry + Math.PI, d}); }
      if (n.lz && n.lz[k]){ const s = n.r + a.zoff + WALK + .6, A1 = armPt(n, k, s, -(H2 + .3)), B1 = armPt(n, k, s, H2 + .3); postAt(A1[0], A1[1]).signs.push({type:'zebra', ry, d}); postAt(B1[0], B1[1]).signs.push({type:'zebra', ry:ry + Math.PI, d}); }""")
# полосы «зебр» на асфальте — на своём месте
rep("    const n = Z.n, k = Z.arm, a = n.arms[k], c = armPt(n, k, n.r + WALK / 2, 0), ry = Math.atan2(a.dir[0], a.dir[1]), r = RT(a.dir);",
    "    const n = Z.n, k = Z.arm, a = n.arms[k], c = armPt(n, k, n.r + (a.zoff || 0) + WALK / 2, 0), ry = Math.atan2(a.dir[0], a.dir[1]), r = RT(a.dir);")
# машина и «зебра» на полосе: стоит перед ней, пока на её полосе человек
rep("function juncAhead(c, n, mv, s0){\n  let free = 1e9;",
    """/* «зебра» на полосе: мешает ли пешеход */
const laneZebBlock = L => L.zeb && L.zeb.Z.busy > 0 && zebBlock(L.zeb.Z, lanePt(L, L.zeb.s));
function juncAhead(c, n, mv, s0){
  let free = 1e9;""")
rep("  if (L2){ const lc = lastCar(L2); if (lc) free = Math.min(free, mv.len - s0 + lc.s - lc.len - TR.gap); }\n  return free;",
    "  if (L2){ const lc = lastCar(L2); if (lc) free = Math.min(free, mv.len - s0 + lc.s - lc.len - TR.gap);\n    if (laneZebBlock(L2)) free = Math.min(free, mv.len - s0 + L2.zeb.stop); }\n  return free;")
rep("    for (const o of L.cars) if (o !== c && o.s > c.s) free = Math.min(free, o.s - o.len - c.s - TR.gap);\n    if (mv && mv.turn)",
    "    for (const o of L.cars) if (o !== c && o.s > c.s) free = Math.min(free, o.s - o.len - c.s - TR.gap);\n    if (L.zeb && c.s < L.zeb.stop + .3 && laneZebBlock(L)) free = Math.min(free, L.zeb.stop - c.s);   /* 14.1: перед «зеброй» на полосе */\n    if (mv && mv.turn)")
# пешеход у «зебры» на полосе
rep("function zebraOk(Z){\n  const n = Z.n;",
    """function zebraOk(Z){
  const n = Z.n;
  if (Z.lane){
    for (const L of [n.in[Z.arm], n.out[Z.arm]]){ if (!L || !L.zeb || L.zeb.Z !== Z) continue; const zs = L.zeb.s;
      for (const c of L.cars){
        if (c.s > zs - WALK / 2 - .3 && c.s - c.len < zs + WALK / 2 + .3) return false;           /* машина на переходе */
        if (c.s < zs - WALK / 2){ const rem = L.zeb.stop - c.s; if (c.v > .5 && c.v * c.v / (2 * TR.dec) > rem - .4) return false; if (c.wait > TR.pedYield && rem < 8) return false; }
      } }
    for (const c of n.inside) if (c.kout === Z.arm) return false;                                  /* выезжает с кольца сюда */
    return true;
  }""")
# на повороте улицы (2 выезда) стоп-линии нет
rep("    if (L.b.deg < 2 || L.len < 1 || L.e.ring) continue;", "    if (L.b.deg < 3 || L.len < 1 || L.e.ring) continue;")
# водитель ждёт пешехода, если тот дойдёт до его полосы раньше, чем машина проедет (zebEta), а не всех, кто идёт в его сторону
rep("    if (d < TR.zebLane + 7 && (Z.e.ux * p.dir * dx + Z.e.uz * p.dir * dz) > 0) return true;",
    "    if ((Z.e.ux * p.dir * dx + Z.e.uz * p.dir * dz) > 0 && (d - TR.zebLane) / Math.max(.8, p.v || p.vmax) < TR.zebEta) return true;")
rep("  traffic: {pedYield:4, zebLane:3.6, cars:80,", "  traffic: {pedYield:4, zebLane:3.6, zebEta:5, cars:80,")
# люди не блокируют друг друга на углах навсегда: ждёт угол дольше unstick — проходит
rep("      if ((N.occ && N.occ !== p) || nextBusy) vt = 0;", "      if ((N.occ && N.occ !== p) || nextBusy){ vt = 0; if (p.wait > PD.unstick){ if (p.hold != null && PN[p.hold].occ === p) PN[p.hold].occ = null; const nt = e.len - p.t; if (!e.peds.some(o => o !== p && o.dir === -p.dir && Math.abs(o.t - nt) < 1.2)){ p.hold = null; p.dir = -p.dir; p.t = nt; p.next = null; p.wait = 0; if (p.waitZ) p.waitZ = false; } } }   /* тупик на углу — развернуться, если сзади свободно */")
rep("  peds: {count:320,", "  peds: {unstick:2.5, count:320,")

# дистанция: при равном месте уступает тот, у кого номер больше
rep("    for (const o of e.peds){ if (o === p || o.dir !== p.dir) continue; const d = o.t - p.t; if (d > 0 && d < 1) vt = Math.min(vt, d < .65 ? 0 : o.v); }",
    "    for (const o of e.peds){ if (o === p || o.dir !== p.dir) continue; const d = o.t - p.t; if ((d > 0 || (d > -.05 && o.id < p.id)) && d < 1) vt = Math.min(vt, d < .65 ? 0 : o.v); }")
# исправление углов — больше проходов
rep("  for (let pass = 0; pass < 6; pass++){\n    const at = new Map();", "  for (let pass = 0; pass < 25; pass++){\n    const at = new Map();")
# крутой поворот вплотную к перекрёстку (ближе bendMinD) — не отдельный узел, а скругление
rep("      if (phi > M.bendNode){ V.push(p); const id = V.length - 1; out.push({...e, a, b:id, mid:mids}); a = id; mids = []; }",
    "      const cumP = cumOf(pts), dA = cumP[i], dB = cumP[cumP.length - 1] - cumP[i];\n      if (phi > M.bendNode && dA > M.bendMinD && dB > M.bendMinD){ V.push(p); const id = V.length - 1; out.push({...e, a, b:id, mid:mids}); a = id; mids = []; }")
rep("    bendNode: .87,", "    bendMinD: 30,     /* поворот ближе к перекрёстку — без отдельного узла */\n    bendNode: .87,")
