  const ground = new T.Mesh(new T.PlaneGeometry(WX + 3000, WZ + 3000), lam(0x84C56C));
  ground.rotation.x = -Math.PI / 2; ground.position.set(WX / 2, -.06, WZ / 2); ground.receiveShadow = true; sc.add(ground);
  /* вода и парки (OSM) */
  const areaMat = {w:lam(0x7CC4F0), p:lam(0x86CC74), g:lam(0x93D27C), f:lam(0x6FB866)};
  for (const A of AREAS){
    if (A.pts.length < 3) continue;
    const sh = new T.Shape(A.pts.map(([x, z]) => new T.Vector2(x, -z)));
    const m = new T.Mesh(new T.ShapeGeometry(sh), areaMat[A.k] || areaMat.g);
    m.rotation.x = -Math.PI / 2; m.position.y = A.k === 'w' ? -.035 : -.045; m.receiveShadow = true; sc.add(m);
  }
  /* треугольники в одну сетку */
  const mesh = (tris, color, y0) => {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(tris, 3)); g.computeVertexNormals();
    const m = new T.Mesh(g, lam(color, {side:T.DoubleSide})); m.receiveShadow = true; sc.add(m); return m;
  };
  const strip = (out, A, B, y) => {      /* полоса между двумя ломаными с одинаковым числом точек */
    for (let i = 1; i < A.length; i++){ const a0 = A[i - 1], a1 = A[i], b0 = B[i - 1], b1 = B[i];
      out.push(a0[0], y, a0[1], b0[0], y, b0[1], a1[0], y, a1[1], a1[0], y, a1[1], b0[0], y, b0[1], b1[0], y, b1[1]); } };
  const wall = (out, A, y0, y1) => { for (let i = 1; i < A.length; i++){ const a = A[i - 1], b = A[i];
      out.push(a[0], y0, a[1], b[0], y0, b[1], a[0], y1, a[1], a[0], y1, a[1], b[0], y0, b[1], b[0], y1, b[1]); } };
  /* асфальт */
  const road = [];
  for (const E of EDGES) strip(road, offset(E.pts, -H2), offset(E.pts, H2), 0);
  for (const n of NODES){
    if (n.deg === 1){ const P = n.poly; road.push(P[0][0], 0, P[0][1], P[1][0], 0, P[1][1], n.x, 0, n.z); continue; }
    for (const C of CORNERS.filter(c => c.n === n)) for (let i = 1; i < C.inner.length; i++) road.push(n.x, 0, n.z, C.inner[i - 1][0], 0, C.inner[i - 1][1], C.inner[i][0], 0, C.inner[i][1]);
  }
  mesh(road, 0x6E7489);
  if (ISLAND.length){ const ring = []; let cx = 0, cz = 0, n = 0; for (const p of ISLAND) for (const q of p){ cx += q[0]; cz += q[1]; n++; } cx /= n; cz /= n;
    for (const p of ISLAND) for (let i = 1; i < p.length; i++) ring.push(cx, TOP, cz, p[i - 1][0], TOP, p[i - 1][1], p[i][0], TOP, p[i][1]);
    mesh(ring, 0x7CC46A); const wallI = []; for (const p of ISLAND) wall(wallI, p, 0, TOP); mesh(wallI, 0xC9C4D6); }
  /* тротуары: верх плитки + бордюр (стенка к дороге) + край к газону */
  const top = [], curbW = [], edgeW = [];
  for (const W of WALKS){ if (W.inner.length !== W.outer.length) continue; strip(top, W.inner, W.outer, TOP); wall(edgeW, W.outer, -.05, TOP); }
  for (const C of CORNERS){ strip(top, C.inner, C.outer, TOP); wall(edgeW, C.outer, -.05, TOP); }
  for (const c of CURBS) wall(curbW, c, 0, TOP);
  mesh(top, 0xEFEAF4); mesh(curbW, 0xC9C4D6); mesh(edgeW, 0xD9D4E4);
  /* разметка: осевая (на улицах 1-го ранга — сплошная), края проезжей части */
  const dash = [], solid = [], edge = [];
  for (const E of EDGES){
    const s0 = E.s0, s1 = E.s1; if (s1 - s0 < 2) continue;
    const c = clip(E.pts, E.cum, s0, s1);
    if (!E.ring) for (let i = 1; i < c.length; i++) (E.r >= 3 ? solid : dash).push(new T.Vector3(c[i - 1][0], .03, c[i - 1][1]), new T.Vector3(c[i][0], .03, c[i][1]));
    for (const sd of [-1, 1]){ const o = offset(c, sd * (H2 - .9)); for (let i = 1; i < o.length; i++) edge.push(new T.Vector3(o[i - 1][0], .03, o[i - 1][1]), new T.Vector3(o[i][0], .03, o[i][1])); }
  }
  const dl = new T.LineSegments(new T.BufferGeometry().setFromPoints(dash), new T.LineDashedMaterial({color:0xFFF3C4, dashSize:2.4, gapSize:2}));
  dl.computeLineDistances(); sc.add(dl);
  sc.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(solid), new T.LineBasicMaterial({color:0xFFF3C4})));
  sc.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(edge), new T.LineBasicMaterial({color:0xF4F6FA})));
  /* названия улиц на асфальте: на самом длинном прямом куске улицы, читаются слева направо */
  const texOf = {};
  for (const E of EDGES){
    if (!E.name) continue;
    let bi = -1, bl = 0;
    for (let i = 1; i < E.pts.length; i++){ const l = V2.len(E.pts[i - 1], E.pts[i]); if (l > bl){ bl = l; bi = i; } }
    if (bl < 50) continue;
    const short = E.name.replace(/ улица$/, '').replace(/^улица /, 'ул. ').toUpperCase();
    const mat = texOf[short] || (texOf[short] = new T.MeshBasicMaterial({transparent:true, depthWrite:false, map:canvasTex(512, 64, (g, w, h) => {
      g.font = '700 36px Rubik, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 7; g.strokeStyle = 'rgba(40,44,60,.85)'; g.strokeText(short, w / 2, h / 2); g.fillStyle = '#FFFFFF'; g.fillText(short, w / 2, h / 2); })}));
    let u = V2.dir(E.pts[bi - 1], E.pts[bi]); if (u[0] - u[1] < 0) u = [-u[0], -u[1]];
    const n = Math.max(1, Math.floor(bl / 260));
    for (let k = 0; k < n; k++){
      const f = (k + .5) / n, p = [E.pts[bi - 1][0] + (E.pts[bi][0] - E.pts[bi - 1][0]) * f, E.pts[bi - 1][1] + (E.pts[bi][1] - E.pts[bi - 1][1]) * f];
      const g = new T.Group(), m = new T.Mesh(new T.PlaneGeometry(36, 4.5), mat);
      m.rotation.x = -Math.PI / 2; g.add(m); g.rotation.y = -Math.atan2(u[1], u[0]);
      const r = RT(u); g.position.set(p[0] + r[0] * LANE, .06, p[1] + r[1] * LANE); m.renderOrder = 2; sc.add(g);
    }
  }
  /* отбойники: стойки через 2 ед. + две ленты */
  const F = M.fence; let nPost = 0; const rails = [];
  for (const f of FENCES){ const L = Math.hypot(f.bx - f.ax, f.bz - f.az); nPost += Math.floor(L / 2) + 1; rails.push(f); }
  const postsF = new T.InstancedMesh(G.box, lam(0x8C96A8), Math.max(1, nPost)), railM = new T.InstancedMesh(G.box, lam(0xE8EDF3), Math.max(1, rails.length * 2));
  let pi = 0;
  rails.forEach((f, i) => {
    const L = Math.hypot(f.bx - f.ax, f.bz - f.az) || .01, ux = (f.bx - f.ax) / L, uz = (f.bz - f.az) / L, n = Math.floor(L / 2) + 1;
    for (let k = 0; k < n; k++){ const t = n === 1 ? L / 2 : k * L / (n - 1); dummy.rotation.set(0, 0, 0); dummy.position.set(f.ax + ux * t, TOP + F.h / 2, f.az + uz * t); dummy.scale.set(.14, F.h, .14); dummy.updateMatrix(); postsF.setMatrixAt(pi++, dummy.matrix); }
    for (const [r, y] of [[0, F.h - .12], [1, F.h * .5]]){ dummy.position.set((f.ax + f.bx) / 2, TOP + y, (f.az + f.bz) / 2); dummy.rotation.set(0, Math.atan2(-uz, ux), 0); dummy.scale.set(L + .05, .16, .07); dummy.updateMatrix(); railM.setMatrixAt(i * 2 + r, dummy.matrix); }
  });
  postsF.count = pi; postsF.castShadow = railM.castShadow = true; sc.add(postsF, railM);

