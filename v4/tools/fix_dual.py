import io
p='v4/tools/build_main.mjs'; s=io.open(p,encoding='utf8').read()
old="  const near = pts.filter(([x, y]) => kept.some(o => segDist(x, y, o.p) < CFG.dual)).length;"
new="""  /* вторая проезжая часть — идёт РЯДОМ (ближайшая точка внутри другого куска, на 5–32 м), а не продолжает улицу концом */
  const side = (x, y, q) => { let m = 1e9, inner = false; for (let i = 2; i < q.length; i += 2){ const ax = q[i - 2], ay = q[i - 1], bx = q[i], by = q[i + 1], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, tc = Math.max(0, Math.min(1, t)), d = Math.hypot(x - ax - tc * (bx - ax), y - ay - tc * (by - ay));
    if (d < m){ m = d; inner = (t > .02 || i > 2) && (t < .98 || i < q.length - 2); } } return inner && m > 5 && m < CFG.dual; };
  const near = pts.filter(([x, y]) => kept.some(o => side(x, y, o.p))).length;"""
assert old in s; s=s.replace(old,new); io.open(p,'w',encoding='utf8').write(s); print('ok')
