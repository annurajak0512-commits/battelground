(() => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('c');
const MOB = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
const gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
if (!gl) { document.body.textContent = 'Is browser mein WebGL2 nahi chal raha. Chrome update karo.'; return; }

/* ================= math ================= */
const I4 = () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
const mul = (a, b) => { const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k]; o[c*4+r] = s; } return o; };
const T = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
const Sc = (x, y, z) => { const m = I4(); m[0] = x; m[5] = y; m[10] = z; return m; };
const RY = a => { const c = Math.cos(a), s = Math.sin(a), m = I4(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
const RX = a => { const c = Math.cos(a), s = Math.sin(a), m = I4(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const RZ = a => { const c = Math.cos(a), s = Math.sin(a), m = I4(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const chain = (...ms) => ms.reduce(mul);
const TRS = (x, y, z, ry, sx, sy, sz) => chain(T(x, y, z), RY(ry || 0), Sc(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz));
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; };
const ortho = (h, n, f) => { const m = I4(); m[0] = 1 / h; m[5] = 1 / h; m[10] = -2 / (f - n); m[14] = -(f + n) / (f - n); return m; };
const norm3 = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const look = (e, t, up) => { const z = norm3([e[0]-t[0], e[1]-t[1], e[2]-t[2]]);
  const x = norm3([up[1]*z[2]-up[2]*z[1], up[2]*z[0]-up[0]*z[2], up[0]*z[1]-up[1]*z[0]]);
  const y = [z[1]*x[2]-z[2]*x[1], z[2]*x[0]-z[0]*x[2], z[0]*x[1]-z[1]*x[0]];
  const m = I4(); m[0]=x[0]; m[4]=x[1]; m[8]=x[2]; m[1]=y[0]; m[5]=y[1]; m[9]=y[2]; m[2]=z[0]; m[6]=z[1]; m[10]=z[2];
  m[12] = -(x[0]*e[0]+x[1]*e[1]+x[2]*e[2]); m[13] = -(y[0]*e[0]+y[1]*e[1]+y[2]*e[2]); m[14] = -(z[0]*e[0]+z[1]*e[1]+z[2]*e[2]); return m; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAng = (a, b, k) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };

/* ================= procedural meshes ================= */
const pushTri = (o, a, b, c) => {
  const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
  const cx = uy*vz-uz*vy, cy = uz*vx-ux*vz, cz = ux*vy-uy*vx;
  if (cx*cx + cy*cy + cz*cz < 1e-12) return;
  if (cx*(a[3]+b[3]+c[3]) + cy*(a[4]+b[4]+c[4]) + cz*(a[5]+b[5]+c[5]) < 0) { const t = b; b = c; c = t; }
  o.push(...a, ...b, ...c);
};
function boxP() { const o = [], ax = [[1,0,0],[0,1,0],[0,0,1]];
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const n = ax[i].map(v => v * s), u = ax[(i+1)%3], v = ax[(i+2)%3];
    const pt = (a, b) => [0,1,2].map(k => n[k]*.5 + u[k]*a*.5 + v[k]*b*.5).concat(n);
    const A = pt(-1,-1), B = pt(1,-1), C = pt(1,1), D = pt(-1,1); pushTri(o, A, B, C); pushTri(o, A, C, D); }
  return o; }
function cylP(seg, tr) { const o = [], rb = .5, rt = .5 * tr, sl = rb - rt;
  for (let i = 0; i < seg; i++) {
    const a0 = i/seg*6.2832, a1 = (i+1)/seg*6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const nn = (c, s) => { const l = Math.hypot(c, sl, s); return [c/l, sl/l, s/l]; };
    const n0 = nn(c0, s0), n1 = nn(c1, s1);
    const b0 = [c0*rb,-.5,s0*rb,...n0], b1 = [c1*rb,-.5,s1*rb,...n1], t0 = [c0*rt,.5,s0*rt,...n0], t1 = [c1*rt,.5,s1*rt,...n1];
    pushTri(o, b0, b1, t1); pushTri(o, b0, t1, t0);
    if (rt > 0) pushTri(o, [0,.5,0,0,1,0], [c0*rt,.5,s0*rt,0,1,0], [c1*rt,.5,s1*rt,0,1,0]);
    pushTri(o, [0,-.5,0,0,-1,0], [c0*rb,-.5,s0*rb,0,-1,0], [c1*rb,-.5,s1*rb,0,-1,0]); }
  return o; }
function sphP(la, lo) { const o = [];
  const pt = (i, j) => { const th = i/la*Math.PI, ph = j/lo*6.2832, x = Math.sin(th)*Math.cos(ph), y = Math.cos(th), z = Math.sin(th)*Math.sin(ph); return [x*.5, y*.5, z*.5, x, y, z]; };
  for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = pt(i,j), b = pt(i+1,j), c = pt(i+1,j+1), d = pt(i,j+1); pushTri(o, a, b, c); pushTri(o, a, c, d); }
  return o; }
function quadP() { const o = [], n = [0,1,0]; const p = (x, z) => [x, 0, z, ...n];
  pushTri(o, p(-.5,-.5), p(.5,-.5), p(.5,.5)); pushTri(o, p(-.5,-.5), p(.5,.5), p(-.5,.5)); return o; }
const P = { box: boxP(), cyl: cylP(14, 1), cyl2: cylP(12, .7), cone: cylP(14, 0), sph: sphP(10, 14), sphL: sphP(6, 8), quad: quadP() };

const H3 = (x, y, z, s) => { const v = Math.sin(x*12.9898 + y*78.233 + z*37.719 + s*4.1) * 43758.5453; return v - Math.floor(v); };
class Builder {
  constructor() { this.d = []; }
  add(prim, m, col, j = 0, disp = 0, seed = 0) {
    const a0 = [m[0],m[1],m[2]], a1 = [m[4],m[5],m[6]], a2 = [m[8],m[9],m[10]];
    const cr = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const c0 = cr(a1, a2), c1 = cr(a2, a0), c2 = cr(a0, a1);
    for (let i = 0; i < prim.length; i += 6) {
      let x = prim[i], y = prim[i+1], z = prim[i+2]; const nx = prim[i+3], ny = prim[i+4], nz = prim[i+5];
      if (disp) { const k = (H3(x, y, z, seed) - .5) * disp; x += nx*k; y += ny*k; z += nz*k; }
      const px = m[0]*x+m[4]*y+m[8]*z+m[12], py = m[1]*x+m[5]*y+m[9]*z+m[13], pz = m[2]*x+m[6]*y+m[10]*z+m[14];
      const wx = c0[0]*nx+c1[0]*ny+c2[0]*nz, wy = c0[1]*nx+c1[1]*ny+c2[1]*nz, wz = c0[2]*nx+c1[2]*ny+c2[2]*nz;
      const l = Math.hypot(wx, wy, wz) || 1, f = 1 + j * (H3(px, py, pz, seed + 1) - .5) * 2;
      this.d.push(px, py, pz, wx/l, wy/l, wz/l, col[0]*f, col[1]*f, col[2]*f);
    } return this; }
  build() { const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.d), gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    return { vao, n: this.d.length / 9 }; }
}
const WH = [1,1,1], ID = I4();
const unit = p => new Builder().add(p, ID, WH).build();
const M = { box: unit(P.box), sph: unit(P.sph), cyl: unit(P.cyl), cone: unit(P.cone), cyl2: unit(P.cyl2), quad: unit(P.quad) };

// trees
const GR = [[.13,.33,.08], [.18,.4,.1], [.1,.28,.09]];
M.tree0 = new Builder().add(P.cyl2, TRS(0,2.2,0,0,.6,4.4,.6), [.3,.2,.12], .3)
  .add(P.sph, TRS(0,5.6,0,0,4.6,3.8,4.6), GR[0], .35, .25, 1).add(P.sph, TRS(1.7,4.6,.8,0,3.2), GR[1], .35, .25, 2)
  .add(P.sph, TRS(-1.6,5,-.7,0,3.4), GR[2], .35, .25, 3).add(P.sph, TRS(.3,7.2,-.2,0,3), GR[1], .35, .25, 4).build();
const pine = new Builder().add(P.cyl2, TRS(0,1.5,0,0,.5,3,.5), [.25,.17,.1], .3);
[[2.6,5,3.2],[4.2,4,2.5],[5.6,3.2,1.9],[7,2.4,1.3]].forEach(([y, w, h], i) => pine.add(P.cone, TRS(0,y,0,0,w,h+1.2,w), GR[i % 3].map(v => v * .8), .3, .15, 5 + i));
M.tree1 = pine.build();
M.bush = new Builder().add(P.sph, TRS(0,.9,0,0,2.2,1.6,2.2), GR[1], .4, .3, 7).add(P.sph, TRS(1,.7,.4,0,1.5), GR[0], .4, .3, 8).add(P.sph, TRS(-.9,.6,-.3,0,1.4), GR[2], .4, .3, 9).build();
M.rock0 = new Builder().add(P.sph, TRS(0,.8,0,0,3,2.2,2.7), [.42,.38,.34], .25, .6, 11).build();
M.rock1 = new Builder().add(P.sph, TRS(0,1.2,0,0,2.4,3,2.2), [.36,.33,.3], .25, .6, 12).add(P.sph, TRS(1.4,.5,.6,0,1.6), [.4,.36,.32], .25, .5, 13).build();
M.cliff = new Builder().add(P.sph, TRS(0,.5,0,0,1,1,1), [.5,.4,.32], .3, .55, 14).build();
const ST = [.62,.57,.5];
M.pillar = new Builder().add(P.box, TRS(0,.2,0,0,1.6,.4,1.6), ST, .1).add(P.cyl2, TRS(0,2.5,0,0,1,4.2,1), ST, .12, .08, 15)
  .add(P.box, TRS(0,4.75,0,0,1.5,.35,1.5), ST, .1).build();
M.pillarB = new Builder().add(P.box, TRS(0,.2,0,0,1.6,.4,1.6), ST, .1).add(P.cyl2, TRS(0,1.5,0,.5,1,2.2,1), ST, .15, .25, 16)
  .add(P.box, TRS(1.2,.25,.8,.6,.9,.5,.7), ST, .15).build();
M.torch = new Builder().add(P.cyl2, TRS(0,.9,0,0,.16,1.8,.16), [.2,.13,.08], .2).add(P.cyl2, TRS(0,1.85,0,0,.4,.3,.4), [.18,.15,.12], .2).build();
M.flame = new Builder().add(P.cone, TRS(0,2.2,0,0,.34,.8,.34), [1,.55,.12]).add(P.sph, TRS(0,2.05,0,0,.3), [1,.8,.3]).build();
M.log = new Builder().add(P.cyl, chain(RZ(Math.PI/2), Sc(.95,1,.95)), [.33,.21,.12], .35, .08, 17)
  .add(P.cyl, TRS(-.2,.2,0,0,.28,.5,.28), [.28,.18,.1], .3).add(P.cyl, TRS(.25,.5,.1,0,.25,.5,.25), [.3,.2,.1], .3).build();
M.idol = new Builder().add(P.box, TRS(0,.3,0,0,2.1,.6,2.1), ST, .12).add(P.box, TRS(0,1.5,0,0,1.6,1.8,1.4), ST, .12, .08, 18)
  .add(P.box, TRS(0,2.85,0,0,1.3,1.1,1.2), ST, .12, .06, 19).add(P.box, TRS(0,3.5,0,0,1.5,.25,1.4), [.5,.46,.4], .1).build();
M.eyes = new Builder().add(P.box, TRS(-.3,2.95,-.62,0,.25,.18,.1), [1,.4,.1]).add(P.box, TRS(.3,2.95,-.62,0,.25,.18,.1), [1,.4,.1]).build();
M.coin = new Builder().add(P.cyl, chain(RX(Math.PI/2), Sc(.7,.1,.7)), [1,.78,.2]).build();


/* ================= MATCH SOLDIER : same model / same AK-47 standing pose as in the game =================
   (code copied from map.js: charItems / armedArms / gunItems / hands / arms; the game state is replaced by a fixed idle state) */
const CFG = { h: 1.5, walk: 2.5, run: 5.5 };
const W = { has: true, out: true, sel: 0, scope: 0, adsK: 0, aimK: 0, kick: 0, flash: 0, reload: 0, med: 0, rs4: 1 };
const PL = { x: 0, z: 0, cy: .09, face: 0, st: 0, air: false, phase: 0, speed: 0, fight: 0, punch: 0, hand: 0 };
const cam = { yaw: 0, pitch: 0 };
const GA = { m: 0, r: 0, land: 0, wasAir: false, draw: 0, key: '', lean: 0, yaw: 0, stPrev: 0, trT: 9, trDir: 0 };
const CH = { yaw: .5, sc: 1.85 };
let muzzleW = [0, 0, 0], dt = .016, STAND = 1, SWENV = 0, SWK = null, FPV = false; const DEB = [], STEP = .3;
const STAND_YAW3 = 1.0, STAND_PIT3 = .55, STAND_YAW1 = .78, STAND_PIT1 = .42;
const angd = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
const NEUTRAL_RP = { tilt: 0, mag: 0, grab: 0, tap: 0, bolt: 0, mo: null, hide: false, spawn: false, mk: 1, hw: 0, hand: null, hold: 0, opn: 0 };
const reloadPose = () => NEUTRAL_RP, swapPose = () => null, swSetK = () => {}, swBodyPocket = () => [0, 0, 0], swBodyWay = () => [0, 0, 0];
function proneArms() {} function flashItems() { return []; }
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function domeP(la, lo) { const o = [];
  const pt = (i, j) => { const th = i / la * Math.PI / 2, ph = j / lo * 6.2832, x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph); return [x * .5, y * .5, z * .5, x, y, z]; };
  for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1); pushTri(o, a, b, c); pushTri(o, a, c, d); }
  return o; }
P.sphH = sphP(16, 24); P.cylH = cylP(22, 1); P.dome = domeP(8, 24);
M.sphH = unit(P.sphH); M.cylH = unit(P.cylH); M.dome = unit(P.dome);
const GS = .72, MTL = [.1, .1, .11], WD = [.5, .26, .12], WD2 = [.42, .2, .09], MED_T = 2.2, MUZ = [0, .012, .74];
let RELOAD_T = 2;
const GUNP = [   // AK-47, +z = muzzle, units (before GS scale): length ~1.13 -> 0.81 m
  [M.box, TRS(0, 0, 0, 0, .05, .075, .3), MTL, .8], [M.box, TRS(0, .045, -.01, 0, .046, .02, .27), MTL, .7],
  [M.cylH, chain(T(0, .012, .47), RX(Math.PI / 2), Sc(.026, .4, .026)), MTL, .9], [M.cylH, chain(T(0, .052, .38), RX(Math.PI / 2), Sc(.022, .26, .022)), MTL, .8],
  [M.box, TRS(0, -.012, .33, 0, .058, .05, .22), WD, .3], [M.box, TRS(0, .036, .3, 0, .05, .028, .19), WD2, .3],
  [M.box, TRS(0, .062, .6, 0, .012, .05, .012), MTL, .6], [M.box, TRS(0, .045, .585, 0, .03, .03, .03), MTL, .6], [M.cylH, chain(T(0, .012, .69), RX(Math.PI / 2), Sc(.034, .05, .034)), MTL, .9],
  [M.box, TRS(0, .055, .08, 0, .025, .03, .035), MTL, .7], [M.box, chain(T(0, -.02, -.27), RX(-.12), Sc(.045, .1, .24)), WD, .3], [M.box, TRS(0, -.04, -.4, 0, .05, .12, .025), MTL, .5],
  [M.box, chain(T(0, -.085, -.1), RX(.35), Sc(.038, .1, .045)), WD, .3], [M.box, chain(T(0, -.1, .04), RX(.12), Sc(.036, .14, .06)), MTL, .5], [M.box, chain(T(0, -.19, .075), RX(.4), Sc(.036, .1, .06)), MTL, .5],
  [M.box, TRS(0, -.055, -.03, 0, .01, .02, .1), MTL, .4]];

const SNP = [   // sniper rifle (AWM jaisa), +z = muzzle, grip/foregrip AK wale points par
  [M.box, TRS(0, 0, 0, 0, .05, .075, .34), [.18, .22, .15], .5], [M.box, TRS(0, .04, 0, 0, .046, .02, .3), MTL, .7],
  [M.cylH, chain(T(0, .012, .62), RX(Math.PI / 2), Sc(.022, .8, .022)), MTL, .9], [M.cylH, chain(T(0, .012, 1.04), RX(Math.PI / 2), Sc(.036, .08, .036)), MTL, .9],
  [M.box, TRS(0, -.012, .36, 0, .056, .05, .26), [.2, .24, .16], .4], [M.box, chain(T(0, -.02, -.3), RX(-.1), Sc(.05, .11, .3)), [.2, .24, .16], .3],
  [M.box, TRS(0, .045, -.3, 0, .05, .03, .2), WD2, .3], [M.box, TRS(0, -.045, -.46, 0, .05, .13, .025), MTL, .5],
  [M.cylH, chain(T(.052, .03, -.04), RZ(Math.PI / 2), Sc(.012, .07, .012)), MTL, .7], [M.sphH, chain(T(.092, .03, -.04), Sc(.024)), MTL, .7],
  [M.box, chain(T(0, -.085, -.1), RX(.35), Sc(.038, .1, .045)), WD, .3], [M.box, chain(T(0, -.1, .06), RX(.05), Sc(.036, .08, .06)), MTL, .5],
  [M.cylH, chain(T(.03, -.07, .72), RX(Math.PI / 2), RZ(-.5), Sc(.008, .22, .008)), MTL, .6], [M.cylH, chain(T(-.03, -.07, .72), RX(Math.PI / 2), RZ(.5), Sc(.008, .22, .008)), MTL, .6]];
const PSP = [   // pistol, +z = muzzle, grip AK wale hi point par (right hand)
  [M.box, TRS(0, .03, .045, 0, .042, .05, .3), [.14, .14, .16], .8], [M.box, TRS(0, -.006, .03, 0, .04, .03, .24), [.2, .2, .22], .6],
  [M.cylH, chain(T(0, .03, .21), RX(Math.PI / 2), Sc(.016, .05, .016)), MTL, .9], [M.box, chain(T(0, -.085, -.1), RX(.35), Sc(.038, .1, .045)), WD, .3],
  [M.box, chain(T(0, -.125, -.088), RX(.35), Sc(.03, .06, .038)), MTL, .5], [M.box, TRS(0, -.03, .06, 0, .01, .014, .07), MTL, .6],
  [M.box, TRS(0, -.026, .035, 0, .008, .02, .008), MTL, .7], [M.box, TRS(0, .056, -.1, 0, .02, .01, .02), MTL, .7]];
const GUN = [
  { name: 'AK-47', parts: GUNP, muz: [0, .012, .74], rail: .08, fz: .6, magAt: [13, 14], magMax: 30, mag: 30, cd: .1, rt: 1.5, rec: 1, snd: 'shot', dmg: 22, hs: 2 },
  { name: 'SNIPER', parts: SNP, muz: [0, .012, 1.08], rail: .09, fz: .95, magAt: [11], magMax: 5, mag: 5, cd: 1.1, rt: 1.8, rec: 5, snd: 'snipe', dmg: 75, hs: 3 },
  { name: 'PISTOL', parts: PSP, muz: [0, .03, .245], rail: .06, fz: .17, rz: -.08, magAt: [4], magMax: 12, mag: 12, cd: .2, rt: 1.3, rec: 1.6, snd: 'shot', dmg: 28, hs: 2, pist: true, lh: [0, -.07, .02] }];
const ZOOM = [1.25, 1.5, 3], SCOPEN = ['NO SCOPE', 'RED DOT', '3x SCOPE'];
const pt3 = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const mix2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const limbM = (p, q, t) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], len = Math.hypot(dx, dy, dz) || .001, hz = Math.hypot(dx, dz);
  return chain(T((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), RY(Math.atan2(dx, dz)), RX(Math.PI / 2 - Math.atan2(dy, hz)), Sc(t, len, t)); };
const zbeam = (p, q, t) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], len = Math.hypot(dx, dy, dz) || .001, hz = Math.hypot(dx, dz);
  return chain(T((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), RY(Math.atan2(dx, dz)), RX(-Math.atan2(dy, hz)), Sc(t, t, len)); };
function ik2(S, Hh, pole, a, b) { const d = [Hh[0] - S[0], Hh[1] - S[1], Hh[2] - S[2]], r = Math.hypot(d[0], d[1], d[2]) || .001, rr = clamp(r, .08, a + b - .004), u = [d[0] / r, d[1] / r, d[2] / r];
  const h = (a * a - b * b + rr * rr) / (2 * rr), q = Math.sqrt(Math.max(a * a - h * h, 0)), dp = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2];
  let p0 = [pole[0] - u[0] * dp, pole[1] - u[1] * dp, pole[2] - u[2] * dp]; const pl = Math.hypot(p0[0], p0[1], p0[2]) || 1; p0 = [p0[0] / pl, p0[1] / pl, p0[2] / pl];
  return [[S[0] + u[0] * h + p0[0] * q, S[1] + u[1] * h + p0[1] * q, S[2] + u[2] * h + p0[2] * q], [S[0] + u[0] * rr, S[1] + u[1] * rr, S[2] + u[2] * rr]]; }
// sight line ki height (gun units) aur ADS me gun kitni paas aaye (camera z)
const FIT3 = .86;
const SIGHT_Y = (g, sk) => sk === 0 ? .095 : g.rail + (sk === 1 ? .072 : .082 * FIT3);
const ADS_Z = [-.3, -.104, -.1255];
function tubeP(seg, ri) { const o = [], R = .5, r = .5 * ri;
  for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, c0 = Math.cos(a), s0 = Math.sin(a), c1 = Math.cos(b), s1 = Math.sin(b);
    const quad = (p, q, u, v) => { pushTri(o, p, q, u); pushTri(o, p, u, v); };
    for (const [rad, d] of [[R, 1], [r, -1]]) quad([c0 * rad, -.5, s0 * rad, c0 * d, 0, s0 * d], [c1 * rad, -.5, s1 * rad, c1 * d, 0, s1 * d], [c1 * rad, .5, s1 * rad, c1 * d, 0, s1 * d], [c0 * rad, .5, s0 * rad, c0 * d, 0, s0 * d]);
    for (const y of [-.5, .5]) { const n = Math.sign(y); quad([c0 * r, y, s0 * r, 0, n, 0], [c0 * R, y, s0 * R, 0, n, 0], [c1 * R, y, s1 * R, 0, n, 0], [c1 * r, y, s1 * r, 0, n, 0]); } }
  return o; }
M.tube = unit(tubeP(32, .86));
// gol kono wala frame (XY me, Z me motai), kinare chamfer kiye hue
function frameP(ow, oh, or, iw, ih, ir, dp, bv) { const o = [], N = 8;
  const loop = (w, h, r, z, nz, s) => { const L = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], c) => { for (let i = 0; i <= N; i++) {
    const a = (c + i / N) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), k = Math.hypot(1, nz);
    L.push([sx * (w / 2 - r) + ca * r, sy * (h / 2 - r) + sa * r, z, ca * s / k, sa * s / k, nz / k]); } }); return L; };
  const band = (A, B) => { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; pushTri(o, A[i], A[j], B[j]); pushTri(o, A[i], B[j], B[i]); } };
  const h = dp / 2, flat = (L, n) => L.map(p => [p[0], p[1], p[2], 0, 0, n]);
  for (const [w, ht, r, s] of [[ow, oh, or, 1], [iw, ih, ir, -1]]) { const edge = z => loop(w - 2 * s * bv, ht - 2 * s * bv, r - s * bv, z, Math.sign(z), s);
    band(loop(w, ht, r, -h + bv, 0, s), loop(w, ht, r, h - bv, 0, s));
    for (const e of [-1, 1]) band(loop(w, ht, r, e * (h - bv), e, s), edge(e * h)); }
  for (const e of [-1, 1]) band(flat(loop(ow - 2 * bv, oh - 2 * bv, or - bv, e * h, 0, 1), e), flat(loop(iw + 2 * bv, ih + 2 * bv, ir + bv, e * h, 0, 1), e));
  return o; }
M.thin = unit(tubeP(40, .915));   // eyepiece ki patli deewar
M.rim = unit(frameP(.115, .093, .025, .107, .085, .021, .006, .0015));
M.hood = unit(frameP(.144, .118, .036, .108, .086, .022, .036, .005));
/* ---- scope lens: zoom wali picture sirf lens ke andar ---- */
function gunItems(parent, cast, gi, sc) { const out = [], g = GUN[gi === undefined ? W.sel : gi], swp = gi === undefined ? swapPose() : null, sk = swp ? swp.sk : Math.min(sc === undefined ? W.scope : sc, g.pist ? 1 : 2), r = g.rail;
  let fit = null;   // 3x ko ek saath chhota karne ke liye
  const add = (mesh, m, tint, spec, emi) => out.push({ mesh, M: mul(parent, fit ? mul(fit, m) : m), mode: 4, tint, spec: spec || 0, emi: emi || 0, sway: 0, cast: !!cast && !emi });
  const aiming = !cast && W.adsK > .5;   // cast=false matlab 1st person
  const R = gi === undefined ? reloadPose() : null, magAt = g.magAt, mc = [0, 0, 0]; magAt.forEach(i => { const m = g.parts[i][1]; mc[0] += m[12] / magAt.length; mc[1] += m[13] / magAt.length; mc[2] += m[14] / magAt.length; });
  g.parts.forEach(([mesh, m, tint, spec], i) => { if (aiming && m[14] < -.2) return;
    if (R && R.mo && magAt.includes(i)) { if (!R.hide) add(mesh, chain(T(R.mo[0], R.mo[1], R.mo[2]), T(mc[0], mc[1], mc[2]), Sc(R.mk, R.mk, R.mk), T(-mc[0], -mc[1], -mc[2]), m), tint, spec); } else add(mesh, m, tint, spec); });
  if (R && R.spawn && !W.rs4) { W.rs4 = 1;   // purana mag haath se chhoot kar duniya me girta hai (gravity + ghoomna)
    const PM = mul(parent, T(R.mo[0], R.mo[1], R.mo[2])), lf = v3n([parent[0], parent[1], parent[2]]), fw = v3n([parent[8], parent[9], parent[10]]);
    DEB.push({ parts: magAt.map(i => g.parts[i]), PM, c0: pt3(PM, mc), v: [lf[0] * 2.4 + fw[0] * .9, lf[1] * 2.4 + fw[1] * .9 + 1.3, lf[2] * 2.4 + fw[2] * .9], t: 0, p: [0, 0, 0], a: 0, w: 11, land: false }); }
  // iron sights: aage ki pin + peeche ka notch, dono ki top SIGHT_Y[0] par
  const fz = g.fz, rzs = g.rz === undefined ? .08 : g.rz;
  add(M.box, TRS(0, .072, fz, 0, .006, .046, .008), MTL, .6); add(M.box, TRS(0, .05, fz, 0, .034, .012, .02), MTL, .6);
  for (const s of [-1, 1]) { add(M.box, TRS(s * .019, .075, fz, 0, .006, .05, .012), MTL, .6); add(M.box, TRS(s * .014, .08, rzs, 0, .012, .03, .014), MTL, .7); }
  add(M.box, TRS(0, .056, rzs, 0, .04, .02, .02), MTL, .7);
  const lens = (y, z, wd, ht, type) => out.push({ lens: type, mesh: M.quad, M: mul(parent, mul(fit || T(0, 0, 0), chain(T(0, y, z), RX(Math.PI / 2), Sc(wd, 1, ht)))) });
  const tube = (y, z, dia, len) => add(M.tube, chain(T(0, y, z), RX(Math.PI / 2), Sc(dia, len, dia)), MTL, .8);
  const DK = [.11, .115, .13], MID = [.23, .235, .26], HI = [.5, .5, .53];
  const box = (x, y, z, w, h, l, c, rz) => add(M.box, chain(T(x, y, z), RZ(rz || 0), Sc(w, h, l)), c || MTL, .75);
  const cylX = (x, y, z, dia, len, c) => add(M.cylH, chain(T(x, y, z), RZ(Math.PI / 2), Sc(dia, len, dia)), c || MTL, .85);
  const cylY = (x, y, z, dia, len, c) => add(M.cylH, chain(T(x, y, z), Sc(dia, len, dia)), c || MTL, .85);
  if (swp) fit = swp.Xf;
  if (sk === 1) { const y = SIGHT_Y(g, 1);                        // RED DOT: reflex sight (gol kono wala hood + mount)
    add(M.hood, T(0, y, .06), DK, .85); add(M.rim, T(0, y, .039), HI, 1); add(M.hood, chain(T(0, y, .082), Sc(.955, .95, .3)), MID, .9);
    box(0, y - .062, .055, .124, .014, .07, DK); box(0, y - .052, .045, .09, .007, .04, MID);                 // neeche ka body
    box(0, (r + y - .07) / 2, .055, .07, Math.max(.008, y - .07 - r), .085, DK);
    box(0, r + .006, .055, .078, .012, .11, MTL); for (const z of [.012, .098]) box(0, r + .014, z, .084, .007, .012, MID);   // rail clamp
    for (const s of [-1, 1]) { box(s * .066, y - .04, .055, .012, .05, .04, DK, s * .22);                   // side ke sahare
      cylX(s * .068, y - .062, .04, .024, .016, MID); cylX(s * .078, y - .062, .04, .011, .006, HI);          // screw knob
      cylX(s * .043, r + .008, .09, .018, .014, HI); }
    box(.068, r + .012, .06, .008, .014, .062, MID, .12); cylY(0, y + .061, .058, .012, .006, HI);           // lever, upar screw
    lens(y, .06, .112, .09, 1); }
  else if (sk === 2) { const y = r + .082; fit = swp ? mul(swp.Xf, chain(T(0, r, 0), Sc(FIT3, FIT3, FIT3), T(0, -r, 0))) : chain(T(0, r, 0), Sc(FIT3, FIT3, FIT3), T(0, -r, 0));                   // 3x: khokhli nali, turret, ring mount, lever
    tube(y, .07, .126, .26); tube(y, .2, .15, .07); tube(y, .242, .158, .016); add(M.thin, chain(T(0, y, -.045), RX(Math.PI / 2), Sc(.136, .04, .136)), DK, .9);
    for (const [z, dia] of [[-.066, .134], [-.026, .141]]) add(M.thin, chain(T(0, y, z), RX(Math.PI / 2), Sc(dia, .003, dia)), HI, 1);
    tube(y, -.022, .144, .006); tube(y, .004, .134, .006); tube(y, .16, .136, .012);
    const knurl = (z, rad, n, len, c) => { for (let k = 0; k < n; k++) { const a = k / n * 6.2832; box(Math.cos(a) * rad, y + Math.sin(a) * rad, z, .005, .007, len, c, a); } };
    knurl(-.044, .069, 36, .022, MID); knurl(.2, .076, 30, .03, DK);
    // upar aur dono side ke turret (daant wali topi, safed nishan)
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0]]) { const at = (R, dia, len, c) => (dx ? cylX : cylY)(dx * R, y + dy * R, .0, dia, len, c);
      at(.074, .05, .03, DK); at(.098, .046, .026, MID); at(.114, .052, .007, HI); at(.121, .03, .008, DK); at(.126, .012, .003, HI);
      for (let k = 0; k < 14; k++) { const a = k / 14 * 6.2832, u = Math.cos(a) * .022, w = Math.sin(a) * .022, R = .098;
        if (dy) box(u * 1.08, y + R, w * 1.08, .005, .022, .005, DK); else box(dx * R, y + u * 1.08, w * 1.08, .022, .005, .005, DK); } }
    box(0, y + .129, -.002, .003, .002, .018, [.85, .85, .82]);
    // do ring mount + clamp screw
    for (const z of [.035, .13]) { tube(y, z, .148, .028);
      box(0, (r + y - .064) / 2, z, .036, Math.max(.008, y - .064 - r), .028, DK);
      for (const s of [-1, 1]) { box(s * .074, y - .018, z, .018, .016, .026, MID); box(s * .074, y + .018, z, .018, .016, .026, MID); cylY(s * .076, y + .029, z, .011, .007, HI); } }
    box(0, r + .008, .08, .075, .016, .15, DK); for (const z of [.02, .06, .1, .14]) box(0, r + .019, z, .08, .006, .012, MID);
    // quick-release lever (left) aur nut (right)
    for (const z of [.025, .12]) { cylX(-.05, r + .008, z, .026, .02, MID); box(-.074, r + .002, z - .014, .014, .016, .052, DK, -.35); box(-.082, r - .001, z - .04, .018, .02, .014, MTL, -.35);
      cylX(.047, r + .008, z, .022, .018, MID); cylX(.058, r + .008, z, .01, .006, HI); }
    add(M.cylH, chain(T(0, y, .228), RX(Math.PI / 2), Sc(.128, .004, .128)), [.1, .2, .3], 1, .15);
    lens(y, -.064, .122, .122, 2); }
  return out; }
/* ================= HAATH: 5 ungliyan (har ungli me 3 jod), angootha alag (part 29) ================= */
// FNG: [ungli ka x (angoothe ki taraf se: index, middle, ring, pinky), 3 hisso ki lambai, moti]  (insaan ke haath ka anupaat: hatheli ~.09, beech ki ungli ~.09)
const FNG = [[.031, .040, .025, .020, .0215], [.011, .044, .028, .021, .0225], [-.010, .040, .026, .019, .0215], [-.029, .032, .020, .017, .0185]];
// pose = [index, middle, ring, pinky mudna 0..1, ungliyon ka phailna, angootha: bahar, hatheli ki taraf, jod1, jod2]
const HPS = { relax: [.2, .26, .32, .38, .07, .5, .3, .15, .1], loose: [.66, .7, .74, .78, 0, .3, .95, .4, .4], fist: [1, 1, 1, 1, 0, .1, 1.2, .6, .75],
  open: [.06, .08, .1, .13, .26, .7, .1, .05, .05], grip: [.14, .84, .9, .94, 0, .3, .95, .55, .6], guard: [.52, .58, .62, .66, 0, .35, .6, .3, .25],
  flat: [.08, .1, .12, .16, .1, .45, .2, .08, .08], grab: [.6, .66, .7, .74, 0, .4, .85, .35, .3] };
const HST = {}, hmix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function handPose(key, tg) { let s = HST[key]; if (!s) s = HST[key] = tg.slice(); const k = 1 - Math.exp(-18 * Math.min(dt, .05)); for (let i = 0; i < 9; i++) s[i] += (tg[i] - s[i]) * k; return s; }
const v3n = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const v3x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function hFrame(Y, Z) { Y = v3n(Y); const d = Y[0] * Z[0] + Y[1] * Z[1] + Y[2] * Z[2]; Z = v3n([Z[0] - Y[0] * d, Z[1] - Y[1] * d, Z[2] - Y[2] * d]); return [v3x(Y, Z), Y, Z]; }
const hMat = (F, W) => new Float32Array([F[0][0], F[0][1], F[0][2], 0, F[1][0], F[1][1], F[1][2], 0, F[2][0], F[2][1], F[2][2], 0, W[0], W[1], W[2], 1]);
// H: haath ka matrix (Y = ungliyon ki taraf, Z = hatheli kidhar dekh rahi hai, kalai se shuru);  tx: +1 seedha haath, -1 ulta haath (angootha kis taraf)
function handDraw(add, H, tx, P) {
  const C = GLV, sp = P[4], dz = [1, .3, -.4, -1.2];
  add(M.box, chain(H, T(0, .045, 0), Sc(.082, .09, .034)), C, .25);
  add(M.sphH, chain(H, T(0, .008, .002), Sc(.08, .056, .042)), C, .25);
  add(M.cylH, chain(H, T(0, .09, 0), RZ(Math.PI / 2), Sc(.033, .086, .033)), C, .25);
  for (let i = 0; i < 4; i++) { const f = FNG[i], c = P[i]; let F = chain(H, T(tx * f[0], .09, 0), RZ(-tx * sp * dz[i]), RX(c * 1.42));
    for (let j = 0; j < 3; j++) { const L = f[1 + j], d = f[4] * (1 - .08 * j);
      add(M.cylH, chain(F, T(0, L / 2, 0), Sc(d, L, d)), C, .25); F = chain(F, T(0, L, 0)); add(M.sphH, chain(F, Sc(d * 1.02)), C, .25); F = chain(F, RX(c * (j === 0 ? 1.68 : 1.12))); } }
  add(M.sphH, chain(H, T(tx * .03, .034, .006), Sc(.034, .044, .03)), C, .25);   // angootha ka base (chhota kiya)
  { let F = chain(H, T(tx * .04, .033, .006), RZ(-tx * P[5]), RX(P[6] * .8 + P[7] * .7)); const Ls = [.027, .023], D = [.017, .015];   // angootha: sirf 2 hisse (proximal + tip)
    for (let j = 0; j < 2; j++) { add(M.cylH, chain(F, T(0, Ls[j] / 2, 0), Sc(D[j], Ls[j], D[j])), C, .25); F = chain(F, T(0, Ls[j], 0)); add(M.sphH, chain(F, Sc(D[j] * 1.02)), C, .25); F = chain(F, RX(P[8] * 1.1)); } } }
// 3rd person khali haath (chalna, daudna, kood, mukka)
function unarmedHand3(add, je, sd, e) {
  const guard = PL.fight > 0 ? 1 : 0; let P = hmix(HPS.relax, HPS.loose, clamp(GA.r * 1.1, 0, 1)); P = hmix(P, HPS.open, PL.air ? .9 : 0); P = hmix(P, HPS.fist, Math.max(guard, sm(0, .2, e)));
  P = P.map((v, i) => i < 4 ? v + .05 * GA.m * Math.sin(PL.phase + sd + i * .5) : v); P = handPose('u3' + sd, P);
  handDraw(add, chain(je, T(0, -.255, 0), RX(Math.PI), RY(-sd * (Math.PI / 2) * (1 - .55 * e))), sd < 0 ? 1 : -1, P); }
// lete hue khali haath: hatheli zameen par, aage badhte waqt ungliyan thodi mudti hain
function proneHand(add, base, E, Wr, sd, m, Hh) {
  const lift = clamp((Hh[1] - .055) / .07, 0, 1) * m; const P = handPose('p3' + sd, hmix(HPS.flat, HPS.relax, .25 + .6 * lift));
  handDraw(add, chain(base, hMat(hFrame([Wr[0] - E[0], (Wr[1] - E[1]) * .25, Wr[2] - E[2]], [0, -1, 0]), Wr)), sd < 0 ? 1 : -1, P); }
// 1st person khali haath: dono mutthi, mukka maarte waqt hatheli neeche ghumti hai
function fpFist(add, Mb, sd, lx, ly, lz, ex, g) {
  const st = [sd * .36, -.62, .1], d0 = v3n([lx - st[0], ly - st[1], lz + .04 - st[2]]), Y = v3n(mix2(d0, [0, .05, -1], ex * .7)), F = hFrame(Y, mix2([-sd, 0, 0], [0, -1, 0], ex));
  const Wr = [lx - Y[0] * .075, ly - Y[1] * .075, lz + .04 - Y[2] * .075]; add(M.cylH, mul(Mb, limbM(st, Wr, .075)), OLV, .1);
  const P = handPose('u1' + sd, hmix(HPS.loose, HPS.fist, Math.max(g, sm(0, .2, ex)))); handDraw(add, chain(Mb, hMat(F, Wr)), sd > 0 ? 1 : -1, P); }
/* ---- haath ka dhancha: kandha (deltoid), aasteen, kohni (skin), kalai ---- */
// aasteen kohni se pehle khatam hoti hai; kohni par skin ka jod hai jo dono hisson ko dhak leta hai, isliye mudne par gap/cut nahi dikhta
function arm3(add, parent, S0, E, Wr, k) {
  const Em = mix2(S0, E, .84), P = p => T(p[0], p[1], p[2]);
  add(M.sphH, chain(parent, P(S0), Sc(.14 * k)), OLV);                                   // kandha: gol joint, torso par fixed (aasteen ke sphere se bada, isliye overlap/glitch nahi)
  add(M.cylH, mul(parent, limbM(S0, Em, .097 * k)), OLV);                                // aasteen
  add(M.sphH, chain(parent, P(Em), Sc(.1 * k)), OLV);                                    // aasteen ka gol kinara
  add(M.cylH, mul(parent, limbM(Em, E, .083 * k)), SKN);                                 // kohni ke upar ki skin
  add(M.sphH, chain(parent, P(E), Sc(.087 * k)), SKN);                                   // kohni
  add(M.cylH, mul(parent, limbM(E, Wr, .078 * k)), SKN); }                               // kalai
// both arms hold the gun (grip + handguard); sleeve/skin colours; haath gun ke hisaab se ghoomte hain
function twoHandArms(parent, gm, Sr, Sl, poleR, poleL, add, rp, thick) {
  const hr = pt3(gm, [0, -.085, -.1]), gx = GUN[W.sel], sp = swapPose(), h0 = mix2(gx.lh || [0, -.03, .36], gx.pist ? [0, -.15 - .2 * rp.mag, -.04] : [0, -.19 - .28 * rp.mag, .07 - .05 * rp.mag], rp.grab), hl = pt3(gm, sp ? mix2(h0, sp.hand, sp.g) : rp.hw > 0 ? mix2(h0, rp.hand, rp.hw) : h0);
  const LL = FPV ? 1.5 + (sp ? .2 * sp.g : 0) : 1;   // 1st person: left haath handguard / scope tak sach me pahunchta hai (camera ke andar kandha peeche hota hai)
  const gax = [0, 1, 2].map(i => v3n([gm[i * 4], gm[i * 4 + 1], gm[i * 4 + 2]])), toP = v => [0, 1, 2].map(k => gax[0][k] * v[0] + gax[1][k] * v[1] + gax[2][k] * v[2]);
  const g = sp ? sp.g : 0, fv = FPV ? '1' : '3', trig = clamp(W.kick * 1.6, 0, 1);
  const oR = [[0, -.3, .95], [1, 0, 0]], oG = [[-.8, .2, .55], [0, 1, 0]], oS = [[-1, -.1, .1], [0, -1, 0]], oL = [mix2(oG[0], oS[0], g), mix2(oG[1], oS[1], g)];
  const pR = HPS.grip.slice(); pR[0] = .14 + .5 * trig;                                        // seedha haath: grip, index ungli trigger par
  let pL = hmix(HPS.guard, HPS.open, rp.opn); pL = hmix(pL, HPS.grab, rp.hold); pL = hmix(pL, HPS.open, sm(0, .4, g)); pL = hmix(pL, HPS.grab, sm(.62, .95, g));   // left: handguard -> khulna -> scope pakadna
  [[Sr, hr, poleR, 1, oR, pR, true, 'R', .04], [Sl, hl, poleL, LL, oL, pL, false, 'L', .04 + .012 * g]].forEach(([S0, Hh, pole, L, o, P0, rt, nm, hz]) => {
    const F = hFrame(toP(o[0]), toP(o[1])), Wt = [Hh[0] - F[1][0] * .05 - F[2][0] * hz, Hh[1] - F[1][1] * .05 - F[2][1] * hz, Hh[2] - F[1][2] * .05 - F[2][2] * hz];
    const [E, Wr] = ik2(S0, Wt, pole, .28 * L, .26 * L);
    arm3(add, parent, S0, E, Wr, thick); handDraw(add, chain(parent, hMat(F, Wr)), rt ? 1 : -1, handPose(nm + fv, P0)); }); }

const OLV = [.3, .35, .21], DRK = [.22, .27, .16], VEST = [.2, .24, .15], PACK = [.2, .22, .14], TAN = [.45, .36, .22], SKN = [.9, .69, .53], BLK = [.1, .09, .09], GLV = [.2, .2, .19], HELM = [.22, .28, .18], GLASS = [.07, .09, .11];
const PZ = { thL: 0, thR: 0, kL: .05, kR: .05, aL: 0, aR: 0, eL: -.2, eR: -.2, lean: 0, prone: 0, hL: 0, hR: 0, w: 0 };
/* crouch: front leg knee ~85 deg (thigh forward, shin slightly back), rear leg lower and further back; both heels raised, weight on the ball of the foot */
const legDropF = (th, k, h) => .38 * Math.cos(th) + .35 * Math.cos(th + k) + .09 * Math.cos(h) + .12 * Math.sin(h);
function charItems() {
  FPV = false;
  const S = CFG.h / 1.5, out = [], z = PZ, br = Math.sin(time * 1.7), armed = W.has && W.out;
  let slope = 0;
  if (false) { const dx = Math.sin(PL.face) * .6, dz = -Math.cos(PL.face) * .6, a = groundY(PL.x + dx, PL.z + dz, PL.y + STEP, STEP), b = groundY(PL.x - dx, PL.z - dz, PL.y + STEP, STEP);
    if (a > -1e8 && b > -1e8) slope = clamp(Math.atan2(a - b, 1.2), -.5, .5) * z.prone; }
  const base = chain(T(0, PL.cy, 0), RY(CH.yaw), RX(-slope), Sc(S * CH.sc, S * CH.sc, S * CH.sc));
  const add = (mesh, m, tint, spec) => out.push({ mesh, M: m, mode: 4, tint, spec: spec === undefined ? .1 : spec, emi: 0, sway: 0, cast: true });
  const legDrop = (th, k, h) => legDropF(th, k, h);
  let py = PL.air ? .82 : Math.max(legDrop(z.thL, z.kL, z.hL), legDrop(z.thR, z.kR, z.hR));
  const ph = PL.phase, up = (PL.st === 0 && !PL.air) ? GA.m : 0;
  py += ((.815 - .025 * GA.r - (.014 + .014 * GA.r) * Math.cos(2 * ph)) - py) * up;
  py -= .09 * Math.sin(Math.PI * GA.land) * (1 - z.prone); py += (.13 - py) * z.prone;
  const free = (1 - z.prone) * (PL.st === 0 ? 1 : .4) * (armed ? 1 - W.aimK : 1), twist = Math.sin(ph) * GA.m * (.09 + .11 * GA.r) * free, sway = Math.cos(ph) * GA.m * (.035 - .015 * GA.r) * free;
  // punch (direct, snappy)
  let e = 0, tw = 0, pa = 0; if (PL.punch > 0) { const u = 1 - PL.punch / PUNCH_T; e = u < .35 ? sm(0, .35, u) : 1 - sm(.35, 1, u); pa = PL.hand === 0 ? -1 : 1; tw = e * .4 * (PL.hand === 0 ? 1 : -1); }
  const crawl = z.prone * clamp(PL.speed / .8, 0, 1);   // rengte waqt kamar hilti hai
  const root = chain(base, T(sway * .5, py, 0), RX(z.prone * Math.PI / 2), RZ(GA.lean), RY(Math.sin(ph) * .11 * crawl)), tor = chain(root, RY(tw + twist), RZ(-sway), T(0, .02, 0), RX(z.lean + .008 * br * (1 - GA.m)));
  // pelvis, belt
  add(M.sphH, chain(root, Sc(.3, .2, .22)), DRK); add(M.cylH, chain(root, T(0, .085, 0), Sc(.31, .055, .225)), TAN, .2); add(M.box, chain(root, T(0, .085, .112), Sc(.06, .045, .02)), [.7, .6, .25], .6);
  // torso + vest + pouches + backpack
  add(M.cylH, chain(tor, T(0, .07, 0), Sc(.27, .16, .19)), OLV); add(M.sphH, chain(tor, T(0, .2, 0), Sc(.35, .4 * (1 + .015 * br), .23)), OLV);
  add(M.sphH, chain(tor, T(0, .21, .004), Sc(.372, .31 * (1 + .015 * br), .252)), VEST, .15);
  for (const x of [-.095, 0, .095]) add(M.box, chain(tor, T(x, .1, .122), Sc(.075, .085, .045)), [.16, .2, .12]);
  for (const sd of [-1, 1]) { add(M.box, chain(tor, T(sd * .185, .045, .045), Sc(.05, .09, .075)), [.16, .2, .12]); add(M.box, chain(tor, T(sd * .188, .082, .045), Sc(.054, .03, .08)), [.1, .14, .09]); }   // kamar ke dono side mag pouch (reload ka pocket)
  add(M.sphH, chain(tor, T(0, .19, -.16), Sc(.27, .3, .14)), PACK, .05); add(M.cylH, chain(tor, T(0, .37, -.17), RZ(Math.PI / 2), Sc(.09, .26, .09)), TAN, .05);
  add(M.cylH, chain(tor, T(0, .4, 0), Sc(.085, .1, .085)), SKN);
  // head + helmet
  const hy = -clamp(angd(cam.yaw, PL.face), -.9, .9) * (1 - z.prone), hp = clamp(-cam.pitch * .6, -.5, .5) * (1 - z.prone), hd = chain(tor, T(0, .5, 0), RY(hy - twist * .85), RZ(sway * .6), RX((hp - z.lean * .5 + .3 * SWENV) * (1 - z.prone) + (-1.12 - clamp(cam.pitch, -.15, .4)) * z.prone));
  add(M.sphH, chain(hd, Sc(.245, .275, .26)), SKN, .2); add(M.sphH, chain(hd, T(0, -.025, .127), Sc(.035)), SKN, .2);
  for (const sd of [-1, 1]) { add(M.sphH, chain(hd, T(sd * .045, .01, .118), Sc(.028)), BLK, .8); add(M.sphH, chain(hd, T(sd * .123, -.005, 0), Sc(.04, .06, .04)), SKN, .2); }
  add(M.box, chain(hd, T(0, -.07, .118), Sc(.05, .01, .01)), [.45, .22, .2]);
  add(M.dome, chain(hd, T(0, .035, -.004), Sc(.315, .3, .325)), HELM, .25); add(M.cylH, chain(hd, T(0, .037, -.004), Sc(.325, .022, .335)), [.18, .23, .15], .2);
  add(M.sphH, chain(hd, T(0, .062, .118), Sc(.2, .05, .06)), GLASS, .9);
  // legs
  [[1, z.thL, z.kL, z.hL], [-1, z.thR, z.kR, z.hR]].forEach(([sd, th, kn, hl]) => { const push = Math.max(0, Math.sin(ph) * sd) * crawl, spread = (.13 + .8 * push) * z.prone;
    const jh = chain(root, T(sd * .095, 0, 0), RZ(sd * spread), RX(th)), jk = chain(jh, T(0, -.38, 0), RZ(-sd * (spread + 1.1 * push)), RX(kn));
    add(M.cylH, chain(jh, T(0, -.19, 0), Sc(.15, .38, .15)), DRK); add(M.sphH, chain(jh, T(0, -.38, 0), Sc(.14)), DRK);
    add(M.cylH, chain(jk, T(0, -.175, 0), Sc(.115, .35, .115)), DRK); add(M.cylH, chain(jk, T(0, -.3, 0), Sc(.13, .11, .14)), BLK, .2);
    const an = chain(jk, T(0, -.35, 0), RX(z.w * -(th + kn) + hl));   // ankle: foot stays flat on the ground, heel lifts in a crouch
    add(M.sphH, chain(an, T(0, -.045, .05), Sc(.125, .09, .27)), BLK, .25); });
  // arms
  if (z.prone > .5) proneArms(base, tor, add, out, armed);
  else if (armed) armedArms(tor, add, out);
  else [[1, z.aL, z.eL], [-1, z.aR, z.eR]].forEach(([sd, sh, el]) => { if (sd === pa) { sh = -.85 + (-1.55 + .85) * e; el = -1.9 * (1 - e) - .12 * e; }
    const S0 = [sd * .2, .33 + .006 * br, 0], jsL = chain(T(S0[0], S0[1], S0[2]), RZ(sd * (.09 + .05 * GA.r)), RX(sh)), jeL = chain(jsL, T(0, -.28, 0), RX(el));
    arm3(add, tor, S0, pt3(jsL, [0, -.28, 0]), pt3(jeL, [0, -.26, 0]), 1); unarmedHand3(add, mul(tor, jeL), sd, sd === pa ? e : 0); });
  return out; }
function armedArms(tor, add, out) { const k = W.aimK, rp = reloadPose(), rl = rp.tilt;
  const br = Math.sin(time * 1.7); const C = [-.06 - .05 * k, .22 + .14 * k - .08 * rl, .26 + .04 * k], pit = .35 * (1 - k) + (-clamp(cam.pitch, -1, 1)) * k + .5 * rl - .05 * W.kick - .1 * rp.tap - .06 * rp.bolt, yaw = .15 * (1 - k);
  const ph = PL.phase, free = (1 - k) * (1 - rl), m = GA.m * free, r = GA.r * free, s = Math.sin(ph), sh = s * (.022 * m + .05 * r);
  const sd = STAND * (1 - GA.r) * (1 - k), Cb = [C[0] + s * (.008 * m + .035 * r), C[1] - Math.cos(2 * ph) * (.005 * m + .016 * r) - .04 * r - .16 * GA.draw, C[2] + s * (.014 * m + .03 * r)];
  const yawT = (yaw + .5 * r + s * (.03 * m + .1 * r)) * (1 - sd) + sd * STAND_YAW3, pitT = (pit + .16 * r + .45 * GA.draw) * (1 - sd) + sd * STAND_PIT3;
  // tirchi pose: seedha haath ki pakad (grip) seene ke daayen-neeche, gun seene ke aage tirchi
  const g0 = pt3(chain(RY(STAND_YAW3), RX(STAND_PIT3), Sc(GS, GS, GS)), [0, -.085, -.1]), Cs = [-.13 - g0[0] + (Cb[0] - C[0]), .13 - g0[1] + (Cb[1] - C[1]), .2 - g0[2] + (Cb[2] - C[2])], P = mix2(Cb, Cs, sd);
  const gm = chain(T(P[0], P[1], P[2]), RY(yawT), RX(pitT), Sc(GS, GS, GS)), gp = mul(tor, gm);
  swSetK(gm, swBodyPocket(false), swBodyWay(false));
  gunItems(gp, true).forEach(it => out.push(it)); if (W.flash > 0) flashItems(gp).forEach(it => out.push(it)); muzzleW = pt3(gp, GUN[W.sel].muz);
  twoHandArms(tor, gm, [-.2, .33 + .01 * s * r, -sh], [.2, .33 - .01 * s * r, sh], [-.4, -1, -.2], [.4, -1, -.2], add, rp, 1); }
// idle (standing) leg / arm targets, exactly what the game's animate() settles to when you stand still
Object.assign(PZ, { thL: 0, thR: 0, kL: .06, kR: .06, aL: 0, aR: 0, eL: -.18, eR: -.18, lean: .02, prone: 0, hL: 0, hR: 0, w: 0 });

/* ================= shaders ================= */
const NOISE = `
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<FBMO;i++){s+=a*vn(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}
vec3 tone(vec3 c){c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}`;
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;
uniform mat4 uVP,uM,uLVP; uniform float uSway,uT;
out vec3 vW,vN,vC; out vec4 vL;
void main(){ vec4 w=uM*vec4(aP,1.); float hh=max(aP.y,0.);
 w.x+=sin(uT*1.6+w.z*.35+w.x*.2)*uSway*hh; w.z+=cos(uT*1.3+w.x*.3)*uSway*.6*hh;
 vW=w.xyz; vN=mat3(uM)*aN; vC=aC; vL=uLVP*w; gl_Position=uVP*w; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW,vN,vC; in vec4 vL; out vec4 o;
uniform vec3 uCam,uSun,uFog,uTint; uniform float uFogD,uSpec,uEmi,uT; uniform int uMode; uniform sampler2DShadow uSh;
${NOISE}
void main(){
 vec3 N=normalize(vN),W=vW; vec3 base=pow(vC*uTint,vec3(2.2)); float emi=uEmi;
 if(uMode==1){ float a=fbm(W.xz*.08),b=fbm(W.xz*.9),c=vn(W.xz*7.);
  base=mix(vec3(.03,.085,.02),vec3(.13,.15,.04),a); base=mix(base,vec3(.2,.12,.06),smoothstep(.5,.75,fbm(W.xz*.04+9.)));
  base*=.55+.9*b*(.5+.5*c); N=normalize(N+vec3((b-.5)*.5,0.,(c-.5)*.4)); }
 else if(uMode==2){ vec2 g=abs(N.y)>.5?W.xz:vec2(W.x+W.z,W.y*1.5); vec2 q=g*.42,f=fract(q);
  float ln=max(step(f.x,.035),step(f.y,.035)); float r=h21(floor(q));
  base*=(.72+.55*r)*(1.-.45*ln)*(.65+.7*fbm(g*2.5));
  base=mix(base,vec3(.03,.1,.02),smoothstep(.55,.85,fbm(g*.7+4.))*(abs(N.y)>.5?.75:.4)); }
 else if(uMode==3){ vec2 g=W.xz*.5; float f=fbm(g+vec2(uT*.2,0.)+fbm(g*2.-uT*.15));
  base=mix(vec3(.45,.02,0.),vec3(1.,.55,.08),smoothstep(.3,.75,f)); emi=1.4+f; }
 else if(uMode==0){ base*=.65+.7*fbm(W.xz*2.+W.y*2.); }
 vec3 V=normalize(uCam-W),Ld=normalize(uSun); float ndl=max(dot(N,Ld),0.);
 float sh=1.; vec3 pc=vL.xyz/vL.w*.5+.5;
 #if SHQ>0
 if(pc.x>.002&&pc.x<.998&&pc.y>.002&&pc.y<.998&&pc.z<1.){ float bias=.0007+.0016*(1.-ndl); float s=0.;
  #if SHQ==1
  s=texture(uSh,vec3(pc.xy,pc.z-bias*1.6)); sh=s;
  #else
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) s+=texture(uSh,vec3(pc.xy+vec2(float(i),float(j))/SHNF*1.3,pc.z-bias)); sh=s/9.;
  #endif
 }
 #endif
 vec3 sunC=vec3(1.,.62,.32)*2.6;
 vec3 amb=mix(vec3(.06,.04,.035),vec3(.17,.21,.38),N.y*.5+.5);
 vec3 col=base*(sunC*ndl*sh+amb*1.7);
 col+=sunC*pow(max(dot(N,normalize(Ld+V)),0.),40.)*uSpec*sh*ndl;
 col+=vec3(.9,.45,.25)*pow(1.-max(dot(N,V),0.),3.)*.12*(.3+ndl*sh);
 col+=base*vec3(.55,.6,.85)*max(dot(N,normalize(vec3(.35,.25,.9))),0.)*.75;
 col+=base*emi;
 float d=length(uCam-W); col=mix(col,uFog,1.-exp(-d*d*uFogD*uFogD));
 o=vec4(tone(col),1.); }`;
const SVS = `#version 300 es
uniform mat4 uVP,uM; uniform float uSway,uT; layout(location=0) in vec3 aP;
void main(){ vec4 w=uM*vec4(aP,1.); float hh=max(aP.y,0.);
 w.x+=sin(uT*1.6+w.z*.35+w.x*.2)*uSway*hh; w.z+=cos(uT*1.3+w.x*.3)*uSway*.6*hh; gl_Position=uVP*w; }`;
const SFS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o=vec4(1.); }`;
const SKVS = `#version 300 es
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(p*2.-1.,.999,1.); }`;
const SKFS = `#version 300 es
precision highp float; out vec4 o; uniform vec3 uR,uU,uF,uSun,uFog; uniform vec2 uK,uRes; uniform float uT,uShift;
${NOISE}
void main(){ vec2 p=gl_FragCoord.xy/uRes*2.-1.; p.x-=uShift; vec3 rd=normalize(uF+p.x*uK.x*uR+p.y*uK.y*uU); float y=rd.y;
 vec3 hi=mix(vec3(.45,.2,.28),vec3(.025,.05,.2),smoothstep(.08,.65,y));
 vec3 col=mix(uFog,hi,smoothstep(-.02,.22,y));
 float sd=max(dot(rd,normalize(uSun)),0.);
 col+=vec3(1.,.5,.2)*pow(sd,5.)*.45+vec3(1.,.75,.4)*pow(sd,90.)*2.5+vec3(5.,3.5,2.)*smoothstep(.9993,.9997,sd);
 #if CLOUDS
 if(y>0.){ vec2 cp=rd.xz/(y+.14)*.7+vec2(uT*.012,0.); float c=smoothstep(.42,.78,fbm(cp));
  vec3 cc=mix(vec3(.5,.22,.26),vec3(1.5,.8,.5),pow(sd,2.)); col=mix(col,cc,c*.75*smoothstep(0.,.18,y)); }
 #endif
 vec2 ang=vec2(rd.x,rd.z)/max(length(rd.xz),.001);
 float h1=.07+.1*fbm(ang*2.2+3.)+.03*vn(ang*11.), h2=.025+.07*fbm(ang*3.6+9.);
 col=mix(col,mix(vec3(.05,.04,.1),uFog,.6),1.-smoothstep(h1-.004,h1+.004,y));
 col=mix(col,mix(vec3(.035,.04,.07),uFog,.4),1.-smoothstep(h2-.004,h2+.004,y));
 o=vec4(tone(col),1.); }`;
function prog(v, f, names) {
  const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, v)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
  const u = {}; names.split(' ').forEach(n => u[n] = gl.getUniformLocation(p, n)); u.p = p; return u; }
const SHAD = prog(SVS, SFS, 'uVP uM uSway uT');
/* ---- graphics tiers (switched live: only the shader variant / shadow size / resolution change, nothing reloads) ---- */
const TIERS = {
  low:  { sh: 0, shn: 512,  shq: 0, fbm: 2, clouds: 0, maxPix: .62e6, aa: 0 },
  med:  { sh: 1, shn: 1024, shq: 1, fbm: 3, clouds: 1, maxPix: 1.1e6, aa: 0 },
  high: { sh: 1, shn: 2048, shq: 3, fbm: 5, clouds: 1, maxPix: MOB ? 1.3e6 : 2.6e6, aa: 1 }
};
const MAINU = 'uVP uM uLVP uSway uT uCam uSun uFog uTint uFogD uSpec uEmi uMode uSh', SKYU = 'uR uU uF uSun uFog uK uRes uT uShift';
const progCache = {};
function tierProgs(t) { const k = t.fbm + '_' + t.shq + '_' + (t.shq ? t.shn : 0) + '_' + t.clouds;
  if (!progCache[k]) { const hdr = '#version 300 es\n#define FBMO ' + t.fbm + '\n#define SHQ ' + t.shq + '\n#define SHNF ' + (t.shn | 0) + '.\n#define CLOUDS ' + t.clouds + '\n';
    const fix = s => s.replace('#version 300 es\n', hdr);
    progCache[k] = { main: prog(fix(VS), fix(FS), MAINU), sky: prog(fix(SKVS), fix(SKFS), SKYU) }; }
  return progCache[k]; }
const MAIN = {}, SKY = {};
Object.assign(MAIN, tierProgs(TIERS.high).main); Object.assign(SKY, tierProgs(TIERS.high).sky);
const emptyVAO = gl.createVertexArray();

let SHN = 2048, shTex = null;
const shFB = gl.createFramebuffer();
function makeShadowTex(n) { if (shTex) gl.deleteTexture(shTex); SHN = n; shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHN, SHN);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
makeShadowTex(2048);

/* ---- live graphics settings (read from the same bg_cfg the settings panel writes) ---- */
const LOWDEV = MOB && ((navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
const LCFG = { gq: 'auto', fpsCap: 60, shOff: false, showFps: false };
const GFX = { t: TIERS.high, tn: 'high', sh: true, auto: true, idx: 0 }, LADDER = ['high', 'med', 'low'];
const fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;left:50%;top:3px;transform:translateX(-50%);z-index:30;pointer-events:none;font:700 12px/1.2 Bahnschrift,Segoe UI,sans-serif;color:#7CFF8A;background:rgba(0,0,0,.55);padding:2px 8px;border-radius:6px;display:none'; document.body.appendChild(fpsEl);
let msFB = null, msC = null, msD = null, msW = 0, msH = 0, msBad = false;
function freeMS() { if (msFB) { gl.deleteFramebuffer(msFB); gl.deleteRenderbuffer(msC); gl.deleteRenderbuffer(msD); } msFB = msC = msD = null; msW = msH = 0; }
function ensureMS(w, h) {
  if (!GFX.t.aa || msBad) { if (msFB) freeMS(); return null; }
  if (msFB && msW === w && msH === h) return msFB;
  freeMS(); const smp = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0); if (smp < 2) { msBad = true; return null; }
  msC = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.RGBA8, w, h);
  msD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.DEPTH_COMPONENT24, w, h);
  msFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msFB);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msC); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msD);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) { msBad = true; freeMS(); return null; } msW = w; msH = h; return msFB; }
function readL() { try { const o = JSON.parse(localStorage.getItem('bg_cfg') || '{}');
  LCFG.gq = ['auto', 'low', 'med', 'high'].includes(o.gq) ? o.gq : 'auto'; LCFG.fpsCap = typeof o.fpsCap === 'number' ? o.fpsCap : 60; LCFG.shOff = !!o.shOff; LCFG.showFps = !!o.showFps; } catch (e) {} }
function setTier(tn) { const t = TIERS[tn]; GFX.t = t; GFX.tn = tn; GFX.sh = !!t.sh && !LCFG.shOff;
  const eff = GFX.sh ? t : Object.assign({}, t, { shq: 0 }), P2 = tierProgs(eff); Object.assign(MAIN, P2.main); Object.assign(SKY, P2.sky);
  if (GFX.sh && SHN !== t.shn) makeShadowTex(t.shn); if (!t.aa) freeMS(); needSize = true; }
let needSize = true, slowT = 0, avgMs = 16, born = 0;
function applyCfg() { readL(); GFX.auto = LCFG.gq === 'auto';
  GFX.idx = GFX.auto ? (MOB ? (LOWDEV ? 2 : 1) : 0) : LADDER.indexOf(LCFG.gq); setTier(LADDER[GFX.idx]); slowT = 0; born = performance.now();
  fpsEl.style.display = LCFG.showFps ? 'block' : 'none'; }
window.addEventListener('bgcfg', applyCfg);
window.addEventListener('storage', e => { if (e.key === 'bg_cfg' || e.key === null) applyCfg(); });
applyCfg();
// compile the other quality variants in the background so switching later is instant
setTimeout(() => { try { ['med', 'low', 'high'].forEach(tn => tierProgs(TIERS[tn])); } catch (e) {} }, 1200);


/* ================= lobby scene ================= */
const SUN = norm3([-.55, .3, -.8]), FOG = [.5, .28, .24], WHITE = [1,1,1];
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
let time = 0, last = 0;
const items = [];
const put = (mesh, m, o = {}) => items.push({ mesh, M: m, mode: o.mode || 0, tint: o.tint || WHITE, spec: o.spec || 0, emi: o.emi || 0,
  sway: o.sway || 0, cast: o.cast !== false, x: m[12], z: m[14], r: o.r || 6, flick: o.flick, ph: rnd() * 6 });
const STN = [.72, .67, .6];

// ground + platform
put(M.quad, mul(T(0, -.9, 0), Sc(500, 1, 500)), { mode: 1, cast: false });
put(M.cyl, TRS(0, -.45, 0, 0, 8.6, .9, 8.6), { mode: 2, tint: [.6, .56, .5], r: 9, spec: .05 });
put(M.cyl, TRS(0, .03, 0, 0, 6.4, .12, 6.4), { mode: 2, tint: STN, r: 9, spec: .1 });
for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832;
  put(M.box, chain(T(Math.sin(a) * 2.75, .1, Math.cos(a) * 2.75), RY(a), Sc(.18, .04, .55)), { mode: 4, tint: [1, .55, .15], emi: 1.1, cast: false, flick: true, r: 3 }); }

// torches
[-1, 1].forEach(sd => { const m = TRS(sd * 3.7, 0, -1.4, 0, 1.5);
  put(M.torch, m, { mode: 4, r: 3 }); put(M.flame, m, { mode: 4, emi: 2.6, flick: true, cast: false, r: 3 }); });

// ruined pillar ring (kept low so the sky and character stay visible)
for (let i = 0; i < 11; i++) { const a = -1.5 + i * .3; if (Math.abs(a) < .5) continue;
  const rad = 15 + rnd() * 3; put(rnd() < .3 ? M.pillarB : M.pillar, TRS(Math.sin(a) * rad, -.9, -Math.cos(a) * rad, rnd() * 6, 1.3 + rnd() * .5), { tint: [.88, .85, .8], r: 8 });
  if (rnd() < .6) put(M.rock0, TRS(Math.sin(a) * (rad - 3), -.9, -Math.cos(a) * (rad - 3), rnd() * 6, .9 + rnd() * .6), { r: 4 }); }
put(M.pillarB, TRS(-10.5, -.9, 1, 1, 1.4), { r: 5 }); put(M.pillarB, TRS(11, -.9, 0, 4, 1.3), { r: 5 });
put(M.rock1, TRS(-11, -.9, 5, 2, 1.3), { r: 5 }); put(M.rock0, TRS(11.5, -.9, 5, 1, 1.5), { r: 5 });
put(M.bush, TRS(-7.5, -.9, 4, 1, 1.1), { sway: .03, r: 4 }); put(M.bush, TRS(8, -.9, 4.4, 3, 1.2), { sway: .03, r: 4 });

// forest + cliffs
for (let i = 0; i < 70; i++) { const side = rnd() < .5 ? -1 : 1, x = side * (13 + rnd() * 34), z = -50 + rnd() * 60, r = rnd(), sc = .9 + rnd() * 1.1;
  put(r < .55 ? M.tree0 : M.tree1, TRS(x, -.9, z, rnd() * 6, sc), { sway: .02, r: 8 }); }
for (let i = 0; i < 26; i++) { const x = -90 + i * 7 + rnd() * 5, z = -45 - rnd() * 20;
  put(M.tree1, TRS(x, -.9, z, rnd() * 6, 1.4 + rnd()), { sway: .012, r: 8 }); }
for (let i = 0; i < 9; i++) { const sc = 14 + rnd() * 12;
  put(M.cliff, TRS(-90 + i * 22 + rnd() * 8, -2, -85 - rnd() * 15, rnd() * 6, sc * 1.6, sc * (1 + rnd() * .8), sc * 1.3), { tint: [.9, .85, .8], r: 30, cast: false }); }

/* ---- soldier (idle breathing) ---- */
const embers = Array.from({ length: 70 }, () => ({ a: rnd() * 6.28, rad: 1.5 + rnd() * 9, sp: .25 + rnd() * .5, y0: rnd() * 9, sz: .025 + rnd() * .04 }));
const dust = { mesh: M.sph, M: null, mode: 4, tint: [1, .6, .2], spec: 0, emi: 3, sway: 0 };

const soldier = () => { dt = Math.min(frameDt, .05); PL.phase = 0; return charItems(); };

/* ---- render ---- */
function setItem(U, it) {
  gl.uniformMatrix4fv(U.uM, false, it.M); gl.uniform1f(U.uSway, it.sway || 0);
  if (U === MAIN) { gl.uniform3fv(U.uTint, it.tint); gl.uniform1f(U.uSpec, it.spec || 0); gl.uniform1i(U.uMode, it.mode || 0);
    gl.uniform1f(U.uEmi, it.flick ? it.emi * (1 + .25 * Math.sin(time * 13 + it.ph)) : it.emi || 0); }
  gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n); }

function resize() { let d = Math.min(window.devicePixelRatio || 1, 2); const r = cv.getBoundingClientRect();
  const cap = GFX.t.maxPix; if (r.width * r.height * d * d > cap) d = Math.sqrt(cap / (r.width * r.height));
  const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
window.addEventListener('resize', () => { needSize = true; });

function render() {
  resize(); CH.yaw = rotY; const w = cv.width, h = cv.height, asp = w / h, shift = asp > 1.2 ? -.2 : 0;
  const eye = [Math.sin(time * .25) * .45, 1.8 + Math.sin(time * .2) * .05, 7.6], tgt = [0, 1.35, 0], fovY = asp < 1 ? 1.1 : .68;
  const V = look(eye, tgt, [0, 1, 0]), VP = mul(T(shift, 0, 0), mul(persp(fovY, asp, .3, 600), V));
  const LV = look([SUN[0] * 60, SUN[1] * 60, SUN[2] * 60], [0, 1, 0], [0, 1, 0]), LVP = mul(ortho(16, 10, 120), LV);
  const sol = soldier();

  if (GFX.sh) { gl.bindFramebuffer(gl.FRAMEBUFFER, shFB); gl.viewport(0, 0, SHN, SHN); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(SHAD.p); gl.uniformMatrix4fv(SHAD.uVP, false, LVP); gl.uniform1f(SHAD.uT, time);
    items.forEach(it => { if (it.cast && Math.hypot(it.x, it.z) - it.r < 22) setItem(SHAD, it); }); sol.forEach(it => setItem(SHAD, it)); }
  const msf = ensureMS(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, msf); gl.depthMask(true);

  gl.viewport(0, 0, w, h); gl.clearColor(.1, .06, .12, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); gl.useProgram(SKY.p); gl.bindVertexArray(emptyVAO);
  gl.uniform3f(SKY.uR, V[0], V[4], V[8]); gl.uniform3f(SKY.uU, V[1], V[5], V[9]); gl.uniform3f(SKY.uF, -V[2], -V[6], -V[10]);
  gl.uniform3fv(SKY.uSun, SUN); gl.uniform3fv(SKY.uFog, FOG); gl.uniform2f(SKY.uK, Math.tan(fovY / 2) * asp, Math.tan(fovY / 2));
  gl.uniform2f(SKY.uRes, w, h); gl.uniform1f(SKY.uT, time); gl.uniform1f(SKY.uShift, shift); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);

  gl.useProgram(MAIN.p); gl.uniformMatrix4fv(MAIN.uVP, false, VP); gl.uniformMatrix4fv(MAIN.uLVP, false, LVP);
  gl.uniform3fv(MAIN.uCam, eye); gl.uniform3fv(MAIN.uSun, SUN); gl.uniform3fv(MAIN.uFog, FOG); gl.uniform1f(MAIN.uFogD, .0145); gl.uniform1f(MAIN.uT, time);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(MAIN.uSh, 0);
  items.forEach(it => setItem(MAIN, it)); sol.forEach(it => setItem(MAIN, it));
  embers.forEach(e => { const y = (e.y0 + time * e.sp) % 9, a = e.a + time * .08;
    dust.M = chain(T(Math.sin(a) * e.rad + Math.sin(time + e.y0) * .3, y - .5, Math.cos(a) * e.rad - 2), Sc(e.sz, e.sz, e.sz)); setItem(MAIN, dust); });
  if (msf) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msf); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
}
/* ---- drag to rotate the soldier 360 degrees ---- */
let rotY = CH.yaw, rotV = 0, dragging = false, lastX = 0, lastMoveT = 0, frameDt = .016;
cv.style.touchAction = 'none'; cv.style.cursor = 'grab';
const hint = document.getElementById('rothint'), hideHint = () => { if (hint) hint.classList.add('off'); };
cv.addEventListener('pointerdown', e => { if (e.button > 0) return; dragging = true; lastX = e.clientX; rotV = 0; lastMoveT = performance.now(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} cv.style.cursor = 'grabbing'; hideHint(); });
cv.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX, now = performance.now(); lastX = e.clientX;
  const d = dx / Math.max(320, Math.min(innerWidth, 900)) * Math.PI * 2; rotY += d; const s = Math.max(.008, (now - lastMoveT) / 1000); lastMoveT = now; rotV = rotV * .5 + (d / s) * .5; });
const endDrag = () => { if (!dragging) return; dragging = false; cv.style.cursor = 'grab'; if (performance.now() - lastMoveT > 90) rotV = 0; rotV = clamp(rotV, -9, 9); };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag); cv.addEventListener('lostpointercapture', endDrag);
window.addEventListener('keydown', e => { const g = document.getElementById('gset'), m = document.getElementById('maps'); if ((g && !g.hidden) || (m && m.classList.contains('on'))) return;
  if (e.key === 'ArrowLeft') { rotV = -2.4; hideHint(); } else if (e.key === 'ArrowRight') { rotV = 2.4; hideHint(); } });

let _lt = 0, _prev = 0;
function frame(ts) { requestAnimationFrame(frame); const c = LCFG.fpsCap; if (c && ts - _lt < 1000 / c - 2.5) return;
  const ms = _lt ? ts - _lt : 16.7; _lt = ts; frameDt = Math.min(ms / 1000, .1); time = ts / 1000;
  if (!dragging) { rotY += rotV * frameDt; rotV *= Math.exp(-3.2 * frameDt); if (Math.abs(rotV) < .005) rotV = 0; }
  avgMs += (Math.min(ms, 200) - avgMs) * .08;
  if (GFX.auto && ts - born > 2500 && !document.hidden) { const want = 1000 / (c ? Math.min(c, 60) : 60);
    if (avgMs > want * 1.55) { slowT += frameDt; if (slowT > 1.6 && GFX.idx < LADDER.length - 1) { GFX.idx++; setTier(LADDER[GFX.idx]); slowT = 0; avgMs = want; born = ts; } } else slowT = Math.max(0, slowT - frameDt); }
  if (LCFG.showFps) { const f = 1000 / avgMs; fpsEl.style.color = f >= 50 ? '#7CFF8A' : f >= 30 ? '#ffd35c' : '#ff6b5c'; fpsEl.textContent = Math.round(f) + ' FPS · ' + GFX.tn.toUpperCase() + (GFX.auto ? ' auto' : '') + ' · ' + cv.width + 'x' + cv.height; }
  render(); }
resize(); requestAnimationFrame(frame);
window.__t = ms => { time = ms / 1000; render(); };
window.__lobby = { GFX, CH, setTier, applyCfg, get rot() { return rotY; }, set rot(v) { rotY = v; }, TIERS };
})();
