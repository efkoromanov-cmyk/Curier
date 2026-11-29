// Проверка сети главных улиц против данных 1-й игры (prototype/data.json):
//  1) каждый кусок главной улицы OSM есть в сети (не дальше tol м) — иначе «разрыв»;
//  2) каждый тупик сети — настоящий: в OSM главная улица там тоже кончается (или край карты) — иначе «обрыв».
// Запуск: node v4/tools/check_net.mjs   (код выхода 1, если есть ошибки)
import fs from 'fs';
const D = JSON.parse(fs.readFileSync('prototype/data.json', 'utf8')), N = JSON.parse(fs.readFileSync('v4/net.json', 'utf8'));
const MAIN = {primary:1, secondary:1, tertiary:1};
const tol = 18, step = 8;
const segs = [];
for (const [a, b, , , , mid] of N.e){ const p = [...N.v[a], ...mid, ...N.v[b]]; for (let i = 2; i < p.length; i += 2) segs.push([p[i - 2], p[i - 1], p[i], p[i + 1]]); }
const dist = (x, y) => { let m = 1e9; for (const [ax, ay, bx, by] of segs){ const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)); m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return m; };
/* кольцо в игре строится заново ровным кругом — его область не сверяем */
const RINGS = JSON.parse(fs.readFileSync('prototype/oneway.json', 'utf8')).filter(o => o[2]).map(o => o[0]);
let rc = null; if (RINGS.length){ let sx = 0, sy = 0, n = 0; for (const p of RINGS) for (let i = 0; i < p.length; i += 2){ sx += p[i]; sy += p[i + 1]; n++; } rc = [sx / n, sy / n]; }
const nearRing = (x, y) => rc && Math.hypot(x - rc[0], y - rc[1]) < 120;
/* вторая проезжая часть той же улицы (идёт рядом с более длинной) — её ось одна, по другой части; не сверяем */
const wlen = p => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
const segD = (x, y, q) => { let m = 1e9; for (let i = 2; i < q.length; i += 2){ const ax = q[i - 2], ay = q[i - 1], bx = q[i], by = q[i + 1], L = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L)); m = Math.min(m, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))); } return m; };
const mains = D.r.filter(w => MAIN[w[0]]);
const isTwin = w => { const L = wlen(w[3]); const others = mains.filter(o => o !== w && o[1] && o[1] === w[1] && wlen(o[3]) > L); if (!others.length) return false;
  let n = 0, ok = 0; for (let i = 0; i < w[3].length; i += 2){ n++; if (others.some(o => segD(w[3][i], w[3][i + 1], o[3]) < 70)) ok++; } return ok / n > .8 && dist(w[3][0], w[3][1]) > tol; };
const gaps = [];
for (const w of D.r){
  const [t, name, , p] = w;
  if (!MAIN[t] || isTwin(w)) continue;
  let run = null;
  for (let i = 2; i < p.length; i += 2){
    const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k <= n; k++){
      const x = p[i - 2] + (p[i] - p[i - 2]) * k / n, y = p[i - 1] + (p[i + 1] - p[i - 1]) * k / n;
      const miss = !nearRing(x, y) && dist(x, y) > tol;
      if (miss){ if (!run) run = {name, t, x, y, len:0}; run.len += L / n; run.x2 = x; run.y2 = y; }
      else if (run){ if (run.len > 12) gaps.push(run); run = null; }
    }
  }
  if (run && run.len > 12) gaps.push(run);
}
/* тупики сети: в OSM главная улица там продолжается? */
const deg = N.v.map(() => 0); N.e.forEach(([a, b]) => { deg[a]++; deg[b]++; });
let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9; for (const [, , , p] of D.r) for (let i = 0; i < p.length; i += 2){ bx0 = Math.min(bx0, p[i]); bx1 = Math.max(bx1, p[i]); by0 = Math.min(by0, p[i + 1]); by1 = Math.max(by1, p[i + 1]); }
const cut = [];
N.v.forEach(([x, y], i) => {
  if (deg[i] !== 1) return;
  const edge = Math.min(x - bx0, bx1 - x, y - by0, by1 - y) < 60;
  /* продолжение: точки главных улиц OSM в 25–120 м от тупика, которых нет в сети */
  let cont = 0;
  for (const [t, , , p] of D.r){ if (!MAIN[t]) continue; for (let k = 0; k < p.length; k += 2){ const d = Math.hypot(p[k] - x, p[k + 1] - y); if (d > 25 && d < 120 && dist(p[k], p[k + 1]) > tol) cont++; } }
  if (!edge || cont) cut.push({x:Math.round(x), y:Math.round(y), edge, osmContinues:cont});
});
const realCut = cut.filter(c => c.osmContinues || !c.edge);
console.log(JSON.stringify({gaps:gaps.map(g => ({name:g.name || '(без имени)', type:g.t, m:Math.round(g.len), from:[Math.round(g.x), Math.round(g.y)], to:[Math.round(g.x2), Math.round(g.y2)]})), deadEnds:realCut}, null, 1));
const bad = gaps.length + realCut.filter(c => c.osmContinues).length;
console.log(bad ? `ОШИБОК: ${bad}` : 'OK: разрывов и обрывов главных улиц нет');
process.exit(bad ? 1 : 0);
