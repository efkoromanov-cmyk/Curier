# Режим разработчика (Друг 30.11): свободная камера по всей карте.
# Подключается из make_v4.py: exec(open('v4/tools/dev_patch.py').read())

# кнопка 🛠 и панель
rep('    <button class="dbtn mini" id="zout" type="button" aria-label="Отдалить">－</button>\n  </div>',
    '    <button class="dbtn mini" id="zout" type="button" aria-label="Отдалить">－</button>\n    <button class="dbtn mini" id="devBtn" type="button" aria-label="Режим разработчика" title="Режим разработчика (F2)">🛠</button>\n  </div>\n'
    '  <div id="devHud" hidden style="position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:60;background:rgba(27,21,48,.88);color:#fff;'
    'font:600 13px/1.45 Rubik,Arial,sans-serif;padding:10px 14px;border-radius:14px;max-width:min(560px,calc(100vw - 32px));text-align:center;pointer-events:none">'
    '<b>🛠 Режим разработчика</b> · <span id="devInfo"></span><br>'
    '<span style="opacity:.8">WASD / стрелки или тяни мышью — двигать · колесо — ближе/дальше · M — вся карта · C — к курьеру · двойной клик — курьер сюда · F2 — выход</span></div>')
# дальше видно: камера и туман
rep("  G.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 6000);", "  G.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 60000);")
# камера не ходит за курьером в режиме разработчика
rep("  G.camT.x += (P.x + P.vx * .45 - G.camT.x) * k; G.camT.z += (P.z + P.vz * .45 - G.camT.z) * k;",
    "  if (!G.dev){ G.camT.x += (P.x + P.vx * .45 - G.camT.x) * k; G.camT.z += (P.z + P.vz * .45 - G.camT.z) * k; }")
# курьер стоит, пока двигаем камеру
rep("  let ix = input.x, iy = input.y;", "  let ix = G.dev ? 0 : input.x, iy = G.dev ? 0 : input.y;")
rep("  if (kx || ky){ const l = Math.hypot(kx, ky); ix = kx / l; iy = ky / l; }", "  if ((kx || ky) && !G.dev){ const l = Math.hypot(kx, ky); ix = kx / l; iy = ky / l; }")
# шаг режима
rep("        if (started) update(dt);", "        if (G.dev) devStep(dt);\n        if (started) update(dt);")
# зум: в режиме разработчика — до всей карты
for a in ["G.zoomMul = clamp(G.zoomMul * (e.deltaY > 0 ? 1.1 : 1 / 1.1), .55, CONFIG.map.zoomMax)", "G.zoomMul = clamp(G.zoomMul / 1.2, .55, CONFIG.map.zoomMax)", "G.zoomMul = clamp(G.zoomMul * 1.2, .55, CONFIG.map.zoomMax)"]:
    rep(a, a.replace("CONFIG.map.zoomMax", "zoomMax()"))
# джойстик не мешает перетаскиванию карты
rep("game.addEventListener('pointerdown', e => {\n  if (!started ||", "game.addEventListener('pointerdown', e => {\n  if (G.dev) return;\n  if (!started ||")
rep("const game = $('game');", r"""const game = $('game');
/* ---------- режим разработчика: свободная камера ---------- */
const zoomMax = () => G.dev ? Math.max(WX, WZ) * 1.15 / 46 : CONFIG.map.zoomMax;
const DEV = {drag:null, t:0, frames:0, fps:0};
const camVec = () => { const s = Math.SQRT1_2; return {right:[s, -s], fwd:[-s, -s]}; };   /* направления экрана на земле (камера под 45°) */
function devToggle(on){
  G.dev = on === undefined ? !G.dev : on;
  $('devHud').hidden = !G.dev; $('devBtn').style.background = G.dev ? '#FFC21A' : '';
  if (G.dev){ started = true; $('start').hidden = true; hideJoy(); }
  else G.zoomMul = Math.min(G.zoomMul, CONFIG.map.zoomMax);
}
function devStep(dt){
  const k = input.keys, {right, fwd} = camVec(), up = 1 / Math.sin(.6155);
  const mx = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0), my = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0);
  const sp = (G.zoom || 46) * .9 * (k.shift ? 3 : 1);
  G.camT.x += (right[0] * mx + fwd[0] * my * up) * sp * dt; G.camT.z += (right[1] * mx + fwd[1] * my * up) * sp * dt;
  DEV.frames++; DEV.t += dt;
  if (DEV.t > .25){ DEV.fps = Math.round(DEV.frames / DEV.t); DEV.frames = 0; DEV.t = 0;
    $('devInfo').textContent = `x ${Math.round(G.camT.x)}, z ${Math.round(G.camT.z)} · ${streetNear(G.camT.x, G.camT.z)} · вид ${Math.round(G.zoom || 0)} ед. · ${DEV.fps} к/с`; }
}
function devGround(cx, cy){
  const ndc = new T.Vector2(cx / W * 2 - 1, -(cy / H) * 2 + 1), rc = new T.Raycaster(); rc.setFromCamera(ndc, G.camera);
  const t = -rc.ray.origin.y / rc.ray.direction.y; return [rc.ray.origin.x + rc.ray.direction.x * t, rc.ray.origin.z + rc.ray.direction.z * t];
}
window.addEventListener('pointerdown', e => {
  if (!G.dev || e.target.closest('button, .sheet, .prompt, #devHud')) return;
  DEV.drag = {id:e.pointerId, x:e.clientX, y:e.clientY};
}, true);
window.addEventListener('pointermove', e => {
  if (!G.dev || !DEV.drag || e.pointerId !== DEV.drag.id) return;
  const per = (G.zoom || 46) / Math.min(W, H), {right, fwd} = camVec(), up = 1 / Math.sin(.6155);
  const dx = e.clientX - DEV.drag.x, dy = e.clientY - DEV.drag.y; DEV.drag.x = e.clientX; DEV.drag.y = e.clientY;
  G.camT.x += (-right[0] * dx + fwd[0] * dy * up) * per; G.camT.z += (-right[1] * dx + fwd[1] * dy * up) * per;
}, true);
window.addEventListener('pointerup', e => { if (DEV.drag && e.pointerId === DEV.drag.id) DEV.drag = null; }, true);
window.addEventListener('dblclick', e => { if (!G.dev || e.target.closest('button')) return; const [x, z] = devGround(e.clientX, e.clientY); P.x = x; P.z = z; P.vx = P.vz = 0; toast('🛵 Курьер здесь'); });
window.addEventListener('keydown', e => {
  if (e.key === 'F2' || e.key === '`' || e.key === 'ё'){ e.preventDefault(); devToggle(); return; }
  if (!G.dev) return;
  const k = e.key.toLowerCase();
  if (k === 'm' || k === 'ь'){ G.camT.x = WX / 2; G.camT.z = WZ / 2; G.zoomMul = zoomMax(); }
  if (k === 'c' || k === 'с'){ G.camT.x = P.x; G.camT.z = P.z; }
});
$('devBtn').addEventListener('click', () => devToggle());""")
rep("window.__in = () => ({", "window.__dev = devToggle;\nwindow.__in = () => ({")
rep('      <button class="gbtn orange big" id="play" type="button">▶ Играть</button>',
    '      <button class="gbtn orange big" id="play" type="button">▶ Играть</button>\n      <button class="gbtn" id="devStart" type="button" style="margin-top:10px">🛠 Смотреть карту</button>')
rep("$('devBtn').addEventListener('click', () => devToggle());", "$('devBtn').addEventListener('click', () => devToggle());\n$('devStart').addEventListener('click', () => { devToggle(true); G.camT.x = WX / 2; G.camT.z = WZ / 2; G.zoomMul = zoomMax(); });")
rep("</style>", "body.dev #joy,body.dev #joyhint,body.dev #tip,body.dev #boost,body.dev #arrows{display:none!important}\n</style>", 1) if out.count("</style>") == 1 else None
rep("  $('devHud').hidden = !G.dev; $('devBtn').style.background = G.dev ? '#FFC21A' : '';", "  $('devHud').hidden = !G.dev; $('devBtn').style.background = G.dev ? '#FFC21A' : ''; document.body.classList.toggle('dev', !!G.dev);")
rep("G.zoomMul = clamp(G.zoomMul * (e.deltaY > 0 ? 1.1 : 1 / 1.1), .55, zoomMax())", "G.zoomMul = clamp(G.zoomMul * (G.dev ? Math.exp(clamp(e.deltaY, -300, 300) * .003) : (e.deltaY > 0 ? 1.1 : 1 / 1.1)), .55, zoomMax())")
rep("G.zoomMul = clamp(G.zoomMul / 1.2, .55, zoomMax())", "G.zoomMul = clamp(G.zoomMul / (G.dev ? 1.8 : 1.2), .55, zoomMax())")
rep("G.zoomMul = clamp(G.zoomMul * 1.2, .55, zoomMax())", "G.zoomMul = clamp(G.zoomMul * (G.dev ? 1.8 : 1.2), .55, zoomMax())")
