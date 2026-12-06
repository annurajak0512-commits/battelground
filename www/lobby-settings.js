(() => {
'use strict';
const $ = id => document.getElementById(id);
const DEFKM = { fwd: 'w', back: 's', left: 'a', right: 'd', jump: ' ', crouch: 'c', prone: 'z', reload: 'r', loot: 'g', med: 'h', run: 'e', view: 'v', punch: 'f', holster: 'x', weap: 'b', bag: 'i', scope: 'n', ads: 'k', settings: 'p', sc0: '1', sc1: '2', sc2: '3', map: 'm', swap: 'o' };
const LABELN = { fwd: 'Move forward', back: 'Move back', left: 'Left', right: 'Right', jump: 'Jump', crouch: 'Crouch', prone: 'Prone', reload: 'Reload', loot: 'Pick up loot', med: 'Use medkit', run: 'Sprint on / off', view: '1st / 3rd person', punch: 'Fist', holster: 'Take out / holster gun', weap: 'Switch weapon (gun 1 / gun 2 / pistol / fist)', scope: 'Switch scope', ads: 'Scope zoom (ADS)', settings: 'Settings', sc0: 'No scope', sc1: 'Red dot', sc2: '3x scope', map: 'Big map', swap: 'Gun exchange (previous gun)', bag: 'Open / close backpack' };
const DEF = { sens: 1, sens1: 1, sensF: .75, sensNo: 1, sensRed: 1, sens3x: 1, xhStyle: 0, xhColor: 0, fov: 70, third: true, invert: false, vol: .6, hudS: 1, hudO: .85, hud: true, joyFloat: true, lay: {}, gq: 'auto', fpsCap: 60, showFps: false, shOff: false };
const load = () => { try { return JSON.parse(localStorage.getItem('bg_cfg') || '{}'); } catch (e) { return {}; } };
let CFG = {};
const readCfg = () => { const o = load(); CFG = {}; for (const k in DEF) CFG[k] = typeof o[k] === typeof DEF[k] ? o[k] : DEF[k]; CFG.km = Object.assign({}, DEFKM, o.km || {}); };
const saveCfg = () => { try { localStorage.setItem('bg_cfg', JSON.stringify(Object.assign(load(), CFG))); } catch (e) {} try { window.dispatchEvent(new Event('bgcfg')); } catch (e) {} };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const keyLabel = k => k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;
let binding = null, panelTab = 0;
const helpBox = t => el('div', 'note', t);
const addHelp = (host, labEl, text) => { const q = el('button', 'qm', '?'); q.type = 'button'; q.setAttribute('aria-label', 'What is this?'); const h = el('div', 'help', text); h.hidden = true; q.onclick = e => { e.preventDefault(); h.hidden = !h.hidden; q.classList.toggle('on', !h.hidden); }; labEl.append(q); host.append(h); };
function sliderRow(label, key, mn, mx, st, help) { const wrap = document.createDocumentFragment(), row = el('label', 'row'), v = el('b'), inp = el('input'); inp.type = 'range'; inp.min = mn; inp.max = mx; inp.step = st; inp.value = CFG[key]; const show = () => { v.textContent = (+CFG[key]).toFixed(2); }; show();
  inp.oninput = () => { CFG[key] = +inp.value; show(); saveCfg(); }; const lab = el('span', '', label); row.append(lab, v, inp); wrap.append(row); if (help) addHelp(wrap, lab, help); return wrap; }
function toggleRow(label, key, after, help) { const wrap = document.createDocumentFragment(), row = el('div', 'row tg'), b = el('button', 'sw'); const show = () => { b.textContent = CFG[key] ? 'ON' : 'OFF'; b.classList.toggle('on', !!CFG[key]); }; show();
  b.onclick = () => { CFG[key] = !CFG[key]; saveCfg(); show(); if (after) after(); }; const lab = el('span', '', label); row.append(lab, b); wrap.append(row); if (help) addHelp(wrap, lab, help); return wrap; }
function segRow(label, key, opts, help) { const wrap = document.createDocumentFragment(), row = el('div', 'row'), lab = el('span', '', label), box = el('div'); box.style.cssText = 'grid-column:1/3;display:flex;gap:6px;flex-wrap:wrap';
  opts.forEach(([v, t]) => { const x = el('button', 'sw' + (CFG[key] === v ? ' on' : ''), t); x.type = 'button'; x.onclick = () => { CFG[key] = v; saveCfg(); build(); }; box.append(x); });
  row.append(lab, box); wrap.append(row); if (help) addHelp(wrap, lab, help); return wrap; }
/* crosshair picker (same as game) */
const XHN = ['Dot + Circle', 'Dot + Plus (+)', 'Dot + Cross (x)', 'Dot + 4 Arcs'];
const XHC = [['White', '#ffffff'], ['Green', '#39ff5a'], ['Red', '#ff3b30'], ['Yellow', '#ffe03b'], ['Cyan', '#35e6ff'], ['Pink', '#ff5fd2']];
function xhSvg(st) { const line = d => '<path d="' + d + '"/>', ring = () => '<circle cx="50" cy="50" r="46"/>';
  const shape = [ring(), line('M50 2V30M50 70V98M2 50H30M70 50H98'), line('M15 15L35 35M65 65L85 85M85 15L65 35M35 65L15 85'), line('M93.7 64.2A46 46 0 0 1 64.2 93.7M35.8 93.7A46 46 0 0 1 6.3 64.2M6.3 35.8A46 46 0 0 1 35.8 6.3M64.2 6.3A46 46 0 0 1 93.7 35.8')][st] || ring();
  return '<svg viewBox="0 0 100 100">' + shape + '</svg>'; }
function xhTab(b) { const dot = CFG.xhColor ? XHC[CFG.xhColor][1] : '#ff4b3a';
  const pick = (cls, on, html, title, set) => { const e = el('button', cls + (on ? ' on' : '')); e.type = 'button'; e.innerHTML = html; e.title = title; e.setAttribute('aria-label', title); e.onclick = () => { set(); saveCfg(); build(); }; return e; };
  const styles = el('div', 'tbtns'), colors = el('div', 'tbtns');
  XHN.forEach((n, i) => styles.appendChild(pick('xhpick', CFG.xhStyle === i, '<span class="xhprev" style="color:' + XHC[CFG.xhColor][1] + ';--dot:' + dot + '">' + xhSvg(i) + '</span><small>' + n + '</small>', n, () => { CFG.xhStyle = i; })));
  XHC.forEach(([n, hex], i) => colors.appendChild(pick('xhcol', CFG.xhColor === i, '<i style="background:' + hex + '"></i><small>' + n + '</small>', n, () => { CFG.xhColor = i; })));
  b.append(el('div', 'note', 'Design chuno:'), styles, el('div', 'note', 'Color chuno:'), colors); }
const TABS = [
  ['Basic', b => { b.append(toggleRow('Third person view', 'third', null, 'ON = camera behind the soldier (3rd person). OFF = you see through the soldier\'s eyes (1st person). Shortcut: V.'), toggleRow('Invert look (Y axis)', 'invert', null, 'ON = dragging up looks down, like a flight stick. OFF = dragging up looks up.'), sliderRow('FOV (degree)', 'fov', 50, 100, 1, 'Field of view. A higher number shows more of the world around you but makes things look smaller.')); }],
  ['Sensitivity', b => { b.append(sliderRow('Camera sensitivity (3rd person)', 'sens', .3, 3, .05, 'How fast the camera turns in 3rd person view.'), sliderRow('Camera sensitivity (1st person)', 'sens1', .3, 3, .05, 'How fast the camera turns in 1st person view.'), sliderRow('Sensitivity while firing', 'sensF', .3, 1.2, .05, 'Camera speed multiplier while you hold Fire. Lower = steadier aim.'), sliderRow('Scope sensitivity: No scope', 'sensNo', .2, 2, .05, 'Turn speed when aiming down sights without a scope.'), sliderRow('Scope sensitivity: Red dot', 'sensRed', .2, 2, .05, 'Turn speed when aiming with the Red dot scope.'), sliderRow('Scope sensitivity: 3x', 'sens3x', .2, 2, .05, 'Turn speed when aiming with the 3x scope.')); }],
  ['Aim', xhTab],
  ['Controls', b => { const eb = el('button', 'kbtn wide', 'Layout (Size / Location)'); eb.onclick = openLayout; const rl = el('button', 'kbtn wide', 'Reset Layout'); rl.onclick = () => { CFG.lay = {}; saveCfg(); rl.textContent = 'Layout reset'; sendLayout(true); };
    b.append(toggleRow('Show on-screen buttons', 'hud', null, 'ON = touch buttons are visible on the screen. Turn OFF if you play with keyboard and mouse.'), toggleRow('Floating joystick', 'joyFloat', null, 'ON = the joystick appears wherever you touch on the left half of the screen. OFF = it stays fixed in one place.'), sliderRow('All buttons size', 'hudS', .7, 1.4, .05, 'Makes every on-screen button bigger or smaller together. Use Layout to resize one button.'), sliderRow('All buttons transparency', 'hudO', .4, 1, .05, 'Opacity of every button together. A button whose opacity you set in Layout ignores this.'), eb, rl,
      helpBox('Layout opens right here (no loading) so you can drag each button anywhere and change its Size and Opacity (Joystick, Fire, Jump, Reload, Gun exchange, Scope, Crouch, Prone, Run, Fist, Medkit, Weapon panel, Health bar and more). Gun exchange (key O) equips your previous gun. If you had nothing equipped before, it does nothing.')); }],
  ['Keymap', b => { const g = el('div', 'kmap'); for (const a in DEFKM) { const row = el('div', 'krow'), bt = el('button', 'kbtn', binding === a ? 'Press a key...' : keyLabel(CFG.km[a])); bt.onclick = () => { binding = a; build(); }; row.append(el('span', '', LABELN[a]), bt); g.appendChild(row); }
    const r = el('button', 'kbtn wide', 'Reset Keymap'); r.onclick = () => { CFG.km = Object.assign({}, DEFKM); saveCfg(); build(); }; b.append(g, r, el('div', 'note', 'Fixed keys: Shift = sprint (hold), Left-click = fire, Q / Tab = release cursor, Arrow keys = look, T = top view, Y = random teleport, U = practice range, 4 = next spot.')); }],
  ['Graphics', b => { b.append(segRow('Graphics quality', 'gq', [['auto', 'Auto'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High']], 'Auto starts at the best level for your device and lowers itself if the game gets slow. Pick Low if your phone lags. Lower quality = smaller resolution, no/soft shadows, simpler sky and ground, shorter view distance.'),
      segRow('FPS limit', 'fpsCap', [[30, '30'], [45, '45'], [60, '60'], [0, 'Max']], '30 saves battery and heat on weak phones. 60 is smooth. Max = as high as your screen allows.'),
      toggleRow('Disable shadows', 'shOff', null, 'ON = no shadows at all. This gives a big speed boost on weak phones.'),
      toggleRow('Show FPS', 'showFps', null, 'Shows the frame rate, quality level and resolution at the top of the screen in the game.')); }],
  ['Audio', b => { b.append(sliderRow('Volume', 'vol', 0, 1, .05, 'Master volume for all game sounds.')); }]];
function build() { const tb = $('gtabs'), body = $('gbody'); tb.textContent = ''; body.textContent = '';
  TABS.forEach(([n], i) => { const b = el('button', 'tab' + (i === panelTab ? ' on' : ''), n); b.type = 'button'; b.onclick = () => { panelTab = i; binding = null; build(); }; tb.appendChild(b); }); TABS[panelTab][1](body); }
/* ---- controls layout editor: preloaded hidden iframe, opens instantly ---- */
let layFrame = null, layBox = null;
function ensureLayout() { if (layBox) return; layBox = el('div'); layBox.id = 'laybox'; layBox.hidden = true;
  layFrame = el('iframe'); layFrame.src = 'layout.html'; layFrame.title = 'Controls layout'; layFrame.setAttribute('allowfullscreen', ''); layBox.append(layFrame); document.body.append(layBox); }
function sendLayout(reset) { if (!layFrame || !layFrame.contentWindow) return; try { layFrame.contentWindow.postMessage({ type: 'bg-open', hudS: CFG.hudS, hudO: CFG.hudO, lay: reset ? {} : CFG.lay }, '*'); } catch (e) {} }
function openLayout() { readCfg(); ensureLayout(); layBox.hidden = false; sendLayout(); try { layFrame.contentWindow.focus(); } catch (e) {} }
function closeLayout() { if (layBox) layBox.hidden = true; readCfg(); build(); }
window.addEventListener('message', e => { const d = e.data; if (!d || typeof d !== 'object') return;
  if (d.type === 'bg-layout' && d.lay) { CFG.lay = d.lay; saveCfg(); }
  else if (d.type === 'bg-layout-close') { if (d.lay) { CFG.lay = d.lay; saveCfg(); } closeLayout(); } });
setTimeout(ensureLayout, 1500);   // load it quietly in the background so Layout opens with no delay
const panel = $('gset');
const open = () => { readCfg(); binding = null; build(); panel.hidden = false; }, close = () => { binding = null; panel.hidden = true; };
$('gear').addEventListener('click', open);
$('gsclose').addEventListener('click', close);
$('gsreset').addEventListener('click', () => { readCfg(); Object.assign(CFG, { sens: 1, sens1: 1, sensF: .75, sensNo: 1, sensRed: 1, sens3x: 1, xhStyle: 0, xhColor: 0, fov: 70, third: true, invert: false, vol: .6, hudS: 1, hudO: .85, hud: true, joyFloat: true, lay: {} }); CFG.km = Object.assign({}, DEFKM); saveCfg(); build(); });
window.addEventListener('keydown', e => { if (panel.hidden) return;
  if (binding) { e.preventDefault(); e.stopPropagation(); const k = e.key.toLowerCase(); if (k !== 'escape') { const old = CFG.km[binding]; for (const a in CFG.km) if (CFG.km[a] === k && a !== binding) CFG.km[a] = old; CFG.km[binding] = k; saveCfg(); } binding = null; build(); return; }
  if (e.key === 'Escape') close(); }, true);
})();
