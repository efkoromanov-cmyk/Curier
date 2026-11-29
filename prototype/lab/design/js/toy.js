/* Стиль «тайкун» для «Курьера» — общий набор для образцов и переноса в игру.
   Все цвета и размеры — в TOY.CFG. Пропорции предметов — из старой игры (reference/original_game.html). */
window.TOY = (() => {
'use strict';
const T = THREE;
const CFG = {
  sky: 0x86CDF2, sun: {color:0xfff1dc, k:.7, dir:[-24.8, 60, 22]}, hemi: {sky:0xffffff, gnd:0x6b7480, k:.7},
  ground: 0x9EDB7C, forest: 0x76BE78,
  asph: 0x6E7489, drive: 0x7C8297, side: 0xEFEAF4, plate: 0xF6F2F8, curbH: .25, lane: 0xFFF3C4, ramp: 0xFFD65C, stop: 0xFFC21A,
  walls: [0xF6EBDD, 0xFBE1D2, 0xF7D4B4, 0xDCE8F4, 0xDDEEDF, 0xF3DFF1, 0xFFF0B8, 0xE4DBFF],
  roofs: [0xC98B62, 0xF59BC5, 0x5DCB7A, 0x7F93DB, 0xF2876A, 0xF6B24E, 0x5DB8A2, 0xB38BFF],
  pyrRoofs: [0xF26F5C, 0xE68C4E, 0x7F93DB, 0xCB72AC, 0x5DB8A2], doors: [0x8A5A44, 0x4D6FB0, 0xC9504D, 0x3E8E6E, 0x9A6AC4],
  greens: [0x6CC46A, 0x5BBB62, 0x86D16C, 0x4FB06C], lightg: [0x9DE281, 0xB6EA8F, 0xA8E07A], flowers: [0xFF8FB1, 0xFFD65C, 0xFFFFFF, 0xC9A7FF, 0xFF9F6B],
  cars: [0xFF8A8A, 0x7FB2FF, 0xFFD66B, 0x8EDB8A, 0xF8F8F8, 0xC4A2FF, 0xFFB070, 0x6FDCCB],
  shirts: [0xFF8FB1, 0x7FB2FF, 0xFFD65C, 0x8EDB8A, 0xC9A7FF, 0xFF9F6B, 0x6FDCCB], skins: [0xFFD9B8, 0xF2C29B, 0xD9A07A, 0xA8704E, 0xFFE3CC],
  brand: 0xFF5A1F, wood: 0x9A6A45, lamp: 0x4A4466, rim: 0xF7F5FA, cream: 0xFFF8EE, glass: 0xCFEAFF, ink: 0x2E3A5A, floor: 3,
  K: {tree:3.3, car:2.1, ped:2.4, lamp:2.6, bush:3.0},   // 1 ед. старой игры → метры (предметы крупнее «правды», как в тайкуне)
};
const ICON = {cafe:['☕','#FFE3C2','food'], fast_food:['🍔','#FFE3C2','food'], restaurant:['🍽️','#FFE3C2','food'], bakery:['🥐','#FFE3C2','food'], bar:['🍺','#FFE3C2','food'],
  supermarket:['🛒','#D6E8FF','shop'], convenience:['🏪','#D6E8FF','shop'], clothes:['👕','#D6E8FF','shop'], alcohol:['🍷','#D6E8FF','shop'], florist:['💐','#D6E8FF','shop'], pet:['🐾','#D6E8FF','shop'], stationery:['✏️','#D6E8FF','shop'],
  pharmacy:['💊','#FFD6DE','med'], dentist:['🦷','#FFD6DE','med'], doctors:['🩺','#FFD6DE','med'], chemist:['🧴','#FFD6DE','med'],
  bank:['🏦','#D9F5E6','svc'], hairdresser:['💇','#EBD9FF','svc'], beauty:['💅','#EBD9FF','svc'], post_office:['📮','#EBD9FF','svc'], outpost:['📦','#EBD9FF','svc']};
const CAT = {food:{roof:0xC98B62, awn:'#C98B62'}, shop:{roof:0x7F93DB, awn:'#7F93DB'}, med:{roof:0x5DCB7A, awn:'#3FBF7F'}, svc:{roof:0xB38BFF, awn:'#B38BFF'}};

/* ---------- утилиты ---------- */
function mulberry(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(i, j){ let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, z){ const i = Math.floor(x), j = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(z - j);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
let GRAD = null; const MAT = {};
function toon(c, ex){ if (!GRAD){ GRAD = new T.DataTexture(new Uint8Array([120,120,120, 200,200,200, 255,255,255]), 3, 1, T.RGBFormat); GRAD.minFilter = GRAD.magFilter = T.NearestFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true; }
  return new T.MeshToonMaterial(Object.assign({color:c, gradientMap:GRAD}, ex || {})); }
const mat = c => MAT[c] || (MAT[c] = toon(c));
const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t).getHex();
function canvasTex(w, h, draw){ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; }
function rr(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
function iconTex(emoji, bg){ return canvasTex(128, 128, g => { g.fillStyle = '#1B1530'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = bg || '#fff'; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill(); g.font = `64px ${EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 64, 70); }); }
function labelTex(text, bg, fs = 52){ const w = Math.max(160, Math.ceil(text.length * fs * .6) + 56);
  return canvasTex(w, 112, (g) => { g.fillStyle = '#1B1530'; rr(g, 4, 8, w - 8, 96, 30); g.fill(); g.fillStyle = bg; rr(g, 9, 4, w - 18, 92, 26); g.fill(); g.fillStyle = '#1B1530'; g.font = `900 ${fs}px Rubik, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 52); }); }
function sprite(tex, h){ const s = new T.Sprite(new T.SpriteMaterial({map:tex, transparent:true})); s.scale.set(h * tex.image.width / tex.image.height, h, 1); s.renderOrder = 5; return s; }
function stripeTex(hex){ return canvasTex(128, 16, g => { for (let i = 0; i < 8; i++){ g.fillStyle = i % 2 ? '#FFFFFF' : hex; g.fillRect(i * 16, 0, 16, 16); } }); }
// окна «как сейчас» (текстура старой игры: шторы, цветы)
function winOld(){ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = mulberry(5);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); const CUR = ['#FFB3C1','#FFE08A','#B8E6C9','#C9C2FF'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++){ const x = i * 32 + 6, y = j * 32 + 6, w = 20, h = 17;
    g.fillStyle = '#ECEAF2'; rr(g, x - 2, y - 2, w + 4, h + 7, 6); g.fill(); g.fillStyle = '#6E9CC8'; rr(g, x, y, w, h, 5); g.fill();
    if (r() < .35){ g.fillStyle = CUR[Math.floor(r() * 4)]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8, y); g.lineTo(x, y + h); g.fill(); g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w - 8, y); g.lineTo(x + w, y + h); g.fill(); } }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
// окна «минимализм»: ровная сетка, светлая рама, голубое стекло, без штор
function winMin(){ const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++){ const x = i * 32 + 8, y = j * 32 + 7, w = 16, h = 16;
    g.fillStyle = '#E2DDE8'; g.fillRect(x - 2, y + h, w + 4, 3);
    g.fillStyle = '#7FB4DA'; rr(g, x, y, w, h, 3); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 3, y + 2, 3, h - 4); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }

/* ---------- геометрия на плоскости (x, z) ---------- */
const ringOf = flat => { const a = []; for (let i = 0; i < flat.length; i += 2) a.push([flat[i], -flat[i + 1]]); return a; };
function area(p){ let s = 0; for (let i = 0; i < p.length; i++){ const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
function bbox(p, m = 0){ let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p){ a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a - m, b - m, c + m, d + m]; }
function pip(x, z, p){ let ins = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++){ const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) ins = !ins; } return ins; }
function dseg(px, pz, ax, az, bx, bz){ const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; let t = ((px - ax) * dx + (pz - az) * dz) / L; t = Math.max(0, Math.min(1, t)); return Math.hypot(ax + t * dx - px, az + t * dz - pz); }
function proj(px, pz, ax, az, bx, bz){ const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; let t = ((px - ax) * dx + (pz - az) * dz) / L; t = Math.max(0, Math.min(1, t)); return [ax + t * dx, az + t * dz, t]; }
function dpoly(x, z, p){ let d = 1e9; for (let i = 0; i < p.length; i++){ const a = p[i], b = p[(i + 1) % p.length]; d = Math.min(d, dseg(x, z, a[0], a[1], b[0], b[1])); } return d; }
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
function offsetRing(p, d){ const s = Math.sign(area(p)) || 1, n = p.length, out = [];
  for (let i = 0; i < n; i++){ const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = norm2(b[1] - a[1], a[0] - b[0]), n2 = norm2(c[1] - b[1], b[0] - c[0]);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = Math.min(2.5, 1 / Math.max(.3, mx * n1[0] + mz * n1[1])); out.push([b[0] - s * mx * d * k, b[1] - s * mz * d * k]); }
  return out; }
function obb(p){ let best = null;   // прямоугольник наименьшей площади вокруг контура
  for (let i = 0; i < p.length; i++){ const a = p[i], b = p[(i + 1) % p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .5) continue;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(ang), s = Math.sin(ang); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const q of p){ const u = q[0] * c + q[1] * s, v = -q[0] * s + q[1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A){ const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; best = {A, ang, L:u1 - u0, W:v1 - v0, cx:cu * c - cv * s, cz:cu * s + cv * c}; } }
  if (!best){ const bb = bbox(p); best = {A:0, ang:0, L:bb[2] - bb[0], W:bb[3] - bb[1], cx:(bb[0] + bb[2]) / 2, cz:(bb[1] + bb[3]) / 2}; }
  if (best.W > best.L){ const t = best.L; best.L = best.W; best.W = t; best.ang += Math.PI / 2; }   // L — длинная сторона
  best.ux = Math.cos(best.ang); best.uz = Math.sin(best.ang); return best; }
const rectAt = (o, e, k = 0) => { const hl = o.L / 2 + e, hw = o.W / 2 + e + k, ux = o.ux, uz = o.uz, vx = -uz, vz = ux; return [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([a, b]) => [o.cx + ux * a + vx * b, o.cz + uz * a + vz * b]); };
const inRect = (o, e, x, z) => { const dx = x - o.cx, dz = z - o.cz, u = dx * o.ux + dz * o.uz, v = -dx * o.uz + dz * o.ux; return Math.abs(u) <= o.L / 2 + e && Math.abs(v) <= o.W / 2 + e; };
function grid(cell){ const m = new Map(), key = (i, j) => i * 100003 + j;
  return { add(bb, it){ for (let i = Math.floor(bb[0] / cell); i <= Math.floor(bb[2] / cell); i++) for (let j = Math.floor(bb[1] / cell); j <= Math.floor(bb[3] / cell); j++){ const k = key(i, j); let a = m.get(k); if (!a) m.set(k, a = []); a.push(it); } },
           near(x, z){ return m.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []; } }; }

/* ---------- массовые предметы: InstancedMesh по видам ---------- */
const GEO = {
  box: new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), cyl: new T.CylinderGeometry(.5, .5, 1, 18).translate(0, .5, 0),
  body: new T.CylinderGeometry(.5, .42, 1, 10).translate(0, .5, 0), ball: new T.IcosahedronGeometry(.5, 2).translate(0, .5, 0),
  crown: new T.ConeGeometry(.5, 1, 8).translate(0, .5, 0), dot: new T.SphereGeometry(.5, 6, 4).translate(0, .5, 0),
  head: new T.SphereGeometry(.5, 12, 10).translate(0, .5, 0), pyr: new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0),
  wheel: new T.CylinderGeometry(.5, .5, 1, 14).rotateX(Math.PI / 2).translate(0, .5, 0), umb: new T.ConeGeometry(.5, 1, 10).translate(0, .5, 0),
  wedge: (() => { const g = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > .5 && p.getZ(i) < 0) p.setY(i, 0); p.needsUpdate = true; g.computeVertexNormals(); return g; })(),   // пандус: высота растёт к +z
};
class Kit {
  constructor(group, seed = 20261129){ this.g = group; this.I = {}; this.rnd = mulberry(seed); }
  r(){ return this.rnd(); } pick(a){ return a[Math.floor(this.rnd() * a.length)]; }
  put(geo, x, y, z, sx, sy, sz, ry, c, mode = 's'){ const k = geo + '|' + mode; (this.I[k] = this.I[k] || []).push([x, y, z, sx, sy, sz, ry || 0, c]); }   // mode: s — тень, f — плоское, g — светится
  flush(){ const col = new T.Color(), d = new T.Object3D(); let n = 0;
    for (const k in this.I){ const [geo, mode] = k.split('|'), list = this.I[k];
      const m = new T.InstancedMesh(GEO[geo], mode === 'g' ? new T.MeshBasicMaterial({color:0xffffff}) : toon(0xffffff), list.length);
      m.castShadow = mode === 's'; m.receiveShadow = mode !== 'g';
      list.forEach((e, i) => { d.position.set(e[0], e[1], e[2]); d.rotation.set(0, e[6], 0); d.scale.set(e[3], e[4], e[5]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col.setHex(e[7])); });
      this.g.add(m); n += list.length; }
    this.I = {}; return n; }
  // лента (дорога, тротуар) из коробки + скруглённые концы
  ribbon(ax, az, bx, bz, w, y, h, c, ends = true){ const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < .01) return;
    this.put('box', (ax + bx) / 2, y, (az + bz) / 2, L, h, w, Math.atan2(-dz, dx), c, 'f');
    if (ends){ this.put('cyl', ax, y, az, w, h, w, 0, c, 'f'); this.put('cyl', bx, y, bz, w, h, w, 0, c, 'f'); } }
  tree(x, z, s = 1, y0 = 0){ const k = CFG.K.tree * s;
    if (this.r() < .65){ this.put('box', x, y0, z, .24 * k, .9 * k, .24 * k, 0, CFG.wood); this.put('ball', x, y0 + .7 * k, z, 1.35 * k, 1.2 * k, 1.35 * k, 0, this.pick(CFG.greens));
      if (this.r() < .55) this.put('ball', x + .12 * k, y0 + 1.55 * k, z - .1 * k, .82 * k, .72 * k, .82 * k, 0, this.pick(CFG.lightg)); }
    else { this.put('box', x, y0, z, .24 * k, .6 * k, .24 * k, 0, CFG.wood); this.put('crown', x, y0 + .45 * k, z, 1.55 * k, 1.4 * k, 1.55 * k, 0, this.pick(CFG.greens)); this.put('crown', x, y0 + 1.25 * k, z, 1.1 * k, 1.2 * k, 1.1 * k, 0, this.pick(CFG.greens)); } }
  bush(x, z, s = 1, y0 = 0){ const k = CFG.K.bush * s; this.put('ball', x, y0, z, .75 * k, .55 * k, .75 * k, this.r() * 3, this.pick(CFG.greens)); }
  flowers(x, z, n = 5, sp = 3.6, y0 = 0){ for (let i = 0; i < n; i++) this.put('dot', x + (this.r() - .5) * sp, y0, z + (this.r() - .5) * sp, .6, .6, .6, 0, this.pick(CFG.flowers), 'f'); }
  lamp(x, z, y0 = 0){ const k = CFG.K.lamp; this.put('box', x, y0, z, .13 * k, 3.2 * k, .13 * k, 0, CFG.lamp); this.put('head', x, y0 + 3.01 * k, z, .68 * k, .68 * k, .68 * k, 0, 0xFFF2C2, 'g'); this.put('crown', x, y0 + 3.57 * k, z, .84 * k, .3 * k, .84 * k, 0, CFG.lamp); }
  person(x, z, y0 = 0){ const k = CFG.K.ped; this.put('body', x, y0, z, .42 * k, .66 * k, .42 * k, 0, this.pick(CFG.shirts)); this.put('head', x, y0 + .66 * k, z, .52 * k, .52 * k, .52 * k, 0, this.pick(CFG.skins)); }
  car(x, z, ang, c, y0 = 0){ const k = CFG.K.car, cs = Math.cos(ang), sn = Math.sin(ang), ry = -ang, at = (lx, lz) => [x + (lx * cs - lz * sn) * k, z + (lx * sn + lz * cs) * k];
    let q = at(0, 0); this.put('box', q[0], y0 + .31 * k, q[1], 2.5 * k, .62 * k, 1.35 * k, ry, c);
    q = at(-.15, 0); this.put('box', q[0], y0 + .88 * k, q[1], 1.35 * k, .5 * k, 1.2 * k, ry, 0xD8EEFF); this.put('box', q[0], y0 + 1.36 * k, q[1], 1.45 * k, .12 * k, 1.3 * k, ry, c);
    for (const lx of [.78, -.78]) for (const lz of [.6, -.6]){ q = at(lx, lz); this.put('wheel', q[0], y0 + .01 * k, q[1], .62 * k, .62 * k, .26 * k, ry, 0x2E2B3F); } }
}
return {T, CFG, ICON, CAT, mulberry, hash2, noise, toon, mat, mix, canvasTex, rr, iconTex, labelTex, sprite, stripeTex, winOld, winMin,
  ringOf, area, bbox, pip, dseg, proj, dpoly, offsetRing, obb, rectAt, inRect, grid, GEO, Kit};
})();
