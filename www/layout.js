/* Controls-layout editor. Runs inside the lobby (as a hidden iframe that opens instantly, no loading screen)
   and also works standalone. Saves into the same bg_cfg.lay that the game reads: { buttonId: {x,y,s,o} } (x,y in %). */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LAYIDS = [['joy', 'Joystick'], ['firebtn', 'Fire'], ['jumpbtn', 'Jump'], ['reloadbtn', 'Reload'], ['swapbtn', 'Gun exchange'], ['adsbtn', 'Scope'], ['crouchbtn', 'Crouch'], ['pronebtn', 'Prone'], ['runbtn', 'Run'], ['fistbtn', 'Fist'], ['medbtn', 'Medkit'], ['wpanel', 'Weapon panel'], ['bagbtn', 'Backpack'], ['hpwrap', 'Health bar'], ['viewbtn', '1P / 3P view'], ['fullbtn', 'Full screen'], ['setbtn', 'Settings']];
const LAYPROPS = ['left', 'top', 'right', 'bottom', 'transform', 'opacity'];
const ICO_3P = '<svg class="bi" viewBox="0 0 24 24"><circle cx="12" cy="7.2" r="3.2"/><path d="M5.5 20.5c0-4.2 2.9-7 6.5-7s6.5 2.8 6.5 7"/></svg>';
$('viewbtn').innerHTML = ICO_3P; $('medcnt').textContent = '2';
LAYIDS.forEach(([id]) => $(id).setAttribute('data-lay', id));

let CFG = { hudS: 1, hudO: .85, lay: {} };
const readStore = () => { try { return JSON.parse(localStorage.getItem('bg_cfg') || '{}'); } catch (e) { return {}; } };
function loadCfg(extra) { const o = readStore(); for (const k in (extra || {})) if (extra[k] !== undefined) o[k] = extra[k];
  CFG.hudS = typeof o.hudS === 'number' ? o.hudS : 1; CFG.hudO = typeof o.hudO === 'number' ? o.hudO : .85; CFG.lay = (o.lay && typeof o.lay === 'object') ? JSON.parse(JSON.stringify(o.lay)) : {};
  const s = document.documentElement.style; s.setProperty('--hs', CFG.hudS); s.setProperty('--ho', CFG.hudO); document.body.style.setProperty('--hs', CFG.hudS); document.body.style.setProperty('--ho', CFG.hudO); }
function saveCfg() { const o = readStore(); o.lay = CFG.lay; try { localStorage.setItem('bg_cfg', JSON.stringify(o)); } catch (e) {}
  try { parent.postMessage({ type: 'bg-layout', lay: CFG.lay }, '*'); } catch (e) {} }

function applyLay(id) { const e = $(id), L = CFG.lay[id]; if (!L) { LAYPROPS.forEach(p => { e.style[p] = ''; }); return; }
  e.style.left = L.x + '%'; e.style.top = L.y + '%'; e.style.right = 'auto'; e.style.bottom = 'auto'; e.style.transform = 'translate(-50%,-50%) scale(' + L.s + ')'; e.style.opacity = L.o; }
function applyLayAll() { for (const [id] of LAYIDS) applyLay(id); }
function defLay(id) { const e = $(id); LAYPROPS.forEach(p => { e.style[p] = ''; });
  const r = e.getBoundingClientRect(); applyLay(id);
  return { x: +((r.left + r.width / 2) / innerWidth * 100).toFixed(2), y: +((r.top + r.height / 2) / innerHeight * 100).toFixed(2), s: 1, o: CFG.hudO }; }
let selId = null, dragL = null;
function setLay(id, patch) { const L = Object.assign({}, CFG.lay[id] || defLay(id), patch); L.x = clamp(L.x, 0, 100); L.y = clamp(L.y, 0, 100); L.s = clamp(L.s, .5, 2.2); L.o = clamp(L.o, .15, 1); CFG.lay[id] = L; applyLay(id); }
function syncEd() { if (!selId) return; const L = CFG.lay[selId] || defLay(selId);
  $('edname').textContent = (LAYIDS.find(v => v[0] === selId) || ['', ''])[1];
  [['x', L.x, 1], ['y', L.y, 1], ['s', L.s, 2], ['o', L.o, 2]].forEach(([k, v, d]) => { $('ed' + k).value = v; $('ed' + k + 'v').textContent = k === 'o' ? Math.round(v * 100) + '%' : (+v).toFixed(d === 1 ? 0 : 2); }); }
function selectLay(id) { selId = id; document.querySelectorAll('[data-lay].sel').forEach(x => x.classList.remove('sel')); $(id).classList.add('sel'); syncEd(); }
['x', 'y', 's', 'o'].forEach(k => { const i = $('ed' + k); i.oninput = () => { if (selId) { setLay(selId, { [k]: +i.value }); syncEd(); } }; i.onchange = saveCfg; });
$('edreset1').onclick = () => { if (selId) { delete CFG.lay[selId]; applyLay(selId); saveCfg(); syncEd(); } };
$('edresetall').onclick = () => { CFG.lay = {}; applyLayAll(); saveCfg(); syncEd(); };
const done = () => { saveCfg(); if (window.parent !== window) { try { parent.postMessage({ type: 'bg-layout-close', lay: CFG.lay }, '*'); } catch (e) {} } else location.href = 'index.html'; };
$('eddone').onclick = done;
window.addEventListener('keydown', e => { if (e.key === 'Escape') done(); });
$('hud').addEventListener('pointerdown', e => { const t = e.target.closest('[data-lay]'); if (!t) return; e.stopPropagation(); e.preventDefault(); selectLay(t.id);
  const L = CFG.lay[t.id] || defLay(t.id); dragL = { id: t.id, pid: e.pointerId, px: e.clientX, py: e.clientY, x: L.x, y: L.y }; }, true);
$('hud').addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); }, true);
window.addEventListener('pointermove', e => { if (!dragL || e.pointerId !== dragL.pid) return; setLay(dragL.id, { x: dragL.x + (e.clientX - dragL.px) / innerWidth * 100, y: dragL.y + (e.clientY - dragL.py) / innerHeight * 100 }); syncEd(); });
const dragEnd = e => { if (dragL && e.pointerId === dragL.pid) { dragL = null; saveCfg(); } }; window.addEventListener('pointerup', dragEnd); window.addEventListener('pointercancel', dragEnd);

function open(extra) { loadCfg(extra); applyLayAll(); selectLay(selId || 'firebtn'); }
// the lobby sends its current settings every time the editor is opened
window.addEventListener('message', e => { const d = e.data; if (d && d.type === 'bg-open') open({ hudS: d.hudS, hudO: d.hudO, lay: d.lay }); });
open();
})();
