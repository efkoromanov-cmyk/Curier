# v4/index.html = v3/index.html, в которой город заменён на карту 1-й игры (главные улицы под своими углами).
# Профиль улиц (дорога 12, тротуар 4, бордюр, отбойники), ПДД, люди, заказы, магазины — из v3/v2.
# Запуск (из courier-game): node v4/tools/build_main.mjs && python v4/tools/make_v4.py
import io

out = io.open('v3/index.html', encoding='utf8').read()
CITY = io.open('v4/tools/city.js', encoding='utf8').read()
WORLD = io.open('v4/tools/world3d.js', encoding='utf8').read()

def rep(old, new, count=1):
    global out
    n = out.count(old)
    assert n == count, f'{n} x {old[:80]!r}'
    out = out.replace(old, new)

def rep_between(start, end, new):
    global out
    i = out.index(start); j = out.index(end, i)
    out = out[:i] + new + out[j:]

rep("const SAVE_KEY = 'courier-v3-save-1';", "const SAVE_KEY = 'courier-v4-save-1';")
rep('<title>v3 · ', '<title>v4 · ')
rep("    trees: 900,       /* одно дерево во дворе на столько ед.² земли */", "    trees: 2500,      /* деревьев у улиц */\n    maxR: 50,         /* наибольший радиус перекрёстка (острые углы) */\n    bendNode: .87,    /* изгиб улицы круче 50° — отдельный узел-поворот */\n    bendR: 14,        /* мягкие изгибы — дугой такого радиуса */\n    hairpin: 9,     /* изгиб круче 120° — шпилька: два тупика */\n    hairGap: 50,")
rep("  traffic: {cars:260,", "  traffic: {cars:80,")
rep("    pitch: 160,", "    pitch: 160,\n    houses: false,    /* дома пока убраны (Друг 30.11: «очистить, потом обдумаем») */")
rep("  const cands = G.homes.filter(h => h.d < S.districts);", "  const cands = G.homes.filter(h => h.d < S.districts); if (!cands.length) return;")
rep("  peds: {count:700,", "  peds: {count:320,")

# город, дороги, тротуары, машины
rep_between('const M = CONFIG.map, CELL = M.cell', '   ПЕШЕХОДЫ (ПДД', CITY)

# переход: улицы под любым углом
rep_between('function zebraOk(Z){', 'function initPeds(){', '''function zebraOk(Z){
  const n = Z.n;
  if (n.kind === 'sig' && (sigState(n, Z.axis) !== 'R' || greenLeft(n, 1 - Z.axis) < TR.pedCross)) return false;   /* 4.4 */
  for (const c of n.inside) if (c.ki === Z.arm || c.kout === Z.arm) return false;
  const Lin = n.in[Z.arm];                            /* 4.5: машина не успеет остановиться */
  if (Lin) for (const c of Lin.cars){ const rem = Lin.len - c.s; if (c.v > .5 && c.v * c.v / (2 * TR.dec) > rem - .4) return false; }
  const Lout = n.out[Z.arm];                          /* хвост машины ещё на переходе */
  if (Lout) for (const c of Lout.cars) if (c.s - c.len < -.4) return false;
  return true;
}
''')

# объекты города: кварталов больше нет — тротуары рисуются отдельно
rep_between('  for (const B of BLOCKS){\n    add({k:\'walk\'', '  for (const Y of YARDS) for (const it of Y.items){', '')
rep("    if (it.k === 'tree') tree(it.x, it.z, it.s); else if (it.k === 'bush') bush(it.x, it.z, it.s); else flowers(it.x, it.z, it.n);",
    "    if (it.k === 'tree') tree(it.x, it.z, it.s); else if (it.k === 'bush') bush(it.x, it.z, it.s); else flowers(it.x, it.z, it.n);")
# дома из OSM — повёрнутые, без мелких деталей фасада
rep("    const lot = b.lot;\n", """    if (b.osm){
      const ry = b.ry, rot = (lx, lz) => [b.x + b.ux * lx - b.uz * lz, b.z + b.uz * lx + b.ux * lz];
      if (b.path) add({k:'pave', x:b.path.x, z:b.path.z, y:TOP, w:b.path.w, h:.06, dd:b.path.dd, c:0xE4DFEC, d:-1, ry:b.path.ry});
      if (b.lv <= 1){
        const hs = add({k:'house', x:b.x, z:b.z, y:TOP, w:b.w, h:b.h, dd:b.dd, c:pr(PAL[Math.min(d, 1)]), d, ry});
        add({k:'roof', x:b.x, z:b.z, y:TOP, w:b.w * .56, h:Math.min(4, 1.4 + Math.min(b.w, b.dd) * .18), dd:b.dd * .56, c:pr(ROOFS), d, base:hs, ry});
        const [cx, cz] = rot(b.w * .22, -b.dd * .2); add({k:'chim', x:cx, z:cz, y:TOP, w:.5, h:1.2, dd:.5, c:0xD9826B, d, base:hs, ry});
      } else {
        const t = add({k:'tower', x:b.x, z:b.z, y:TOP, w:b.w, dd:b.dd, h:b.h, floors:b.floors, wcw:Math.max(2, Math.min(24, Math.round(b.w / 3.2))), wcd:Math.max(2, Math.min(24, Math.round(b.dd / 3.2))), c:pr(PAL[d]), d, ry});
        add({k:'rim', x:b.x, z:b.z, y:TOP, w:b.w + .25, h:.28, dd:b.dd + .25, c:0xF7F5FA, d, base:t, ry});
      }
      /* дверь подъезда на нужной стороне */
      const f = b.face, fx = b.x + f[0] * (f[2] + .05), fz = b.z + f[1] * (f[2] + .05);
      add({k:'door', x:fx, z:fz, y:TOP, w:1.4, h:2, dd:.15, c:pr(DOORS), d, ry:Math.atan2(f[0], f[1])});
      continue;
    }
    const lot = b.lot;
""")
# зебры и стоп-линии — поперёк улицы под её углом
rep_between("  /* разметка: зебры и стоп-линии */", "  /* загород */", """  /* разметка: зебры и стоп-линии */
  for (const Z of ZEB){
    const n = Z.n, k = Z.arm, a = n.arms[k], c = armPt(n, k, n.r + WALK / 2, 0), ry = Math.atan2(a.dir[0], a.dir[1]), r = RT(a.dir);
    for (let s = 0; s < 10; s++){
      const o = -ROAD / 2 + .7 + s * (ROAD - 1.4) / 9;
      add({k:'zebra', x:c[0] + r[0] * o, z:c[1] + r[1] * o, y:0, w:.6, h:.04, dd:WALK * .82, c:0xffffff, d:-1, ry});
    }
  }
  for (const L of LANES){
    if (L.b.deg < 2 || L.len < 1) continue;
    const e = L.pts[L.pts.length - 1], d0 = V2.dir(L.pts[L.pts.length - 2], e), q = [e[0] + d0[0] * .4, e[1] + d0[1] * .4];
    add({k:'zebra', x:q[0], z:q[1], y:0, w:ROAD / 2 - .3, h:.04, dd:.3, c:0xffffff, d:-1, ry:Math.atan2(d0[0], d0[1]) + Math.PI / 2 * 0 + 0, ryAcross:1});
  }
""")
# всё, что стоит на земле (не на тротуаре), — на уровне земли
rep("  return specs;\n}\n\nfunction placeSpec(s){", "  for (const s of specs) if (s.k !== 'zebra' && !s.base) s.y -= TOP;\n  return specs;\n}\n\nfunction placeSpec(s){")
# поворот объектов
rep("  dummy.position.set(s.x, y0 + h / 2, s.z);\n  dummy.rotation.set(0, 0, 0);", "  dummy.position.set(s.x, y0 + h / 2, s.z);\n  dummy.rotation.set(0, s.ry || 0, 0);")
# дороги, тротуары, разметка, отбойники
rep_between("  const ground = new T.Mesh(new T.PlaneGeometry(WX + 2000, WZ + 2000), lam(0x9FD48A));", "  G.specs = citySpecs();", WORLD)
# хитбокс повёрнутого дома
rep("    } else if (o.k === 'c'){\n      const ox = P.x - o.x, oz = P.z - o.z, d = Math.hypot(ox, oz), m = r + o.r;",
    """    } else if (o.k === 'obb'){
      const dx = P.x - o.x, dz = P.z - o.z, u = dx * o.c + dz * o.s, v = -dx * o.s + dz * o.c;
      const qu = clamp(u, -o.hw, o.hw), qv = clamp(v, -o.hd, o.hd); let ou = u - qu, ov = v - qv; const d = Math.hypot(ou, ov);
      if (d >= r) return;
      if (d < 1e-4){ const m = Math.min(o.hw - Math.abs(u), o.hd - Math.abs(v)); if (o.hw - Math.abs(u) === m){ ou = Math.sign(u) || 1; ov = 0; } else { ou = 0; ov = Math.sign(v) || 1; }
        const wx = ou * o.c - ov * o.s, wz = ou * o.s + ov * o.c; pushP(wx, wz, m + r); return; }
      const wx = (ou * o.c - ov * o.s) / d, wz = (ou * o.s + ov * o.c) / d; pushP(wx, wz, r - d);
    } else if (o.k === 'c'){
      const ox = P.x - o.x, oz = P.z - o.z, d = Math.hypot(ox, oz), m = r + o.r;""")
rep("  const py = onSlab(P.x, P.z) ? TOP : 0;", "  const py = onWalk(P.x, P.z) ? TOP : 0;")
rep("  genCity(); genRoads(); genWalks(); genCurbs(); genFences(); genStaticObs(); genSigns();", "  genCity(); genWalks(); genStaticObs(); genSigns();")
rep("map:{w:Math.round(WX), h:Math.round(WZ), blocks:BLOCKS.length, nodes:NODES.length, lanes:LANES.filter(Boolean).length, zebras:ZEB.length, fences:FENCES.length, lamps:LAMPS.length}});",
    "map:{w:Math.round(WX), h:Math.round(WZ), nodes:NODES.length, edges:EDGES.length, lanes:LANES.length, zebras:ZEB.length, fences:FENCES.length, lamps:LAMPS.length, dropped:G.dropped}});")
rep("window.__in = () => ({FENCES, NET, START, blockAtPos, P, collide, VEH, CARS,", "window.__in = () => ({EDGES, FENCES, NET, START, onRoad, onWalk, roadDist, P, collide, VEH, CARS,")
rep("NODES, LANES, MOV, PN,", "NODES, LANES, PN,")

exec(io.open('v4/tools/ring_patch.py', encoding='utf8').read())
exec(io.open('v4/tools/checklist_patch.py', encoding='utf8').read())
exec(io.open('v4/tools/sketch_patch.py', encoding='utf8').read())
exec(io.open('v4/tools/dev_patch.py', encoding='utf8').read())
io.open('v4/index.html', 'w', encoding='utf8').write(out)
print('ok', len(out))
