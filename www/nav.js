/* ===== map / mode select (lobby) =====
   train = Training (practice range, unlimited ammo) -> opens the game (map.html)
   main  = Mandir Khandhar main mode: battle royale, you + 24 AI bots, shrinking zone -> map.html?mode=main */
const MODES = {
  train: { name: 'Training', sub: 'MODE', playable: true, tag: 'TRAINING', url: 'map.html?play=1' },
  main:  { name: 'Mandir Khandhar', sub: 'BATTLE ROYALE', playable: true, tag: 'BATTLE ROYALE', url: 'map.html?play=1&mode=main' }
};
let curMode = 'train';
const maps = document.getElementById('maps'), openMaps = () => maps.classList.add('on'), closeMaps = () => maps.classList.remove('on');
const toastEl = document.getElementById('lobtoast');
let toastT = 0;
const lobToast = t => { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2200); };
const COMING = 'Mandir Khandhar: Coming soon!';

function selectMode(k) {
  curMode = k;
  document.querySelectorAll('.mcard[data-map]').forEach(c => {
    const on = c.dataset.map === k;
    c.classList.toggle('sel', on);
    const b = c.querySelector('.badge');
    if (b) b.textContent = on ? 'SELECTED' : MODES[c.dataset.map].tag;
  });
  document.getElementById('curmap').textContent = MODES[k].name;
  document.getElementById('ldname').textContent = MODES[k].name.toUpperCase();
  document.getElementById('ldsub').textContent = MODES[k].sub;
  if (!MODES[k].playable) lobToast(COMING);
}
document.querySelectorAll('.mcard[data-map]').forEach(c => {
  const pick = () => { selectMode(c.dataset.map); if (MODES[c.dataset.map].playable) closeMaps(); };
  c.addEventListener('click', pick);
  c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
});

document.querySelector('.map').addEventListener('click', openMaps);
document.querySelector('.map').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openMaps(); });
document.getElementById('mapsx').addEventListener('click', closeMaps);
maps.addEventListener('click', e => { if (e.target === maps) closeMaps(); });
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeMaps(); });

(() => {
  const start = document.querySelector('.start'), load = document.getElementById('load'), pct = document.getElementById('lpct'), bar = document.getElementById('lbar');
  let busy = false;
  start.addEventListener('click', () => {
    if (busy) return;
    if (!MODES[curMode].playable) { lobToast(COMING); return; }   // Mandir Khandhar main mode: not ready yet
    busy = true; start.disabled = true;
    pct.textContent = '0%'; bar.style.width = '0%';
    load.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => load.classList.add('show')));
    setTimeout(() => { location.href = MODES[curMode].url; }, 350);   // real % is shown on the game page and hits 100% only when the game is ready
  });
})();
