import io
p='v4/tools/build_main.mjs'; s=io.open(p,encoding='utf8').read()
old="""      const others = CH.filter(o => o !== c);
      const near = pts.filter(([x, y]) => others.some(o => segDist(x, y, o.ids.flatMap(i => [V[i].x, V[i].y])) < 25)).length;
      if (near / pts.length < .8) continue;"""
new="""      /* двойник: почти вся цепочка идёт РЯДОМ с ОДНОЙ другой цепочкой (ближайшая точка внутри неё, 3–26 м), а не примыкает концом */
      const along = (x, y, q) => { let m = 1e9, inner = false; for (let i = 2; i < q.length; i += 2){ const ax = q[i - 2], ay = q[i - 1], bx = q[i], by = q[i + 1], L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, tc = Math.max(0, Math.min(1, t)), d = Math.hypot(x - ax - tc * (bx - ax), y - ay - tc * (by - ay));
        if (d < m){ m = d; inner = (t > .02 || i > 2) && (t < .98 || i < q.length - 2); } } return inner && m > 3 && m < 26; };
      let bestShare = 0;
      for (const o of CH){ if (o === c || o.L < c.L * .6) continue; const q = o.ids.flatMap(i => [V[i].x, V[i].y]); const sh = pts.filter(([x, y]) => along(x, y, q)).length / pts.length; bestShare = Math.max(bestShare, sh); }
      if (bestShare < .75) continue;"""
assert old in s; s=s.replace(old,new)
s=s.replace("  twins: 0,      // «двойники» — отключено 30.11 (выкидывали куски главных улиц)","  twins: 1,      // «двойники» (две проезжие части вплотную) — только идущие рядом по всей длине; концы потом дотягиваются")
io.open(p,'w',encoding='utf8').write(s); print('ok')
