// Главные улицы карты 1-й игры (prototype/data.json) — как есть, под своими углами.
// Запуск: node v4/tools/build_main.mjs  → v4/net.json
// Берём primary/secondary/tertiary (+ съезды), сливаем две проезжие части в одну ось,
// стягиваем кольца и «кашу» мелких отрезков на перекрёстках в один узел, выпрямляем мелкие изгибы.
import fs from 'fs';

const CFG = {
  vmerge: 3,     // точки ближе — одна (м)
  dual: 32,      // две проезжие части одной улицы ближе — одна ось (м)
  minEdge: 55,   // отрезок между перекрёстками короче — стягивается в один узел (м)
  simplify: 5,   // допуск выпрямления изгибов (м)
  snapEnd: 35,   // конец улицы ближе к другой улице — пристыковать (м)
  minComp: 400,  // куски сети короче — выкинуть (м)
  twins: 1,      // «двойники» (две проезжие части вплотную) — только идущие рядом по всей длине; концы потом дотягиваются
  sharp: 0,      // (отключено 30.11: выкидывало куски главных улиц; острые углы правит игра — fixAngles)
  gapT: 70,      // висящий конец улицы ближе к другой улице — дотянуть (м)
  gapEnd: 170,   // два висящих конца ближе — соединить между собой (м)
};
const RANK = {primary:3, secondary:3, tertiary:2};   /* съезды развязок (link) не берём — острые развилки */
const D = JSON.parse(fs.readFileSync('prototype/data.json', 'utf8'));
/* кольцо: куски с флагом ring из oneway.json (точки идут по направлению движения) */
const RINGS = [], seenR = new Set();
for (const [p, ow, ring] of JSON.parse(fs.readFileSync('prototype/oneway.json', 'utf8'))){
  if (!ring) continue; const k = p.slice(0, 4).map(v => Math.round(v)).join(','); if (seenR.has(k)) continue; seenR.add(k);
  RINGS.push(p);
}

/* 1. улицы и слияние двух проезжих частей */
const segDist = (x, y, p) => { let m = 1e9; for (let i = 2; i < p.length; i += 2){ const ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2)); m = Math.min(m, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))); } return m; };
const len = p => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
const onRing = p => RINGS.length && (() => { for (let i = 0; i < p.length; i += 2) if (!RINGS.some(r => segDist(p[i], p[i + 1], r) < 4)) return false; return true; })();
const W = D.r.filter(w => RANK[w[0]] && !onRing(w[3])).map(w => ({r:RANK[w[0]], name:w[1], br:w[2], p:w[3], len:len(w[3])})).sort((a, b) => b.len - a.len);
let dual = 0;
for (const w of W){
  const pts = []; for (let i = 0; i < w.p.length - 2; i += 2) for (let k = 0; k < 4; k++){ const f = k / 4; pts.push([w.p[i] + (w.p[i + 2] - w.p[i]) * f, w.p[i + 1] + (w.p[i + 3] - w.p[i + 1]) * f]); }
  const kept = W.filter(o => o !== w && !o.drop && o.name === w.name && o.len >= w.len);
  /* вторая проезжая часть — идёт РЯДОМ (ближайшая точка внутри другого куска, на 5–32 м), а не продолжает улицу концом */
  const side = (x, y, q) => { let m = 1e9, inner = false; for (let i = 2; i < q.length; i += 2){ const ax = q[i - 2], ay = q[i - 1], bx = q[i], by = q[i + 1], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, tc = Math.max(0, Math.min(1, t)), d = Math.hypot(x - ax - tc * (bx - ax), y - ay - tc * (by - ay));
    if (d < m){ m = d; inner = (t > .02 || i > 2) && (t < .98 || i < q.length - 2); } } return inner && m > 5 && m < CFG.dual; };
  const near = pts.filter(([x, y]) => kept.some(o => side(x, y, o.p))).length;
  if (pts.length && near / pts.length > .7){ w.drop = 1; dual++; }
}

/* 2. граф */
let V = [], E = [];
const key = new Map();
function vid(x, y){
  const kx = Math.round(x / CFG.vmerge), ky = Math.round(y / CFG.vmerge);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++){ const id = key.get((kx + i) + ',' + (ky + j)); if (id !== undefined && Math.hypot(V[id].x - x, V[id].y - y) <= CFG.vmerge) return id; }
  V.push({x, y}); key.set(kx + ',' + ky, V.length - 1); return V.length - 1;
}
for (const r of RINGS){ let prev = -1;
  for (let i = 0; i < r.length; i += 2){ const id = vid(r[i], r[i + 1]); if (prev >= 0 && prev !== id) E.push({a:prev, b:id, r:3, name:'кольцо', br:false, ring:1}); prev = id; } }
for (const w of W){ if (w.drop) continue; let prev = -1;
  for (let i = 0; i < w.p.length; i += 2){ const id = vid(w.p[i], w.p[i + 1]); if (prev >= 0 && prev !== id) E.push({a:prev, b:id, r:w.r, name:w.name, br:!!w.br}); prev = id; } }
const adj = () => { const a = V.map(() => []); E.forEach((e, i) => { a[e.a].push(i); a[e.b].push(i); }); return a; };

/* 3. конец улицы рядом с другой улицей (после слияния) — пристыковать в ближайшую точку */
let snapped = 0;
function snapEnds(T){
  const ad = adj(), n0 = V.length;
  V.slice(0, n0).forEach((v, i) => {
    if (ad[i].length !== 1) return;
    const own = new Set([i]); { let cur = i, e = ad[i][0]; for (let k = 0; k < 400; k++){ const E0 = E[e], w = E0.a === cur ? E0.b : E0.a; own.add(w); if (!ad[w] || ad[w].length !== 2) break; e = ad[w].find(x => x !== e); cur = w; } }
    let best = null;
    E.forEach((f, k) => { if (own.has(f.a) && own.has(f.b)) return;
      const A = V[f.a], B = V[f.b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((v.x - A.x) * dx + (v.y - A.y) * dy) / L2)), d = Math.hypot(v.x - A.x - t * dx, v.y - A.y - t * dy);
      if (d < T && (!best || d < best.d)) best = {d, k, t}; });
    if (!best) return;
    const f = E[best.k];
    if (best.t < .05) { E.push({...E[ad[i][0]], a:i, b:f.a}); }
    else if (best.t > .95) { E.push({...E[ad[i][0]], a:i, b:f.b}); }
    else { const A = V[f.a], B = V[f.b]; V.push({x:A.x + (B.x - A.x) * best.t, y:A.y + (B.y - A.y) * best.t}); const m = V.length - 1; E.push({...f, a:m, b:f.b}); f.b = m; E.push({...E[ad[i][0]], a:i, b:m}); }
    snapped++;
  });
}
snapEnds(CFG.snapEnd);

/* 4. цепочки между узлами (степень ≠ 2) */
function chains(){
  const ad = adj(), used = new Uint8Array(E.length), out = [];
  const walk = (v0, e0) => {
    const ids = [v0]; let v = v0, e = e0, r = 0, name = '', br = false;
    let ring = 0, fw = 0;
    while (true){ used[e] = 1; const F = E[e]; r = Math.max(r, F.r); if (F.name && !name) name = F.name; br = br || F.br; if (F.ring){ ring = 1; fw += F.a === v ? 1 : -1; }
      const w = F.a === v ? F.b : F.a; ids.push(w); v = w;
      if (ad[v].length !== 2 || v === v0) break;
      const ne = ad[v].find(i => i !== e); if (used[ne]) break; e = ne; }
    let L = 0; for (let i = 1; i < ids.length; i++) L += Math.hypot(V[ids[i]].x - V[ids[i - 1]].x, V[ids[i]].y - V[ids[i - 1]].y);
    if (ring && fw < 0) ids.reverse();
    return {ids, r, name, br, L, ring};
  };
  V.forEach((_, v) => { if (ad[v].length && ad[v].length !== 2) for (const e of ad[v]) if (!used[e]) out.push(walk(v, e)); });
  E.forEach((e, i) => { if (!used[i]) out.push(walk(e.a, i)); });
  return out;
}

/* 5. стянуть короткие цепочки (кольца, «каша» у перекрёстков) в один узел */
let contracted = 0;
for (let pass = 0; pass < 30; pass++){
  const CH = chains();
  const par = V.map((_, i) => i), f = i => par[i] === i ? i : (par[i] = f(par[i]));
  let n = 0;
  for (const c of CH){ const a = c.ids[0], b = c.ids[c.ids.length - 1];
    if (c.L < CFG.minEdge && !c.ring){ for (const v of c.ids) par[f(v)] = f(a); n++; } }
  if (!n) break;
  contracted += n;
  // новый узел — в центре стянутых точек, но только точек-перекрёстков (не изгибов)
  const ad = adj(), groups = new Map();
  V.forEach((v, i) => { const r = f(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  for (const [r, g] of groups){ if (g.length < 2) continue;
    const onR = g.filter(i => ad[i].some(k => E[k].ring)), js = g.filter(i => ad[i].length !== 2), use = onR.length ? onR.slice(0, 1) : js.length ? js : g;
    const cx = use.reduce((s, i) => s + V[i].x, 0) / use.length, cy = use.reduce((s, i) => s + V[i].y, 0) / use.length;
    V[r] = {x:cx, y:cy}; }
  const seen = new Set();
  E = E.map(e => ({...e, a:f(e.a), b:f(e.b)})).filter(e => { if (e.a === e.b) return false; const k = Math.min(e.a, e.b) + '-' + Math.max(e.a, e.b); if (seen.has(k)) return false; seen.add(k); return true; });
}

/* 5б. острая развилка (< sharp°): короткая из двух улиц убирается — они почти сливаются */
let sharpCut = 0; const KEEP = new Set();
for (let pass = 0; pass < 10; pass++){
  const CH = chains(), byNode = new Map();
  for (const c of CH){ const ends = [[c.ids[0], c.ids[1]], [c.ids[c.ids.length - 1], c.ids[c.ids.length - 2]]];
    for (const [v, w] of ends){ if (!byNode.has(v)) byNode.set(v, []); byNode.get(v).push({c, a:Math.atan2(V[w].y - V[v].y, V[w].x - V[v].x)}); } }
  let cut = null;
  for (const [v, arms] of byNode){ if (arms.length < 2) continue; arms.sort((p, q) => p.a - q.a);
    for (let i = 0; i < arms.length; i++){ const p = arms[i], q = arms[(i + 1) % arms.length]; let g = q.a - p.a; if (i === arms.length - 1) g += 2 * Math.PI;
      if (g < CFG.sharp * Math.PI / 180 && !p.c.ring && !q.c.ring){ const s = p.c.L < q.c.L ? p.c : q.c; if (s.L < 250 && !KEEP.has(s.ids.join(',')) && (!cut || s.L < cut.L)) cut = s; } } }
  if (!cut) break;
  const ids = new Set(cut.ids.map((v, i) => i ? Math.min(v, cut.ids[i - 1]) + '-' + Math.max(v, cut.ids[i - 1]) : null).filter(Boolean));
  const E2 = E.filter(e => !ids.has(Math.min(e.a, e.b) + '-' + Math.max(e.a, e.b)));
  /* сеть не должна распасться (тупиковая ветка — можно) */
  const comps = EE => { const ad = V.map(() => []); EE.forEach(e => { ad[e.a].push(e.b); ad[e.b].push(e.a); }); const cm = new Array(V.length).fill(-1); let c = 0, big = 0;
    for (let s0 = 0; s0 < V.length; s0++){ if (cm[s0] >= 0 || !ad[s0].length) continue; const st = [s0]; cm[s0] = c; let n = 0; while (st.length){ const v = st.pop(); n++; for (const w of ad[v]) if (cm[w] < 0){ cm[w] = c; st.push(w); } } big = Math.max(big, n); c++; } return big; };
  const before = comps(E), after = comps(E2);
  if (after < before - cut.ids.length){ cut.keep = 1; for (const c of chains()) if (c.ids[0] === cut.ids[0] && c.ids[c.ids.length - 1] === cut.ids[cut.ids.length - 1]) c.keep = 1; KEEP.add(cut.ids.join(',')); continue; }
  E = E2; sharpCut++;
}

/* 5в. «двойник»: кусок улицы идёт вплотную вдоль другой (две проезжие части) — убрать, если сеть не распадается */
let twins = 0;
{
  const bigComp = EE => { const ad = V.map(() => []); EE.forEach(e => { ad[e.a].push(e.b); ad[e.b].push(e.a); }); const cm = new Array(V.length).fill(-1); let big = 0;
    for (let s0 = 0; s0 < V.length; s0++){ if (cm[s0] >= 0 || !ad[s0].length) continue; const st = [s0]; cm[s0] = 1; let n = 0; while (st.length){ const v = st.pop(); n++; for (const w of ad[v]) if (cm[w] < 0){ cm[w] = 1; st.push(w); } } big = Math.max(big, n); } return big; };
  for (let pass = 0; pass < (CFG.twins ? 20 : 0); pass++){
    const CH = chains().sort((a, b) => a.L - b.L); let done = false;
    for (const c of CH){
      if (c.L > 500 || c.ring) continue;
      const pts = []; for (let i = 1; i < c.ids.length; i++){ const A = V[c.ids[i - 1]], B = V[c.ids[i]]; for (let k = 0; k < 6; k++) pts.push([A.x + (B.x - A.x) * k / 6, A.y + (B.y - A.y) * k / 6]); }
      /* двойник: почти вся цепочка идёт РЯДОМ с ОДНОЙ другой цепочкой (ближайшая точка внутри неё, 3–26 м), а не примыкает концом */
      const along = (x, y, q) => { let m = 1e9, inner = false; for (let i = 2; i < q.length; i += 2){ const ax = q[i - 2], ay = q[i - 1], bx = q[i], by = q[i + 1], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, tc = Math.max(0, Math.min(1, t)), d = Math.hypot(x - ax - tc * (bx - ax), y - ay - tc * (by - ay));
        if (d < m){ m = d; inner = (t > .02 || i > 2) && (t < .98 || i < q.length - 2); } } return inner && m > 3 && m < 26; };
      let bestShare = 0;
      for (const o of CH){ if (o === c || o.L < c.L * .6) continue; const q = o.ids.flatMap(i => [V[i].x, V[i].y]); const sh = pts.filter(([x, y]) => along(x, y, q)).length / pts.length; bestShare = Math.max(bestShare, sh); }
      if (bestShare < .75) continue;
      const ids = new Set(c.ids.map((v, i) => i ? Math.min(v, c.ids[i - 1]) + '-' + Math.max(v, c.ids[i - 1]) : null).filter(Boolean));
      const E2 = E.filter(e => !ids.has(Math.min(e.a, e.b) + '-' + Math.max(e.a, e.b)));
      if (bigComp(E2) < bigComp(E) - c.ids.length) continue;
      E = E2; twins++; done = true; break;
    }
    if (!done) break;
  }
}

/* 5г. дыр не оставлять: конец — к ближайшей улице; два конца рядом — соединить */
snapEnds(CFG.gapT);
{
  const ad = adj(); const dead = V.map((v, i) => i).filter(i => ad[i] && ad[i].length === 1);
  const nameOf = i => E[ad[i][0]].name, used = new Set();
  for (const i of dead){ if (used.has(i)) continue; let best = null;
    for (const j of dead){ if (j === i || used.has(j)) continue; const d = Math.hypot(V[i].x - V[j].x, V[i].y - V[j].y) * (nameOf(i) === nameOf(j) ? .7 : 1);
      if (d < CFG.gapEnd && (!best || d < best.d)) best = {j, d}; }
    if (best){ used.add(i); used.add(best.j); E.push({a:i, b:best.j, r:E[ad[i][0]].r, name:nameOf(i) || nameOf(best.j), br:false}); snapped++; } }
}

/* 6. только связная сеть */
{
  const ad = V.map(() => []); E.forEach(e => { ad[e.a].push(e.b); ad[e.b].push(e.a); });
  const comp = new Array(V.length).fill(-1), size = []; let c = 0;
  for (let s = 0; s < V.length; s++){ if (comp[s] >= 0 || !ad[s].length) continue; const st = [s]; comp[s] = c; size[c] = 0;
    while (st.length){ const v = st.pop(); for (const w of ad[v]) if (comp[w] < 0){ comp[w] = c; st.push(w); } } c++; }
  for (const e of E) size[comp[e.a]] += Math.hypot(V[e.a].x - V[e.b].x, V[e.a].y - V[e.b].y);
  const best = size.indexOf(Math.max(...size));
  E = E.filter(e => comp[e.a] === best);
}

/* 7. выход: узлы = перекрёстки и концы, улицы = ломаные между ними */
function dp(pts, tol){
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1;
  let md = 0, mi = 0;
  for (let i = 1; i < pts.length - 1; i++){ const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > md){ md = d; mi = i; } }
  if (md <= tol) return [pts[0], pts[pts.length - 1]];
  return dp(pts.slice(0, mi + 1), tol).slice(0, -1).concat(dp(pts.slice(mi), tol));
}
const CH = chains();
const nodeId = new Map(), NV = [];
const nid = v => { if (!nodeId.has(v)){ nodeId.set(v, NV.length); NV.push([+V[v].x.toFixed(1), +V[v].y.toFixed(1)]); } return nodeId.get(v); };
const NE = [];
for (const c of CH){
  const a = nid(c.ids[0]), b = nid(c.ids[c.ids.length - 1]);
  if (a === b) continue;   // петля без перекрёстков — пропуск
  const pts = dp(c.ids.map(i => [V[i].x, V[i].y]), c.ring ? 1 : CFG.simplify);   /* кольцо — круглое */
  NE.push([a, b, c.r, c.name || '', c.br ? 1 : 0, pts.slice(1, -1).flat().map(v => +v.toFixed(1)), c.ring ? 1 : 0]);
}
const deg = NV.map(() => 0); NE.forEach(([a, b]) => { deg[a]++; deg[b]++; });
let minE = 1e9; for (const c of CH) minE = Math.min(minE, c.L);
const km = CH.reduce((s, c) => s + c.L, 0) / 1000;
const stat = {dual, snapped, contracted, sharpCut, twins, km:+km.toFixed(1), nodes:NV.length, junctions:deg.filter(d => d >= 3).length, deadEnds:deg.filter(d => d === 1).length, minEdge:+minE.toFixed(1), edges:NE.length};
console.log(JSON.stringify(stat));
fs.mkdirSync('v4', {recursive:true});
fs.writeFileSync('v4/net.json', JSON.stringify({stat, v:NV, e:NE}));
