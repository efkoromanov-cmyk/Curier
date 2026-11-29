/* Данные города — из ЗАПУЩЕННОЙ игры (prototype/index.html), а не из сырых OSM.
   Правило Друга 29.11.2026: образец показывает то, что сейчас в игре (дома уже отодвинуты от дорог, светофоры на бордюрах, ЦФЗ там, где его поставил админ).
   Игра грузится в скрытом окне и НЕ запускается («Играть» не нажимается) — сохранение courier-torg-save-v1 не трогается. */
window.loadGameData = (src = '../../index.html', timeout = 90000) => new Promise((resolve, reject) => {
  const f = document.createElement('iframe');
  f.src = src; f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:absolute;left:-9999px;top:0;width:480px;height:360px;border:0';
  document.body.appendChild(f);
  const t0 = performance.now();
  const tick = () => {
    let w;
    try { w = f.contentWindow; if (!w.__dbg || !w.document.getElementById('loading').hidden) throw 0; }
    catch (e){ if (performance.now() - t0 > timeout) return reject(new Error('игра не загрузилась')); return setTimeout(tick, 250); }
    const d = w.__dbg(), G = d.G;
    const pairs = flat => { const a = []; for (let i = 0; i < flat.length; i += 2) a.push([flat[i], -flat[i + 1]]); return a; };
    const data = {
      B: d.B.map(b => ({i:b.i, ring:pairs(b.p), cx:b.cx, cz:b.cz, fl:b.fl, h:b.h, t:b.t, cls:b.cls, addr:b.addr || '', name:b.name || '', color:b.color, roof:b.roof,
        door:b.pdoor ? {x:b.pdoor.x, z:b.pdoor.z} : null})),
      segs: G.roadSegs.map(s => ({x0:s.x0, z0:s.z0, x1:s.x1, z1:s.z1, w:s.w, cls:s.cls, type:s.type, name:s.name, ri:s.ri})),
      sig: d.SIG.map(s => { const N = d.NAV.nodes[s.node]; return {x:N.x, z:N.z, dirs:s.dirs.map(q => ({dx:q.dx, dz:q.dz, w:q.w}))}; }),
      pois: (G.pois || []).map(p => ({k:p.k, name:p.name, x:p.x, z:p.z})),
      cfz: d.admin.cfz, entry: {x:G.cfzEntry.x, z:G.cfzEntry.z},
      game: {zoom:d.zoom, curbO:.45, sideW:3.6},
    };
    f.remove();   // игра больше не нужна — не тратим процессор
    resolve(data);
  };
  tick();
});
