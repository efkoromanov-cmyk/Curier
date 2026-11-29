/* ======================================================================
   ГОРОД v4: карта 1-й игры (prototype/data.json) — главные улицы как есть, под своими углами.
   Профиль улицы — из v3: дорога 12, тротуар 4, бордюр 0,45, отбойники; переход — только по «зебре».
   Узел = перекрёсток или конец улицы; улица = ломаная между узлами; у каждой улицы 2 полосы.
   Через перекрёсток машина едет по кривой (Безье) из своей полосы в нужную — как «рельсы» v2.
   ====================================================================== */
const M = CONFIG.map, ROAD = M.road, WALK = M.walk, TOP = M.top, FH = M.fh, CELL = M.cell;
const H2 = ROAD / 2, LANE = ROAD / 4, HW = WALK / 2;
let NET = null, WX = 0, WZ = 0;
const START = {x:0, z:0}, OSMB = [], AREAS = [];
const PITCH = M.pitch;
const districtAt = (x, z) => { const d = Math.hypot(x - START.x, z - START.z); const i = M.rings.findIndex(r => d < r); return Math.min(3, i < 0 ? M.rings.length : i); };
const maxCol = () => 1e9;
const limitX = () => WX + 60;
const BLOCKS = [], BUILD = [], YARDS = [], LAMPS = [], FENCES = [];
const SIDES = {N:[0, -1], S:[0, 1], W:[-1, 0], E:[1, 0]};

/* ---------- геометрия ---------- */
const V2 = {
  len:(a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]),
  dir:(a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; },
};
const RT = d => [-d[1], d[0]], LT = d => [d[1], -d[0]];            /* право / лево от направления движения */
const angOf = d => Math.atan2(d[1], d[0]);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function cumOf(pts){ const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + V2.len(pts[i - 1], pts[i])); return c; }
function ptAt(pts, cum, s){
  const L = cum[cum.length - 1];
  if (s <= 0){ const d = V2.dir(pts[0], pts[1]); return [pts[0][0] + d[0] * s, pts[0][1] + d[1] * s]; }
  if (s >= L){ const n = pts.length, d = V2.dir(pts[n - 2], pts[n - 1]); return [pts[n - 1][0] + d[0] * (s - L), pts[n - 1][1] + d[1] * (s - L)]; }
  let i = 1; while (cum[i] < s) i++;
  const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
}
function dirAt(pts, cum, s){ let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; return V2.dir(pts[i - 1], pts[i]); }
/* кусок ломаной от s0 до s1 */
function clip(pts, cum, s0, s1){
  const out = [ptAt(pts, cum, s0)];
  for (let i = 1; i < pts.length - 1; i++) if (cum[i] > s0 + .01 && cum[i] < s1 - .01) out.push(pts[i]);
  out.push(ptAt(pts, cum, s1));
  return out;
}
/* сдвиг ломаной вбок (d > 0 — вправо по ходу) */
function offset(pts, d){
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++){
    const a = i > 0 ? V2.dir(pts[i - 1], pts[i]) : null, b = i < n - 1 ? V2.dir(pts[i], pts[i + 1]) : null;
    let nx, nz;
    if (a && b){ const ra = RT(a), rb = RT(b); nx = ra[0] + rb[0]; nz = ra[1] + rb[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const k = Math.min(3, 1 / Math.max(.3, nx * ra[0] + nz * ra[1])); nx *= k; nz *= k; }
    else { const r = RT(a || b); nx = r[0]; nz = r[1]; }
    out.push([pts[i][0] + nx * d, pts[i][1] + nz * d]);
  }
  return out;
}
const rev = pts => pts.slice().reverse();

/* ---------- загрузка карты ---------- */
async function loadNet(){
  const [net, osm] = await Promise.all([fetch('net.json').then(r => r.json()), fetch('../prototype/data.json').then(r => r.json())]);
  const s = M.scale, pad = 60;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const b of osm.b){ const p = b[0]; for (let i = 0; i < p.length; i += 2){ x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } }
  const tp = (x, y) => [Math.round(((x - x0) * s + pad) * 100) / 100, Math.round(((y1 - y) * s + pad) * 100) / 100];
  WX = (x1 - x0) * s + 2 * pad; WZ = (y1 - y0) * s + 2 * pad;
  NET = {v:net.v.map(([x, y]) => tp(x, y)), e:net.e.map(([a, b, r, name, br, mid, ring]) => { const pts = []; for (let i = 0; i < mid.length; i += 2) pts.push(tp(mid[i], mid[i + 1])); return {a, b, r, name, br, mid:pts, ring:!!ring}; })};
  smoothNet();
  for (const [k, p] of osm.a){ const pts = []; for (let i = 0; i < p.length; i += 2) pts.push(tp(p[i], p[i + 1])); AREAS.push({k, pts}); }
  for (const [p, fl, , addr, name] of osm.b){
    const pts = []; for (let i = 0; i < p.length; i += 2) pts.push(tp(p[i], p[i + 1]));
    if (pts.length > 2 && V2.len(pts[0], pts[pts.length - 1]) < .01) pts.pop();
    OSMB.push({pts, fl:Math.max(1, fl || 1), addr, name});
  }
  const b = osm.b[osm.cfz]; if (b){ let sx = 0, sy = 0; const p = b[0]; for (let i = 0; i < p.length; i += 2){ sx += p[i]; sy += p[i + 1]; } [START.x, START.z] = tp(sx / (p.length / 2), sy / (p.length / 2)); }
}

/* крутой изгиб улицы (> bendNode) — отдельный узел-поворот; мягкий — дуга радиусом bendR */
function smoothNet(){
  const V = NET.v, out = [];
  const fillet = pts => {
    const res = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++){
      const p = pts[i], d0 = V2.dir(pts[i - 1], p), d1 = V2.dir(p, pts[i + 1]), phi = Math.abs(wrap(angOf(d1) - angOf(d0)));
      if (phi < .05){ res.push(p); continue; }
      const t = Math.min(M.bendR * Math.tan(phi / 2), .45 * V2.len(pts[i - 1], p), .45 * V2.len(p, pts[i + 1]));
      const A = [p[0] - d0[0] * t, p[1] - d0[1] * t], B = [p[0] + d1[0] * t, p[1] + d1[1] * t], N = Math.max(2, Math.ceil(phi / .12));
      for (let k = 0; k <= N; k++){ const f = k / N, u = 1 - f; res.push([u * u * A[0] + 2 * u * f * p[0] + f * f * B[0], u * u * A[1] + 2 * u * f * p[1] + f * f * B[1]]); }
    }
    res.push(pts[pts.length - 1]); return res;
  };
  for (const e of NET.e){
    const pts = [V[e.a], ...e.mid, V[e.b]];
    let a = e.a, mids = [];
    for (let i = 1; i < pts.length - 1; i++){
      const p = pts[i], phi = Math.abs(wrap(angOf(V2.dir(p, pts[i + 1])) - angOf(V2.dir(pts[i - 1], p))));
      if (e.ring){ mids.push(p); continue; }
      if (phi > M.hairpin){   /* шпилька: разрезать на два тупика (с разворотом) */
        const d0 = V2.dir(pts[i - 1], p), d1 = V2.dir(p, pts[i + 1]), g = Math.min(M.hairGap, .8 * V2.len(pts[i - 1], p), .8 * V2.len(p, pts[i + 1]));
        V.push([p[0] - d0[0] * g, p[1] - d0[1] * g]); const e1 = V.length - 1; out.push({...e, a, b:e1, mid:mids});
        V.push([p[0] + d1[0] * g, p[1] + d1[1] * g]); a = V.length - 1; mids = []; continue; }
      if (phi > M.bendNode){ V.push(p); const id = V.length - 1; out.push({...e, a, b:id, mid:mids}); a = id; mids = []; }
      else mids.push(p);
    }
    out.push({...e, a, b:e.b, mid:mids});
  }
  for (const e of out) e.mid = fillet([V[e.a], ...e.mid, V[e.b]]).slice(1, -1);
  NET.e = out;
}
/* упрощение ломаной (Дуглас–Пекер) — у пешеходов нет мелких отрезков */
function dpS(pts, tol){
  if (pts.length < 3) return pts;
  const A = pts[0], B = pts[pts.length - 1], L = V2.len(A, B) || 1; let md = 0, mi = 0;
  for (let i = 1; i < pts.length - 1; i++){ const d = Math.abs((B[0] - A[0]) * (A[1] - pts[i][1]) - (A[0] - pts[i][0]) * (B[1] - A[1])) / L; if (d > md){ md = d; mi = i; } }
  if (md <= tol) return [A, B];
  return dpS(pts.slice(0, mi + 1), tol).slice(0, -1).concat(dpS(pts.slice(mi), tol));
}
/* сдвинутая ломаная без «петель» на внутренней стороне изгиба */
function offsetClean(center, d){
  const o = offset(center, d), cum = cumOf(center), out = [];
  const dist = q => { let m = 1e9; for (let i = 1; i < center.length; i++){ const a = center[i - 1], b = center[i], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L2, 0, 1); m = Math.min(m, Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dz)); } return m; };
  o.forEach((q, i) => { if (i === 0 || i === o.length - 1 || dist(q) > Math.abs(d) - .3) out.push(q); });
  return out;
}

/* ---------- препятствия (хитбоксы) ---------- */
const OBS = new Map(), OC = 8;
let obsStamp = 0;
const okey = (i, j) => (i + 64) * 4096 + (j + 64);
function addObs(o){
  let x0, z0, x1, z1;
  if (o.k === 'box'){ x0 = o.x0; z0 = o.z0; x1 = o.x1; z1 = o.z1; }
  else if (o.k === 'obb'){ const ex = Math.abs(o.c) * o.hw + Math.abs(o.s) * o.hd, ez = Math.abs(o.s) * o.hw + Math.abs(o.c) * o.hd; x0 = o.x - ex; x1 = o.x + ex; z0 = o.z - ez; z1 = o.z + ez; }
  else if (o.k === 'c'){ x0 = o.x - o.r; x1 = o.x + o.r; z0 = o.z - o.r; z1 = o.z + o.r; }
  else { x0 = Math.min(o.ax, o.bx); x1 = Math.max(o.ax, o.bx); z0 = Math.min(o.az, o.bz); z1 = Math.max(o.az, o.bz); }
  o.st = 0;
  for (let i = Math.floor(x0 / OC); i <= Math.floor(x1 / OC); i++) for (let j = Math.floor(z0 / OC); j <= Math.floor(z1 / OC); j++){
    const k = okey(i, j); let a = OBS.get(k); if (!a){ a = []; OBS.set(k, a); } a.push(o);
  }
}
function nearObs(x, z, fn){
  obsStamp++;
  const i0 = Math.floor(x / OC), j0 = Math.floor(z / OC);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++){
    const a = OBS.get(okey(i, j)); if (!a) continue;
    for (const o of a) if (o.st !== obsStamp){ o.st = obsStamp; fn(o); }
  }
}
const addSeg = (a, b, extra) => addObs({k:'seg', ax:a[0], az:a[1], bx:b[0], bz:b[1], ...extra});
const addPoly = (pts, extra) => { for (let i = 1; i < pts.length; i++) addSeg(pts[i - 1], pts[i], extra); };

/* ======================================================================
   ДОРОГИ И ПДД: узлы, полосы, траектории через перекрёсток, светофоры
   ====================================================================== */
const TR = CONFIG.traffic, PD = CONFIG.peds;
const NODES = [], LANES = [], EDGES = [];
const CYC = 2 * (TR.green + TR.yellow + TR.allRed);
const nb = (n, k) => n.arms[k] ? n.arms[k].to : null;
const laneOf = (n, k) => n.out[k];
const openNode = n => true;
const G = {ok:false, simT:0, specs:[], growing:[], winMats:[], signs:[], labels:[], awnings:[], stat:null};
/* дорога — «коридор» вокруг оси: для «на дороге / на тротуаре» */
const RSEG = new Map(), RC = 24;
function addRSeg(a, b, e){
  const s = {ax:a[0], az:a[1], bx:b[0], bz:b[1], e};
  const m = H2 + WALK + 2;
  for (let i = Math.floor((Math.min(a[0], b[0]) - m) / RC); i <= Math.floor((Math.max(a[0], b[0]) + m) / RC); i++)
    for (let j = Math.floor((Math.min(a[1], b[1]) - m) / RC); j <= Math.floor((Math.max(a[1], b[1]) + m) / RC); j++){
      const k = okey(i, j); let l = RSEG.get(k); if (!l){ l = []; RSEG.set(k, l); } l.push(s); }
}
function roadDist(x, z){
  const l = RSEG.get(okey(Math.floor(x / RC), Math.floor(z / RC))); let d = 1e9, e = null;
  if (l) for (const s of l){ const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / L2, 0, 1), q = Math.hypot(x - s.ax - t * dx, z - s.az - t * dz); if (q < d){ d = q; e = s.e; } }
  return [d, e];
}
/* на проезжей части? (вне «зебр» пешеходу тут нельзя) */
function onRoad(x, z){
  const [d] = roadDist(x, z); if (d <= H2 - .05) return true;
  for (const n of nearNodes(x, z)){ if (n.deg === 1 && n.poly && inPoly(x, z, n.poly)) return true; if (n.tris) for (const t of n.tris) if (inPoly(x, z, t)) return true; }
  return false;
}
const onSlab = (x, z) => !onRoad(x, z);
const onWalk = (x, z) => { if (onRoad(x, z)) return false; const [d] = roadDist(x, z); if (d < H2 + WALK) return true; for (const n of nearNodes(x, z)) if (n.wpoly && n.wpoly.some(p => inPoly(x, z, p))) return true; return false; };
function inPoly(x, z, p){ let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++){ const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const NGRID = new Map();
function nearNodes(x, z){ return NGRID.get(okey(Math.floor(x / 64), Math.floor(z / 64))) || []; }
const blockAtPos = (x, z) => null;

function genRoads(){
  const R = mulberry(M.seed + 7);
  NET.v.forEach(([x, z], id) => NODES.push({id, x, z, arms:[], out:[], in:[], inside:[], app:[], off:R() * CYC, zeb:[], heads:[], mov:[], conf:[], ph:[], opp:[]}));
  /* улицы: ось-ломаная */
  for (const e of NET.e){
    const A = NODES[e.a], B = NODES[e.b], pts = [[A.x, A.z], ...e.mid, [B.x, B.z]];
    const E = {id:EDGES.length, a:A, b:B, r:e.r, name:e.name, ring:e.ring, pts, cum:cumOf(pts)}; E.len = E.cum[E.cum.length - 1];
    EDGES.push(E);
    A.arms.push({e:E, fwd:true, to:B, dir:V2.dir(pts[0], pts[1])});
    B.arms.push({e:E, fwd:false, to:A, dir:V2.dir(pts[pts.length - 1], pts[pts.length - 2])});
    for (let i = 1; i < pts.length; i++) addRSeg(pts[i - 1], pts[i], E);
  }
  for (const n of NODES){
    n.arms.sort((p, q) => angOf(p.dir) - angOf(q.dir));
    n.deg = n.arms.length;
    n.arms.forEach((a, i) => { a.i = i; a.ang = angOf(a.dir); if (a.fwd) a.e.ia = i; else a.e.ib = i; });
    /* радиус перекрёстка: углы бордюров соседних выездов не налезают друг на друга */
    let r = n.deg === 1 ? 2 : H2 + 1;
    for (let i = 0; i < n.deg && n.deg > 1; i++){
      const g = ((n.arms[(i + 1) % n.deg].ang - n.arms[i].ang) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
      n.arms[i].gap = g;
      if (g < Math.PI - .05) r = Math.max(r, (H2 + WALK) / Math.tan(g / 2));   /* тротуар не налезает на соседнюю улицу */
    }
    n.r = Math.min(M.maxR, r);
    n.ein = n.r + WALK + .8;
    n.arms.forEach(a => { a.zeb = n.deg !== 2 && !a.e.ring; a.ein = n.r + (a.zeb ? WALK : 0) + .8; });   /* стоп-линия (за «зеброй», если она есть) */
    /* фазы светофора: самая «прямая» пара выездов — фаза 0, остальные — по направлению */
    let best = null;
    for (let i = 0; i < n.deg; i++) for (let j = i + 1; j < n.deg; j++){ const d = Math.abs(wrap(n.arms[i].ang - n.arms[j].ang)); if (!best || d > best.d) best = {i, j, d}; }
    n.ph = n.arms.map(() => 1);
    if (best && best.d > Math.PI * .6){
      const ax = n.arms[best.i].ang;
      n.arms.forEach((a, i) => { const d = Math.abs(wrap(2 * (a.ang - ax))) / 2; n.ph[i] = d < .6 ? 0 : 1; });
    } else n.ph = n.arms.map((a, i) => i === 0 ? 0 : 1);
    n.opp = n.arms.map(a => { let o = -1, od = .7; n.arms.forEach((b, j) => { const d = Math.abs(Math.abs(wrap(a.ang - b.ang)) - Math.PI); if (b !== a && d < od){ od = d; o = j; } }); return o; });
    n.main = n.arms.map(a => a.e.r >= 2);
    n.ring = n.arms.some(a => a.e.ring);
    n.kind = n.ring ? 'ring' : n.deg >= 3 ? 'sig' : 'eq';
    const gi = okey(Math.floor(n.x / 64), Math.floor(n.z / 64));
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++){ const k = gi + i * 4096 + j; let l = NGRID.get(k); if (!l){ l = []; NGRID.set(k, l); } l.push(n); }
  }
  /* полосы: правая сторона оси, от стоп-линии до стоп-линии */
  for (const E of EDGES){
    const A = E.a, B = E.b, s0 = A.arms[E.ia].ein, s1 = E.len - B.arms[E.ib].ein;
    E.ok = s1 - s0 > 2; E.s0 = s0; E.s1 = s1;
    const mk = (from, to, fi, ti, base) => {
      const pts = offset(base, E.ring ? 0 : LANE), cum = cumOf(pts);   /* кольцо — одна полоса по оси */
      const L = {id:LANES.length, a:from, b:to, ai:fi, bi:ti, e:E, r:E.r, pts, cum, len:cum[cum.length - 1], cars:[]};
      LANES.push(L); from.out[fi] = L; to.in[ti] = L; return L;
    };
    const center = E.ok ? clip(E.pts, E.cum, s0, s1) : [ptAt(E.pts, E.cum, E.len / 2 - .6), ptAt(E.pts, E.cum, E.len / 2 + .6)];
    mk(A, B, E.ia, E.ib, center);
    if (!E.ring) mk(B, A, E.ib, E.ia, rev(center));   /* по кольцу — только в одну сторону */
  }
  /* траектории через перекрёсток: из конца входящей полосы в начало выходящей (кривая Безье) */
  for (const n of NODES){
    n.movL = [];
    for (let ai = 0; ai < n.deg; ai++) for (let ao = 0; ao < n.deg; ao++){
      const Lin = n.in[ai], Lout = n.out[ao]; if (!Lin || !Lout) continue;
      if (ai === ao && n.deg > 1) continue;           /* разворот — только в тупике */
      const P0 = Lin.pts[Lin.pts.length - 1], d0 = V2.dir(Lin.pts[Lin.pts.length - 2], P0), P1 = Lout.pts[0], d1 = V2.dir(P1, Lout.pts[1]);
      const D = V2.len(P0, P1), k = ai === ao ? 7 : D * .42;
      const C0 = [P0[0] + d0[0] * k, P0[1] + d0[1] * k], C1 = [P1[0] - d1[0] * k, P1[1] - d1[1] * k];
      const pts = [];
      const N = Math.max(4, Math.ceil(D / 1.5) + (ai === ao ? 8 : 0));
      for (let i = 0; i <= N; i++){ const t = i / N, u = 1 - t;
        pts.push([u * u * u * P0[0] + 3 * u * u * t * C0[0] + 3 * u * t * t * C1[0] + t * t * t * P1[0], u * u * u * P0[1] + 3 * u * u * t * C0[1] + 3 * u * t * t * C1[1] + t * t * t * P1[1]]); }
      const cum = cumOf(pts), turnA = wrap(angOf(d1) - angOf(d0));
      const dense = []; for (let i = 0; i < pts.length; i++) if (i % 1 === 0) dense.push(pts[i]);
      const mv = {ai, ao, m:n.movL.length, pts, cum, dense, len:cum[cum.length - 1], d0, d1,
        turn:Math.abs(turnA) > .35 || ai === ao, right:turnA > .5 && ai !== ao, left:turnA < -.5 || ai === ao, ki:ai, ko:ao};
      n.movL.push(mv); n.mov[ai * n.deg + ao] = mv;
    }
    /* конфликты траекторий: пересекаются — одновременно нельзя */
    for (const A of n.movL){ n.conf[A.m] = []; for (const B of n.movL){
      let c;
      if (A.ai === B.ai) c = false;
      else if (A.ao === B.ao) c = true;
      else { let dm = 1e9; for (const p of A.dense) for (const q of B.dense){ const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < dm) dm = d; } c = dm < TR.wid + .5; }
      n.conf[A.m][B.m] = c;
    } }
  }
}
function sigState(n, axis){
  let t = (G.simT + n.off) % CYC; const half = CYC / 2;
  let ax = 0; if (t >= half){ ax = 1; t -= half; }
  if (ax !== axis) return 'R';
  return t < TR.green ? 'G' : t < TR.green + TR.yellow ? 'Y' : 'R';
}
function greenLeft(n, axis){
  let t = (G.simT + n.off) % CYC; const half = CYC / 2;
  let ax = 0; if (t >= half){ ax = 1; t -= half; }
  return ax === axis && t < TR.green ? TR.green - t : 0;
}

/* ---------- тротуары, бордюры, отбойники, переходы ---------- */
const PN = [], PE = [], ZEB = [], WALKS = [], CURBS = [], CORNERS = [], ISLAND = [];
function addPE(a, b, z){
  const A = PN[a], B = PN[b], len = Math.hypot(B.x - A.x, B.z - A.z) || .01;
  const e = {a, b, len, z, ux:(B.x - A.x) / len, uz:(B.z - A.z) / len, peds:[]};
  PE.push(e); A.e.push(e); B.e.push(e); return e;
}
const pnAdd = (p) => { PN.push({x:p[0], z:p[1], B:null, e:[]}); return PN.length - 1; };
/* точки выезда k узла n: на расстоянии s от центра, сбоку на d (d > 0 — справа, если смотреть из узла наружу) */
function armPt(n, k, s, d){
  const a = n.arms[k], E = a.e, sp = a.fwd ? s : E.len - s, p = ptAt(E.pts, E.cum, sp);
  let dir = dirAt(E.pts, E.cum, sp); if (!a.fwd) dir = [-dir[0], -dir[1]];
  const r = RT(dir); return [p[0] + r[0] * d, p[1] + r[1] * d];
}
/* угол между выездом k (правая сторона) и k+1 (левая сторона) на расстоянии от оси dd */
function cornerPts(n, k, dd, s){
  const a = n.arms[k], b = n.arms[(k + 1) % n.deg], g = a.gap;
  const P = armPt(n, k, s, dd), Q = armPt(n, (k + 1) % n.deg, s, -dd);
  if (g < Math.PI - .05) return [P, Q];
  /* тупой угол: по дуге вокруг центра */
  const a0 = a.ang + Math.PI / 2, out = [P], N = Math.max(2, Math.ceil((g - Math.PI) / .3));
  for (let i = 0; i <= N; i++){ const t = a0 + (g - Math.PI) * i / N; out.push([n.x + Math.cos(t) * dd, n.z + Math.sin(t) * dd]); }
  out.push(Q); return out;
}
function genWalks(){
  const ramp = (n, k) => n.arms[k].zeb ? WALK : 0;
  /* тротуар вдоль каждой улицы (обе стороны): ось пешеходов — посередине тротуара */
  for (const E of EDGES){
    const A = E.a, B = E.b, s0 = A.r, s1 = E.len - B.r;
    if (s1 - s0 < 1 + WALK) continue;
    const c = clip(E.pts, E.cum, s0, s1), cp = clip(E.pts, E.cum, s0 + HW, s1 - HW);
    for (const side of E.ring ? [1] : [1, -1]){
      const mid = dpS(offsetClean(cp, side * (H2 + HW)), .45), ids = mid.map(pnAdd);
      for (let i = 1; i < ids.length; i++) addPE(ids[i - 1], ids[i], null);
      /* какая точка — у какого выезда: у A наружу = вдоль улицы; справа (side 1) у A — правая */
      const ka = E.ia, kb = E.ib;
      (A.wp = A.wp || [])[ka] = A.wp[ka] || {}; (B.wp = B.wp || [])[kb] = B.wp[kb] || {};
      if (side > 0){ A.wp[ka].r = ids[0]; B.wp[kb].l = ids[ids.length - 1]; } else { A.wp[ka].l = ids[0]; B.wp[kb].r = ids[ids.length - 1]; }
      /* бордюр: от пандуса до пандуса */
      const r0 = s0 + ramp(A, E.ia), r1 = s1 - ramp(B, E.ib);
      if (r1 - r0 > .5){ const cb = offsetClean(clip(E.pts, E.cum, r0, r1), side * H2); CURBS.push(cb); addPoly(cb, {curb:1}); }
      WALKS.push({inner:offset(c, side * H2), outer:offset(c, side * (H2 + WALK))});
      if (E.ring){ const cb = offsetClean(c, -H2); CURBS.push(cb); addPoly(cb, {curb:1}); ISLAND.push(cb); }
      /* отбойник на главных улицах: на тротуаре у бордюра, разрывы — у «зебр» */
      if (E.r >= 2 && !E.ring){
        const F = M.fence, f0 = s0 + ramp(A, E.ia) + F.gap, f1 = s1 - ramp(B, E.ib) - F.gap;
        if (f1 - f0 > 2){ const fp = offsetClean(clip(E.pts, E.cum, f0, f1), side * (H2 + F.off));
          for (let i = 1; i < fp.length; i++){ const o = {ax:fp[i - 1][0], az:fp[i - 1][1], bx:fp[i][0], bz:fp[i][1], d:districtAt(fp[i][0], fp[i][1])}; FENCES.push(o); addObs({k:'seg', ...o, fence:1}); } }
      }
    }
  }
  /* углы перекрёстков: тротуар, бордюр, проход пешеходов */
  for (const n of NODES){
    if (!n.wp) continue;
    n.poly = []; n.tris = []; n.wpoly = [];
    for (let k = 0; k < n.deg; k++){
      const w = n.wp[k] || {};
      if (n.deg > 1){
        const w2 = n.wp[(k + 1) % n.deg] || {};
        if (n.arms[k].e.ring && n.arms[(k + 1) % n.deg].e.ring && n.arms[k].gap > Math.PI * .8){ const ci = cornerPts(n, k, H2, n.r); addPoly(ci, {curb:1}); CURBS.push(ci); ISLAND.push(ci); for (let i = 1; i < ci.length; i++) n.tris.push([[n.x, n.z], ci[i - 1], ci[i]]); continue; }
        const inner = cornerPts(n, k, H2, n.r), outer = cornerPts(n, k, H2 + WALK, n.r), path = cornerPts(n, k, H2 + HW, n.r + HW);
        CORNERS.push({inner, outer, n}); n.wpoly.push([...inner, ...outer.slice().reverse()]);
        addPoly(inner, {curb:1}); CURBS.push(inner);
        for (let i = 1; i < inner.length; i++) n.tris.push([[n.x, n.z], inner[i - 1], inner[i]]);
        if (w.r != null && w2.l != null){
          let prev = w.r; const pth = dpS(path, .6);
          for (let i = 1; i < pth.length - 1; i++){ const id = pnAdd(pth[i]); addPE(prev, id, null); prev = id; }
          addPE(prev, w2.l, null);
        }
      }
      /* «зебра» через выезд: у перекрёстка (3+ улицы) и в тупике */
      if (n.arms[k].zeb && w.l != null && w.r != null){
        const Z = {n, arm:k, a:w.l, b:w.r, busy:0, axis:n.ph[k]};
        n.zeb[k] = Z; ZEB.push(Z); addPE(w.l, w.r, Z);
      }
    }
    if (n.deg === 1){ const P = armPt(n, 0, 0, -H2), Q = armPt(n, 0, 0, H2); n.poly = [P, Q, armPt(n, 0, n.r + WALK, H2), armPt(n, 0, n.r + WALK, -H2)]; addSeg(P, Q, {curb:1}); }
  }
}
const pedOpen = e => true;

/* ---------- столбы: знаки и светофоры ---------- */
const POSTS = new Map();
function postAt(x, z){
  const k = Math.round(x * 10) + ',' + Math.round(z * 10);
  let p = POSTS.get(k);
  if (!p){ p = {x, z, signs:[], light:null}; POSTS.set(k, p); addObs({k:'c', x, z, r:.12}); }
  return p;
}
function genSigns(){
  for (const n of NODES){
    for (let k = 0; k < n.deg; k++){
      const a = n.arms[k], ry = Math.atan2(a.dir[0], a.dir[1]);
      /* справа от въезжающего водителя, сразу за стоп-линией */
      const P = armPt(n, k, n.r + WALK + .6, -(H2 + .3)), d = districtAt(P[0], P[1]);
      if (n.kind === 'sig') postAt(P[0], P[1]).light = {n, axis:n.ph[k], ry, kin:k, d};
      if (n.kind === 'ring' && !a.e.ring) postAt(P[0], P[1]).signs.push({type:'yield', ry, d, one:1});
      if (n.zeb[k]){ postAt(P[0], P[1]).signs.push({type:'zebra', ry, d}); const Q = armPt(n, k, n.r + WALK + .6, H2 + .3); postAt(Q[0], Q[1]).signs.push({type:'zebra', ry:ry + Math.PI, d}); }
    }
  }
}

/* ---------- дома из 1-й игры: на своих местах, не на дороге и не на тротуаре ---------- */
function obbOf(pts){
  /* выпуклая оболочка + минимальный прямоугольник */
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P){ while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.slice().reverse()){ while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const H = lo.slice(0, -1).concat(up.slice(0, -1));
  let best = null;
  for (let i = 0; i < H.length; i++){
    const d = V2.dir(H[i], H[(i + 1) % H.length]), n = [-d[1], d[0]];
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of H){ const a = p[0] * d[0] + p[1] * d[1], b = p[0] * n[0] + p[1] * n[1]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const A = (a1 - a0) * (b1 - b0);
    if (!best || A < best.A){ const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; best = {A, x:d[0] * ca + n[0] * cb, z:d[1] * ca + n[1] * cb, w:a1 - a0, dd:b1 - b0, ux:d[0], uz:d[1]}; }
  }
  return best;
}
const obbPts = (o, m = 0) => { const vx = [o.ux, o.uz], vz = [-o.uz, o.ux], hw = o.w / 2 + m, hd = o.dd / 2 + m, out = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0], [0, 0], [-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) out.push([o.x + vx[0] * a * hw + vz[0] * b * hd, o.z + vx[1] * a * hw + vz[1] * b * hd]);
  return out; };
const clearOfRoads = (pts, m) => pts.every(([x, z]) => roadDist(x, z)[0] > H2 + WALK + m && !nearNodes(x, z).some(n => Math.hypot(x - n.x, z - n.z) < n.r + H2 + WALK + m + 2));
function genCity(){
  const R = mulberry(M.seed);
  genRoads();
  /* особые здания (ЦФЗ, «Продукты», веломастерская, заправка, мой дом) — у главной улицы, на нужном расстоянии от старта */
  const taken = [];
  for (const sp of CONFIG.specials){
    const fp = BTYPE[sp.t].levels[0].fp, w = fp[0] * CELL, dpt = fp[1] * CELL;
    let best = null;
    for (const E of EDGES) for (let s = E.a.r + 25; s < E.len - E.b.r - 25; s += 12){
      const p = ptAt(E.pts, E.cum, s), dist = Math.abs(Math.hypot(p[0] - START.x, p[1] - START.z) - sp.r);
      if (best && dist >= best.dist) continue;
      const dir = dirAt(E.pts, E.cum, s);
      for (const sd of [1, -1]){
        const nrm = sd > 0 ? RT(dir) : LT(dir), side = Math.abs(nrm[0]) > Math.abs(nrm[1]) ? (nrm[0] > 0 ? 'W' : 'E') : (nrm[1] > 0 ? 'N' : 'S');
        const hor = side === 'N' || side === 'S', bw = hor ? w : dpt, bd = hor ? dpt : w;
        for (let off = H2 + WALK + 2; off < H2 + WALK + 20; off += 2){
          const cx = p[0] + nrm[0] * (off + Math.max(bw, bd) / 2), cz = p[1] + nrm[1] * (off + Math.max(bw, bd) / 2);
          const box = {x:cx, z:cz, w:bw, dd:bd, ux:1, uz:0};
          if (!clearOfRoads(obbPts(box, .5), 0)) continue;
          if (taken.some(t => Math.abs(t.x - cx) < (t.w + bw) / 2 + 3 && Math.abs(t.z - cz) < (t.dd + bd) / 2 + 3)) break;
          best = {dist, cx, cz, side, bw, bd}; break;
        }
      }
    }
    if (!best) continue;
    taken.push({x:best.cx, z:best.cz, w:best.bw, dd:best.bd});
    makeSpecial(sp.t, best.cx, best.cz, best.bw, best.bd, best.side);
  }
  /* дома из OSM */
  let dropped = 0;
  for (const o of M.houses ? OSMB : []){
    if (o.pts.length < 3) continue;
    const b = obbOf(o.pts); if (!b || b.w < 2.5 || b.dd < 2.5) continue;
    if (!clearOfRoads(obbPts(b, .3), .6)){ dropped++; continue; }
    if (taken.some(t => Math.abs(t.x - b.x) < t.w / 2 + Math.max(b.w, b.dd) / 2 + 1 && Math.abs(t.z - b.z) < t.dd / 2 + Math.max(b.w, b.dd) / 2 + 1)){ dropped++; continue; }
    const fl = Math.min(16, o.fl), lv = fl <= 1 ? 0 : fl === 2 ? 1 : fl <= 5 ? 2 : 3;
    const h = {id:BUILD.length, t:'home', lv, B:null, d:districtAt(b.x, b.z), x:b.x, z:b.z, w:b.w, dd:b.dd, ux:b.ux, uz:b.uz, ry:-Math.atan2(b.uz, b.ux),
      floors:fl, h:lv === 0 ? 3.4 : lv === 1 ? 5.8 : fl * FH, osm:o, s:[0, 1], side:'S'};
    h.lot = [b.x - b.w / 2, b.z - b.dd / 2, b.x + b.w / 2, b.z + b.dd / 2];
    /* подъезд — на стороне, что смотрит на ближайшую главную улицу */
    const [dr, E] = roadDist(b.x, b.z); let tgt = null;
    if (E){ let bs = 0, bd = 1e9; for (let s = 0; s <= E.len; s += 4){ const p = ptAt(E.pts, E.cum, s), d = Math.hypot(p[0] - b.x, p[1] - b.z); if (d < bd){ bd = d; bs = s; } } tgt = ptAt(E.pts, E.cum, bs); }
    const faces = [[b.ux, b.uz, b.w / 2, b.dd], [-b.ux, -b.uz, b.w / 2, b.dd], [-b.uz, b.ux, b.dd / 2, b.w], [b.uz, -b.ux, b.dd / 2, b.w]];
    let face = faces[0];
    if (tgt){ const v = V2.dir([b.x, b.z], tgt); face = faces.slice().sort((p, q) => (q[0] * v[0] + q[1] * v[1]) - (p[0] * v[0] + p[1] * v[1]))[0]; }
    const fx = b.x + face[0] * face[2], fz = b.z + face[1] * face[2];
    h.face = face; h.spot = {x:fx + face[0] * 1.4, z:fz + face[1] * 1.4};
    if (tgt){ const dd = Math.hypot(tgt[0] - fx, tgt[1] - fz), u = V2.dir([fx, fz], tgt), L = dd - (H2 + WALK);
      if (L > .5 && L < 90) h.path = {x:fx + u[0] * L / 2, z:fz + u[1] * L / 2, w:1.8, dd:L, ry:Math.atan2(u[0], u[1])}; }
    BUILD.push(h);
  }
  G.dropped = dropped;
  /* деревья во дворах — рядом с улицами, не на домах и не на дороге */
  const nearHouse = (x, z, r) => BUILD.some(b => Math.abs(x - b.x) < Math.max(b.w, b.dd) / 2 + r && Math.abs(z - b.z) < Math.max(b.w, b.dd) / 2 + r);
  for (let i = 0; i < M.trees; i++){
    const E = EDGES[Math.floor(R() * EDGES.length)], s = R() * E.len, p = ptAt(E.pts, E.cum, s), dir = dirAt(E.pts, E.cum, s), sd = R() < .5 ? 1 : -1, off = H2 + WALK + 3 + R() * 60;
    const x = p[0] + RT(dir)[0] * sd * off, z = p[1] + RT(dir)[1] * sd * off;
    if (roadDist(x, z)[0] < H2 + WALK + 2 || nearHouse(x, z, 2) || x < 0 || z < 0 || x > WX || z > WZ) continue;
    const items = [{k:'tree', x, z, s:1.3 + R() * .7}]; if (R() < .4) items.push({k:'bush', x:x + 1.8, z:z + 1.2, s:1.1 + R() * .5});
    YARDS.push({x, z, items, d:districtAt(x, z)});
  }
  addresses();
}
/* особое здание: прямоугольник по осям, фасадом к улице (как addBuilding в v2) */
function makeSpecial(t, cx, cz, bw, bd, side){
  const s = SIDES[side], hor = side === 'N' || side === 'S';
  const lx0 = cx - bw / 2, lx1 = cx + bw / 2, lz0 = cz - bd / 2, lz1 = cz + bd / 2;
  const b = {id:BUILD.length, t, lv:0, side, s, B:{gaps:{N:[], S:[], E:[], W:[]}}, d:districtAt(cx, cz), lot:[lx0, lz0, lx1, lz1]};
  const m = .7; let bx0 = lx0 + m, bx1 = lx1 - m, bz0 = lz0 + m, bz1 = lz1 - m;
  if (t === 'gas'){ const back = 2.6; if (side === 'N') bz0 = bz1 - back; else if (side === 'S') bz1 = bz0 + back; else if (side === 'W') bx0 = bx1 - back; else bx1 = bx0 + back; }
  if (t === 'bike'){ if (hor){ b.rack = {x0:bx1 - (bx1 - bx0) * .33, x1:bx1, z0:bz0 + .4, z1:bz1 - .4}; bx1 -= (bx1 - bx0) * .36; } else { b.rack = {x0:bx0 + .4, x1:bx1 - .4, z0:bz1 - (bz1 - bz0) * .33, z1:bz1}; bz1 -= (bz1 - bz0) * .36; } }
  b.x = (bx0 + bx1) / 2; b.z = (bz0 + bz1) / 2; b.w = bx1 - bx0; b.dd = bz1 - bz0;
  const lev = BTYPE[t].levels[0]; b.floors = lev.fl;
  b.h = t === 'my' ? 2.4 : t === 'gas' ? 2.4 : 2.7 + (lev.fl - 1) * 1.6;
  if (t === 'gas'){
    const fe = side === 'N' ? lz0 : side === 'S' ? lz1 : side === 'W' ? lx0 : lx1, sf = side === 'N' ? bz0 : side === 'S' ? bz1 : side === 'W' ? bx0 : bx1, mid = (fe + sf) / 2;
    b.spot = hor ? {x:(lx0 + lx1) / 2, z:mid} : {x:mid, z:(lz0 + lz1) / 2};
    b.canopy = hor ? {x:b.spot.x, z:mid, w:(lx1 - lx0) - 1.6, dd:Math.abs(fe - sf) - .6} : {x:mid, z:b.spot.z, w:Math.abs(fe - sf) - .6, dd:(lz1 - lz0) - 1.6};
  } else {
    const fx = side === 'W' ? bx0 : side === 'E' ? bx1 : b.x, fz = side === 'N' ? bz0 : side === 'S' ? bz1 : b.z;
    b.spot = {x:fx + s[0] * 1.6, z:fz + s[1] * 1.6};
  }
  BUILD.push(b); return b;
}
/* адрес: настоящий из OSM; если нет — по ближайшей улице */
function addresses(){
  const by = {};
  for (const b of BUILD){
    const am = b.osm && b.osm.addr && b.osm.addr.match(/^(.*?)[ ,]+(\d+\S*)$/);
    if (am){ b.street = am[1]; b.num = am[2]; b.addr = `${am[1].replace(/ улица$/, '').replace(/^улица /, 'ул. ')}, ${am[2]}`; continue; }
    const E = roadDist(b.x, b.z)[1], name = (E && E.name) || 'Безымянный проезд';
    (by[name] = by[name] || []).push(b);
  }
  for (const name in by) by[name].forEach((b, k) => { b.street = name; b.num = k + 1; b.addr = `${name.replace(/ улица$/, '').replace(/^улица /, 'ул. ')}, ${100 + k}`; });
}
function genCurbs(){}
function genFences(){}
function genStaticObs(){
  for (const b of BUILD){
    if (b.ux != null) addObs({k:'obb', x:b.x, z:b.z, hw:b.w / 2, hd:b.dd / 2, c:b.ux, s:b.uz, b});
    else addObs({k:'box', x0:b.x - b.w / 2, x1:b.x + b.w / 2, z0:b.z - b.dd / 2, z1:b.z + b.dd / 2, b});
    if (b.rack) addObs({k:'box', x0:b.rack.x0, x1:b.rack.x1, z0:b.rack.z0, z1:b.rack.z1});
    if (b.canopy){
      const c = b.canopy;
      for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) addObs({k:'c', x:c.x + a * (c.w / 2 - .2), z:c.z + e * (c.dd / 2 - .2), r:.18});
      b.pumps = (c.w > c.dd) ? [[c.x - c.w * .2, c.z], [c.x + c.w * .2, c.z]] : [[c.x, c.z - c.dd * .2], [c.x, c.z + c.dd * .2]];
      for (const [x, z] of b.pumps) addObs({k:'box', x0:x - .3, x1:x + .3, z0:z - .22, z1:z + .22});
    }
  }
  for (const Y of YARDS) for (const it of Y.items){
    if (it.k === 'tree') addObs({k:'c', x:it.x, z:it.z, r:.45 * it.s});
    else if (it.k === 'bush') addObs({k:'c', x:it.x, z:it.z, r:.32 * it.s});
  }
  /* фонари вдоль бордюра (на тротуаре), не у «зебр» */
  for (const E of EDGES){
    const s0 = E.a.r + WALK + 2, s1 = E.len - E.b.r - WALK - 2; if (s1 - s0 < 4) continue;
    const n = Math.max(1, Math.round((s1 - s0) / M.lampStep));
    for (let k = 0; k < n; k++) for (const sd of [1, -1]){
      const s = s0 + (k + .5) * (s1 - s0) / n, p = ptAt(E.pts, E.cum, s), r = RT(dirAt(E.pts, E.cum, s));
      const x = p[0] + r[0] * sd * (H2 + .2), z = p[1] + r[1] * sd * (H2 + .2);
      LAMPS.push({x, z, d:districtAt(x, z)}); addObs({k:'c', x, z, r:.12});
    }
  }
}
/* ближайшая улица с названием (для «где я») */
function streetNear(x, z){
  const [d, E] = roadDist(x, z);
  if (!E) return 'во дворе';
  const sh = (E.name || 'проезд').replace(/ улица$/, '').replace(/^улица /, 'ул. ');
  return d < H2 + WALK + 2 ? (E.name || 'проезд') : d < 120 ? 'возле: ' + sh : 'во дворе';
}

/* ======================================================================
   МАШИНЫ (ПДД)
   ====================================================================== */
let CARS = [], carUid = 1;
/* куда повернуть на следующем узле: прямо чаще; в тупике — разворот */
function chooseTurn(n, ai, R = Math.random){
  if (n.deg === 1) return ai;
  const opts = [];
  for (let ao = 0; ao < n.deg; ao++){ if (ao === ai || !n.mov[ai * n.deg + ao]) continue; const mv = n.mov[ai * n.deg + ao]; opts.push([ao, mv.turn ? .25 : .5]); }
  if (!opts.length) return ai;
  let r = R() * opts.reduce((a, o) => a + o[1], 0);
  for (const [ao, w] of opts){ r -= w; if (r <= 0) return ao; }
  return opts[0][0];
}
function lanesOpen(){ return LANES.filter(L => L.len > 6); }
function spawnOne(o, R = Math.random){
  const lanes = lanesOpen();
  for (let tries = 0; tries < 40; tries++){
    const L = lanes[Math.floor(R() * lanes.length)], len = o.len || TR.len;
    if (L.len < len + 1) continue;
    const s = len + R() * (L.len - len);
    if (L.cars.some(c => Math.abs(c.s - s) < Math.max(c.len, len) + 3)) continue;
    if (started && Math.hypot(ptAt(L.pts, L.cum, s)[0] - P.x, ptAt(L.pts, L.cum, s)[1] - P.z) < 8) continue;
    const c = Object.assign({id:carUid++, mode:'lane', ln:L, s, v:0, vmax:TR.speed[0] + R() * (TR.speed[1] - TR.speed[0]), len:TR.len, wid:TR.wid,
      commit:false, wait:0, col:carUid % 8, kind:'car', px:0, pz:0, hx:1, hz:0, ang:0}, o);
    L.cars.push(c); c.kout = chooseTurn(L.b, L.bi, R); CARS.push(c); poseCar(c);
    return c;
  }
  return null;
}
function spawnCars(){
  for (const L of LANES) L.cars.length = 0;
  for (const n of NODES) n.inside.length = 0;
  CARS = [];
  for (const ag of agents) ag.car = null;
  const R = mulberry(77);
  for (let i = 0; i < carTarget(); i++) spawnOne({}, R);
  syncStaffCars();
}
const carTarget = () => TR.cars;
function addCarsForDistrict(){ let n = CARS.filter(c => c.kind === 'car').length; while (n < carTarget()){ if (!spawnOne({})) break; n++; } }
function respawnCar(c){
  if (c.mode === 'lane') rmv(c.ln.cars, c); else rmv(c.node.inside, c);
  if (c.commit && c.ln) rmv(c.ln.b.inside, c);
  rmv(CARS, c);
  const n = spawnOne({kind:c.kind, ag:c.ag, len:c.len, wid:c.wid, vmax:c.vmax, col:c.col});
  if (c.ag) c.ag.car = n;
  if (G.stat) G.stat.respawn++;
}
const lastCar = L => { let r = null; for (const c of L.cars) if (!r || c.s < r.s) r = c; return r; };
const lanePt = (L, s) => ptAt(L.pts, L.cum, s);
const movPt = (n, mv, s) => ptAt(mv.pts, mv.cum, s);
const movOf = c => c.ln.b.mov[c.ln.bi * c.ln.b.deg + c.kout];
function pathPt(c, d){
  let s = c.s + d;
  if (c.mode === 'lane'){
    const L = c.ln;
    if (s <= L.len) return lanePt(L, s);
    s -= L.len; const mv = movOf(c);
    if (!mv) return lanePt(L, L.len + s);
    if (s <= mv.len) return movPt(L.b, mv, s);
    s -= mv.len; const L2 = L.b.out[c.kout];
    return L2 ? lanePt(L2, s) : movPt(L.b, mv, mv.len + s);
  }
  const mv = c.mov;
  if (s <= mv.len) return movPt(c.node, mv, s);
  s -= mv.len; const L2 = c.node.out[mv.ao];
  return L2 ? lanePt(L2, s) : movPt(c.node, mv, mv.len + s);
}
function poseCar(c){
  const f = pathPt(c, 0), b = pathPt(c, -c.len);
  c.px = (f[0] + b[0]) / 2; c.pz = (f[1] + b[1]) / 2;
  const dx = f[0] - b[0], dz = f[1] - b[1], l = Math.hypot(dx, dz) || 1;
  c.hx = dx / l; c.hz = dz / l; c.ang = Math.atan2(-dz, dx);
}
/* выезд aj справа от въезжающего по ai? */
function fromRight(n, ai, aj){ const f = [-n.arms[ai].dir[0], -n.arms[ai].dir[1]], d = n.arms[aj].dir, rel = wrap(angOf(d) - angOf(f)); return rel > .5 && rel < 2.6; }
/* можно ли въехать на перекрёсток (ПДД 6.2, 13.2, 13.4, 13.9, 13.11, 14.1) */
function canEnter(c){
  const L = c.ln, n = L.b, ai = L.bi, ao = c.kout, mv = n.mov[ai * n.deg + ao];
  c.why = '';
  if (!mv){ c.kout = chooseTurn(n, ai); return false; }
  const m = mv.m;
  if (n.kind === 'sig'){
    const st = sigState(n, n.ph[ai]);
    if (st !== 'G'){
      const rem = L.len - c.s;
      if (!(st === 'Y' && c.v > 2 && rem < c.v * c.v / (2 * TR.dec))){ c.why = 'red'; return false; }
    }
  }
  for (const o of n.inside) if (n.conf[m][o.m]) return false;
  const ex = n.out[ao]; if (!ex) return false;
  const lc = lastCar(ex); if (lc && lc.s - lc.len < c.len + TR.gap) return false;        /* 13.2 */
  for (const o of n.inside) if (o.kout === ao && o !== c) return false;
  const zin = n.zeb[ai], zout = n.zeb[ao];
  if ((zin && zin.busy) || (zout && zout.busy)) return false;                            /* 14.1 */
  for (const a of n.app){
    if (a === c || a.commit || a.ln.bi === ai) continue;
    const amv = n.mov[a.ln.bi * n.deg + a.kout]; if (!amv) continue;
    if (!n.conf[m][amv.m]) continue;
    if (a.ln.len - a.s > 10) continue;
    let y = false;
    const opp = n.opp[ai] === a.ln.bi;
    if (n.kind === 'sig'){
      if (n.ph[a.ln.bi] !== n.ph[ai]) continue;          /* у них красный */
      y = mv.left && opp && !amv.left;                   /* 13.4: налево — уступи встречным */
    } else if (n.kind === 'ring'){
      const aRing = n.arms[a.ln.bi].e.ring, meRing = n.arms[ai].e.ring;
      y = aRing && !meRing;                                /* 13.11¹: въезжающий уступает тем, кто на кольце */
    } else y = fromRight(n, ai, a.ln.bi) || (mv.left && opp && !amv.left);
    if (!y) continue;
    if (c.wait > TR.deadlock && a.v < .3) continue;
    return false;
  }
  return true;
}
function doCommit(c){
  const n = c.ln.b, mv = movOf(c);
  c.commit = true; c.ki = c.ln.bi; c.m = mv.m;
  n.inside.push(c);
  if (G.stat && n.kind === 'sig' && sigState(n, n.ph[c.ki]) === 'R') G.stat.red++;
}
function juncAhead(c, n, mv, s0){
  let free = 1e9;
  for (const o of n.inside){
    if (o === c || o.mode !== 'junc' || o.mov.ai !== mv.ai || o.s <= s0) continue;
    free = Math.min(free, o.s - o.len - s0 - TR.gap);
  }
  const L2 = n.out[mv.ao];
  if (L2){ const lc = lastCar(L2); if (lc) free = Math.min(free, mv.len - s0 + lc.s - lc.len - TR.gap); }
  return free;
}
function playerAhead(c){
  if (!started || G.noPlayer) return 1e9;
  const dx = P.x - c.px, dz = P.z - c.pz;
  if (dx * dx + dz * dz > 225) return 1e9;
  const rr = c.wid / 2 + veh().r + .2;
  for (let d = -.2; d <= TR.look; d += .6){
    const q = pathPt(c, d);
    if (Math.hypot(P.x - q[0], P.z - q[1]) < rr) return d - .3;
  }
  return 1e9;
}
function stepCar(c, dt){
  let target = c.vmax * (ev && ev.traffic || 1), free = 1e9;
  if (c.mode === 'lane'){
    const L = c.ln, rem = L.len - c.s, mv = movOf(c);
    for (const o of L.cars) if (o !== c && o.s > c.s) free = Math.min(free, o.s - o.len - c.s - TR.gap);
    if (mv && mv.turn) target = Math.min(target, TR.turn + Math.max(0, rem) * .5);
    if (!c.commit){
      if (rem < c.v * c.v / (2 * TR.dec) + 3){
        if (canEnter(c)) doCommit(c);
        else {
          free = Math.min(free, rem - .15);
          c.rt = (c.rt || 0) + (c.v < .25 && c.why !== 'red' ? dt : 0);
          if (c.rt > TR.reroute){
            c.rt = 0;
            const n = L.b, alts = []; for (let ao = 0; ao < n.deg; ao++) if (ao !== c.kout && ao !== L.bi && n.mov[L.bi * n.deg + ao]) alts.push(ao);
            if (alts.length){ c.kout = alts[Math.floor(Math.random() * alts.length)]; if (G.stat) G.stat.reroute++; }
          }
        }
      }
    }
    if (c.commit) free = Math.min(free, rem + juncAhead(c, L.b, mv, 0));
  } else {
    if (c.mov.turn) target = Math.min(target, TR.turn);
    free = Math.min(free, juncAhead(c, c.node, c.mov, c.s));
  }
  free = Math.min(free, playerAhead(c));
  const vA = Math.sqrt(2 * TR.dec * Math.max(0, free));
  let v = Math.min(target, c.v + TR.acc * dt, vA);
  if (free <= .02) v = 0;
  c.v = Math.max(0, v);
  c.wait = c.v < .25 ? c.wait + dt : 0;
  moveCar(c, c.v * dt);
}
function moveCar(c, ds){
  c.s += ds;
  if (c.mode === 'lane' && c.s > c.ln.len){
    if (!c.commit){ c.s = c.ln.len; c.v = 0; return; }
    const L = c.ln; rmv(L.cars, c);
    c.mode = 'junc'; c.node = L.b; c.mov = movOf(c); c.s -= L.len;
  }
  if (c.mode === 'junc' && c.s > c.mov.len){
    const n = c.node, mv = c.mov; rmv(n.inside, c); c.commit = false;
    const L2 = n.out[mv.ao];
    c.mode = 'lane'; c.ln = L2; c.s -= mv.len; c.node = null; c.mov = null; L2.cars.push(c);
    c.kout = chooseTurn(L2.b, L2.bi);
  }
}

/* ======================================================================
