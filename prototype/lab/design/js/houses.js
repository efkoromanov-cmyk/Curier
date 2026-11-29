/* Дома «как в тайкуне» (пункт Друга 3 от 29.11.2026): минимализм, светлые стены, цветные плоские крыши, чистые окна.
   Для курьера (пункт 5): у подъезда — дверь, козырёк и номер дома табличкой.
   Длинные дома — два варианта: «цельные» (одна крыша) и «по секциям» (секции своего цвета с белыми лопатками). */
window.HOUSES = (() => {
'use strict';
const {T, CFG, toon, mat, mix, offsetRing, obb, labelTex, iconTex, sprite, stripeTex, winOld, winMin, pip, dpoly, dseg, ICON, CAT, hash2} = TOY;
const HC = {
  winW: 3.3, floor: 3,       // окно — на 3,3 м по ширине и на этаж
  roofOver: .45, roofT: .7,  // свес и толщина цветной крыши
  plinth: 1.0,               // белый цоколь
  longL: 45, rectK: .82,     // «длинный прямоугольный» дом — для секций
  secLen: 22,                // длина секции
};
const W_MIN = winMin(), W_OLD = winOld(); W_MIN.repeat.set(1 / (4 * HC.winW), 1 / (4 * HC.floor)); W_OLD.repeat.set(1 / 12, 1 / 12);
const MC = {};
const wallMat = (c, tex) => MC[c + '|' + tex.uuid] || (MC[c + '|' + tex.uuid] = toon(c, {map:tex}));
function extrude(p, h, y0){ const s = new T.Shape(p.map(([x, z]) => new T.Vector2(x, -z))); const g = new T.ExtrudeGeometry(s, {depth:h, bevelEnabled:false}); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g; }
const houseNo = a => { const m = /(\d+[\dа-яА-Я\/]*(?:\s*к\s*\d+)?)\s*$/.exec(a || ''); return m ? m[1].replace(/\s+/g, ' ') : ''; };
function nearestEdge(ring, x, z){ let best = null; for (let i = 0; i < ring.length; i++){ const a = ring[i], b = ring[(i + 1) % ring.length], d = dseg(x, z, a[0], a[1], b[0], b[1]); if (!best || d < best.d) best = {d, a, b}; } return best; }
function onFacade(ring, x, z){   // точка на стене + наружная нормаль + направление стены
  const e = nearestEdge(ring, x, z), dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
  let t = (x - e.a[0]) * tx + (z - e.a[1]) * tz; t = Math.max(1.2, Math.min(L - 1.2, t));
  const fx = e.a[0] + tx * t, fz = e.a[1] + tz * t; let nx = tz, nz = -tx; if (pip(fx + nx * .6, fz + nz * .6, ring)){ nx = -nx; nz = -nz; }
  return {fx, fz, nx, nz, tx, tz, ang:Math.atan2(tz, tx)}; }

function draw(kit, group, net, data, mode, opt = {}){
  const isNew = mode === 'new', H = isNew ? CFG.curbH : 0, cfzI = data.cfz;
  const poiIn = h => data.pois.find(p => pip(p.x, p.z, h.ring) || dpoly(p.x, p.z, h.ring) < 5);
  for (const h of net.houses){
    const b = h.b, ring = h.ring, o = h.o, hgt = Math.max(1, b.fl) * HC.floor, seed = hash2(b.i, 7), pick = a => a[Math.floor(seed * a.length) % a.length];
    const isCfz = b.i === cfzI, poi = poiIn(h), shop = isCfz || b.t === 5 || (poi && b.fl <= 2);
    /* ---- было: как в игре сейчас ---- */
    if (!isNew){
      const m = new T.Mesh(extrude(ring, b.h || hgt, 0), [toon(isCfz ? 0xFFFFFF : b.roof), wallMat(isCfz ? CFG.brand : b.color, W_OLD)]); m.castShadow = m.receiveShadow = true; group.add(m);
      if (isCfz){ const s = sprite(labelTex('🏪 ЦФЗ', '#FFF1E9'), 5.5); s.position.set(b.cx, (b.h || hgt) + 9, b.cz); group.add(s); }
      continue;
    }
    /* ---- стало ---- */
    if (!h.big && (b.t === 2 || b.cls === 'private' || h.A < 90)){   // частный дом / будка: коробка + пирамида (как в старой игре)
      const hh = Math.max(3.4, b.fl * HC.floor), ry = -o.ang;
      if (b.t === 4){ kit.put('box', o.cx, H, o.cz, o.L, 2.8, o.W, ry, 0xC2CFE0); kit.put('box', o.cx, H + 2.8, o.cz, o.L + .3, .3, o.W + .3, ry, 0x9DB4D3); continue; }
      kit.put('box', o.cx, H, o.cz, o.L, hh, o.W, ry, pick(CFG.walls));
      kit.put('pyr', o.cx, H + hh, o.cz, o.L * .8, Math.max(2.4, Math.min(o.L, o.W) * .42), o.W * .8, ry, pick(CFG.pyrRoofs));
      kit.put('box', o.cx + o.ux * o.L * .22, H + hh, o.cz + o.uz * o.L * .22, .8, 2.4, .8, ry, 0xD9826B);
      const f = onFacade(ring, b.door ? b.door.x : o.cx + 50, b.door ? b.door.z : o.cz + 50);
      kit.put('box', f.fx + f.nx * .1, H, f.fz + f.nz * .1, 1.3, 2.2, .2, -f.ang, pick(CFG.doors));
      numberSign(group, b, f, H + 3.4, 2.2);
      continue;
    }
    const roofC = isCfz ? CFG.brand : shop ? (CAT[(ICON[poi && poi.k] || [0, 0, 'shop'])[2]] || CAT.shop).roof : pick(CFG.roofs);
    const wallC = shop ? CFG.cream : pick(CFG.walls);
    const rectish = h.A / (o.L * o.W) > HC.rectK;
    if (opt.long === 'sections' && !shop && rectish && o.L > HC.longL){
      /* секции: каждая своего цвета, между ними белые лопатки */
      const n = Math.max(2, Math.round(o.L / HC.secLen)), sl = o.L / n, ry = -o.ang, pal = CFG.walls, rpal = CFG.roofs, k0 = Math.floor(seed * 8);
      for (let i = 0; i < n; i++){
        const u = -o.L / 2 + sl * (i + .5), x = o.cx + o.ux * u, z = o.cz + o.uz * u, wc = pal[(k0 + i * 3) % pal.length], rc = rpal[(k0 + i * 3) % rpal.length];
        const tex = W_MIN.clone(); tex.needsUpdate = true; tex.repeat.set(sl / (4 * HC.winW), hgt / (4 * HC.floor));
        const mw = toon(wc, {map:tex}), m = new T.Mesh(TOY.GEO.box, mw); m.scale.set(sl, hgt, o.W); m.position.set(x, H, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; group.add(m);
        kit.put('box', x, H + hgt - .2, z, sl + .1, HC.roofT, o.W + 2 * HC.roofOver, ry, rc);
        kit.put('box', x, H, z, sl + .05, HC.plinth, o.W + .24, ry, 0xEDE9F2);
      }
      for (let i = 1; i < n; i++){ const u = -o.L / 2 + sl * i; kit.put('box', o.cx + o.ux * u, H, o.cz + o.uz * u, .8, hgt + HC.roofT, o.W + 2 * HC.roofOver + .1, ry, CFG.rim); }
    } else {
      /* цельный: стены одного цвета + цветная плоская крыша со свесом + белый цоколь */
      const m = new T.Mesh(extrude(ring, hgt, H), [mat(roofC), shop ? mat(wallC) : wallMat(wallC, W_MIN)]); m.castShadow = m.receiveShadow = true; group.add(m);
      const rf = new T.Mesh(extrude(offsetRing(ring, HC.roofOver), HC.roofT, H + hgt - .2), [mat(roofC), mat(mix(roofC, 0x1B1530, .18))]); rf.castShadow = true; rf.receiveShadow = true; group.add(rf);
      const pl = new T.Mesh(extrude(offsetRing(ring, .12), HC.plinth, H), mat(0xEDE9F2)); pl.receiveShadow = true; group.add(pl);
      if (shop){ const sh = new T.Mesh(extrude(offsetRing(ring, .06), 1.8, H + .9), mat(CFG.glass)); group.add(sh); }
    }
    // крыша: пара вентблоков (минимум деталей)
    if (!shop) for (let k = 0; k < Math.min(3, Math.round(o.L / 25)); k++){ const u = (k - (Math.min(3, Math.round(o.L / 25)) - 1) / 2) * 18; kit.put('box', o.cx + o.ux * u, H + hgt + .5, o.cz + o.uz * u, 2, 1.3, 1.6, -o.ang, 0xE4E0EA); }
    // подъезд (дверь из игры) + козырёк + номер дома
    const dp = b.door || {x:o.cx - o.uz * 40, z:o.cz + o.ux * 40}, f = onFacade(ring, dp.x, dp.z);
    kit.put('box', f.fx + f.nx * .12, H, f.fz + f.nz * .12, 1.9, 2.7, .3, -f.ang, isCfz ? CFG.ink : pick(CFG.doors));
    kit.put('box', f.fx + f.nx * .8, H + 3.1, f.fz + f.nz * .8, 3, .28, 1.6, -f.ang, CFG.rim);
    if (shop){   // полосатая маркиза + значок
      const cat = poi ? (ICON[poi.k] || [0, 0, 'shop'])[2] : 'shop', tex = stripeTex((CAT[cat] || CAT.shop).awn), w = Math.min(10, nearestEdgeLen(ring, f) - 1);
      tex.wrapS = T.RepeatWrapping; tex.repeat.set(w / 3, 1);
      const a = new T.Mesh(new T.BoxGeometry(w, .2, 1.8), toon(0xffffff, {map:tex}));
      a.position.set(f.fx + f.nx * .9, H + 3.5, f.fz + f.nz * .9); a.rotation.order = 'YXZ'; a.rotation.y = Math.atan2(f.nx, f.nz); a.rotation.x = .38; a.castShadow = true; group.add(a);   // наклон «от стены»
      if (!isCfz && poi){ const [emo, bg] = ICON[poi.k] || ['🏪', '#fff']; const s = sprite(iconTex(emo, bg), 8); s.position.set(b.cx, H + hgt + 6, b.cz); group.add(s); }
    }
    if (isCfz){
      const s = sprite(labelTex('🏪 ЦФЗ', '#FFF1E9'), 6); s.position.set(b.cx, H + hgt + 10, b.cz); group.add(s);
      const beam = new T.Mesh(new T.CylinderGeometry(4.5, 4.5, 40, 24, 1, true), new T.MeshBasicMaterial({color:CFG.brand, transparent:true, opacity:.16, depthWrite:false, side:T.DoubleSide})); beam.position.set(b.cx, H + hgt + 20, b.cz); group.add(beam);
    } else numberSign(group, b, f, H + 4.6, 2.6);
  }
}
function nearestEdgeLen(ring, f){ const e = nearestEdge(ring, f.fx, f.fz); return Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); }
const NUMTEX = {};
function numberSign(group, b, f, y, hgt){   // табличка с номером дома над подъездом
  const no = houseNo(b.addr); if (!no) return;
  const tex = NUMTEX[no] || (NUMTEX[no] = labelTex(no, '#FFFFFF', 56)), s = sprite(tex, hgt * 1.35); s.position.set(f.fx + f.nx * 1.2, y, f.fz + f.nz * 1.2); group.add(s);
}
return {HC, draw, houseNo};
})();
