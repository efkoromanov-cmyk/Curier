/* Дороги «как в тайкуне» на настоящей карте (пункты Друга 1, 2, 6 от 29.11.2026).
   1. Настоящие улицы (жилые и крупнее) остаются — ширины из игры.
   2. Кривые дворовые проезды и тропинки из OSM убираются.
   3. Вокруг каждого большого дома — плита-тротуар и прямой проезд по осям дома (кольцо); куски кольца у улиц, внутри соседей и поверх чужих проездов отбрасываются.
   4. С улицы во двор — прямой заезд под прямым углом; где он пересекает тротуар — «зебра» и пандусы.
   5. Заехать на тротуар можно только через заезды: у «зебр» и у стоянок «КУРЬЕР» у подъездов (жёлтые полосы). */
window.ROADS = (() => {
'use strict';
const {T, CFG, dseg, proj, inRect, rectAt, obb, grid, pip, dpoly, bbox, area, noise} = TOY;
const STREET = new Set(['primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified','living_street','trunk','trunk_link']);
const RC = {
  side: 3.0,        // тротуар вдоль улиц, м
  plate: 3.5,       // плита вокруг большого дома, м
  plateSmall: 2.2,  // вокруг маленького дома
  drive: 6,         // дворовый проезд, м
  step: 2,          // шаг проверки кольца, м
  minRun: 10,       // кусок проезда короче — не строим
  linkMax: 45,      // заезд с улицы не длиннее, м
  minHouseA: 140,   // дом меньше (м²) — без своего кольца
  lampStep: 32,
};

function build(data, center, R){
  const inR = (x, z, m = 0) => Math.hypot(x - center.x, z - center.z) < R + m;
  /* ---- 1. улицы ---- */
  const streets = data.segs.filter(s => s.cls === 'car' && STREET.has(s.type) && (inR(s.x0, s.z0, 90) || inR(s.x1, s.z1, 90)));
  const gS = grid(20); for (const s of streets) gS.add([Math.min(s.x0, s.x1) - 30, Math.min(s.z0, s.z1) - 30, Math.max(s.x0, s.x1) + 30, Math.max(s.z0, s.z1) + 30], s);
  const nearStreet = (x, z, m) => { for (const s of gS.near(x, z)) if (dseg(x, z, s.x0, s.z0, s.x1, s.z1) < s.w / 2 + m) return s; return null; };
  /* ---- 2. дома ---- */
  const houses = data.B.filter(b => inR(b.cx, b.cz, 50) && b.ring.length >= 3).map(b => {
    const o = obb(b.ring), A = Math.abs(area(b.ring)), big = A >= RC.minHouseA && b.t !== 2 && b.cls !== 'private' && b.t !== 4;
    return {b, o, A, ring:b.ring, big, pl:big ? RC.plate : RC.plateSmall, runs:[]}; });
  const gB = grid(20); for (const h of houses) gB.add(bbox(h.ring, 14), h);
  const inHouse = (x, z, m) => { for (const h of gB.near(x, z)) if (pip(x, z, h.ring) || dpoly(x, z, h.ring) < m) return h; return null; };
  const inPlate = (x, z, m, except) => { for (const h of gB.near(x, z)){ if (h === except || !inRect(h.o, h.pl + m, x, z)) continue;
      if (h.A / (h.o.L * h.o.W) > .82 || pip(x, z, h.ring) || dpoly(x, z, h.ring) < h.pl + m) return h; } return null; };
  /* ---- 3. проезды-кольца вокруг больших домов ---- */
  const drives = [], gD = grid(10);
  const nearDrive = (x, z, owner, d) => { for (const p of gD.near(x, z)) if (p.h !== owner && Math.hypot(p.x - x, p.z - z) < d) return true; return false; };
  const order = houses.filter(h => h.big).sort((a, b) => b.A - a.A);   // большие дома задают проезды первыми
  for (const h of order){
    const c = rectAt(h.o, h.pl + RC.drive / 2), pts = [];
    for (let k = 0; k < 4; k++){
      const a = c[k], b = c[(k + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / RC.step));
      let run = null; const flushRun = () => { if (run && run.length >= 2){ const p0 = run[0], p1 = run[run.length - 1]; if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= RC.minRun){ h.runs.push({x0:p0[0], z0:p0[1], x1:p1[0], z1:p1[1], h, side:k}); pts.push(...run); } } run = null; };
      for (let i = 0; i <= n; i++){
        const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        const ok = inR(x, z, 10) && !inHouse(x, z, RC.drive / 2 + .8) && !nearStreet(x, z, RC.side + RC.drive / 2 + .5) && !inPlate(x, z, RC.drive / 2 - .4, h) && !nearDrive(x, z, h, RC.drive - .3);
        if (ok){ (run = run || []).push([x, z]); } else flushRun();
      }
      flushRun();
    }
    for (const [x, z] of pts) gD.add([x, z, x, z], {x, z, h});
  }
  /* ---- 4. заезды с улицы (прямо, под прямым углом) ---- */
  const links = [];
  const tryLink = (h, cands) => {
    let best = null;
    for (const [px, pz] of cands){
      for (const s of streets){
        const [qx, qz, t] = proj(px, pz, s.x0, s.z0, s.x1, s.z1), d = Math.hypot(px - qx, pz - qz) - s.w / 2;
        if (d < 1 || d > RC.linkMax || t <= .02 || t >= .98) continue;
        const nx = (px - qx) / (d + s.w / 2), nz = (pz - qz) / (d + s.w / 2), sl = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), ux = (s.x1 - s.x0) / sl, uz = (s.z1 - s.z0) / sl;
        if (Math.abs(nx * ux + nz * uz) > .35) continue;   // только под прямым углом к улице
        const ex = qx + nx * s.w / 2, ez = qz + nz * s.w / 2; let clear = true;
        for (let k = 1, n = Math.ceil(d / 1.5); k < n && clear; k++){ const x = px + (ex - px) * k / n, z = pz + (ez - pz) * k / n;
          if (inHouse(x, z, RC.drive / 2 + .3) || inPlate(x, z, -.3, h)) clear = false;
          const o = nearStreet(x, z, RC.drive / 2); if (o && o !== s) clear = false; }
        if (clear && (!best || d < best.d)) best = {d, px, pz, ex, ez, nx, nz, ux, uz, s, h};
      }
    }
    return best;
  };
  for (const h of order){
    if (!h.runs.length) continue;
    const cands = []; for (const r of h.runs) for (const t of [0, .25, .5, .75, 1]) cands.push([r.x0 + (r.x1 - r.x0) * t, r.z0 + (r.z1 - r.z0) * t]);
    const L = tryLink(h, cands);
    if (L && !links.some(o => Math.hypot(o.ex - L.ex, o.ez - L.ez) < 14)) links.push(L);
  }
  /* ---- 5. связность: кольца без выезда на улицу (и не касающиеся соседних) — убрать ---- */
  const runs = order.flatMap(h => h.runs), par = runs.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
  const touch = (a, b) => { for (const t of [0, .5, 1]){ const x = a.x0 + (a.x1 - a.x0) * t, z = a.z0 + (a.z1 - a.z0) * t; if (dseg(x, z, b.x0, b.z0, b.x1, b.z1) < RC.drive * .8) return true; } return false; };
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) if (touch(runs[i], runs[j]) || touch(runs[j], runs[i])) par[find(i)] = find(j);
  const live = new Set();
  for (const L of links) runs.forEach((r, i) => { if (dseg(L.px, L.pz, r.x0, r.z0, r.x1, r.z1) < 1.5) live.add(find(i)); });
  runs.forEach((r, i) => { if (live.has(find(i))) drives.push(r); });
  /* ---- 6. перекрёстки улиц: «зебры» ---- */
  const ends = [];
  for (const s of streets){ ends.push({x:s.x0, z:s.z0, s, o:[s.x1, s.z1]}, {x:s.x1, z:s.z1, s, o:[s.x0, s.z0]}); }
  const junctions = [];
  for (const e of ends){
    if (junctions.some(j => Math.hypot(j.x - e.x, j.z - e.z) < 3)) continue;
    const here = ends.filter(q => Math.hypot(q.x - e.x, q.z - e.z) < 2);
    if (here.length < 3 || !inR(e.x, e.z, 20)) continue;
    const maxW = Math.max(...here.map(q => q.s.w));
    junctions.push({x:e.x, z:e.z, arms:here.map(q => { const L = Math.hypot(q.o[0] - q.x, q.o[1] - q.z); return {dx:(q.o[0] - q.x) / L, dz:(q.o[1] - q.z) / L, w:q.s.w, L}; }), maxW});
  }
  /* ---- 7. стоянки «КУРЬЕР» у подъездов (дверь — из игры) ---- */
  const stops = [];
  for (const h of order){
    const dr = h.b.door; if (!dr) continue;
    let best = null; for (const r of drives){ if (r.h !== h) continue; const [qx, qz] = proj(dr.x, dr.z, r.x0, r.z0, r.x1, r.z1), d = Math.hypot(qx - dr.x, qz - dr.z); if (d < 16 && (!best || d < best.d)) best = {d, qx, qz, r}; }
    if (best){ const L = Math.hypot(best.r.x1 - best.r.x0, best.r.z1 - best.r.z0); stops.push({x:best.qx, z:best.qz, ux:(best.r.x1 - best.r.x0) / L, uz:(best.r.z1 - best.r.z0) / L, door:dr, h}); }
  }
  return {center, R, streets, houses, drives, links, junctions, stops, nearStreet, inHouse, inPlate,
    nearDriveSeg:(x, z, m) => drives.some(r => dseg(x, z, r.x0, r.z0, r.x1, r.z1) < RC.drive / 2 + m) || links.some(l => dseg(x, z, l.px, l.pz, l.ex, l.ez) < RC.drive / 2 + m)};
}

/* ---------- рисование «стало» ---------- */
let stopTex = null;
function draw(kit, net, group, opt = {}){
  const C = CFG, H = C.curbH;
  // улицы: тротуар (поднят на бордюр) + проезжая часть
  for (const s of net.streets) kit.ribbon(s.x0, s.z0, s.x1, s.z1, s.w + 2 * RC.side, 0, H, C.side);
  for (const s of net.streets) kit.ribbon(s.x0, s.z0, s.x1, s.z1, s.w, 0, H + .01, C.asph);
  for (const s of net.streets){ if (s.w < 12) continue; const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx);
    for (let t = 3; t < L - 2; t += 6) kit.put('box', s.x0 + dx * t / L, H + .012, s.z0 + dz * t / L, 2.6, .02, .32, ry, C.lane, 'f'); }
  // плиты вокруг домов (белые, на бордюре)
  // плита повторяет контур дома (у домов буквой «Г» двор внутри остаётся зелёным)
  for (const h of net.houses){ const rect = h.A / (h.o.L * h.o.W) > .82, o = h.o;
    if (rect){ kit.put('box', o.cx, 0, o.cz, o.L + 2 * h.pl, H, o.W + 2 * h.pl, -o.ang, C.plate, 'f'); continue; }
    const p = TOY.offsetRing(h.ring, h.pl), shp = new T.Shape(p.map(([x, z]) => new T.Vector2(x, -z))), g = new T.ExtrudeGeometry(shp, {depth:H, bevelEnabled:false}); g.rotateX(-Math.PI / 2);
    const m = new T.Mesh(g, TOY.mat(C.plate)); m.receiveShadow = true; group.add(m); }
  // дворовые проезды — ниже бордюра (видно кант плиты)
  for (const r of net.drives) kit.ribbon(r.x0, r.z0, r.x1, r.z1, RC.drive, 0, .16, C.drive);
  // заезды: асфальт через тротуар + «зебра» + пандусы-полосы по краям
  for (const L of net.links){
    kit.ribbon(L.px, L.pz, L.ex, L.ez, RC.drive, 0, .16, C.drive);
    const s = L.s, c0x = L.ex + L.nx * (RC.side / 2), c0z = L.ez + L.nz * (RC.side / 2), ry = Math.atan2(-L.nz, L.nx);
    kit.put('box', c0x, 0, c0z, RC.side + .6, H + .02, RC.drive, ry, C.drive, 'f');   // асфальт поверх тротуара — тротуар прерывается
    for (let o = -RC.drive / 2 + .7; o <= RC.drive / 2 - .6; o += 1.15) kit.put('box', c0x + L.ux * o, H + .03, c0z + L.uz * o, RC.side, .02, .55, ry, 0xFFFFFF, 'f');
    for (const sg of [-1, 1]){ const x = c0x + L.ux * sg * (RC.drive / 2 + .35), z = c0z + L.uz * sg * (RC.drive / 2 + .35); kit.put('box', x, H, z, RC.side, .03, .45, ry, C.ramp, 'f');
      const px = L.ex + L.nx * (RC.side + .4) + L.ux * sg * (RC.drive / 2 + 1), pz = L.ez + L.nz * (RC.side + .4) + L.uz * sg * (RC.drive / 2 + 1);   // знак «Пешеходный переход»
      kit.put('box', px, H, pz, .14, 3.2, .14, 0, C.lamp); kit.put('box', px, H + 2.6, pz, .9, .9, .12, ry, 0x2D7FF9); }
  }
  // перекрёстки: «зебры» на каждом луче + жёлтые пандусы на тротуарах у их концов
  for (const j of net.junctions) for (const a of j.arms){
    const off = j.maxW / 2 + RC.side / 2 + 2.2; if (a.L < off + 3) continue;
    const cx = j.x + a.dx * off, cz = j.z + a.dz * off, px = -a.dz, pz = a.dx, ry = Math.atan2(-a.dz, a.dx);
    for (let o = -a.w / 2 + .7; o <= a.w / 2 - .5; o += 1.25) kit.put('box', cx + px * o, H + .012, cz + pz * o, 3.2, .02, .62, ry, 0xFFFFFF, 'f');
    for (const sg of [-1, 1]) kit.put('box', cx + px * sg * (a.w / 2 + .35), H, cz + pz * sg * (a.w / 2 + .35), 3.2, .03, .45, ry, C.ramp, 'f');
  }
  // стоянки «КУРЬЕР» у подъездов: жёлтая разметка на проезде + пандус на плиту
  if (!stopTex) stopTex = TOY.canvasTex(256, 112, g => { g.fillStyle = '#FFC21A'; g.fillRect(0, 0, 256, 112); g.fillStyle = '#1B1530'; g.fillRect(8, 8, 240, 96); g.fillStyle = '#FFC21A'; g.fillRect(14, 14, 228, 84); g.fillStyle = '#1B1530'; g.font = '900 46px Rubik, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('КУРЬЕР', 128, 58); });
  for (const st of net.stops){
    const m = new T.Mesh(new T.PlaneGeometry(5.2, 2.3), new T.MeshBasicMaterial({map:stopTex})); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(-st.uz, st.ux); m.rotation.x = -Math.PI / 2; m.position.set(st.x, .17, st.z); group.add(m);
    const h = st.h, o = h.o, dx = st.door.x - st.x, dz = st.door.z - st.z, L = Math.hypot(dx, dz) || 1, nx = dx / L, nz = dz / L;
    kit.put('box', st.x + nx * (RC.drive / 2 + .3), H, st.z + nz * (RC.drive / 2 + .3), 3.4, .03, .5, Math.atan2(-st.uz, st.ux), C.ramp, 'f');
  }
  // светофоры — из игры, на бордюрах (как в игре: столб в 0,45 м от края проезжей части)
  for (const sg of net.sig || []) for (const d of sg.dirs){ const px = sg.x + d.dx * (d.w / 2 + 2.5) + d.dz * (d.w / 2 + .45), pz = sg.z + d.dz * (d.w / 2 + 2.5) - d.dx * (d.w / 2 + .45);
    kit.put('box', px, H, pz, .26, 4.6, .26, 0, 0x4A4F63); kit.put('box', px, H + 4.1, pz, .6, 1.5, .6, 0, 0x1B1530); kit.put('head', px - d.dx * .32, H + 4.55, pz - d.dz * .32, .45, .45, .45, 0, 0x2BC46A, 'g'); }
  // фонари вдоль улиц (на внешнем краю тротуара)
  for (const s of net.streets){ const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    for (let t = 10, k = 0; t < L - 6; t += RC.lampStep, k++){ const sg = k % 2 ? 1 : -1, off = s.w / 2 + RC.side - .6, x = s.x0 + ux * t - uz * off * sg, z = s.z0 + uz * t + ux * off * sg;
      if (Math.hypot(x - net.center.x, z - net.center.z) < net.R && !net.inHouse(x, z, .8) && !net.nearDriveSeg(x, z, .5)) kit.lamp(x, z, H); } }
  // машины на улицах — немного, без парковок (пункт 9)
  for (const s of net.streets){ const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    for (let t = 12; t < L - 8; t += 48){ if (kit.r() > .45) continue; const sg = kit.r() < .5 ? 1 : -1, off = s.w / 4, x = s.x0 + ux * t + uz * off * sg, z = s.z0 + uz * t - ux * off * sg;
      if (Math.hypot(x - net.center.x, z - net.center.z) < net.R) kit.car(x, z, Math.atan2(uz, ux) + (sg > 0 ? 0 : Math.PI), kit.pick(CFG.cars), H + .01); } }
}
/* ---------- зелень на свободной земле ---------- */
function green(kit, net, dens = .8){
  const {x:cx, z:cz} = net.center, R = net.R, st = 5.4;
  for (let x = cx - R; x <= cx + R; x += st) for (let z = cz - R; z <= cz + R; z += st){
    const jx = x + (TOY.hash2(x * 7, z * 3) - .5) * 3.4, jz = z + (TOY.hash2(x * 5, z * 11) - .5) * 3.4;
    if (Math.hypot(jx - cx, jz - cz) > R + 30) continue;
    const n = noise(jx / 46, jz / 46) * .75 + noise(jx / 13, jz / 13) * .25, thr = 1 - dens * .62;
    const free = m => !net.nearStreet(jx, jz, RC.side + m) && !net.nearDriveSeg(jx, jz, m) && !net.inPlate(jx, jz, m - .5, null) && !net.inHouse(jx, jz, m + 1);
    if (n > thr){ if (free(2.6)) kit.tree(jx, jz, .9 + kit.r() * .45); }
    else if (n > thr - .1){ if (free(1.4)){ kit.bush(jx, jz, 1 + kit.r() * .4); if (kit.r() < .4) kit.flowers(jx + 1.5, jz, 5, 3); } }
    else if (n > thr - .18 && kit.r() < .5 && free(1)) kit.flowers(jx, jz, 6, 4);
  }
}
/* ---------- «было»: дороги игры как есть ---------- */
function drawOld(kit, data, center, R){
  const G = {car:0x5C6276, svc:0x9AA0B1, ped:0xEDE6F2, foot:0xF8F0DE, side:0xDAD6E3};
  const segs = data.segs.filter(s => Math.min(Math.hypot(s.x0 - center.x, s.z0 - center.z), Math.hypot(s.x1 - center.x, s.z1 - center.z)) < R + 40);
  for (const s of segs) if (s.cls === 'car' && s.type !== 'track') kit.ribbon(s.x0, s.z0, s.x1, s.z1, s.w + 2 * 3.6, 0, .05, G.side);
  for (const s of segs) kit.ribbon(s.x0, s.z0, s.x1, s.z1, s.w, 0, s.cls === 'car' ? .07 : s.cls === 'svc' ? .065 : .06, G[s.cls] || G.foot);
  for (const sg of data.sig || []) for (const d of sg.dirs){ const px = sg.x + d.dx * (d.w / 2 + 2.5) + d.dz * (d.w / 2 + .45), pz = sg.z + d.dz * (d.w / 2 + 2.5) - d.dx * (d.w / 2 + .45);
    kit.put('box', px, 0, pz, .24, 4.6, .24, 0, 0x4A4F63); kit.put('box', px, 4.1, pz, .5, 1.3, .5, 0, 0x1B1530); }
}
return {RC, STREET, build, draw, green, drawOld};
})();
