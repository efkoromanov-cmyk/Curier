# Правка build_main.mjs: кольцо из oneway.json, без дыр после упрощений (одноразовый скрипт)
import io
p = 'v4/tools/build_main.mjs'
s = io.open(p, encoding='utf8').read()

def rep(old, new):
    global s
    assert s.count(old) == 1, old[:60]
    s = s.replace(old, new)

rep("  sharp: 40,     // развилка острее — короткая улица убирается (°)\n};",
    "  sharp: 40,     // развилка острее — короткая улица убирается (°)\n  gapT: 70,      // висящий конец улицы ближе к другой улице — дотянуть (м)\n  gapEnd: 170,   // два висящих конца ближе — соединить между собой (м)\n};")
rep("const D = JSON.parse(fs.readFileSync('prototype/data.json', 'utf8'));",
    """const D = JSON.parse(fs.readFileSync('prototype/data.json', 'utf8'));
/* кольцо: куски с флагом ring из oneway.json (точки идут по направлению движения) */
const RINGS = [], seenR = new Set();
for (const [p, ow, ring] of JSON.parse(fs.readFileSync('prototype/oneway.json', 'utf8'))){
  if (!ring) continue; const k = p.slice(0, 4).map(v => Math.round(v)).join(','); if (seenR.has(k)) continue; seenR.add(k);
  RINGS.push(p.map((v, i) => i % 2 ? -v : v));   /* в oneway.json y с обратным знаком (как z в игре) */
}""")
# куски улиц, лежащие на кольце, — не брать (кольцо добавим отдельно, с направлением)
rep("const W = D.r.filter(w => RANK[w[0]]).map(",
    "const onRing = p => RINGS.length && (() => { for (let i = 0; i < p.length; i += 2) if (!RINGS.some(r => segDist(p[i], p[i + 1], r) < 4)) return false; return true; })();\nconst W = D.r.filter(w => RANK[w[0]] && !onRing(w[3])).map(")
# segDist должна быть объявлена раньше W — переносим
seg = s[s.index("const segDist = "):s.index("let dual = 0;")]
s = s.replace(seg, "")
s = s.replace("const len = p => {", seg + "const len = p => {", 1)
rep("""for (const w of W){ if (w.drop) continue; let prev = -1;""",
    """for (const r of RINGS){ let prev = -1;
  for (let i = 0; i < r.length; i += 2){ const id = vid(r[i], r[i + 1]); if (prev >= 0 && prev !== id) E.push({a:prev, b:id, r:3, name:'кольцо', br:false, ring:1}); prev = id; } }
for (const w of W){ if (w.drop) continue; let prev = -1;""")
# пристыковка концов — функцией, чтобы повторить в конце
rep("""let snapped = 0;
{
  const ad = adj(), n0 = V.length;""", """let snapped = 0;
function snapEnds(T){
  const ad = adj(), n0 = V.length;""")
rep("""      if (d < CFG.snapEnd && (!best || d < best.d)) best = {d, k, t}; });""",
    """      if (d < T && (!best || d < best.d)) best = {d, k, t}; });""")
i = s.index("    snapped++;\n  });\n}")
s = s[:i] + "    snapped++;\n  });\n}\nsnapEnds(CFG.snapEnd);" + s[i + len("    snapped++;\n  });\n}"):]
# цепочки: кольцо помечаем и разворачиваем по направлению движения
rep("""    while (true){ used[e] = 1; const F = E[e]; r = Math.max(r, F.r); if (F.name && !name) name = F.name; br = br || F.br;""",
    """    let ring = 0, fw = 0;
    while (true){ used[e] = 1; const F = E[e]; r = Math.max(r, F.r); if (F.name && !name) name = F.name; br = br || F.br; if (F.ring){ ring = 1; fw += F.a === v ? 1 : -1; }""")
rep("""    return {ids, r, name, br, L};""", """    if (ring && fw < 0) ids.reverse();
    return {ids, r, name, br, L, ring};""")
# стягивание: кольцо не трогаем; узел, где есть кольцо, — остаётся на кольце
rep("""    if (c.L < CFG.minEdge){ for (const v of c.ids) par[f(v)] = f(a); n++; } }""",
    """    if (c.L < CFG.minEdge && !c.ring){ for (const v of c.ids) par[f(v)] = f(a); n++; } }""")
rep("""    const js = g.filter(i => ad[i].length !== 2), use = js.length ? js : g;""",
    """    const onR = g.filter(i => ad[i].some(k => E[k].ring)), js = g.filter(i => ad[i].length !== 2), use = onR.length ? onR.slice(0, 1) : js.length ? js : g;""")
# острые развилки и «двойники»: кольцо не трогать
rep("""      if (g < CFG.sharp * Math.PI / 180){ const s = p.c.L < q.c.L ? p.c : q.c; if (s.L < 250""",
    """      if (g < CFG.sharp * Math.PI / 180 && !p.c.ring && !q.c.ring){ const s = p.c.L < q.c.L ? p.c : q.c; if (s.L < 250""")
rep("""      if (c.L > 500) continue;""", """      if (c.L > 500 || c.ring) continue;""")
# в конце: дыр не оставлять — висящие концы дотянуть
rep("/* 6. только связная сеть */", """/* 5г. дыр не оставлять: конец — к ближайшей улице; два конца рядом — соединить */
snapEnds(CFG.gapT);
{
  const ad = adj(); const dead = V.map((v, i) => i).filter(i => ad[i] && ad[i].length === 1);
  const nameOf = i => E[ad[i][0]].name, used = new Set();
  for (const i of dead){ if (used.has(i)) continue; let best = null;
    for (const j of dead){ if (j === i || used.has(j)) continue; const d = Math.hypot(V[i].x - V[j].x, V[i].y - V[j].y) * (nameOf(i) === nameOf(j) ? .7 : 1);
      if (d < CFG.gapEnd && (!best || d < best.d)) best = {j, d}; }
    if (best){ used.add(i); used.add(best.j); E.push({a:i, b:best.j, r:E[ad[i][0]].r, name:nameOf(i) || nameOf(best.j), br:false}); snapped++; } }
}

/* 6. только связная сеть */""")
# выход: флаг кольца
rep("""  NE.push([a, b, c.r, c.name || '', c.br ? 1 : 0, pts.slice(1, -1).flat().map(v => +v.toFixed(1))]);""",
    """  NE.push([a, b, c.r, c.name || '', c.br ? 1 : 0, pts.slice(1, -1).flat().map(v => +v.toFixed(1)), c.ring ? 1 : 0]);""")
io.open(p, 'w', encoding='utf8').write(s)
print('ok')
