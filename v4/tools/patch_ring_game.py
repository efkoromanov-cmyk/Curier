# Правка city.js / world3d.js / make_v4.py: кольцо (одностороннее, уступи тем, кто на кольце), домов нет, без «шпилек»
import io

def patch(p, pairs):
    s = io.open(p, encoding='utf8').read()
    for old, new in pairs:
        assert s.count(old) == 1, (p, old[:70])
        s = s.replace(old, new)
    io.open(p, 'w', encoding='utf8').write(s)

patch('v4/tools/build_main.mjs', [
  ("  const pts = dp(c.ids.map(i => [V[i].x, V[i].y]), CFG.simplify);",
   "  const pts = dp(c.ids.map(i => [V[i].x, V[i].y]), c.ring ? 1 : CFG.simplify);   /* кольцо — круглое */"),
])

patch('v4/tools/city.js', [
  # кольцо из сети
  ("NET = {v:net.v.map(([x, y]) => tp(x, y)), e:net.e.map(([a, b, r, name, br, mid]) => { const pts = []; for (let i = 0; i < mid.length; i += 2) pts.push(tp(mid[i], mid[i + 1])); return {a, b, r, name, br, mid:pts}; })};",
   "NET = {v:net.v.map(([x, y]) => tp(x, y)), e:net.e.map(([a, b, r, name, br, mid, ring]) => { const pts = []; for (let i = 0; i < mid.length; i += 2) pts.push(tp(mid[i], mid[i + 1])); return {a, b, r, name, br, mid:pts, ring:!!ring}; })};"),
  # изгибы кольца не режем
  ("      if (phi > M.hairpin){", "      if (e.ring){ mids.push(p); continue; }\n      if (phi > M.hairpin){"),
  # улица знает, что она кольцо
  ("    const E = {id:EDGES.length, a:A, b:B, r:e.r, name:e.name, pts, cum:cumOf(pts)}; E.len = E.cum[E.cum.length - 1];",
   "    const E = {id:EDGES.length, a:A, b:B, r:e.r, name:e.name, ring:e.ring, pts, cum:cumOf(pts)}; E.len = E.cum[E.cum.length - 1];"),
  # стоп-линия — своя у каждого выезда: «зебра» есть только не на кольце и не на повороте
  ("    n.ein = n.r + WALK + .8;   /* стоп-линия */",
   "    n.ein = n.r + WALK + .8;\n    n.arms.forEach(a => { a.zeb = n.deg !== 2 && !a.e.ring; a.ein = n.r + (a.zeb ? WALK : 0) + .8; });   /* стоп-линия (за «зеброй», если она есть) */"),
  ("    n.kind = n.deg >= 3 ? 'sig' : 'eq';",
   "    n.ring = n.arms.some(a => a.e.ring);\n    n.kind = n.ring ? 'ring' : n.deg >= 3 ? 'sig' : 'eq';"),
  ("    const A = E.a, B = E.b, s0 = A.ein, s1 = E.len - B.ein;\n    E.ok = s1 - s0 > 2;",
   "    const A = E.a, B = E.b, s0 = A.arms[E.ia].ein, s1 = E.len - B.arms[E.ib].ein;\n    E.ok = s1 - s0 > 2; E.s0 = s0; E.s1 = s1;"),
  ("    const mk = (from, to, fi, ti, base) => {\n      const pts = offset(base, LANE), cum = cumOf(pts);",
   "    const mk = (from, to, fi, ti, base) => {\n      const pts = offset(base, E.ring ? 0 : LANE), cum = cumOf(pts);   /* кольцо — одна полоса по оси */"),
  ("    mk(A, B, E.ia, E.ib, center);\n    mk(B, A, E.ib, E.ia, rev(center));",
   "    mk(A, B, E.ia, E.ib, center);\n    if (!E.ring) mk(B, A, E.ib, E.ia, rev(center));   /* по кольцу — только в одну сторону */"),
  # тротуары: на кольце — только снаружи (справа по ходу); пандус — только у «зебры»
  ("  const ramp = n => n.deg === 2 ? 0 : WALK;", "  const ramp = (n, k) => n.arms[k].zeb ? WALK : 0;"),
  ("    for (const side of [1, -1]){\n      const mid = dpS(", "    for (const side of E.ring ? [1] : [1, -1]){\n      const mid = dpS("),
  ("      const r0 = s0 + ramp(A), r1 = s1 - ramp(B);", "      const r0 = s0 + ramp(A, E.ia), r1 = s1 - ramp(B, E.ib);"),
  ("        const F = M.fence, f0 = s0 + ramp(A) + F.gap, f1 = s1 - ramp(B) - F.gap;", "        const F = M.fence, f0 = s0 + ramp(A, E.ia) + F.gap, f1 = s1 - ramp(B, E.ib) - F.gap;"),
  ("      if (E.r >= 2){", "      if (E.r >= 2 && !E.ring){"),
  # бордюр острова (внутри кольца) — без тротуара
  ("      WALKS.push({inner:offset(c, side * H2), outer:offset(c, side * (H2 + WALK))});",
   "      WALKS.push({inner:offset(c, side * H2), outer:offset(c, side * (H2 + WALK))});\n      if (E.ring){ const cb = offsetClean(c, -H2); CURBS.push(cb); addPoly(cb, {curb:1}); ISLAND.push(cb); }"),
  ("const PN = [], PE = [], ZEB = [], WALKS = [], CURBS = [], CORNERS = [];", "const PN = [], PE = [], ZEB = [], WALKS = [], CURBS = [], CORNERS = [], ISLAND = [];"),
  # угол между двумя кусками кольца со стороны острова — без тротуара
  ("        const w2 = n.wp[(k + 1) % n.deg] || {};\n        const inner = cornerPts(n, k, H2, n.r)",
   "        const w2 = n.wp[(k + 1) % n.deg] || {};\n        if (n.arms[k].e.ring && n.arms[(k + 1) % n.deg].e.ring && n.arms[k].gap > Math.PI * .8){ const ci = cornerPts(n, k, H2, n.r); addPoly(ci, {curb:1}); CURBS.push(ci); ISLAND.push(ci); for (let i = 1; i < ci.length; i++) n.tris.push([[n.x, n.z], ci[i - 1], ci[i]]); continue; }\n        const inner = cornerPts(n, k, H2, n.r)"),
  # «зебра» — только через выезды, где она есть
  ("      if (n.deg !== 2 && w.l != null && w.r != null){", "      if (n.arms[k].zeb && w.l != null && w.r != null){"),
  # ПДД 13.11: на кольце — главный; въезжающий уступает
  ("    } else y = fromRight(n, ai, a.ln.bi) || (mv.left && opp && !amv.left);",
   "    } else if (n.kind === 'ring'){\n      const aRing = n.arms[a.ln.bi].e.ring, meRing = n.arms[ai].e.ring;\n      y = aRing && !meRing;                                /* 13.11¹: въезжающий уступает тем, кто на кольце */\n    } else y = fromRight(n, ai, a.ln.bi) || (mv.left && opp && !amv.left);"),
  # знаки: перед кольцом — 4.3 + 2.4 (берём «уступи»)
  ("      if (n.kind === 'sig') postAt(P[0], P[1]).light = {n, axis:n.ph[k], ry, kin:k, d};",
   "      if (n.kind === 'sig') postAt(P[0], P[1]).light = {n, axis:n.ph[k], ry, kin:k, d};\n      if (n.kind === 'ring' && !a.e.ring) postAt(P[0], P[1]).signs.push({type:'yield', ry, d, one:1});"),
  # домов пока нет (Друг: «очистить все, потом обдумаем»)
  ("  for (const o of OSMB){\n    if (o.pts.length < 3) continue;", "  for (const o of M.houses ? OSMB : []){\n    if (o.pts.length < 3) continue;"),
])

patch('v4/tools/world3d.js', [
  # разметка — от стоп-линии своего выезда; на кольце осевой нет
  ("    const s0 = E.a.ein, s1 = E.len - E.b.ein; if (s1 - s0 < 2) continue;", "    const s0 = E.s0, s1 = E.s1; if (s1 - s0 < 2) continue;"),
  ("    for (let i = 1; i < c.length; i++) (E.r >= 3 ? solid : dash)", "    if (!E.ring) for (let i = 1; i < c.length; i++) (E.r >= 3 ? solid : dash)"),
  # остров кольца — газон
  ("  mesh(road, 0x6E7489);", """  mesh(road, 0x6E7489);
  if (ISLAND.length){ const ring = []; let cx = 0, cz = 0, n = 0; for (const p of ISLAND) for (const q of p){ cx += q[0]; cz += q[1]; n++; } cx /= n; cz /= n;
    for (const p of ISLAND) for (let i = 1; i < p.length; i++) ring.push(cx, TOP, cz, p[i - 1][0], TOP, p[i - 1][1], p[i][0], TOP, p[i][1]);
    mesh(ring, 0x7CC46A); const wallI = []; for (const p of ISLAND) wall(wallI, p, 0, TOP); mesh(wallI, 0xC9C4D6); }"""),
])

patch('v4/tools/make_v4.py', [
  ("hairpin: 2.1,", "hairpin: 9,"),
  ("maxR: 45, ", "maxR: 50, "),
  ("rep(\"  traffic: {cars:260,\", \"  traffic: {cars:80,\")", "rep(\"  traffic: {cars:260,\", \"  traffic: {cars:80,\")\nrep(\"    pitch: 160,\", \"    pitch: 160,\\n    houses: false,    /* дома пока убраны (Друг 30.11: «очистить, потом обдумаем») */\")\nrep(\"  const cands = G.homes.filter(h => h.d < S.districts);\", \"  const cands = G.homes.filter(h => h.d < S.districts); if (!cands.length) return;\")"),
])
print('ok')
