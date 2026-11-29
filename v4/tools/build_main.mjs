// Генерация из локальной выгрузки OpenStreetMap. Запуск из корня проекта.
import fs from 'node:fs';
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const rank = {primary:3, secondary:3, tertiary:2, primary_link:2, tertiary_link:2,
  residential:1, unclassified:1, living_street:1, service:1, track:1};
const roads = read('prototype/data.json').r.filter(([type]) => type in rank);
const pair = (x, y) => x + ',' + y;
const seg = (a, b) => a + ':' + b;
const uses = new Map();
for (const [, , , line] of roads) {
  for (let i = 0; i < line.length; i += 2) {
    const key = pair(line[i],line[i+1]);
    uses.set(key, (uses.get(key) || 0) + 1);
  }
}
// Исходник направлений хранит десятые доли метра, игровая карта округлена
// и содержит меньше точек. Сопоставляем вершины в порядке движения.
const direction = new Map();
for (const [line, , ring] of read('prototype/oneway.json')) {
  const keys = [];
  for (let i = 0; i < line.length; i += 2) {
    const x = line[i], y = line[i+1];
    let best, distance = 1.5;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const xx = Math.round(x)+dx, yy = Math.round(y)+dy;
      const key = pair(xx,yy), d = Math.hypot(xx-x,yy-y);
      if (uses.has(key) && d < distance) { best = key; distance = d; }
    }
    if (best && best !== keys.at(-1)) keys.push(best);
  }
  for (let i = 1; i < keys.length; i++) {
    direction.set(seg(keys[i-1],keys[i]), ring ? 2 : 1);
    direction.set(seg(keys[i],keys[i-1]), ring ? -2 : -1);
  }
}
const v = [], e = [], ids = new Map();
function vertex(key) {
  if (!ids.has(key)) { ids.set(key,v.length); v.push(key.split(',').map(Number)); }
  return ids.get(key);
}
for (const [type,name,bridge,line] of roads) {
  let points = [], prevDir;
  function flush(dir) {
    if (points.length < 2) return;
    const path = dir < 0 ? points.slice().reverse() : points;
    e.push([vertex(path[0]),vertex(path.at(-1)),rank[type],name,bridge,
      path.slice(1,-1).flatMap(p => p.split(',').map(Number)),Math.abs(dir)===2,!!dir,type]);
  }
  for (let i = 0; i < line.length; i += 2) {
    const key = pair(line[i],line[i+1]), prev = points.at(-1);
    if (key === prev) continue;
    if (prev) {
      const dir = direction.get(seg(prev,key)) || 0;
      if (points.length > 1 && (uses.get(prev)>1 || dir!==prevDir)) {
        flush(prevDir); points = [prev];
      }
      prevDir = dir;
    }
    points.push(key);
  }
  flush(prevDir);
}
fs.writeFileSync('v4/net.json',JSON.stringify({stat:{nodes:v.length,edges:e.length},v,e}));
console.log(roads.length,'OSM ways,',e.length,'edges');
