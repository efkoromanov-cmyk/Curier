/* Участки и стройка — образец для переноса в игру («Курьер. Торговая сторона»).
   Решение Друга 29.11.2026: клетки кладём на настоящую карту (вариант 1).
   Работает поверх city_toy.html (window.__city). Все числа — в PC и TYPES. */
(() => {
'use strict';
function init(){
const C = window.__city, T = C.T;

/* ===================== ЧИСЛА (для переноса) ===================== */
const PC = {
  cell: 10,          // клетка, м
  maxDepth: 3,       // клеток вглубь от улицы
  maxWidth: 3,       // клеток вдоль улицы в одном участке
  gapRoad: .8,       // отступ от края тротуара / проезда / дорожки, м
  gapHouse: 2.5,     // отступ от стен домов, м
  money: 500000,     // демо-кошелёк
  buildTime: 2.6,    // секунды лесов в образце (в игре — игровое время)
  growTime: .7,
  col: {free:0x14C4A6, sel:0xFFC21A, edge:0xFFFFFF, pave:0xEFEAF4, scaff:0xE8A23A, net:0x6CC46A, crane:0xFFC21A, ink:0x2E3A5A, glass:0xCFEAFF, cream:0xFFF8EE, rim:0xF7F5FA, brand:0xFF5A1F, mint:0x14C4A6},
};
// fp — размер здания в клетках [вдоль улицы, вглубь]; участок меньше — уровень недоступен («максимум расширения»)
const TYPES = {
  cfz:  {name:'ЦФЗ', icon:'🏪', bg:'#FFF1E9', one:true, note:'Переезд: новый ЦФЗ здесь, старое здание станет обычным магазином', levels:[
          {fp:[2,1], cost:150000, text:'Полка на 6 заказов'},
          {fp:[2,2], cost:80000,  text:'Склад ×2 · стоянка на 6 электровелосипедов'},
          {fp:[3,2], cost:160000, text:'2-й этаж · склад на 20 заказов · зарядка'}]},
  rent: {name:'Прокат электровелосипедов', icon:'🚲', bg:'#D2FFF6', levels:[
          {fp:[2,1], cost:60000,  text:'До 40 велосипедов в аренду'},
          {fp:[2,2], cost:120000, text:'2-й этаж · до 80 велосипедов'},
          {fp:[3,2], cost:200000, text:'Мастерская и зарядки · до 120 велосипедов'}]},
  cafe: {name:'Кафе', icon:'☕', bg:'#FFE3C2', levels:[
          {fp:[1,1], cost:30000,  text:'Киоск с кофе навынос'},
          {fp:[2,1], cost:70000,  text:'Кафе с террасой'},
          {fp:[2,2], cost:140000, text:'Два этажа, терраса на крыше'}]},
  shop: {name:'Веломастерская', icon:'🔧', bg:'#D6E8FF', levels:[
          {fp:[1,1], cost:25000,  text:'Гараж: ремонт колёс'},
          {fp:[2,1], cost:60000,  text:'Мастерская с витриной'},
          {fp:[2,2], cost:120000, text:'Склад запчастей, офис на 2-м этаже'}]},
};
const SOON = [['🛒','Магазин'], ['🏬','ТЦ'], ['🏭','Завод']];
/* ================================================================ */

const fmt = n => n.toLocaleString('ru-RU').replace(/,/g, ' ');
const M = {}, mat = c => M[c] || (M[c] = C.toon(c));
const glass = C.toon(PC.col.glass, {emissive:0x6fb6ff, emissiveIntensity:.08});
let money = PC.money, buildMode = false, sel = null, cfzMoved = null;

/* ---------- 1. нарезка участков вдоль улиц ---------- */
const PLOTS = [];
(function genPlots(){
  const {RS, ZONES} = C.data(), R = C.CFG.R - 4, CELL = PC.cell, SIDE = C.CFG.SIDE;
  const water = ZONES.filter(z => z.kind === 'w');
  const occ = new Set(), key = (x, z) => Math.floor(x / 2) * 100003 + Math.floor(z / 2);
  const S = [-.45, -.225, 0, .225, .45];
  const ptOk = (x, z) => Math.hypot(x, z) < R && !occ.has(key(x, z)) && !C.inBuilding(x, z, PC.gapHouse) && !C.nearRoad(x, z, PC.gapRoad) && !C.inZone(x, z, .5) && !water.some(w => C.pip(x, z, w.p));
  const cellOk = (cx, cz, ux, uz, nx, nz) => { for (const a of S) for (const b of S){ if (!ptOk(cx + ux * a * CELL + nx * b * CELL, cz + uz * a * CELL + nz * b * CELL)) return false; } return true; };
  const mark = (cx, cz, ux, uz, nx, nz) => { for (let a = -.5; a <= .5; a += .1) for (let b = -.5; b <= .5; b += .1) occ.add(key(cx + ux * a * CELL + nx * b * CELL, cz + uz * a * CELL + nz * b * CELL)); };
  const segs = RS.filter(s => (s.car || s.type === 'service') && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) >= CELL + 2)
                 .sort((p, q) => (q.car - p.car) || (Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) - Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1])));   // сначала большие улицы и длинные отрезки
  for (const s of segs){
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const ncols = Math.floor((L - 2) / CELL), start = (L - ncols * CELL) / 2, off0 = s.w / 2 + (s.side ? SIDE : 0) + PC.gapRoad + .2;
    for (const side of [1, -1]){
      const nx = -uz * side, nz = ux * side, at = (c, r) => [s.a[0] + ux * (start + (c + .5) * CELL) + nx * (off0 + (r + .5) * CELL), s.a[1] + uz * (start + (c + .5) * CELL) + nz * (off0 + (r + .5) * CELL)];
      const depth = [];
      for (let c = 0; c < ncols; c++){ let d = 0; while (d < PC.maxDepth){ const [x, z] = at(c, d); if (!cellOk(x, z, ux, uz, nx, nz)) break; d++; } depth.push(d); }
      for (let i = 0; i < ncols;){
        if (!depth[i]){ i++; continue; }
        let j = i + 1, D = depth[i];
        while (j < ncols && depth[j] > 0 && j - i < PC.maxWidth){ if (depth[j] < D && j - i >= 2) break; D = Math.min(D, depth[j]); j++; }
        const W = j - i, cells = [];
        for (let c = i; c < j; c++) for (let r = 0; r < D; r++){ const [x, z] = at(c, r); cells.push([x, z]); mark(x, z, ux, uz, nx, nz); }
        const [cx, cz] = (() => { const p = at(i + (W - 1) / 2, (D - 1) / 2); return p; })();
        PLOTS.push({id:PLOTS.length, W, D, cx, cz, th:Math.atan2(nx, nz), cells, b:null});
        i = j;
      }
    }
  }
})();
const toLocal = (p, x, z) => { const dx = x - p.cx, dz = z - p.cz, c = Math.cos(p.th), s = Math.sin(p.th); return [dx * c - dz * s, dx * s + dz * c]; };
const inPlot = (p, x, z, m = .8) => { const [lx, lz] = toLocal(p, x, z); return Math.abs(lx) < p.W * PC.cell / 2 + m && Math.abs(lz) < p.D * PC.cell / 2 + m; };
const maxLevel = (p, t) => { let n = 0; TYPES[t].levels.forEach((l, i) => { if (l.fp[0] <= p.W && l.fp[1] <= p.D) n = i + 1; }); return n; };

/* ---------- 2. слой участков (виден в режиме «Стройка») ---------- */
const layer = new T.Group(); layer.visible = false; C.scene.add(layer);
const built = new T.Group(); C.scene.add(built);
const nCells = PLOTS.reduce((a, p) => a + p.cells.length, 0);
const cellMesh = new T.InstancedMesh(C.GEO.box, new T.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:.55, depthWrite:false}), nCells);
const edgeMesh = new T.InstancedMesh(C.GEO.box, new T.MeshBasicMaterial({color:0xffffff}), PLOTS.length * 4);
const cellPlot = [], dm = new T.Object3D(), colr = new T.Color();
let ci = 0;
for (const p of PLOTS){
  p.ci = [];
  for (const [x, z] of p.cells){ dm.position.set(x, .34, z); dm.rotation.set(0, p.th, 0); dm.scale.set(PC.cell - 1.4, .06, PC.cell - 1.4); dm.updateMatrix(); cellMesh.setMatrixAt(ci, dm.matrix); cellMesh.setColorAt(ci, colr.setHex(PC.col.free)); cellPlot[ci] = p; p.ci.push(ci); ci++; }
  const hw = p.W * PC.cell / 2, hd = p.D * PC.cell / 2, c = Math.cos(p.th), s = Math.sin(p.th), w2 = (lx, lz) => [p.cx + lx * c + lz * s, p.cz - lx * s + lz * c];
  [[0, -hd, hw * 2, .45], [0, hd, hw * 2, .45], [-hw, 0, .45, hd * 2], [hw, 0, .45, hd * 2]].forEach(([lx, lz, sx, sz], k) => { const [x, z] = w2(lx, lz); dm.position.set(x, .36, z); dm.scale.set(sx, .06, sz); dm.updateMatrix(); edgeMesh.setMatrixAt(p.id * 4 + k, dm.matrix); });
}
cellMesh.instanceColor.needsUpdate = true; layer.add(cellMesh, edgeMesh);
function paintPlot(p){ const c = p.b ? 0xFFFFFF : p === sel ? PC.col.sel : PC.col.free; for (const i of p.ci) cellMesh.setColorAt(i, colr.setHex(c)); cellMesh.instanceColor.needsUpdate = true; }

/* ---------- 3. детали зданий (игрушечный стиль) ---------- */
function bx(g, w, h, d, x, y, z, c, cast = true){ const m = new T.Mesh(C.GEO.box, typeof c === 'number' ? mat(c) : c); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; }
function cyl(g, r, h, x, y, z, c){ const m = new T.Mesh(C.GEO.cyl, mat(c)); m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
function cone(g, r, h, x, y, z, c){ const m = new T.Mesh(C.GEO.umb, mat(c)); m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
function label(g, text, bg, x, y, z, w = 13){ const tex = wideLabel(text, bg), k = tex.image.width / 256, s = C.sprite(tex, w * k * .85, w * .44 * .85); s.position.set(x, y, z); g.add(s); return s; }
function icon(g, emo, bg, x, y, z, s = 7){ const sp = C.sprite(C.iconTex(emo, bg), s, s); sp.position.set(x, y, z); g.add(sp); return sp; }
function pave(g, fw, fd){ bx(g, fw - .8, .24, fd - .8, 0, 0, 0, PC.col.pave, false); }
function umbrella(g, x, z, c, y = 0){ bx(g, .12, 2.6, .12, x, y, z, 0xffffff); cone(g, 1.6, .8, x, y + 2.3, z, c); cyl(g, .6, .9, x, y, z, 0xffffff); for (const o of [-1, 1]) bx(g, .5, .5, .5, x + o * 1.1, y, z, 0xFFD65C); }
function awning(g, w, x, y, z, hex){ const tex = C.stripeTex('#' + hex.toString(16).padStart(6, '0')); tex.wrapS = T.RepeatWrapping; tex.repeat.set(w / 3, 1);
  const a = new T.Mesh(new T.BoxGeometry(w, .2, 1.8), C.toon(0xffffff, {map:tex})); a.position.set(x, y, z - .9); a.rotation.x = -.38; a.castShadow = true; g.add(a);
  for (let k = 0; k < Math.round(w / 1.1); k++){ const d = new T.Mesh(C.GEO.dot, mat(k % 2 ? 0xffffff : hex)); d.scale.set(.6, .45, .6); d.position.set(x - w / 2 + .55 + k * 1.1, y - .75, z - 1.75); g.add(d); } }
function bikes(g, n, perRow, x0, z0, dx, dz, cols){   // n велосипедов рядами; поперёк ряда
  const k = 1.25, fr = new T.InstancedMesh(C.GEO.box, C.toon(0xffffff), n), sd = new T.InstancedMesh(C.GEO.box, mat(0x2E2B3F), n * 2), wh = new T.InstancedMesh(C.GEO.wheel, mat(0x2E2B3F), n * 2), o = new T.Object3D();
  for (let i = 0; i < n; i++){
    const x = x0 + (i % perRow) * dx, z = z0 + Math.floor(i / perRow) * dz;
    o.rotation.set(0, Math.PI / 2, 0); o.position.set(x, .62 * k, z); o.scale.set(1.5 * k, .3 * k, .14 * k); o.updateMatrix(); fr.setMatrixAt(i, o.matrix); fr.setColorAt(i, new T.Color(cols[i % cols.length]));
    o.position.set(x, .95 * k, z + .35 * k); o.scale.set(.18 * k, .12 * k, .4 * k); o.rotation.set(0, 0, 0); o.updateMatrix(); sd.setMatrixAt(i * 2, o.matrix);
    o.position.set(x, 1.0 * k, z - .7 * k); o.scale.set(.6 * k, .1 * k, .1 * k); o.updateMatrix(); sd.setMatrixAt(i * 2 + 1, o.matrix);
    for (const e of [-1, 1]){ o.position.set(x, 0, z + e * .62 * k); o.rotation.set(0, Math.PI / 2, 0); o.scale.set(.85 * k, .85 * k, .12 * k); o.updateMatrix(); wh.setMatrixAt(i * 2 + (e > 0 ? 1 : 0), o.matrix); }
  }
  for (const m of [fr, sd, wh]){ m.castShadow = true; g.add(m); }
}
function windows(g, w, n, y, z, x0 = 0, h = 1.6){ for (let i = 0; i < n; i++) bx(g, w / n - .7, h, .18, x0 - w / 2 + (i + .5) * w / n, y, z, glass, false); }
function crates(g, x, z){ bx(g, 1.3, 1.1, 1.3, x, .24, z, 0xFFB070); bx(g, 1.1, .9, 1.1, x + .3, 1.34, z - .1, 0xF0BFA2); }

/* фасад всегда смотрит на улицу (локальная −z); центр — центр пятна застройки */
const BUILD = {
  cfz(g, L){
    const B = PC.col.brand, Cr = PC.col.cream;
    if (L === 1){ pave(g, 20, 10);
      bx(g, 13, 5, 7, -2.5, .24, .6, Cr); bx(g, 13.6, 1.1, 7.6, -2.5, 4.4, .6, B); windows(g, 8, 3, 1, -2.95, -4); bx(g, 2.2, 2.8, .25, 1.6, .24, -2.95, PC.col.ink);
      bx(g, .2, 3, 3.6, 4.05, .24, 1.2, 0xB8C2CF); crates(g, 6.5, 2.2); bikes(g, 2, 2, 6.2, -2.6, 1.4, 0, [B]);
      label(g, '🏪 ЦФЗ', '#FFF1E9', -2.5, 10, .6); return; }
    if (L === 2){ pave(g, 20, 20);
      bx(g, 13, 5, 7, -2.5, .24, -4.4, Cr); bx(g, 13.6, 1.1, 7.6, -2.5, 4.4, -4.4, B); windows(g, 8, 3, 1, -7.95, -4); bx(g, 2.2, 2.8, .25, 1.6, .24, -7.95, PC.col.ink);
      bx(g, 13, 4.4, 8, -2.5, .24, 3.6, 0xD6E0EC); bx(g, 13.4, .5, 8.4, -2.5, 4.6, 3.6, PC.col.rim); for (const z of [1.2, 4.6]) bx(g, .2, 3, 2.6, 4.05, .24, z, 0xB8C2CF);
      bx(g, 5.6, .3, 8.4, 7, 3.3, -4.2, PC.col.mint); for (const [x, z] of [[4.6, -8], [9.4, -8], [4.6, -.4], [9.4, -.4]]) bx(g, .22, 3.1, .22, x, .24, z, 0xffffff);
      bikes(g, 6, 3, 5.6, -6.6, 1.4, 4.4, [B, PC.col.mint]); crates(g, 7, 4); crates(g, 8.5, 6.5);
      label(g, '🏪 ЦФЗ', '#FFF1E9', -2.5, 10.5, -1); return; }
    pave(g, 30, 20);
    bx(g, 16, 9.2, 7.5, -6, .24, -4.2, Cr); bx(g, 16.6, 1.1, 8.1, -6, 9.3, -4.2, B); bx(g, 16.4, .45, 7.9, -6, 4.8, -4.2, B);
    windows(g, 11, 4, 1, -7.98, -6); windows(g, 14, 5, 6, -7.98, -6, 1.7); bx(g, 2.4, 2.8, .25, -.4, .24, -7.98, PC.col.ink);
    bx(g, 16, 4.6, 8, -6, .24, 4.2, 0xD6E0EC); bx(g, 16.4, .5, 8.4, -6, 4.8, 4.2, PC.col.rim); for (const z of [1.8, 5.6]) bx(g, .2, 3, 2.8, 2.05, .24, z, 0xB8C2CF);
    bx(g, 8, 2.6, .35, -6, 10.4, -2, B);
    bx(g, 10, .3, 8.6, 8.5, 3.3, -4.2, PC.col.mint); for (const [x, z] of [[3.8, -8.2], [13.2, -8.2], [3.8, -.2], [13.2, -.2]]) bx(g, .22, 3.1, .22, x, .24, z, 0xffffff);
    bikes(g, 12, 6, 4.8, -6.8, 1.5, 4.6, [B, PC.col.mint]);
    cyl(g, 2.4, .12, 9, .24, 5, PC.col.mint); for (const x of [7.6, 10.4]){ bx(g, .7, 1.8, .5, x, .36, 5, 0xffffff); bx(g, .5, .5, .1, x, 1.5, 4.72, 0x14C4A6); }
    crates(g, 5, 7); label(g, '🏪 ЦФЗ', '#FFF1E9', -6, 15, -3, 15);
  },
  rent(g, L){
    const Mn = PC.col.mint, cols = [Mn, 0xffffff, Mn, 0xFFD65C];
    const rack = (x, z, w, d, n, per) => {   // навес только над задними рядами — передние велосипеды видно сверху
      bx(g, w, .3, d / 2, x, 3.3, z + d / 4, Mn); bx(g, w, .5, .2, x, 2.9, z, Mn);
      for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) bx(g, .22, 3.1, .22, x + a * (w / 2 - .3), .24, z + b * (d / 2 - .3), 0xffffff);
      bx(g, w - 1, .35, .35, x, .24, z - d / 2 + .5, 0x9AA0B1);   // стойка-упор
      bikes(g, n, per, x - (per - 1) * .6, z - d / 2 + 1.5, 1.2, (d - 2.6) / Math.max(1, Math.ceil(n / per) - 1), cols); };
    if (L === 1){ pave(g, 20, 10);
      bx(g, 4.4, 3.4, 4, -7, .24, -.5, Mn); bx(g, 5, .45, 4.6, -7, 3.6, -.5, PC.col.rim); bx(g, 2.6, 1.2, .18, -7, 1.5, -2.55, glass, false);
      rack(2.6, .3, 13.4, 8.4, 40, 10); icon(g, '🚲', '#D2FFF6', -7, 8, -.5); return; }
    if (L === 2){ pave(g, 20, 20);
      bx(g, 16, 7.6, 8, 0, .24, 4.8, glass); bx(g, 16.4, .4, 8.4, 0, 3.9, 4.8, PC.col.rim); bx(g, 16.8, .55, 8.8, 0, 7.8, 4.8, PC.col.rim);
      for (const x of [-7.8, -2.6, 2.6, 7.8]) bx(g, .5, 7.6, .5, x, .24, .8, Mn); bx(g, 9, 2.4, .3, 0, 8.3, 1.5, Mn);
      bikes(g, 10, 5, -2.4, 3, 1.2, 3, [Mn]);   // видно сквозь стекло
      rack(0, -5.2, 17, 8, 40, 10); label(g, '🚲 Прокат', '#D2FFF6', 0, 14, 2, 14); return; }
    pave(g, 30, 20);
    bx(g, 16, 7.6, 8, -5, .24, 4.8, glass); bx(g, 16.4, .4, 8.4, -5, 3.9, 4.8, PC.col.rim); bx(g, 16.8, .55, 8.8, -5, 7.8, 4.8, PC.col.rim);
    for (const x of [-12.8, -7.6, -2.4, 2.8]) bx(g, .5, 7.6, .5, x, .24, .8, Mn); bx(g, 9, 2.4, .3, -5, 8.3, 1.5, Mn);
    rack(-5, -5.2, 17, 8, 40, 10);
    bx(g, 9, 4.4, 9, 9.5, .24, 4.6, 0x9DB4D3); bx(g, 9.4, .45, 9.4, 9.5, 4.6, 4.6, 0x7F93DB); bx(g, 5, 3.3, .2, 9.5, .24, .05, PC.col.ink); icon(g, '🔧', '#D6E8FF', 9.5, 9, 4.6, 5.5);
    for (let i = 0; i < 4; i++){ const x = 6.2 + i * 2.2; bx(g, .7, 1.8, .5, x, .36, -6.5, 0xffffff); bx(g, .5, .5, .1, x, 1.5, -6.78, Mn); }
    bikes(g, 4, 4, 6.2, -3.6, 2.2, 0, [Mn]); label(g, '🚲 Прокат', '#D2FFF6', -5, 14, 2, 14);
  },
  cafe(g, L){
    const O = 0xFF9F6B;
    if (L === 1){ pave(g, 10, 10);
      bx(g, 4, 3, 3.6, -1.6, .24, 2, PC.col.cream); bx(g, 4.6, .4, 4.2, -1.6, 3.2, 2, O); bx(g, 2.6, 1, .18, -1.6, 1.3, .15, glass, false); awning(g, 4, -1.6, 3, .2, O);
      umbrella(g, 2.6, -2.2, 0xFF8FB1, .24); umbrella(g, -2.6, -2.8, 0xFFD65C, .24); icon(g, '☕', '#FFE3C2', -1.6, 7.6, 2); return; }
    if (L === 2){ pave(g, 20, 10);
      bx(g, 12, 4.4, 7, -3, .24, 1, PC.col.cream); bx(g, 12.4, .7, 7.4, -3, 4.5, 1, O); windows(g, 9, 3, .9, -2.6, -3.4, 2.2); awning(g, 11, -3, 4.2, -2.5, O);
      for (const [x, z, c] of [[5.4, -2.6, 0xFF8FB1], [8.2, 1.2, 0xFFD65C], [5.4, 2.6, 0x7FB2FF]]) umbrella(g, x, z, c, .24);
      for (let i = 0; i < 4; i++) bx(g, 1.4, .7, .7, -8 + i * 3, .24, -3.9, 0x6CC46A);
      label(g, '☕ Кафе', '#FFE3C2', -3, 10, 1); return; }
    pave(g, 20, 20);
    bx(g, 13, 8.4, 8, -2.5, .24, 4, PC.col.cream); bx(g, 13.4, .7, 8.4, -2.5, 4.4, 4, O); bx(g, 13.4, .5, 8.4, -2.5, 8.6, 4, O);
    windows(g, 10, 3, .9, -.05, -2.5, 2.2); windows(g, 10, 4, 5.6, -.05, -2.5, 1.8); awning(g, 12, -2.5, 4.2, 0, O);
    for (const x of [-7, -2.5, 2]) umbrella(g, x, 4.6, [0xFF8FB1, 0xFFD65C, 0x7FB2FF][(x + 7) / 4.5 | 0], 9.1);
    for (const [lx, lz, sx, sz] of [[-2.5, .1, 13, .12], [-2.5, 7.9, 13, .12], [-8.95, 4, .12, 7.8], [3.95, 4, .12, 7.8]]) bx(g, sx, .9, sz, lx, 9.1, lz, 0xffffff, false);
    for (const [x, z, c] of [[-6, -6, 0xFF8FB1], [-1.5, -6.5, 0xFFD65C], [3.5, -6, 0x7FB2FF], [7.2, -1.5, 0xFF8FB1], [7.2, 4, 0xFFD65C]]) umbrella(g, x, z, c, .24);
    label(g, '☕ Кафе', '#FFE3C2', -2.5, 15, 4, 14);
  },
  shop(g, L){
    const S = 0x7FB2FF, tires = (x, z) => { for (let i = 0; i < 3; i++) cyl(g, .55, .35, x, .24 + i * .36, z, 0x2E2B3F); };
    if (L === 1){ pave(g, 10, 10);
      bx(g, 6, 3.4, 7, 0, .24, 1.2, 0x9DB4D3); bx(g, 6.4, .35, 7.4, 0, 3.6, 1.2, S); bx(g, 4, 2.8, .2, 0, .24, -2.35, PC.col.ink);
      bikes(g, 1, 1, 2.8, -3.6, 0, 0, [0xFFD65C]); tires(-3.6, -3.2); icon(g, '🔧', '#D6E8FF', 0, 7.6, 1.2); return; }
    if (L === 2){ pave(g, 20, 10);
      bx(g, 14, 4.6, 8, -1.5, .24, .8, 0xDCE5F0); bx(g, 14.4, .7, 8.4, -1.5, 4.6, .8, S); for (const x of [-5.5, 0]) bx(g, 4, 3.4, .2, x, .24, -3.25, PC.col.ink);
      windows(g, 3.4, 1, 1.2, -3.25, 4); bikes(g, 4, 4, 6.4, -4, 1.1, 0, [0xFFD65C, 0xFF8FB1, 0x7FB2FF]); tires(8, 3);
      label(g, '🔧 Ремонт', '#D6E8FF', -1.5, 10, .8); return; }
    pave(g, 20, 20);
    bx(g, 14, 4.6, 8, -1.5, .24, -4.2, 0xDCE5F0); bx(g, 14.4, .5, 8.4, -1.5, 4.6, -4.2, S); for (const x of [-5.5, 0]) bx(g, 4, 3.4, .2, x, .24, -8.25, PC.col.ink);
    bx(g, 7.4, 3.6, 8, -5, 5, -4.2, 0xDCE5F0); bx(g, 7.8, .45, 8.4, -5, 8.6, -4.2, S); windows(g, 6, 2, 6, -8.25, -5);
    bx(g, 14, 4.2, 7, -1.5, .24, 4.4, 0xC2DCF1); bx(g, 14.4, .45, 7.4, -1.5, 4.4, 4.4, PC.col.rim); bx(g, .2, 3, 3.4, 5.55, .24, 4.4, 0xB8C2CF);
    bikes(g, 5, 5, 6.6, -8.6, 0, 0, [0xFFD65C, 0xFF8FB1, 0x7FB2FF]); tires(8, -3); crates(g, 8, 2.5);
    label(g, '🔧 Ремонт', '#D6E8FF', -3, 13.5, -4, 14);
  },
};
function makeBuilding(p, type, L){
  const fp = TYPES[type].levels[L - 1].fp, fw = fp[0] * PC.cell, fd = fp[1] * PC.cell;
  const g = new T.Group(), inner = new T.Group(); inner.position.set(0, 0, -p.D * PC.cell / 2 + fd / 2); g.add(inner);
  BUILD[type](inner, L); g.position.set(p.cx, .02, p.cz); g.rotation.y = p.th; g.userData.plot = p;
  const bb = new T.Box3(); g.updateMatrixWorld(true); inner.traverse(o => { if (o.isMesh) bb.expandByObject(o); });   // без табличек
  g.userData.h = Math.max(4, bb.max.y); g.userData.fw = fw; g.userData.fd = fd; g.userData.z0 = inner.position.z;
  return g;
}

/* ---------- 4. леса и кран ---------- */
function scaffold(p, fw, fd, h){
  const g = new T.Group(), inner = new T.Group(); inner.position.set(0, 0, -p.D * PC.cell / 2 + fd / 2); g.add(inner);
  const w = fw - 1, d = fd - 1, H = h + 1.2;
  for (let x = -w / 2; x <= w / 2 + .01; x += w / Math.max(1, Math.round(w / 3))) for (const z of [-d / 2, d / 2]) bx(inner, .22, H, .22, x, 0, z, PC.col.scaff);
  for (let z = -d / 2; z <= d / 2 + .01; z += d / Math.max(1, Math.round(d / 3))) for (const x of [-w / 2, w / 2]) bx(inner, .22, H, .22, x, 0, z, PC.col.scaff);
  for (let y = 2; y < H; y += 2.2){ bx(inner, w, .16, .5, 0, y, -d / 2, PC.col.scaff); bx(inner, w, .16, .5, 0, y, d / 2, PC.col.scaff); bx(inner, .5, .16, d, -w / 2, y, 0, PC.col.scaff); bx(inner, .5, .16, d, w / 2, y, 0, PC.col.scaff); }
  const net = new T.Mesh(C.GEO.box, C.toon(PC.col.net, {transparent:true, opacity:.38, depthWrite:false})); net.scale.set(w + .3, H, d + .3); inner.add(net);
  // башенный кран
  const cx = w / 2 + 2.4, cz = d / 2 + 2.4, top = h + 12;
  bx(inner, 1.3, top, 1.3, cx, 0, cz, PC.col.crane); bx(inner, 3, .6, 3, cx, 0, cz, 0x9AA0B1);
  const jib = new T.Group(); jib.position.set(cx, top, cz); inner.add(jib);
  bx(jib, 18, .9, .9, -6, 0, 0, PC.col.crane); bx(jib, 5, .9, .9, 3.5, 0, 0, PC.col.crane); bx(jib, 2, 1.6, 1.4, 5.5, -.7, 0, 0x6E7489); bx(jib, 1.6, 1.6, 1.6, 0, -1.6, 0, PC.col.crane);
  bx(jib, .08, 7, .08, -11, -7, 0, PC.col.ink); bx(jib, .8, .8, .8, -11, -7.6, 0, 0xFF5A1F);
  g.userData.jib = jib;
  const tex = C.canvasTex(256, 112, () => {}), sp = C.sprite(tex, 11, 4.8); sp.position.set(0, h + 6, 0); inner.add(sp); g.userData.timer = {tex, sp};
  g.position.set(p.cx, .02, p.cz); g.rotation.y = p.th;
  return g;
}
function drawTimer(t, left, total){
  const c = t.tex.image, g = c.getContext('2d'), w = c.width; g.clearRect(0, 0, w, c.height);
  g.fillStyle = '#1B1530'; C.rr(g, 4, 8, w - 8, 96, 30); g.fill(); g.fillStyle = '#fff'; C.rr(g, 9, 4, w - 18, 92, 26); g.fill();
  g.fillStyle = '#EEE9F8'; C.rr(g, 24, 66, w - 48, 18, 9); g.fill(); g.fillStyle = '#FFC21A'; C.rr(g, 24, 66, Math.max(18, (w - 48) * (1 - left / total)), 18, 9); g.fill();
  g.fillStyle = '#1B1530'; g.font = '900 40px Rubik, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🏗 ' + Math.ceil(left) + ' с', w / 2, 36);
  t.tex.needsUpdate = true;
}

/* ---------- 5. эффекты: рост, конфетти, «Ур. 2!» ---------- */
const FX = [];
function confetti(x, y, z){ const pc = [0xFF5A1F, 0xFFC21A, 0x14C4A6, 0xFF8FB1, 0x7FB2FF, 0xC9A7FF], g = new T.PlaneGeometry(.7, 1);
  for (let i = 0; i < 46; i++){ const m = new T.Mesh(g, new T.MeshBasicMaterial({color:pc[i % 6], side:T.DoubleSide})); m.position.set(x, y, z); C.scene.add(m);
    FX.push({m, v:new T.Vector3((Math.random() - .5) * 18, 10 + Math.random() * 12, (Math.random() - .5) * 18), life:1.6, spin:Math.random() * 8}); } }
function wideLabel(text, bg){ const fs = 52, w = Math.max(256, Math.ceil(text.length * fs * .62) + 60);
  return C.canvasTex(w, 112, (g) => { g.fillStyle = '#1B1530'; C.rr(g, 4, 8, w - 8, 96, 30); g.fill(); g.fillStyle = bg; C.rr(g, 9, 4, w - 18, 92, 26); g.fill(); g.fillStyle = '#1B1530'; g.font = `900 ${fs}px Rubik, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 52); }); }
function floatText(text, x, y, z){ const tex = wideLabel(text, '#FFE9A8'), k = tex.image.width / 256, s = C.sprite(tex, 12 * k, 5.3); s.material.depthTest = false; s.renderOrder = 20; s.position.set(x, y, z); C.scene.add(s); FX.push({m:s, v:new T.Vector3(0, 5, 0), life:1.8, text:true}); }

/* ---------- 6. стройка ---------- */
const JOBS = [];
function placeOn(p, type, L){
  if (p.busy) return;   // одна стройка на участке за раз
  const lv = TYPES[type].levels[L - 1];
  if (!lv || money < lv.cost || L > maxLevel(p, type) || (p.b ? p.b.type !== type || L !== p.b.L + 1 : L !== 1)) return;   // по порядку, по деньгам, по размеру участка
  money -= lv.cost; updateMoney();
  if (!p.b) C.clearArea((x, z) => inPlot(p, x, z, 1.2));   // расчистка: деревья, кусты, машины
  const next = makeBuilding(p, type, L);
  const sc = scaffold(p, next.userData.fw, next.userData.fd, next.userData.h); built.add(sc);
  JOBS.push({p, type, L, next, sc, t:PC.buildTime});
  p.busy = true; p.pending = {type, L}; paintPlot(p);
}
function finish(j){
  const {p, type, L, next, sc} = j; built.remove(sc);
  if (p.b) built.remove(p.b.g);
  p.b = {type, L, g:next}; p.busy = false; p.pending = null; built.add(next); next.scale.y = .05; FX.push({grow:next, t:0});
  const [x, z] = [p.cx, p.cz]; confetti(x, next.userData.h + 2, z); floatText(L === 1 ? 'Построено!' : 'Ур. ' + L + '!', x, next.userData.h + 8, z);
  if (type === 'cfz') moveCfz(p);
  paintPlot(p); if (sel === p) openSheet(p);
}
function moveCfz(p){ cfzMoved = p; applyCfz(); }
function applyCfz(){
  if (!cfzMoved) return; const G = C.G;
  if (G.cfzMesh){ G.cfzMesh.material = [mat(0x7FB2FF), G.cfzMesh.material[1]]; }   // старый ЦФЗ — обычный магазин
  if (G.cfzRim) G.cfzRim.material = mat(0x7FB2FF);
  if (G.cfzLabel) G.cfzLabel.visible = false;
  if (G.courier){ const p = cfzMoved, c = Math.cos(p.th), s = Math.sin(p.th), lz = -p.D * PC.cell / 2 - 1.5, x = p.cx + lz * s, z = p.cz + lz * c; G.courier.position.set(x, G.courier.position.y, z); G.ring.position.set(x, G.ring.position.y, z); }
}
C.HOOK.build.push(() => {   // смена варианта города — заново расчистить участки и перенести ЦФЗ
  for (const p of PLOTS) if (p.b || p.busy) C.clearArea((x, z) => inPlot(p, x, z, 1.2));
  applyCfz();
});
C.HOOK.frame.push((dt, t) => {
  for (let i = JOBS.length - 1; i >= 0; i--){ const j = JOBS[i]; j.t -= dt; j.sc.userData.jib.rotation.y = Math.sin(t * .8) * 1.2; drawTimer(j.sc.userData.timer, Math.max(0, j.t), PC.buildTime); if (j.t <= 0){ JOBS.splice(i, 1); finish(j); } }
  for (let i = FX.length - 1; i >= 0; i--){ const f = FX[i];
    if (f.grow){ f.t += dt; const k = Math.min(1, f.t / PC.growTime), e = 1 - Math.pow(1 - k, 3); f.grow.scale.y = .05 + (1.08 - .05) * e - (k > .8 ? (k - .8) / .2 * .08 : 0); if (k >= 1){ f.grow.scale.y = 1; FX.splice(i, 1); } continue; }
    f.life -= dt; f.m.position.addScaledVector(f.v, dt);
    if (f.text){ f.m.material.opacity = Math.min(1, f.life); f.m.material.transparent = true; }
    else { f.v.y -= 30 * dt; f.m.rotation.x += f.spin * dt; f.m.rotation.y += f.spin * dt * .7; }
    if (f.life <= 0){ C.scene.remove(f.m); FX.splice(i, 1); }
  }
  if (sel && buildMode && !sel.b){ const a = .45 + Math.sin(t * 6) * .15; cellMesh.material.opacity = a + .1; } else cellMesh.material.opacity = .62;
});

/* ---------- 7. интерфейс ---------- */
const css = document.createElement('style'); css.textContent = `
#bbar{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom,0px));display:flex;gap:8px;align-items:center;z-index:3}
#bbar .pill{display:flex;align-items:center;gap:6px;background:#fff;border:var(--line);border-radius:99px;box-shadow:var(--pop);padding:7px 14px;font:900 16px var(--f);white-space:nowrap}
#bbar button{font:900 16px var(--f);border:var(--line);border-radius:16px;box-shadow:var(--pop);padding:10px 16px;background:var(--accent);color:#fff;cursor:pointer}
#bbar button.on{background:var(--gold);color:var(--ink)}
#sheet{position:absolute;left:0;right:0;bottom:0;max-height:52%;overflow:auto;background:#fff;border-top:var(--line);border-radius:24px 24px 0 0;box-shadow:0 -4px 0 rgba(27,21,48,.12);padding:14px 14px calc(18px + env(safe-area-inset-bottom,0px));transform:translateY(105%);transition:transform .22s ease;z-index:4;font-family:var(--f)}
#sheet.on{transform:none}
.sh-h{display:flex;align-items:center;gap:10px;font-weight:900;font-size:20px}
.sh-h .ic{width:44px;height:44px;border-radius:50%;border:var(--line);display:grid;place-items:center;font-size:24px;flex:none}
.sh-x{margin-left:auto;width:42px;height:42px;border-radius:13px;border:var(--line);box-shadow:0 3px 0 var(--ink);background:#fff;font:900 20px var(--f);cursor:pointer;flex:none}
.sh-sub{color:var(--muted);font-weight:700;font-size:14px;margin:6px 0 12px;line-height:1.35}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.coin{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#FFC21A;border:2px solid #D98E00;color:#7A4B00;font:900 11px var(--f);font-style:normal;margin-right:4px;vertical-align:-3px}
.cb{border:var(--line);border-radius:16px;box-shadow:0 3px 0 var(--ink);padding:10px 12px;background:#fff;text-align:left;cursor:pointer;font-family:var(--f);color:var(--ink)}
.cb:active:not([disabled]){transform:translateY(2px);box-shadow:0 1px 0 var(--ink)}
.cb .ic{font-size:26px} .cb b{display:block;font-size:15px;font-weight:900;margin-top:2px;hyphens:auto;overflow-wrap:anywhere}
.cb small{display:block;color:var(--muted);font-weight:700;font-size:12.5px;margin-top:3px;line-height:1.3}
.cb .pr{margin-top:8px;font-weight:900;font-size:15px;display:flex;justify-content:space-between;gap:6px}
.cb .pr em{font-style:normal;font-size:12px;background:var(--ink);color:#fff;border-radius:7px;padding:1px 6px;align-self:center}
.cb[disabled]{opacity:.42;cursor:default}
.lv{display:flex;gap:6px;margin:4px 0 12px}.lv i{flex:1;max-width:60px;height:12px;border-radius:7px;border:2px solid var(--ink);background:#EEE9F8}.lv i.on{background:var(--gold)}.lv i.lock{background:repeating-linear-gradient(45deg,#EEE9F8 0 4px,#D9D3E8 4px 8px)}
.row2{display:flex;gap:10px;flex-wrap:wrap}.row2 .cb{flex:1 1 220px}
.gbtn2{display:block;width:100%;font:900 16px var(--f);color:#fff;background:var(--good,#2BC46A);border:var(--line);border-radius:14px;box-shadow:var(--pop);padding:12px;margin-top:10px;cursor:pointer}
.gbtn2[disabled]{background:#CFC9DE;color:#7A7393;cursor:default}
.warn{background:#FFF1E9;border:2px solid var(--accent);border-radius:12px;padding:8px 10px;font-weight:800;font-size:13px;margin-top:8px}`;
document.head.appendChild(css);
const bbar = document.createElement('div'); bbar.id = 'bbar'; bbar.innerHTML = `<span class="pill" id="money"></span><button id="bmode">🏗 Стройка</button>`; document.body.appendChild(bbar);
const sheet = document.createElement('div'); sheet.id = 'sheet'; document.body.appendChild(sheet);
function updateMoney(){ document.getElementById('money').innerHTML = '<i class="coin">₽</i>' + fmt(money); }
updateMoney();
const hintEl = document.getElementById('hint'); let hintSaved = '';
document.getElementById('bmode').onclick = () => {
  buildMode = !buildMode; layer.visible = buildMode; document.getElementById('bmode').classList.toggle('on', buildMode);
  document.getElementById('bmode').textContent = buildMode ? '✓ Готово' : '🏗 Стройка';
  if (buildMode){ hintSaved = hintEl.innerHTML; hintEl.innerHTML = `<b>Стройка.</b> Мятные участки — свободны (${PLOTS.length} шт. у ЦФЗ). Нажми на участок, чтобы построить. Размер участка = предел расширения.`; }
  else { hintEl.innerHTML = hintSaved; closeSheet(); }
};
function closeSheet(){ sheet.classList.remove('on'); const p = sel; sel = null; if (p) paintPlot(p); bbar.style.display = ''; }
function openSheet(p){
  const prev = sel; sel = p; if (prev && prev !== p) paintPlot(prev); paintPlot(p); bbar.style.display = 'none';
  const size = `${p.W}×${p.D}`;
  if (p.busy){ const pd = p.pending, ty = TYPES[pd.type]; sheet.innerHTML = head('🏗', '#FFE9A8', `Стройка: ${ty.name} · ур. ${pd.L}`, `${ty.levels[pd.L - 1].text}. Леса и кран — пока идёт таймер, потом здание «вырастет».`); }
  else if (!p.b){
    let h = head('🟩', '#D2FFF6', `Свободный участок · ${size} клетки`, `${p.W * p.D} клеток по 10×10 м. Чем больше участок, тем выше можно развить здание.`);
    h += '<div class="cards">';
    for (const t in TYPES){ const ty = TYPES[t]; if (ty.one && cfzMoved) continue;
      const l1 = ty.levels[0], mx = maxLevel(p, t), fits = mx > 0, rich = money >= l1.cost;
      h += `<button class="cb" data-t="${t}" ${fits && rich ? '' : 'disabled'}><span class="ic">${ty.icon}</span><b>${t === 'cfz' ? 'Перенести ЦФЗ сюда' : ty.name}</b><small>${l1.text}${t === 'cfz' ? '. ' + ty.note : ''}</small>
        <small>${fits ? `Предел участка: ур. ${mx} из ${ty.levels.length}` : `Не влезет: нужно ${l1.fp[0]}×${l1.fp[1]}`}</small><span class="pr"><span><i class="coin">₽</i>${fmt(l1.cost)}</span><em>${l1.fp[0]}×${l1.fp[1]}</em></span></button>`; }
    for (const [ic, nm] of SOON) h += `<button class="cb" disabled><span class="ic">${ic}</span><b>${nm}</b><small>Скоро</small></button>`;
    sheet.innerHTML = h + '</div>';
    sheet.querySelectorAll('.cb[data-t]').forEach(b => b.onclick = () => { placeOn(p, b.dataset.t, 1); openSheet(p); });
  } else {
    const ty = TYPES[p.b.type], L = p.b.L, mx = maxLevel(p, p.b.type), nx = ty.levels[L];
    let h = head(ty.icon, ty.bg, `${ty.name} · ур. ${L}`, ty.levels[L - 1].text + (p.b.type === 'cfz' ? ' · сюда переехал ЦФЗ' : ''));
    h += '<div class="lv">' + ty.levels.map((l, i) => `<i class="${i < L ? 'on' : i >= mx ? 'lock' : ''}" title="ур. ${i + 1}"></i>`).join('') + '</div>';
    if (nx){
      const fits = L + 1 <= mx, rich = money >= nx.cost;
      h += `<div class="cb" style="cursor:default"><b>Ур. ${L + 1}: ${nx.text}</b><small>Здание перестроится · нужно ${nx.fp[0]}×${nx.fp[1]} клеток, участок ${size}</small><span class="pr"><span><i class="coin">₽</i>${fmt(nx.cost)}</span><em>${nx.fp[0]}×${nx.fp[1]}</em></span></div>`;
      if (!fits) h += `<div class="warn">Участок мал: для ур. ${L + 1} нужно ${nx.fp[0]}×${nx.fp[1]}, а здесь ${size}. Это предел расширения на этом месте.</div>`;
      h += `<button class="gbtn2" id="up" ${fits && rich ? '' : 'disabled'}>⬆ Улучшить до ур. ${L + 1}</button>`;
    } else h += `<div class="warn" style="background:#E9FFF4;border-color:#2BC46A">Максимальный уровень 🎉</div>`;
    sheet.innerHTML = h; const up = document.getElementById('up'); if (up) up.onclick = () => { placeOn(p, p.b.type, L + 1); openSheet(p); };
  }
  sheet.querySelector('.sh-x').onclick = closeSheet; sheet.classList.add('on');
}
function head(ic, bg, title, sub){ return `<div class="sh-h"><span class="ic" style="background:${bg}">${ic}</span><span>${title}</span><button class="sh-x">✕</button></div><div class="sh-sub">${sub}</div>`; }

/* нажатие: участок / своё здание / старый ЦФЗ */
const ray = new T.Raycaster(), cv = C.renderer.domElement; let down = null;
cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
cv.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), C.cam);
  const hb = ray.intersectObjects(built.children, true)[0];
  if (hb){ let o = hb.object; while (o && !o.userData.plot) o = o.parent; if (o){ openSheet(o.userData.plot); return; } }
  if (buildMode){ const hc = ray.intersectObject(cellMesh)[0]; if (hc && hc.instanceId != null){ openSheet(cellPlot[hc.instanceId]); return; } }
  if (C.G.cfzMesh && !cfzMoved && ray.intersectObject(C.G.cfzMesh)[0]){
    sheet.innerHTML = head('🏪', '#FFF1E9', 'ЦФЗ · Большая Московская, 104', 'Сейчас ЦФЗ здесь. Чтобы переехать: «🏗 Стройка» → свободный участок → «Перенести ЦФЗ сюда».');
    sheet.querySelector('.sh-x').onclick = closeSheet; sheet.classList.add('on'); bbar.style.display = 'none'; return; }
  if (sheet.classList.contains('on')) closeSheet();
});

window.__plots = {PLOTS, TYPES, PC, place:(id, t, L = 1) => placeOn(PLOTS[id], t, L), open:id => openSheet(PLOTS[id]), toggle:() => document.getElementById('bmode').click(),
  stats:() => ({plots:PLOTS.length, cells:nCells, sizes:PLOTS.reduce((a, p) => (a[p.W + '×' + p.D] = (a[p.W + '×' + p.D] || 0) + 1, a), {})})};
}
if (window.__city) init(); else window.addEventListener('city-ready', init, {once:true});
})();
