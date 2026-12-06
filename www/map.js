(async () => {
'use strict';
const $ = id => document.getElementById(id);
const cv = $('c');
const BR = /[?&]mode=main/.test(location.search), BR_N = 24;   // BR = Mandir Khandhar main mode (battle royale); otherwise Training
const AMMO = [0, 0, 0], AMMO_PICK = [30, 5, 12], AMMO_CAP = [150, 25, 72];   // reserve ammo (battle royale only)
const MOBILE = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);
const LOWDEV = MOBILE && ((navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
const GQ0 = (() => { try { return JSON.parse(localStorage.getItem('bg_cfg') || '{}').gq || 'auto'; } catch (e) { return 'auto'; } })();
const aaFor = q => q === 'high' || (q === 'auto' && !MOBILE);
const AA_ON = aaFor(GQ0);
const gl = cv.getContext('webgl2', { antialias: AA_ON, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
if (!gl) { document.body.textContent = 'WebGL2 is not available in this browser. Please update Chrome.'; return; }
/* real loading progress: the bar only reaches 100% when the game has actually rendered its first frames */
const _cover = document.getElementById('cover');
const setLoad = p => { const b = document.getElementById('cbar'), t = document.getElementById('cpct'); if (b) b.style.width = p + '%'; if (t) t.textContent = Math.floor(p) + '%'; };
const STG = async p => { if (!_cover || !_cover.classList.contains('on')) return; setLoad(p); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };

/* ================= math ================= */
const I4 = () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
const mul = (a, b) => { const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k]; o[c*4+r] = s; } return o; };
const T = (x, y, z) => { const m = I4(); m[12] = x; m[13] = y; m[14] = z; return m; };
const Sc = (x, y = x, z = x) => { const m = I4(); m[0] = x; m[5] = y; m[10] = z; return m; };   // Sc(k) = uniform scale (pehle y,z undefined -> NaN -> sphere gayab, shoulder/elbow cut dikhta tha)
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

await STG(6);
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

await STG(14);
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
uniform vec3 uCam,uSun,uFog,uTint; uniform vec3 uZmin[4],uZmax[4]; uniform vec4 uLamp[4]; uniform float uFogD,uSpec,uEmi,uT; uniform int uMode; uniform sampler2DShadow uSh;
${NOISE}
void main(){
 vec3 N=normalize(vN),W=vW; vec3 base=pow(vC*uTint,vec3(2.2)); float emi=uEmi, al=1.;
 if(uMode==1){ float a=fbm(W.xz*.08),b=fbm(W.xz*.9),c=vn(W.xz*7.);
  base=mix(vec3(.03,.085,.02),vec3(.13,.15,.04),a); base=mix(base,vec3(.2,.12,.06),smoothstep(.5,.75,fbm(W.xz*.04+9.)));
  base*=.55+.9*b*(.5+.5*c); N=normalize(N+vec3((b-.5)*.5,0.,(c-.5)*.4)); }
 else if(uMode==2){ vec2 g=abs(N.y)>.5?W.xz:vec2(W.x+W.z,W.y*1.5); vec2 q=g*.42,f=fract(q);
  float ln=max(step(f.x,.035),step(f.y,.035)); float r=h21(floor(q));
  base*=(.72+.55*r)*(1.-.45*ln)*(.65+.7*fbm(g*2.5));
  base=mix(base,vec3(.03,.1,.02),smoothstep(.55,.85,fbm(g*.7+4.))*(abs(N.y)>.5?.75:.4)); }
 else if(uMode==5){ float dep=vC.r; vec2 q=W.xz*.35; float t=uT; float n1=fbm(q+vec2(t*.05,t*.03)),n2=fbm(q*2.3-vec2(t*.07,0.));
  N=normalize(vec3((n1-.5)*.8+(n2-.5)*.4,1.,(n2-.5)*.8+(n1-.5)*.3)); base=mix(vec3(.1,.45,.5),vec3(.008,.06,.15),smoothstep(0.,6.,dep));
  float foam=smoothstep(1.,0.,dep)*(.5+.5*sin(dep*11.-t*1.5+n1*7.))+smoothstep(.2,0.,dep)*.7; base=mix(base,vec3(.9,.95,1.),clamp(foam,0.,1.)*.85); al=clamp(.2+dep*.9,0.,1.); }
 else if(uMode==3){ vec2 g=W.xz*.5; float f=fbm(g+vec2(uT*.2,0.)+fbm(g*2.-uT*.15));
  base=mix(vec3(.45,.02,0.),vec3(1.,.55,.08),smoothstep(.3,.75,f)); emi=1.4+f; }
 else if(uMode==0){ base*=.65+.7*fbm(W.xz*2.+W.y*2.); }
 vec3 V=normalize(uCam-W),Ld=normalize(uSun); float ndl=max(dot(N,Ld),0.);
 float sh=1.; vec3 pc=vL.xyz/vL.w*.5+.5;
 #if SHQ>0
 if(pc.x>.002&&pc.x<.998&&pc.y>.002&&pc.y<.998&&pc.z<1.){ float bias=.0007+.0016*(1.-ndl);
#if SHQ==1
  sh=texture(uSh,vec3(pc.xy,pc.z-bias));
#elif SHQ==2
  float s=0.; const float k=1.1/SHNF;
  s+=texture(uSh,vec3(pc.xy+vec2(-k,-k),pc.z-bias)); s+=texture(uSh,vec3(pc.xy+vec2(k,-k),pc.z-bias));
  s+=texture(uSh,vec3(pc.xy+vec2(-k,k),pc.z-bias)); s+=texture(uSh,vec3(pc.xy+vec2(k,k),pc.z-bias)); sh=s*.25;
#else
  float s=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) s+=texture(uSh,vec3(pc.xy+vec2(float(i),float(j))/SHNF*1.3,pc.z-bias)); sh=s/9.;
#endif
 }
#endif
 vec3 sunC=vec3(1.,.62,.32)*2.6;
 float ind=0.; for(int i=0;i<4;i++){ if(all(greaterThan(W,uZmin[i]))&&all(lessThan(W,uZmax[i]))) ind=1.; }
 vec3 amb=mix(vec3(.06,.04,.035),vec3(.17,.21,.38),N.y*.5+.5); amb*=mix(1.,.34,ind);
 vec3 col=base*(sunC*ndl*sh+amb*1.7);
 col+=sunC*pow(max(dot(N,normalize(Ld+V)),0.),40.)*uSpec*sh*ndl;
 col+=vec3(.9,.45,.25)*pow(1.-max(dot(N,V),0.),3.)*.12*(.3+ndl*sh);
 col+=base*vec3(.55,.6,.85)*max(dot(N,normalize(vec3(.35,.25,.9))),0.)*.75*(1.-ind*.92);
 for(int i=0;i<NLAMP;i++){ vec3 dl=uLamp[i].xyz-W; float L=length(dl); float at=clamp(1.-L/max(uLamp[i].w,.01),0.,1.); at*=at; col+=base*vec3(1.,.58,.26)*at*(.35+.65*max(dot(N,dl/max(L,.001)),0.))*1.25*(1.+.1*sin(uT*9.+float(i)*2.)); }
 col+=base*emi;
 if(uMode==5){ col=mix(col,vec3(.5,.3,.3),pow(1.-max(dot(N,V),0.),4.)*.6); }
 float d=length(uCam-W); col=mix(col,uFog,1.-exp(-d*d*uFogD*uFogD));
 o=vec4(tone(col),al); }`;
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
const MAINU = 'uVP uM uLVP uSway uT uCam uSun uFog uTint uFogD uSpec uEmi uMode uSh uZmin[0] uZmax[0] uLamp[0]', SKYU = 'uR uU uF uSun uFog uK uRes uT uShift';
/* ---- graphics tiers ---- */
const TIERS = {
  low:  { sh: 0, shn: 512,  shq: 0, shEvery: 4, fbm: 2, lamps: 1, clouds: 0, maxPix: .62e6, dd: .65 },
  med:  { sh: 1, shn: 1024, shq: 1, shEvery: 2, fbm: 3, lamps: 2, clouds: 1, maxPix: 1.1e6, dd: .85 },
  high: { sh: 1, shn: 2048, shq: 3, shEvery: 1, fbm: 5, lamps: 4, clouds: 1, maxPix: 2.1e6, dd: 1 }
};
const progCache = {};
function tierProgs(t) { const k = t.sh ? t.shq + '_' + t.shn + '_' + t.fbm + '_' + t.lamps + '_' + t.clouds : 'n_' + t.fbm + '_' + t.lamps + '_' + t.clouds;
  if (!progCache[k]) { const hdr = (sh) => '#version 300 es\n#define FBMO ' + t.fbm + '\n#define NLAMP ' + t.lamps + '\n#define SHQ ' + (t.sh ? t.shq : 0) + '\n#define SHNF ' + t.shn + '.\n#define CLOUDS ' + t.clouds + '\n';
    const fix = (src) => src.replace('#version 300 es\n', hdr());
    progCache[k] = { main: prog(fix(VS), fix(FS), MAINU), sky: prog(fix(SKVS), fix(SKFS), SKYU) }; }
  return progCache[k]; }
const MAIN = {}, SKY = {};
Object.assign(MAIN, tierProgs(TIERS.high).main); Object.assign(SKY, tierProgs(TIERS.high).sky);
const SHAD = prog(SVS, SFS, 'uVP uM uSway uT');
const emptyVAO = gl.createVertexArray();

let SHN = 2048, shTex = gl.createTexture();
const shFB = gl.createFramebuffer();
function makeShadowTex(n) { if (shTex) gl.deleteTexture(shTex); SHN = n; shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shTex);
gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHN, SHN);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
gl.bindFramebuffer(gl.FRAMEBUFFER, shFB);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0);
gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
makeShadowTex(2048);



await STG(24);
/* ================= Mandir Khandhar : 200m x 200m island ================= */
const SUN = norm3([.5, .4, -.75]), FOG = [.5, .3, .26], WHITE = [1,1,1];
let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const R = (a, b) => a + rnd() * (b - a), pickOf = a => a[rnd() * a.length | 0];
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hs = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
const vn2 = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx*fx*(3-2*fx), v = fz*fz*(3-2*fz);
  return (hs(ix, iz) * (1-u) + hs(ix+1, iz) * u) * (1-v) + (hs(ix, iz+1) * (1-u) + hs(ix+1, iz+1) * u) * v; };
const fbm2 = (x, z) => (.5 * vn2(x, z) + .25 * vn2(x*2.03+17, z*2.03+9) + .125 * vn2(x*4.1+3, z*4.1+31) + .0625 * vn2(x*8.3, z*8.3)) / .9375;
const mix3 = (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t];
const dist = (x, z, p) => Math.hypot(x - p[0], z - p[1]);

const TH3 = [[60, 26], [44, 34], [35, 51]];
const rm = (v, a, b, e) => sm(a - e, a + e, v) * sm(b + e, b - e, v);
const HILL = [-62, -60], GUFA = [-10, -86], PB = [50, -58], GAAV = [-62, 40], JUNG = [45, 44], CEN = [0, -2], TEMP = [0, 0];
const islandT = (x, z) => 1 - Math.pow(Math.pow(Math.abs((x - CEN[0]) / 86), 3.2) + Math.pow(Math.abs((z - CEN[1]) / 86), 3.2), 1 / 3.2) + (fbm2(x * .04, z * .04) - .5) * .14;

// roads: ring + spurs
const PATHS = [
  [[0,-47],[-4,-58],[-10,-67]], [[33,-33],[42,-44],[49,-52]], [[-33,-33],[-41,-42],[-48,-49]],
  [[-33,33],[-45,40],[-58,46]], [[-78,24],[-60,32],[-45,40]], [[-62,18],[-62,62]], [[-82,46],[-48,46]], [[-72,60],[-52,38]],
  [[33,33],[36,44],[42,54]], [[-47,0],[-62,2],[-82,-2]], [[47,0],[64,-3],[82,-1]], [[0,47],[2,62],[0,78]],
  [[0,-47],[0,-22]], [[-47,0],[-22,0]], [[47,0],[22,0]], [[0,47],[0,22]] ];
const segD = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], t = clamp(((x-a[0])*dx + (z-a[1])*dz) / (dx*dx + dz*dz), 0, 1); return Math.hypot(x - a[0] - dx*t, z - a[1] - dz*t); };
const road = (x, z) => { let m = Math.abs(Math.hypot(x - TEMP[0], z - TEMP[1]) - 47) - 2.6;
  for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) m = Math.min(m, segD(x, z, p[i], p[i+1]) - 1.7); return m; };

function H(x, z) {
  const t = islandT(x, z); let h = -1.4 - 9 * sm(0, -.4, t) + 3.6 * sm(0, .12, t) + (fbm2(x * .05 + 7, z * .05) - .5) * 1.1 * sm(.05, .2, t);
  const r = Math.hypot(x - TEMP[0], z - TEMP[1]); h = h + (1.6 - h) * sm(40, 28, r) * sm(0, .1, t);
  const dg = dist(x, z, GAAV); h = h + (1.9 - h) * sm(26, 18, dg) * sm(0, .1, t);
  const dp = dist(x, z, PB); h = h + (2.1 - h) * sm(17, 11, dp); h += 1.4 * Math.exp(-Math.pow((dp - 19) / 2.6, 2));
  const dh = dist(x, z, HILL), hh = 13 * sm(27, 4, dh), tt = hh / 2.2; h += (Math.floor(tt) + sm(.7, 1, tt - Math.floor(tt))) * 2.2 * sm(0, .08, t);
  const dgu = Math.hypot((x - GUFA[0]) / 1.25, z - GUFA[1]); h += 12 * sm(19, 12, dgu) * sm(-.06, .02, t) + 1.4 * sm(24, 19, dgu) * fbm2(x * .2, z * .2);
  for (const q of TH3) h += (2.5 - h) * sm(11, 8, dist(x, z, q));
  h += (2.3 - h) * rm(x, -12.7, -7.3, .8) * rm(z, -73.1, -62, .8); return h; }

function forestD(x, z) {
  const r = Math.hypot(x, z); let d = .55 + .9 * (fbm2(x * .03 + 50, z * .03) - .5); d *= sm(40, 50, r);
  d *= 1 - sm(28, 20, dist(x, z, GAAV)); d *= 1 - sm(25, 17, dist(x, z, PB));
  d = Math.max(d, sm(36, 16, dist(x, z, JUNG)) * .95 * sm(40, 50, r)); return clamp(d, 0, 1) * sm(0, .15, islandT(x, z)); }

function terrColor(x, z, h, ny, rk = .95) {
  const n = fbm2(x * .15, z * .15), n2 = vn2(x * 1.3, z * 1.3), r = Math.hypot(x, z);
  let c = mix3([.27, .43, .13], [.36, .48, .16], n);
  c = mix3(c, [.1, .23, .07], forestD(x, z) * .8); c = mix3(c, [.31, .51, .17], sm(46, 38, r) * .9);
  c = mix3(c, [.47, .37, .25], Math.max(sm(26, 18, dist(x, z, GAAV)), sm(19, 12, dist(x, z, PB))) * .85);
  c = mix3(c, [.52, .46, .36], sm(25, 20, r) * .8); c = mix3(c, [.45, .42, .38], sm(.84, .62, ny));
  c = mix3(c, [.54, .42, .28], sm(.9, -.9, road(x, z)) * rk); c = mix3(c, [.4, .35, .3], rm(x, -12.7, -7.3, .8) * rm(z, -73.1, -62, .8) * .9); c = mix3(c, [.8, .7, .48], sm(2.15, 1.3, h)); c = mix3(c, [.52, .45, .3], sm(.6, -.4, h));
  const f = .9 + .2 * n2; return [c[0] * f, c[1] * f, c[2] * f]; }

/* ---- indexed mesh helper ---- */
function indexedMesh(vd, idx) { const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, vd, gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
  const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  return { vao, n: idx.length, ix: true }; }
function gridMesh(ext, step, fn) { const N = Math.round(ext * 2 / step), W1 = N + 1, vd = new Float32Array(W1 * W1 * 9), idx = new Uint32Array(N * N * 6);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = -ext + i * step, z = -ext + j * step, o = (i * W1 + j) * 9, v = fn(x, z); vd.set(v, o); }
  let k = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * W1 + j, b = a + 1, c = a + W1, d = c + 1; idx.set([a, b, c, b, d, c], k); k += 6; }
  return indexedMesh(vd, idx); }

const TERR = gridMesh(120, .8, (x, z) => { const h = H(x, z), e = .5, dx = H(x + e, z) - H(x - e, z), dz = H(x, z + e) - H(x, z - e), l = Math.hypot(dx, 2 * e, dz);
  const ny = 2 * e / l, c = terrColor(x, z, h, ny); return [x, h, z, -dx / l, ny, -dz / l, c[0], c[1], c[2]]; });
const WATER = gridMesh(125, 1.6, (x, z) => [x, 0, z, 0, 1, 0, clamp(-H(x, z), 0, 9), 0, 0]);
const WFAR = (() => { const o = new Float32Array(4 * 9), s = 1500, d = [[-s,-s],[s,-s],[s,s],[-s,s]]; d.forEach((p, i) => o.set([p[0], -.04, p[1], 0, 1, 0, 9, 0, 0], i * 9)); return indexedMesh(o, new Uint32Array([0, 2, 1, 0, 3, 2])); })();

/* ---- scene containers, colliders, helpers ---- */
const CH = 40;
const mkChunks = () => ({ m: new Map(), get(x, z) { const ix = Math.floor((x + 130) / CH), iz = Math.floor((z + 130) / CH), k = ix + ',' + iz; let c = this.m.get(k);
  if (!c) { c = { b: new Builder(), cx: (ix + .5) * CH - 130, cz: (iz + .5) * CH - 130 }; this.m.set(k, c); } return c.b; } });
const FOL = mkChunks(), SOL = mkChunks(), items = [], excl = [], LAMPS = [], ROOMS = [], UG = [], ZONES = [];
const put = (mesh, m, o = {}) => items.push({ mesh, M: m, mode: o.mode || 0, tint: o.tint || WHITE, spec: o.spec || 0, emi: o.emi || 0, sway: 0, cast: o.cast !== false, flick: o.flick, ph: rnd() * 6, x: m[12], z: m[14] });
const part = (B, prim, base, lx, ly, lz, sx, sy, sz, col, j, lry) => B.add(prim, mul(base, TRS(lx, ly, lz, lry || 0, sx, sy, sz)), col, j === undefined ? .1 : j);
P.cylS = cylP(8, .7); P.coneS = cylP(9, 0); P.pyr = cylP(4, 0);
const blocked = (x, z, r) => { if (road(x, z) < r * .5 + 1.4) return true; for (const e of excl) if (Math.hypot(x - e[0], z - e[1]) < e[2] + r) return true; return false; };
const STONE = [[.66, .6, .5], [.6, .56, .48], [.7, .64, .52], [.55, .52, .46]];

// collision boxes (rotated rectangles with a height range), stored in a coarse grid
const COLS = [], CG = new Map(), CGS = 8, STEP = .6;
function addCol(cx, cz, w, d, ry, y0, y1) { const c = Math.cos(ry), s = Math.sin(ry), col = { x: cx, z: cz, hx: w / 2, hz: d / 2, c, s, y0, y1 }; COLS.push(col);
  const ex = Math.abs(c) * col.hx + Math.abs(s) * col.hz, ez = Math.abs(s) * col.hx + Math.abs(c) * col.hz;
  for (let gx = Math.floor((cx - ex) / CGS); gx <= Math.floor((cx + ex) / CGS); gx++) for (let gz = Math.floor((cz - ez) / CGS); gz <= Math.floor((cz + ez) / CGS); gz++) {
    const k = gx + ',' + gz; let a = CG.get(k); if (!a) CG.set(k, a = []); a.push(col); } }
const railCol = (...a) => { addCol(...a); COLS[COLS.length - 1].nocam = true; };
const lcol = (b, lx, lz, w, d, y0, y1) => addCol(b.x + lx * Math.cos(b.ry) + lz * Math.sin(b.ry), b.z - lx * Math.sin(b.ry) + lz * Math.cos(b.ry), w, d, b.ry, y0, y1);
const lpos = (b, lx, lz) => [b.x + lx * Math.cos(b.ry) + lz * Math.sin(b.ry), b.z - lx * Math.sin(b.ry) + lz * Math.cos(b.ry)];
// solid box: visual + collider, y0..y1 absolute
function wall(B, b, lx, lz, w, d, y0, y1, col, collide = true, j = .12) { part(B, P.box, TRS(b.x, 0, b.z, b.ry, 1, 1, 1), lx, (y0 + y1) / 2, lz, w + .05, y1 - y0 + .03, d + .05, col, j); if (collide) lcol(b, lx, lz, w, d, y0, y1); }
const lamp = (x, y, z, r) => LAMPS.push({ x, y, z, r });
const room = (name, b, lx, lz, w, d, y0, y1) => { const p = lpos(b, lx, lz); ROOMS.push({ name, x: p[0], z: p[1], hx: w / 2, hz: d / 2, c: Math.cos(b.ry), s: Math.sin(b.ry), y0, y1 }); };
const fire = (x, y, z, s = 1) => put(M.flame, TRS(x, y - 2.15 * s, z, 0, s), { mode: 4, emi: 2.5, flick: true, cast: false });
const torchAt = (x, y, z, s = 1, lr = 9) => { const m = TRS(x, y, z, 0, s); put(M.torch, m, { mode: 4 }); put(M.flame, m, { mode: 4, emi: 2.6, flick: true, cast: false }); lamp(x, y + 2.1 * s, z, lr); };
function beam(B, p, q, t, col, j) { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], len = Math.hypot(dx, dy, dz), hz = Math.hypot(dx, dz);
  B.add(P.box, chain(T((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), RY(Math.atan2(dx, dz)), RX(-Math.atan2(dy, hz)), Sc(t, t, len)), col, j === undefined ? .1 : j); }

/* ---- vegetation ---- */
const GREENS = [[.13, .33, .08], [.18, .4, .1], [.1, .28, .09], [.22, .42, .12]];
function broadleaf(x, z, sc) { const B = FOL.get(x, z), y = H(x, z) - .1, g = pickOf(GREENS);
  B.add(P.cylS, TRS(x, y + 2.2 * sc, z, 0, .6 * sc, 4.4 * sc, .6 * sc), [.3, .2, .12], .3); addCol(x, z, .8 * sc, .8 * sc, 0, y - 1, y + 5);
  [[0, 5.6, 0, 4.6], [1.7, 4.6, .8, 3.2], [-1.6, 5, -.7, 3.4], [.3, 7.2, -.2, 3]].forEach(([ox, oy, oz, d], i) => B.add(P.sphL, TRS(x + ox * sc, y + oy * sc, z + oz * sc, 0, d * sc, d * .8 * sc, d * sc), g, .3, .3, i + seed % 5)); }
function pineTree(x, z, sc) { const B = FOL.get(x, z), y = H(x, z) - .1;
  B.add(P.cylS, TRS(x, y + 1.5 * sc, z, 0, .5 * sc, 3 * sc, .5 * sc), [.25, .17, .1], .3); addCol(x, z, .7 * sc, .7 * sc, 0, y - 1, y + 5);
  [[2.6, 5, 4.2], [4.2, 4, 3.7], [5.6, 3.2, 3.1], [7, 2.4, 2.5]].forEach(([oy, w, h], i) => B.add(P.coneS, TRS(x, y + oy * sc, z, 0, w * sc, h * sc, w * sc), GREENS[i % 3].map(v => v * .8), .3, .15, 5 + i)); }
function palm(x, z, sc) { const B = FOL.get(x, z), y = H(x, z) - .1, lean = R(-.35, .35), a = R(0, 6.28); let px = x, py = y, pz = z; addCol(x, z, .6, .6, 0, y - 1, y + 6);
  for (let i = 0; i < 4; i++) { B.add(P.cylS, chain(T(px + Math.sin(a) * lean * .6 * sc, py + 1.2 * sc, pz + Math.cos(a) * lean * .6 * sc), Sc(.38 * sc, 2.5 * sc, .38 * sc)), [.45, .36, .24], .2);
    px += Math.sin(a) * lean * 1.1 * sc; pz += Math.cos(a) * lean * 1.1 * sc; py += 2.3 * sc; }
  for (let i = 0; i < 8; i++) { const q = i / 8 * 6.28; B.add(P.sphL, chain(T(px, py + .2, pz), RY(q), T(0, -.1, 1.7 * sc), RX(.45), Sc(.7 * sc, .1, 3.6 * sc)), [.2, .45, .12], .25, .1, i); }
  B.add(P.sphL, TRS(px, py - .2, pz, 0, .5 * sc), [.35, .25, .12], .2); }
function bush(x, z, sc) { const B = FOL.get(x, z), y = H(x, z) - .1, g = pickOf(GREENS);
  B.add(P.sphL, TRS(x, y + .7 * sc, z, 0, 2 * sc, 1.4 * sc, 2 * sc), g, .35, .3, 7); B.add(P.sphL, TRS(x + .9 * sc, y + .5 * sc, z + .3 * sc, 0, 1.3 * sc), g, .35, .3, 8); }
let NOROCK = false;
function rock(x, z, sc, big) { const B = SOL.get(x, z), y = H(x, z), ry = R(0, 6), c = pickOf([[.46, .42, .38], [.4, .37, .34], [.5, .45, .38]]), sd = seed % 13; if (NOROCK) return;
  B.add(P.sphL, TRS(x, y + .5 * sc, z, ry, 3.2 * sc, 2.4 * sc * (big ? 1.4 : 1), 2.8 * sc), c, .25, .6, sd);
  addCol(x, z, 3.1 * sc, 2.7 * sc, ry, y - 1, y + 1.6 * sc * (big ? 1.4 : 1)); }

/* ---- shell: hollow room with door (+z) and windows (+-x), used by houses, huts and treehouse ---- */
function shell(B, b, w, d, fl, h, wc, dw = 1.2, dh = 2.1, ww = 1.0, t = .25) { const y0 = fl, y1 = fl + h;
  wall(B, b, 0, -d / 2 + t / 2, w, t, y0, y1, wc);                                           // back
  wall(B, b, -(w + dw) / 4, d / 2 - t / 2, (w - dw) / 2, t, y0, y1, wc); wall(B, b, (w + dw) / 4, d / 2 - t / 2, (w - dw) / 2, t, y0, y1, wc);   // front left/right
  wall(B, b, 0, d / 2 - t / 2, dw + .02, t, y0 + dh, y1, wc);                                // door lintel
  for (const sx of [-1, 1]) { const x = sx * (w / 2 - t / 2), pl = (d - ww) / 2;
    wall(B, b, x, -(d + ww) / 4, t, pl, y0, y1, wc); wall(B, b, x, (d + ww) / 4, t, pl, y0, y1, wc);   // piers
    wall(B, b, x, 0, t, ww + .02, y0, y0 + .9, wc); wall(B, b, x, 0, t, ww + .02, y0 + 1.8, y1, wc);  // sill + lintel
    part(B, P.box, TRS(b.x, 0, b.z, b.ry, 1, 1, 1), sx * (w / 2 + .02), y0 + 1.35, 0, .08, .08, ww + .3, [.35, .25, .15], .1); }
  wall(B, b, 0, 0, w, d, y1 - .02, y1 + .2, [.4, .3, .2]); }

/* ---- furniture ---- */
function furnish(B, b, w, d, fl, h, o = {}) { const wd = [.42, .3, .2], cl = [.55, .15, .12], kind = o.kind === undefined ? (rnd() * 3 | 0) : o.kind, bb = TRS(b.x, 0, b.z, b.ry, 1, 1, 1);
  const tx = o.centerFree ? w / 2 - 1.1 : w / 4 + .2;
  if (!o.centerFree) part(B, P.box, bb, 0, fl + .03, .2, w * .5, .03, d * .4, cl, .1);
  wall(B, b, -w / 2 + .75, -d / 2 + 1.25, 1.0, 2.0, fl, fl + .7, wd);                                   // bed
  part(B, P.box, bb, -w / 2 + .75, fl + .78, -d / 2 + 1.25, .92, .16, 1.9, kind === 1 ? [.2, .3, .5] : [.75, .7, .6], .1); part(B, P.box, bb, -w / 2 + .75, fl + .9, -d / 2 + .5, .6, .16, .4, [.9, .88, .8], .05);
  wall(B, b, tx, 0, 1.1, .7, fl, fl + .8, wd, false); part(B, P.box, bb, tx, fl + .78, 0, 1.2, .08, .8, wd, .1); lcol(b, tx, 0, 1.1, .7, fl, fl + .85);
  for (const [sx, sz] of [[-.5, -.28], [.5, -.28], [-.5, .28], [.5, .28]]) part(B, P.box, bb, tx + sx, fl + .38, sz, .08, .76, .08, wd);
  part(B, P.cyl, bb, tx - .2, fl + .93, .05, .22, .22, .22, [.55, .3, .2], .1); part(B, P.box, bb, tx + .25, fl + .86, -.05, .26, .1, .2, [.8, .7, .3], .1);
  [[tx - .9, .1], [tx + .1, .85]].forEach(([sx, sz]) => part(B, P.cylS, bb, sx, fl + .22, sz, .4, .44, .4, wd, .1));
  wall(B, b, -w / 2 + .3, d / 2 - .95, .4, 1.4, fl, fl + 1.8, wd);                                      // shelf
  for (let k = 0; k < 4; k++) { part(B, P.box, bb, -w / 2 + .5, fl + .35 + k * .42, d / 2 - .95, .5, .05, 1.3, [.5, .36, .22], .1);
    for (let j = 0; j < 3; j++) part(B, P.box, bb, -w / 2 + .5, fl + .48 + k * .42, d / 2 - 1.4 + j * .42, .22, .22, .22, pickOf([[.6, .2, .15], [.2, .4, .5], [.7, .6, .2], [.4, .5, .3]]), .2); }
  if (kind !== 1) { wall(B, b, w / 2 - .6, -d / 2 + .6, .9, .9, fl, fl + 1, [.4, .38, .36]); part(B, P.box, bb, w / 2 - .6, fl + 2.2, -d / 2 + .5, .5, 2.4, .5, [.45, .4, .36], .1);
    const p = lpos(b, w / 2 - .6, -d / 2 + 1.1); fire(p[0], fl + .55, p[1], .55); lamp(p[0], fl + .8, p[1], 5); }
  else { wall(B, b, w / 2 - .8, -d / 2 + .6, 1.2, .8, fl, fl + .8, [.5, .4, .25]); wall(B, b, w / 2 - .8, d / 2 - .8, .8, .8, fl, fl + .7, [.55, .42, .25]); }
  const lp = lpos(b, o.lx || 0, o.lz || 0); put(M.sph, TRS(lp[0], fl + h - .8, lp[1], 0, .28), { mode: 4, tint: [1, .75, .35], emi: 2.2, cast: false }); part(B, P.box, bb, o.lx || 0, fl + h - .4, o.lz || 0, .03, .8, .03, [.2, .15, .1]);
  lamp(lp[0], fl + h - .9, lp[1], o.lr || 8); }

/* ---- houses ---- */
const WALLS = [[.64, .5, .36], [.72, .64, .5], [.56, .4, .3], [.62, .6, .54]], ROOFS = [[.58, .25, .17], [.5, .4, .2], [.3, .32, .38], [.45, .2, .15]];
const faceRoad = (x, z) => { let best = 0, bv = 1e9; for (let k = 0; k < 4; k++) { const ry = k * Math.PI / 2, v = road(x + Math.sin(ry) * 6, z + Math.cos(ry) * 6); if (v < bv) { bv = v; best = ry; } } return best; };
function house(x, z, ry, w, d, h, o = {}) {
  const yH = Math.max(H(x, z), H(x + w / 2, z + d / 2), H(x - w / 2, z + d / 2), H(x + w / 2, z - d / 2), H(x - w / 2, z - d / 2)), fl = yH + .08, b = { x, z, ry }, B = SOL.get(x, z), bb = TRS(x, 0, z, ry, 1, 1, 1);
  const wc = o.wall || pickOf(WALLS), rc = o.roof || pickOf(ROOFS), rh = 1.6 + rnd() * .7;
  wall(B, b, 0, 0, w + .5, d + .5, fl - 2.4, fl, [.5, .47, .42]); wall(B, b, 0, d / 2 + .75, 1.9, .9, fl - 2, fl - .3, [.55, .52, .47]);
  part(B, P.box, bb, 0, fl + .04, 0, w - .1, .08, d - .1, [.42, .3, .2], .15);
  shell(B, b, w, d, fl, h, wc); part(B, P.pyr, bb, 0, fl + h + .2 + rh / 2, 0, (w + 1.1) / .7071, rh, (d + 1.1) / .7071, rc, .12, Math.PI / 4);
  part(B, P.box, bb, -.6 + .05, fl + 1.05, d / 2 - .5, .06, 2.1, .9, [.3, .2, .12], .1);
  if (rnd() < .6) part(B, P.box, bb, -w * .25, fl + h + rh * .55, -d * .2, .6, 1.6, .6, [.5, .45, .4], .1);
  furnish(B, b, w, d, fl, h, o); room(o.name || 'Ghar', b, 0, 0, w - .4, d - .4, fl - .2, fl + h); excl.push([x, z, Math.max(w, d) * .8 + 1]); return { x, z, fl }; }

/* ---- temple pieces ---- */
function pillar(x, z, h, broken, sc = 1, yo = 0) { const B = SOL.get(x, z), y = H(x, z) - .1 + yo, c = pickOf(STONE);
  B.add(P.box, TRS(x, y + .2, z, 0, 1.5 * sc, .4, 1.5 * sc), c, .1); addCol(x, z, 1.1 * sc, 1.1 * sc, 0, y, y + (broken ? h * .7 : h));
  if (broken) { B.add(P.cylS, TRS(x, y + h * .35, z, 0, 1 * sc, h * .7, 1 * sc), c, .15, .1, 3); B.add(P.box, TRS(x + 1.6, y + .4, z + .8, .6, 1.2, .8, 1), c, .2); }
  else { B.add(P.cylS, TRS(x, y + h / 2, z, 0, 1 * sc, h, 1 * sc), c, .12, .06, 4); B.add(P.box, TRS(x, y + h + .15, z, 0, 1.4 * sc, .35, 1.4 * sc), c, .1); } }
function wallSeg(x, z, ry, len, h) { const B = SOL.get(x, z), y = H(x, z) - .3; B.add(P.box, TRS(x, y + h / 2, z, ry, len, h + .3, 1.1), pickOf(STONE), .18, .06, 2); addCol(x, z, len, 1.1, ry, y - 1, y + h);
  if (rnd() < .6) B.add(P.box, TRS(x + R(-1, 1), y + h + .25, z + R(-1, 1), R(0, 6), 1, .5, .9), pickOf(STONE), .2); }
function idol(x, z, ry) { const B = SOL.get(x, z), y = H(x, z) - .1, base = TRS(x, y, z, ry, .8, .8, .8), c = [.58, .55, .48];
  part(B, P.box, base, 0, .3, 0, 2.1, .6, 2.1, c); part(B, P.box, base, 0, 1.5, 0, 1.6, 1.8, 1.4, c); part(B, P.box, base, 0, 2.85, 0, 1.3, 1.1, 1.2, c);
  addCol(x, z, 1.8, 1.8, ry, y, y + 3.5); put(M.eyes, mul(base, I4()), { mode: 4, emi: 2, cast: false, flick: true }); }
const tierY = (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return m < 7.5 ? 1.8 : m < 11 ? 1.2 : m < 15 ? .6 : 0; };

function mandir() { const y0 = H(0, 0), F = y0 + 1.8, B = SOL.get(0, 0), st = { mode: 2, tint: [.74, .68, .58], r: 20 }, b0 = { x: 0, z: 0, ry: 0 }, sand = [.72, .62, .46];
  [[30, .6], [22, 1.2], [15, 1.8]].forEach(([s, t]) => { put(M.box, TRS(0, y0 + t / 2 - .3, 0, 0, s, t + .6, s), st); addCol(0, 0, s, s, 0, y0 - 1, y0 + t); });
  for (let i = 0; i < 9; i++) { put(M.box, TRS(0, y0 + .1 * (i + 1) - .1, 19 - 1.3 * i, 0, 8.5, .2 * (i + 1), 1.3), st); addCol(0, 19 - 1.3 * i, 8.5, 1.3, 0, y0 - 1, y0 + .2 * (i + 1) - .1); }
  // hollow sanctum (inner hall 5.2 x 5.2, height 4.6, door to the south)
  const hh = 5.4; wall(B, b0, 0, -3.3, 8, 1.4, F, F + hh, sand); wall(B, b0, -3.3, 0, 1.4, 5.2, F, F + hh, sand); wall(B, b0, 3.3, 0, 1.4, 5.2, F, F + hh, sand);
  wall(B, b0, -2.65, 3.3, 2.7, 1.4, F, F + hh, sand); wall(B, b0, 2.65, 3.3, 2.7, 1.4, F, F + hh, sand); wall(B, b0, 0, 3.3, 2.62, 1.4, F + 3.4, F + hh, [.66, .55, .38]);
  wall(B, b0, 0, 0, 5.2, 5.2, F + 4.6, F + hh, [.5, .4, .28]);
  let yy = F + hh;
  [[6.4, 2.7], [4.9, 2.3], [3.5, 2], [2.3, 1.7]].forEach(([s, h], i) => { B.add(P.box, TRS(0, yy + h / 2, 0, i === 1 ? .04 : 0, s, h, s), sand, .14, .05, i); B.add(P.box, TRS(0, yy + .15, 0, 0, s + .5, .3, s + .5), [.6, .52, .4], .12); yy += h; });
  B.add(P.coneS, TRS(0, yy + 1.4, 0, 0, 2.1, 2.8, 2.1), [.66, .56, .4], .12); B.add(P.sphL, TRS(0, yy + 3.1, 0, 0, .8), [.85, .7, .25], .1); B.add(P.cone, TRS(0, yy + 3.9, 0, 0, .2, 1.2, .2), [.85, .7, .25], .1);
  B.add(P.box, TRS(0, F + 3.6, 4.1, 0, 3, .4, .5), [.6, .5, .38], .1);
  // interior: floor inlay, altar, statue, pillars, diyas, murals, bell
  const bp = TRS(0, 0, 0, 0, 1, 1, 1); part(B, P.box, bp, 0, F + .02, 0, 4.7, .03, 4.7, [.52, .42, .24], .08); part(B, P.cyl, bp, 0, F + .04, .2, 3.2, .03, 3.2, [.42, .28, .2], .1);
  wall(B, b0, 0, -1.45, 2.4, 2.0, F, F + .8, sand); wall(B, b0, 0, -1.55, 1.6, 1.4, F + .8, F + 1.2, [.68, .58, .42]);
  part(B, P.box, bp, 0, F + 2.2, -1.6, 1.0, 1.7, .6, [.55, .5, .44], .1); part(B, P.sph, bp, 0, F + 3.3, -1.6, .55, .55, .55, [.6, .52, .44], .1); part(B, P.coneS, bp, 0, F + 3.8, -1.6, .5, .6, .5, [.85, .7, .25], .1);
  part(B, P.box, bp, -.75, F + 2.2, -1.5, .3, 1.2, .35, [.55, .5, .44], .1); part(B, P.box, bp, .75, F + 2.2, -1.5, .3, 1.2, .35, [.55, .5, .44], .1);
  put(M.box, chain(T(-.12, F + 3.3, -1.3), Sc(.1, .07, .05)), { mode: 4, tint: [1, .5, .1], emi: 2.5, cast: false }); put(M.box, chain(T(.12, F + 3.3, -1.3), Sc(.1, .07, .05)), { mode: 4, tint: [1, .5, .1], emi: 2.5, cast: false });
  put(M.cyl, chain(T(0, F + 3.0, -2.45), RX(Math.PI / 2), Sc(2.3, .08, 2.3)), { mode: 4, tint: [1, .68, .2], emi: 1.1, cast: false });
  lcol(b0, 0, -1.5, 1.2, .9, F + 1.2, F + 3.6);
  // 4 solid pillars: floor to ceiling, clear of shelves/altar/beams (no overlap, no gaps)
  for (const sx of [-1, 1]) for (const sz of [-.8, .8]) { const px = sx * 1.75, pz = sz; B.add(P.box, TRS(px, F + .25, pz, 0, 1.0, .5, 1.0), [.6, .56, .5], .1); B.add(P.cyl, TRS(px, F + 2.4, pz, 0, .72, 3.9, .72), [.7, .64, .54], .08, .04, 6); B.add(P.box, TRS(px, F + 4.45, pz, 0, 1.0, .3, 1.0), [.6, .56, .5], .1); addCol(px, pz, .8, .8, 0, F, F + 4.6); }
  // fill the 4 inner corners of the sanctum with corner pilasters
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = sx * 2.3, pz = sz * 2.3; B.add(P.box, TRS(px, F + 2.3, pz, 0, .6, 4.6, .6), [.62, .52, .36], .08); B.add(P.box, TRS(px, F + .2, pz, 0, .76, .4, .76), [.55, .5, .44], .08); B.add(P.box, TRS(px, F + 4.4, pz, 0, .76, .3, .76), [.55, .5, .44], .08); }
  for (const sx of [-1, 1]) { [-1.8, 0, 1.8].forEach((zz, i) => { part(B, P.box, bp, sx * 2.45, F + 1.0, zz, .3, .1, .6, [.55, .5, .44], .1); part(B, P.cylS, bp, sx * 2.45, F + 1.16, zz, .26, .14, .26, [.6, .35, .2], .1); fire(sx * 2.45, F + 1.45, zz, .28); });
    lamp(sx * 2.2, F + 1.8, 0, 7); [[.7, .25, .18], [.2, .35, .55], [.8, .65, .2]].forEach((c, i) => part(B, P.box, bp, sx * 2.58, F + 2.3, -1.6 + i * 1.6, .05, 1.3, 1.2, c, .1)); }
  lamp(0, F + 2.2, -1.2, 8); lamp(0, F + 2.5, 2.2, 7);
  for (let i = 0; i < 3; i++) part(B, P.box, bp, 0, F + 4.45, -1.6 + i * 1.6, 5.2, .22, .3, [.4, .3, .2], .1);
  B.add(P.sph, TRS(0, F + 3.9, .8, 0, .5), [.7, .5, .2], .1); B.add(P.cone, TRS(0, F + 4.15, .8, 0, .15, .4, .15), [.4, .3, .15], .1); part(B, P.box, bp, 0, F + 4.4, .8, .04, .5, .04, [.2, .15, .1]);
  for (let i = 0; i < 8; i++) part(B, P.sphL, bp, -.9 + i * .26, F + .9, -.4, .22, .22, .22, [1, .55, .12], .2);
  room('Mandir - Garbhagriha', b0, 0, 0.6, 5.2, 6.4, F - .2, F + 4.6); ZONES.push([[-2.6, F - .1, -2.6], [2.6, F + 4.6, 4.2]]);
  // door porch pillars + torches
  [[-3.3, 4.2], [3.3, 4.2]].forEach(([px, pz]) => pillar(px, pz, 3.4, false, .8, 1.8)); put(M.flame, TRS(0, F + .5, 5.6, 0, 1.2), { mode: 4, emi: 2.4, flick: true, cast: false }); lamp(0, F + 1.6, 5.4, 8);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + .2, rr = 12.2; if (Math.abs(Math.sin(a)) < .12 && Math.cos(a) > 0) continue; pillar(Math.sin(a) * rr, Math.cos(a) * rr, R(3, 5), rnd() < .35, .9, tierY(Math.sin(a) * rr, Math.cos(a) * rr)); }
  const L = 22; for (let s = 0; s < 4; s++) { const dx = [0, 1, 0, -1][s], dz = [-1, 0, 1, 0][s], px = -dz, pz = dx;
    for (let t = -L + 2; t < L - 1; t += R(3.5, 6.5)) { if (s === 2 && Math.abs(t) < 5) { t += 2; continue; } if (rnd() < .22) continue; const len = R(3, 6); wallSeg(dx * L + px * t, dz * L + pz * t, s % 2 ? Math.PI / 2 : 0, len, R(1.3, 3.4)); t += len * .6; } }
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => { const x = sx * 22, z = sz * 22, g = H(x, z); B.add(P.box, TRS(x, g + 2.5, z, 0, 4.2, 5.4 - i * .5, 4.2), pickOf(STONE), .15, .05, i); addCol(x, z, 4.2, 4.2, 0, g - 1, g + 5);
    B.add(P.box, TRS(x + R(-.5, .5), g + 5.3 - i * .5, z, R(0, 1), 2.4, 1, 2.4), pickOf(STONE), .2); B.add(P.pyr, TRS(x, g + 6 - i * .5, z, Math.PI / 4, 4.6 / .7071, 1.8, 4.6 / .7071), [.55, .4, .25], .15); });
  // compound wall arms from each corner tower (always filled, no gaps at the corners)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const al of [0, 1]) { const x = al ? sx * 22 : sx * 17.4, z = al ? sz * 17.4 : sz * 22, g = H(x, z) - .3, h = 2.6, ry = al ? Math.PI / 2 : 0; B.add(P.box, TRS(x, g + h / 2, z, ry, 5.2, h + .3, 1.1), [.55, .52, .47], .12, .04, 2); addCol(x, z, 5.2, 1.1, ry, g - 1, g + h); }
  [[-3.2, 25], [3.2, 25], [-3.2, 31], [3.2, 31]].forEach(([x, z]) => idol(x, z, Math.PI)); [[-4.8, 21.5], [4.8, 21.5]].forEach(([x, z]) => { pillar(x, z, 5, false, 1.1); torchAt(x, H(x, z) + .2, z - 1.4, 1.2); });
  put(M.box, TRS(0, H(0, 22) + 5.9, 22, 0, 12, 1, 1.6), { mode: 2, tint: [.7, .64, .54], r: 10 });
  for (let i = 0; i < 40; i++) { const a = R(0, 6.28), rr = R(5, 24); rock(Math.sin(a) * rr, Math.cos(a) * rr, R(.15, .35)); }
  [[-9, 9], [9, 9], [-9, -9], [9, -9]].forEach(([x, z]) => torchAt(x, y0 + tierY(x, z), z, 1.1, 8)); excl.push([0, 0, 25]); }

/* ---- treehouse: hut around the trunk, helical stairs, rope bridges ---- */
const THY = 2.5, DECK = 9;
function treehouse(x, z, opens) { const B = SOL.get(x, z), F = FOL.get(x, z), yb = THY, ph = yb + DECK, b0 = { x, z, ry: 0 }, bb = TRS(x, 0, z, 0, 1, 1, 1);
  B.add(P.cylS, TRS(x, yb + 7.5, z, 0, 2.4, 17, 2.4), [.32, .22, .13], .25, .1, 2); addCol(x, z, 2.2, 2.2, 0, yb - 1, yb + 17);
  [[0, 17.5, 0, 10], [3.5, 15.5, 2, 6.5], [-3.5, 16, -2, 7], [0, 14.5, 4, 6]].forEach(([ox, oy, oz, d], i) => F.add(P.sphL, TRS(x + ox, yb + oy, z + oz, 0, d, d * .6, d), GREENS[i % 4], .3, .3, 4 + i));
  wall(B, b0, 0, 0, 9, 9, ph - .4, ph, [.5, .36, .22], true, .15);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) beam(B, [x + sx * 1.2, ph - 4, z + sz * 1.2], [x + sx * 4.3, ph - .4, z + sz * 4.3], .35, [.38, .27, .16]);
  shell(B, b0, 5.4, 5.4, ph, 2.8, [.55, .4, .26], 1.3, 2.1, 1.0, .25); part(B, P.pyr, bb, 0, ph + 2.8 + .2 + 1.4, 0, 7 / .7071, 2.8, 7 / .7071, [.4, .3, .15], .15, Math.PI / 4);
  furnish(B, b0, 5.4, 5.4, ph, 2.8, { centerFree: true, kind: 2, lx: -1.6, lz: 1.6, lr: 7 }); room('Treehouse', b0, 0, 0, 5.2, 5.2, ph - .2, ph + 2.8);
  // landing + helix stairs (18 steps, 0.5 m rise each, top lands on the deck at +z)
  wall(B, b0, 0, 5.7, 1.8, 2.6, ph - .3, ph, [.5, .36, .22]); const N = 18, R0 = 7.6, rp = [];
  for (let k = 1; k <= N; k++) { const th = Math.PI / 2 - (N - k) * .158, sx = x + Math.cos(th) * R0, sz = z + Math.sin(th) * R0, top = yb + .5 * k, ry = Math.PI / 2 - th;
    B.add(P.box, TRS(sx, top - .14, sz, ry, 1.3, .28, 1.5), [.5, .36, .22], .15); addCol(sx, sz, 1.3, 1.5, ry, top - .3, top);
    { const ox = Math.cos(th), oz = Math.sin(th); for (const off of (k <= 2 ? [] : k < N - 1 ? [R0 + .85, R0 - .85] : [R0 + .85])) { const qx = x + ox * off, qz = z + oz * off; railCol(qx, qz, 1.5, .2, ry, top - 1.6, top + 1.2); B.add(P.box, TRS(qx, top + .9, qz, ry, 1.4, .08, .1), [.4, .3, .18]); B.add(P.box, TRS(qx, top + .45, qz, ry, 1.4, .06, .08), [.4, .3, .18]); } }
    if (k % 3 === 0) B.add(P.cylS, TRS(sx, (top - .3 + yb - 1) / 2, sz, 0, .26, top - .3 - yb + 1, .26), [.35, .25, .15]);
    const px = x + Math.cos(th) * (R0 + .8), pz = z + Math.sin(th) * (R0 + .8); B.add(P.box, TRS(px, top + .5, pz, 0, .1, 1, .1), [.4, .3, .18]); rp.push([px, top + 1, pz]); }
  for (let i = 0; i < rp.length - 1; i++) beam(B, rp[i], rp[i + 1], .07, [.5, .42, .28]);
  // deck railing (gaps at landing + bridge exits)
  const ops = [[x, z + 4.5]].concat(opens || []), rails = [];
  for (let s = 0; s < 4; s++) { const dx = [0, 1, 0, -1][s], dz = [-1, 0, 1, 0][s], px = -dz, pz = dx;
    for (let t = -4.5; t <= 4.51; t += 1.5) { const qx = x + dx * 4.4 + px * t, qz = z + dz * 4.4 + pz * t; if (ops.some(o => Math.hypot(o[0] - qx, o[1] - qz) < 1.8)) { rails.push(null); continue; }
      B.add(P.box, TRS(qx, ph + .5, qz, 0, .12, 1, .12), [.4, .3, .18]); rails.push([qx, ph + 1, qz]); } rails.push(null); }
  for (let i = 0; i < rails.length - 1; i++) if (rails[i] && rails[i + 1] && Math.hypot(rails[i][0] - rails[i + 1][0], rails[i][2] - rails[i + 1][2]) < 2) { const a = rails[i], c = rails[i + 1]; beam(B, a, c, .08, [.5, .42, .28]); railCol((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, Math.hypot(c[0] - a[0], c[2] - a[2]) + .25, .2, Math.abs(c[0] - a[0]) > Math.abs(c[2] - a[2]) ? 0 : Math.PI / 2, ph - .3, ph + 1.1); }
  excl.push([x, z, 10]); return [x, z]; }
function bridgePts(A, Bc) { const dx = Bc[0] - A[0], dz = Bc[1] - A[1], m = Math.max(Math.abs(dx), Math.abs(dz)), ux = dx / m, uz = dz / m; return [[A[0] + ux * 4.5, A[1] + uz * 4.5], [Bc[0] - ux * 4.5, Bc[1] - uz * 4.5]]; }
function bridge(p, q) { const ph = THY + DECK, B = SOL.get((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), n = 24, dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
  const pt = t => [p[0] + dx * t, ph - Math.sin(t * Math.PI) * 1.2, p[1] + dz * t], side = [Math.cos(yaw), -Math.sin(yaw)];
  for (let i = 0; i < n; i++) { const a = pt(i / n), c = pt((i + .5) / n), e = pt((i + 1) / n), pit = Math.atan2(e[1] - a[1], len / n);
    B.add(P.box, chain(T(c[0], c[1] - .06, c[2]), RY(yaw), RX(-pit), Sc(1.8, .12, len / n * .9)), [.45, .32, .2], .2); addCol(c[0], c[2], 1.8, len / n * 1.05, yaw, c[1] - .3, c[1]); for (const s of [-.97, .97]) railCol(c[0] + side[0] * s, c[2] + side[1] * s, .15, len / n * 1.1, yaw, c[1] - .6, c[1] + 1.2);
    if (i % 3 === 0) for (const s of [-.9, .9]) B.add(P.box, TRS(c[0] + side[0] * s, c[1] + .5, c[2] + side[1] * s, 0, .08, 1, .08), [.4, .3, .2]); }
  for (const s of [-.9, .9]) for (let i = 0; i < n; i += 3) { const a = pt(i / n), e = pt(Math.min(n, i + 3) / n); beam(B, [a[0] + side[0] * s, a[1] + 1, a[2] + side[1] * s], [e[0] + side[0] * s, e[1] + 1, e[2] + side[1] * s], .07, [.5, .42, .28]); } }

/* ---- Gufaa: carved gorge, rock facade, tunnel, big chamber ---- */
const CYF = 2.3;
function gufaa() { const B = SOL.get(-10, -76), b0 = { x: 0, z: 0, ry: 0 }, rk = [.5, .47, .43], rk2 = [.44, .42, .4], cy = CYF, fz = -71.8, bp = TRS(0, 0, 0, 0, 1, 1, 1);
  const blk = (x, z, w, d, y0, y1, c, col = true) => wall(B, b0, x, z, w, d, y0, y1, c, col, .22);
  // facade with a wide 4.4 x 4.4 opening (clear entrance)
  blk(-14.2, fz, 4.0, 2.4, cy - 1, cy + 13, rk); blk(-5.8, fz, 4.0, 2.4, cy - 1, cy + 13, rk); blk(-10, fz, 4.6, 2.4, cy + 4.4, cy + 13, rk2);
  for (let a = 0; a <= 3.15; a += .3) { const x = -10 - Math.cos(a) * 2.85, y = cy + 1.4 + Math.sin(a) * 3.4; B.add(P.sphL, TRS(x, y, -70.6, a, 1.5, 1.4, 1.3), rk, .25, .6, 5); }
  for (let i = 0; i < 26; i++) { const x = R(-17, -3), y = cy + R(1, 12.5), z = R(-71, -70.1), ry = R(0, 6), sx = R(1.6, 3), sy = R(1.4, 2.6), sz = R(1, 1.6); if (Math.abs(x + 10) < 2.7 + sx * .5 && y - sy * .5 < cy + 4.8) continue; B.add(P.sphL, TRS(x, y, z, ry, sx, sy, sz), pickOf([rk, rk2]), .25, .6, i); if (Math.abs(x + 10) > 2.7 || y > cy + 5.4) addCol(x, z, sx * .9, sz * .9, ry, y - sy * .5, y + sy * .5); }
  for (let i = 0; i < 7; i++) put(M.box, chain(T(-11.1 + i * .37, cy + 4.25, -70.45), Sc(.14, .3, .05)), { mode: 4, tint: [.3, .8, 1], emi: 1.8, cast: false, flick: true });
  for (const sx of [-1, 1]) { const x = -10 + sx * 5.2, z = -65.5, g = H(x, z);   // totems
    B.add(P.cylS, TRS(x, g + 2.4, z, 0, .7, 4.8, .7), [.35, .22, .12], .25); B.add(P.box, TRS(x, g + 3.4, z + .35, 0, .8, .7, .3), [.7, .2, .15], .2); B.add(P.box, TRS(x, g + 4.3, z + .35, 0, .6, .5, .3), [.2, .45, .55], .2); B.add(P.cone, TRS(x, g + 5.1, z, 0, .7, .9, .7), [.8, .65, .2], .1);
    put(M.box, chain(T(x - .15, g + 3.45, z + .52), Sc(.1, .08, .04)), { mode: 4, tint: [1, .8, .2], emi: 2, cast: false }); put(M.box, chain(T(x + .15, g + 3.45, z + .52), Sc(.1, .08, .04)), { mode: 4, tint: [1, .8, .2], emi: 2, cast: false }); addCol(x, z, .9, .9, 0, g - 1, g + 5);
    torchAt(-10 + sx * 3.4, cy, -67.5, 1.3, 11); }
  for (let i = 0; i < 9; i++) B.add(P.sphL, TRS(-10 + R(-2.4, 2.4), cy + .15, R(-69.5, -66), R(0, 6), R(.15, .35), R(.1, .2), R(.15, .3)), [.88, .86, .8], .1);
  // floors (entrance, corridor, chamber) - each one is its own statement
  blk(-10, -71.6, 4.6, 3.0, cy - 1.5, cy - .03, [.34, .31, .29]);
  blk(-10, -75.5, 4.6, 5.2, cy - 1.5, cy, [.34, .31, .29]);
  blk(-10, -81.5, 18, 10.4, cy - 1.5, cy, [.32, .3, .28]);
  // corridor (4.4 wide, 4.8 high) + chamber walls
  blk(-12.95, -75.5, 1.5, 5.2, cy, cy + 5.8, rk); blk(-7.05, -75.5, 1.5, 5.2, cy, cy + 5.8, rk); blk(-10, -75.5, 7.6, 5.2, cy + 4.8, cy + 5.8, rk2, false);
  blk(-15.6, -77.3, 6.8, 1.5, cy, cy + 6.8, rk); blk(-4.4, -77.3, 6.8, 1.5, cy, cy + 6.8, rk);   // chamber south wall (gap at corridor)
  blk(-18.25, -82, 1.5, 10.4, cy, cy + 6.8, rk); blk(-1.75, -82, 1.5, 10.4, cy, cy + 6.8, rk); blk(-10, -86, 19, 1.6, cy, cy + 6.8, rk);
  blk(-10, -82, 20, 10.4, cy + 5.6, cy + 6.8, rk2, false);
  // glowing guide strip down the middle (rasta clear dikhe)
  for (let i = 0; i < 10; i++) put(M.box, chain(T(-10, cy + .03, -72.2 - i * .95), Sc(.3, .04, .5)), { mode: 4, tint: [.35, .85, 1], emi: 1.6, cast: false });
  for (let i = 0; i < 34; i++) { const x = R(-17, -3), z = R(-85, -78.5), l = R(.8, 2.4); B.add(P.cone, chain(T(x, cy + 5.6 - l / 2, z), RX(Math.PI), Sc(R(.3, .6), l, R(.3, .6))), rk2, .2, .2, i); }
  for (let i = 0; i < 14; i++) { const x = R(-17, -3), z = R(-85, -78.8), l = R(.5, 1.6), w1 = R(.4, .8), w2 = R(.4, .8); if (Math.abs(x + 10) < 1.6 && z > -82.6) continue; B.add(P.cone, TRS(x, cy + l / 2, z, 0, w1, l, w2), rk, .2, .2, i); addCol(x, z, w1 * .7, w2 * .7, 0, cy, cy + l); }
  for (const [x, z] of [[-14, -80.4], [-6, -80.4], [-14, -84], [-6, -84]]) { B.add(P.cylS, TRS(x, cy + 2.8, z, 0, 1.6, 5.6, 1.6), rk2, .2, .15, 9); addCol(x, z, 1.4, 1.4, 0, cy, cy + 5.6); }
  for (const [x, z, c] of [[-16.6, -79.4, [.3, .8, 1]], [-3.4, -84, [.7, .3, 1]], [-10, -85.1, [.3, 1, .7]], [-16.8, -84, [.7, .3, 1]], [-3.3, -79.5, [.3, .8, 1]]]) for (let k = 0; k < 4; k++) put(M.cone, chain(T(x + R(-.4, .4), cy + .5, z + R(-.4, .4)), RZ(R(-.5, .5)), RX(R(-.5, .5)), Sc(.25, R(.8, 1.7), .25)), { mode: 4, tint: c, emi: 1.4, cast: false, spec: .8 });
  // campfire, chest, bedrolls, barrels, bones
  const cx = -10, cz = -81.8; for (let k = 0; k < 8; k++) { const a = k * .785; B.add(P.sphL, TRS(cx + Math.sin(a) * 1.2, cy + .25, cz + Math.cos(a) * 1.2, a, .6, .5, .6), rk, .2, .4, k); }
  for (let k = 0; k < 4; k++) B.add(P.cylS, chain(T(cx, cy + .3, cz), RY(k * .8), RZ(1.2), Sc(.25, 1.6, .25)), [.3, .2, .1], .2); fire(cx, cy + .9, cz, 1.2); lamp(cx, cy + 1.4, cz, 17); addCol(cx, cz, 2.2, 2.2, 0, cy, cy + .4);
  wall(B, b0, -15.6, -85.0, 1.6, 1.0, cy, cy + .9, [.4, .26, .14], true, .15); part(B, P.box, bp, -15.6, cy + 1.0, -85, 1.7, .2, 1.1, [.8, .65, .2], .1); for (let k = 0; k < 6; k++) put(M.sph, TRS(-15.6 + R(-.5, .5), cy + 1.15, -85 + R(-.3, .3), 0, .22), { mode: 4, tint: [1, .8, .2], emi: .8, spec: 1, cast: false });
  lamp(-15.6, cy + 1.6, -84.2, 7);
  for (const [x, z] of [[-4.8, -80.4], [-4.5, -82.6], [-16.8, -81.5]]) { part(B, P.box, bp, x, cy + .08, z, 1.3, .16, 2.1, [.6, .25, .2], .1); part(B, P.box, bp, x, cy + .22, z - .75, .6, .15, .4, [.85, .8, .7], .1); }
  for (const [x, z] of [[-3.6, -84.8], [-3.0, -83.9], [-17, -78.8], [-16.2, -79.5]]) { part(B, P.cylS, bp, x, cy + .55, z, .8, 1.1, .8, [.42, .27, .15], .15); addCol(x, z, .8, .8, 0, cy, cy + 1.1); }
  for (let k = 0; k < 14; k++) B.add(P.box, TRS(-14.5 + R(-1.5, 1.5), cy + .08, -78.9 + R(-.5, 1.2), R(0, 6), R(.1, .5), .12, .12), [.9, .88, .8], .1); B.add(P.sph, TRS(-14, cy + .2, -79.2, 0, .4), [.9, .88, .8], .1);
  // torches: corridor pairs + chamber corners
  torchAt(-12.0, cy, -73.6, 1.1, 10); torchAt(-8.0, cy, -73.6, 1.1, 10); torchAt(-12.0, cy, -76.4, 1.1, 10); torchAt(-8.0, cy, -76.4, 1.1, 10);
  torchAt(-17.1, cy, -79.2, 1.2, 10); torchAt(-2.9, cy, -79.2, 1.2, 10); torchAt(-17.1, cy, -84, 1.2, 10); torchAt(-2.9, cy, -84, 1.2, 10);
  UG.push([-12.2, -7.8, -78.1, -70.5], [-17.5, -2.5, -85.2, -78.1]); ZONES.push([[-12.2, cy - .5, -78.1], [-7.8, cy + 4.8, -70.5]], [[-17.5, cy - .5, -85.2], [-2.5, cy + 5.6, -78.1]]);
  room('Gufaa - Surang', b0, -10, -74.3, 4.4, 7.6, cy - .5, cy + 4.8); room('Gufaa - Badi Chamber', b0, -10, -81.6, 15, 7.1, cy - .5, cy + 5.6); excl.push([-10, -72, 12]); }

await STG(40);
/* ---- build the world ---- */
function build() {
  mandir(); gufaa();
  // Gaav houses (doors face the nearest road)
  for (let gx = -84; gx < -40; gx += 5.6) for (let gz = 18; gz < 66; gz += 5.6) { const x = gx + R(-1.2, 1.2), z = gz + R(-1.2, 1.2); if (dist(x, z, GAAV) > 27 || road(x, z) < 2.6 || islandT(x, z) < .1 || blocked(x, z, 1) || rnd() < .1) continue;
    house(x, z, faceRoad(x, z) + R(-.1, .1), R(3.8, 5.2), R(3.8, 4.8), R(2.6, 3.2)); }
  for (let i = 0; i < 14; i++) { const x = R(-80, -46), z = R(20, 62); if (!blocked(x, z, 1.5) && dist(x, z, GAAV) < 26) { const B = SOL.get(x, z); B.add(P.box, TRS(x, H(x, z) + .5, z, R(0, 3), 1.6, 1, 1.2), [.62, .52, .2], .2); addCol(x, z, 1.8, 1.4, 0, H(x, z) - 1, H(x, z) + 1); } }
  // Pathar Basti: boulder ring + stone huts with interiors
  for (let a = 0; a < 6.28; a += .2) { if (a > 3.3 && a < 4.1) continue; NOROCK = a > 5.2 && a < 6.2; const rr = 19 + R(-1, 1.5), x = PB[0] + Math.sin(a) * rr, z = PB[1] + Math.cos(a) * rr; rock(x, z, R(1.1, 1.9), true); if (rnd() < .5) rock(x + R(-2, 2), z + R(-2, 2), R(.7, 1.1)); NOROCK = false; }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + .4, x = PB[0] + Math.sin(a) * 9, z = PB[1] + Math.cos(a) * 9; house(x, z, Math.atan2(PB[0] - x, PB[1] - z), 4.4, 4.4, 2.7, { wall: [.52, .49, .44], roof: [.52, .42, .2], name: 'Patthar Ghar' }); }
  house(PB[0], PB[1] - 15, 0, 5, 4.6, 2.8, { wall: [.5, .47, .42], roof: [.52, .42, .2], name: 'Sardar Ghar' });
  { const g = H(PB[0], PB[1]); fire(PB[0], g + .8, PB[1], 1.2); lamp(PB[0], g + 1.5, PB[1], 14); for (let k = 0; k < 6; k++) { const a = k * 1.05, B = SOL.get(PB[0], PB[1]); B.add(P.cylS, chain(T(PB[0] + Math.sin(a) * 1.3, g + .25, PB[1] + Math.cos(a) * 1.3), RY(a), RZ(Math.PI / 2), Sc(.4, 1.6, .4)), [.3, .2, .12], .2); } addCol(PB[0], PB[1], 2.4, 2.4, 0, g - 1, g + .5); }
  excl.push([PB[0], PB[1], 21]);
  // hill lookout tower
  { const x = HILL[0], z = HILL[1], y = H(x, z), B = SOL.get(x, z), b = TRS(x, y, z, .4, 1, 1, 1); for (const [sx, sz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) part(B, P.box, b, sx, 2.2, sz, .3, 4.4, .3, [.42, .3, .18]);
    part(B, P.box, b, 0, 4.5, 0, 3.6, .25, 3.6, [.5, .36, .22]); part(B, P.pyr, b, 0, 6.4, 0, 4.4 / .7071, 1.8, 4.4 / .7071, [.4, .3, .15], .15, Math.PI / 4); excl.push([x, z, 4]); }
  // Jungle Home
  const [A, Bc, C] = TH3, ab = bridgePts(A, Bc), bc = bridgePts(Bc, C);
  treehouse(A[0], A[1], [ab[0]]); treehouse(Bc[0], Bc[1], [ab[1], bc[0]]); treehouse(C[0], C[1], [bc[1]]); bridge(ab[0], ab[1]); bridge(bc[0], bc[1]);
  // vegetation
  for (let gx = -96; gx < 96; gx += 3.1) for (let gz = -98; gz < 96; gz += 3.1) { const x = gx + R(-1.4, 1.4), z = gz + R(-1.4, 1.4), d = forestD(x, z), h = H(x, z);
    if (h < 2 || rnd() > d * .95 + .02 || blocked(x, z, 1.6)) continue; const r = rnd(), sc = R(.8, 1.7); if (r < .5) broadleaf(x, z, sc); else if (r < .85) pineTree(x, z, sc * 1.1); else bush(x, z, sc); }
  for (let gx = -96; gx < 96; gx += 3.4) for (let gz = -98; gz < 96; gz += 3.4) { const x = gx + R(-1.5, 1.5), z = gz + R(-1.5, 1.5), h = H(x, z); if (h > .9 && h < 2.1 && islandT(x, z) < .17 && rnd() < .3 && !blocked(x, z, 1)) palm(x, z, R(.9, 1.3)); }
  for (let i = 0; i < 70; i++) { const x = R(-90, 90), z = R(-95, 90); if (H(x, z) > 1.2 && !blocked(x, z, 2)) rock(x, z, R(.5, 1.3)); }
  for (let i = 0; i < 40; i++) { const x = R(-35, 35), z = R(-35, 35); if (!blocked(x, z, 3) && Math.hypot(x, z) > 25 && Math.abs(x) > 9 && Math.abs(z) > 9) { if (rnd() < .5) bush(x, z, R(.7, 1.1)); else broadleaf(x, z, R(.9, 1.3)); } }
  for (const [mk, sw] of [[FOL, .012], [SOL, 0]]) for (const c of mk.m.values()) { c.mesh = c.b.build(); c.b = null; c.sway = sw; }
}
build();
const chunks = [...FOL.m.values(), ...SOL.m.values()];


await STG(55);
/* ================= GAME : soldier character + controls ================= */
function domeP(la, lo) { const o = [];
  const pt = (i, j) => { const th = i / la * Math.PI / 2, ph = j / lo * 6.2832, x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph); return [x * .5, y * .5, z * .5, x, y, z]; };
  for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1); pushTri(o, a, b, c); pushTri(o, a, c, d); }
  return o; }
P.sphH = sphP(16, 24); P.cylH = cylP(22, 1); P.dome = domeP(8, 24);
M.sphH = unit(P.sphH); M.cylH = unit(P.cylH); M.dome = unit(P.dome);

let time = 0, last = 0, dt = 0, mode = 'walk', locked = false, drag = false;
const cam = { yaw: 0, pitch: -.1 }, keys = {}; let runLock = false;
/* ---- settings (control panel se badal sakte ho) ---- */
const DEFKM = { fwd: 'w', back: 's', left: 'a', right: 'd', jump: ' ', crouch: 'c', prone: 'z', reload: 'r', loot: 'g', med: 'h', run: 'e', view: 'v', punch: 'f', holster: 'x', weap: 'b', bag: 'i', scope: 'n', ads: 'k', settings: 'p', sc0: '1', sc1: '2', sc2: '3', map: 'm', swap: 'o' };
const CFG = { h: 1.5, walk: 2.5, run: 5.5, camD: 1.9, camUp: .32, sens: 1, sens1: 1, sensF: .75, sensNo: 1, sensRed: 1, sens3x: 1, xhStyle: 0, xhColor: 0, fov: 70, third: true, invert: false, autorun: false, vol: .6, hudS: 1, hudO: .85, hud: true, joyFloat: true, lay: {}, km: Object.assign({}, DEFKM), gq: 'auto', fpsCap: 60, showFps: false, shOff: false };
const GRAV = 22, STEPAIR = .1, JUMP_FRAC = .5;   // jump = character height ka aadha
try { const s = JSON.parse(localStorage.getItem('bg_cfg') || '{}'); for (const k in CFG) if (typeof s[k] === typeof CFG[k]) CFG[k] = s[k]; } catch (e) {}
CFG.km = Object.assign({}, DEFKM, CFG.km);
const saveCfg = () => { try { localStorage.setItem('bg_cfg', JSON.stringify(CFG)); } catch (e) {} };
const $$ = id => document.getElementById(id);
/* ---- graphics state (Auto / Low / Medium / High) ---- */
const LADDER = [['high', 1], ['med', 1], ['med', .8], ['low', 1], ['low', .8], ['low', .65], ['low', .5]];
const GFX = { t: TIERS.high, tn: 'high', res: 1, idx: 0, auto: true, sh: true };
let shCache = null, shFrame = 0;
function applyGfx(tn, res) { const t = TIERS[tn]; GFX.t = t; GFX.tn = tn; GFX.res = res; GFX.sh = !!t.sh && !CFG.shOff;
  const eff = GFX.sh ? t : Object.assign({}, t, { sh: 0 }), P = tierProgs(eff); Object.assign(MAIN, P.main); Object.assign(SKY, P.sky);
  if (GFX.sh && SHN !== t.shn) makeShadowTex(t.shn);
  shCache = null; rsz = true; }
function initGfx() { const q = CFG.gq; GFX.auto = q === 'auto';
  GFX.idx = GFX.auto ? (MOBILE ? (LOWDEV ? 3 : 1) : 0) : ({ high: 0, med: 1, low: 3 }[q] || 0);
  applyGfx(LADDER[GFX.idx][0], LADDER[GFX.idx][1]); }
function stepDown() { if (GFX.idx >= LADDER.length - 1) return false; GFX.idx++; applyGfx(LADDER[GFX.idx][0], LADDER[GFX.idx][1]); return true; }
const PL = { hp: 100, med: 0, topY: 0, sy: 0, cy: 0, x: 0, y: 0, z: 0, vy: 0, vx: 0, vz: 0, face: 0, st: 0, phase: 0, punch: 0, hand: 0, fight: 0, air: false, speed: 0, jumpBuf: 0, jy0: 0, peak: 0, lastJump: 0 };
const PUNCH_T = .36;
const RAD = () => .25 * CFG.h / 1.5;
const jumpMax = () => CFG.h * JUMP_FRAC, jumpV = () => Math.sqrt(2 * GRAV * jumpMax());
const stH = st => CFG.h * (st === 0 ? 1 : st === 1 ? .78 : .3);
const eyeStand = () => CFG.h * .92;
const bodyH = () => stH(PL.st), eyeH = () => CFG.h * (PL.st === 0 ? .92 : PL.st === 1 ? .68 : .25);
const angd = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

const LABELS = [['MANDIR KHANDHAR', 0, 0, 9], ['GUFAA', -10, -72, 8], ['PATHAR BASTI', 50, -58, 6], ['GAAV', -62, 42, 6], ['JUNGLE HOME', 45, 44, 14], ['PAHADI', -62, -60, 14]];
const labDom = [];   // part 25: world me udte hue place-names hata diye; naam sirf mini map / big map me
const chunkItems = chunks.map(c => ({ mesh: c.mesh, M: I4(), mode: 0, tint: WHITE, spec: .04, emi: 0, sway: c.sway, x: c.cx, z: c.cz, ch: 1 }));
const TERRI = { mesh: TERR, M: I4(), mode: 0, tint: WHITE, spec: 0, emi: 0, sway: 0 };
const WATI = { mesh: WATER, M: I4(), mode: 5, tint: WHITE, spec: 1.6, emi: 0, sway: 0 }, WFARI = { mesh: WFAR, M: I4(), mode: 5, tint: WHITE, spec: 1.6, emi: 0, sway: 0 };

/* ---- collision / ground ---- */
const inUG = (x, z) => UG.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]);
const inRect = (c, x, z, m) => { const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; return Math.abs(lx) <= c.hx + m && Math.abs(lz) <= c.hz + m; };
const nearCols = (x, z) => CG.get(Math.floor(x / CGS) + ',' + Math.floor(z / CGS)) || [];
function colsNear(x, z, r) { const gx0 = Math.floor((x - r) / CGS), gx1 = Math.floor((x + r) / CGS), gz0 = Math.floor((z - r) / CGS), gz1 = Math.floor((z + r) / CGS);
  if (gx0 === gx1 && gz0 === gz1) return CG.get(gx0 + ',' + gz0) || [];
  const out = []; for (let i = gx0; i <= gx1; i++) for (let j = gz0; j <= gz1; j++) { const a = CG.get(i + ',' + j); if (a) for (const c of a) if (!out.includes(c)) out.push(c); } return out; }
function groundY(x, z, feet, stp) { let g = -1e9; if (!inUG(x, z)) g = H(x, z); for (const c of nearCols(x, z)) { if (c.y1 > feet + stp || c.y1 <= g) continue; if (inRect(c, x, z, 0)) g = c.y1; } return g; }
function blockedAt(x, z, feet, ph, r, rise, stp) { if (!inUG(x, z)) { const th = H(x, z); if (th - feet > rise || th < -.8) return true; }
  for (const c of colsNear(x, z, r)) { if (c.y1 <= feet + stp || c.y0 >= feet + ph) continue; const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz);
    if ((lx - qx) * (lx - qx) + (lz - qz) * (lz - qz) < r * r) return true; } return false; }

/* ---- stance: khada / baitha / leta ---- */
function setStance(n) { if (n === PL.st || PL.air) return;
  if (n < PL.st && blockedAt(PL.x, PL.z, PL.y, stH(n), RAD(), 99, STEP)) { toast('No room above, you cannot stand up'); return; } PL.st = n; }
const toggleSit = () => setStance(PL.st === 1 ? 0 : PL.st === 2 ? 1 : 1);
const toggleLie = () => { if (PL.st === 2) { setStance(0); if (PL.st === 2) setStance(1); } else setStance(2); };
function punch() { if (PL.punch > .12 || PL.st === 2 || mode !== 'walk') return; attackStopsRun(); if (W.has && W.out) { W.out = false; W.reload = 0; toast('Gun holstered - fists (X = take out gun)'); } PL.hand ^= 1; PL.punch = PUNCH_T; PL.fight = 1.3; PL.face = cam.yaw;
  for (const D of DUM) { if (D.dead > 0) continue; const dx = D.x - PL.x, dz = D.z - PL.z, d = Math.hypot(dx, dz) || .01; if (d < 1.7 && Math.abs(D.y - PL.y) < 1.3 && (dx * Math.sin(cam.yaw) - dz * Math.cos(cam.yaw)) / d > .5) damageDummy(D, 10, false, [D.x, D.y + 1.1, D.z]); }
  if (BR) for (const B of BOTS) { if (B.dead) continue; const dx = B.x - PL.x, dz = B.z - PL.z, d = Math.hypot(dx, dz) || .01; if (d < 1.7 && Math.abs(B.y - PL.y) < 1.3 && (dx * Math.sin(cam.yaw) - dz * Math.cos(cam.yaw)) / d > .5) botDamage(B, 10, false, [B.x, B.y + 1.1, B.z], PLA); } }

/* ---- walking physics ---- */
function walk() {
  const rad = RAD(), ph = bodyH();
  const f = runLock ? 1 : clamp((keys.fwd ? 1 : 0) - (keys.back ? 1 : 0) + JS.y, -1, 1), s = runLock ? 0 : clamp((keys.right ? 1 : 0) - (keys.left ? 1 : 0) + JS.x, -1, 1), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  let wx = sy * f + cy * s, wz = -cy * f + sy * s; const wl = Math.hypot(wx, wz), mg = Math.min(1, wl); if (wl > 0) { wx /= wl; wz /= wl; }
  const firing = (mouseFire || hudFire || keys.fire) && W.has && W.out, running = (keys.sprint || runLock) && f >= 0 && wl > 0 && PL.st === 0 && (!firing || PL.air) && !W.ads;
  const sp = (PL.st === 2 ? .8 : PL.st === 1 ? 1.4 : running ? CFG.run : (firing && !PL.air ? CFG.walk * .75 : CFG.walk)) * (mg > 0 ? Math.max(.45, mg) : 1);
  if (!PL.air || wl > 0) { const k = 1 - Math.exp(-(PL.air ? 3 : 18) * dt); PL.vx += (wx * sp - PL.vx) * k; PL.vz += (wz * sp - PL.vz) * k; }
  const dx = PL.vx * dt, dz = PL.vz * dt, dist = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(dist / .1)), seg = dist / n, stp = PL.air ? STEPAIR : STEP, rise = seg * 1.35 + .03;
  for (let i = 0; i < n; i++) { const nx = PL.x + dx / n, nz = PL.z + dz / n;
    if (!blockedAt(nx, nz, PL.y, ph, rad, rise, stp)) { PL.x = nx; PL.z = nz; } else if (!blockedAt(nx, PL.z, PL.y, ph, rad, rise, stp)) PL.x = nx; else if (!blockedAt(PL.x, nz, PL.y, ph, rad, rise, stp)) PL.z = nz; }
  PL.speed = Math.hypot(PL.vx, PL.vz);
  // vertical
  PL.jumpBuf = Math.max(0, PL.jumpBuf - dt);
  let g = groundY(PL.x, PL.z, PL.y, PL.air ? STEPAIR : STEP); if (g < -1e8) g = PL.y;
  const gap = PL.y - g;
  if (!PL.air) { if (gap <= .25) { PL.y = g; PL.vy = 0; } else { PL.air = true; PL.vy = 0; PL.jy0 = PL.y; PL.peak = 0; PL.topY = PL.y; } }
  if (!PL.air && PL.jumpBuf > 0) {
    if (PL.st !== 0) { setStance(0); PL.jumpBuf = 0; }                 // pehle khade ho jao
    else { PL.vy = jumpV(); PL.air = true; PL.jy0 = PL.y; PL.peak = 0; PL.topY = PL.y; PL.jumpBuf = 0; }
  }
  if (PL.air) {
    const vy0 = PL.vy; let ny = PL.y + vy0 * dt - .5 * GRAV * dt * dt; PL.vy = vy0 - GRAV * dt;
    if (vy0 > 0) for (const c of colsNear(PL.x, PL.z, rad)) if (c.y0 >= PL.y + ph - .05 && c.y0 < ny + ph && inRect(c, PL.x, PL.z, rad)) { ny = c.y0 - ph; PL.vy = 0; }   // sar takraya
    if (PL.vy <= 0) { let g2 = groundY(PL.x, PL.z, PL.y, STEPAIR); if (g2 < -1e8) g2 = -1e9; if (ny <= g2) { const drop = PL.topY - g2; ny = g2; PL.vy = 0; PL.air = false; PL.lastJump = PL.peak; if (drop > 3.2) hurt(Math.round((drop - 3) * 14), 'fall'); } }
    PL.y = ny; PL.peak = Math.max(PL.peak, PL.y - PL.jy0); PL.topY = Math.max(PL.topY, PL.y);
  }
  if (PL.y < -8) randomTeleport();
}
function roomAt() { for (const r of ROOMS) { const dx = PL.x - r.x, dz = PL.z - r.z, lx = dx * r.c - dz * r.s, lz = dx * r.s + dz * r.c; if (Math.abs(lx) < r.hx && Math.abs(lz) < r.hz && PL.y + .8 > r.y0 && PL.y < r.y1) return r.name; } return null; }
const PLACES = [['Mandir Khandhar', 0, 0, 40], ['Gufaa', -10, -75, 16], ['Pathar Basti', 50, -58, 24], ['Gaav', -62, 40, 27], ['Jungle Home', 45, 44, 30], ['Pahadi', -62, -60, 26]];
const placeName = () => { for (const p of PLACES) if (Math.hypot(PL.x - p[1], PL.z - p[2]) < p[3]) return p[0]; return 'Island'; };

/* ---- teleports ---- */
let toastT = 0;
function toast(msg) { const e = $$('toast'); e.textContent = msg; e.classList.add('on'); toastT = 3; }
function place(x, z, y, yaw, why) { PL.x = x; PL.z = z; PL.y = y; PL.vx = PL.vz = PL.vy = 0; PL.st = 0; PL.air = false; PL.punch = 0; PL.fight = 0; PL.jumpBuf = 0; PL.speed = 0;
  PL.face = cam.yaw = yaw; PL.sy = PL.cy = y; cam.pitch = -.08; CAMV.k = 1; mode = 'walk'; syncUI(); const r = roomAt(); toast((why || 'Teleport') + ' → ' + (r ? r : placeName())); }
function findSpot(x, z, hint) { const rad = RAD();
  for (const rr of [0, .8, 1.5, 2.3, 3.2]) for (let k = 0; k < (rr ? 8 : 1); k++) { const a = k / 8 * 6.283, px = x + Math.sin(a) * rr, pz = z + Math.cos(a) * rr, y = groundY(px, pz, hint, STEP);
    if (y < -1e8) continue; if (blockedAt(px, pz, y, CFG.h, rad + .1, .5, STEP)) continue; return [px, pz, y]; }
  return null; }
function randomTeleport() {
  runLock = false; const rb = document.getElementById('runbtn'); if (rb) rb.classList.remove('on');
  for (let t = 0; t < 80; t++) { let cx, cz, hint;
    if (Math.random() < .4 && ROOMS.length) { const r = ROOMS[Math.random() * ROOMS.length | 0]; cx = r.x; cz = r.z; hint = r.y0 + .5; }
    else { cx = (Math.random() * 2 - 1) * 88; cz = (Math.random() * 2 - 1) * 88; if (inUG(cx, cz)) continue; const h = H(cx, cz); if (h < 1) continue; hint = h + .5; }
    const sp = findSpot(cx, cz, hint); if (sp) return place(sp[0], sp[1], sp[2], Math.random() * 6.283, 'Random teleport'); }
  place(0, 46, groundY(0, 46, H(0, 46) + .5, STEP), 0, 'Teleport');
}
function spawn(x, z, yaw, pitch, hint) { const y = groundY(x, z, hint === undefined ? H(x, z) + .5 : hint, STEP); place(x, z, y, yaw, 'Teleport'); cam.pitch = pitch || 0; }
const houseRoom = ROOMS.find(r => r.name === 'Ghar' && Math.hypot(r.x - GAAV[0], r.z - GAAV[1]) < 22) || ROOMS.find(r => r.name === 'Ghar');
const th1 = Math.PI / 2 - 17 * .158, FF = H(0, 0) + 1.8;
const SPOTS = [['Mandir', () => spawn(0, 46, 0, -.04)], ['Mandir Andar', () => spawn(0, 2.4, 0, 0, FF + .3)], ['Gufaa', () => spawn(-10, -57, 0, .08)], ['Gufaa Andar', () => spawn(-10, -74.8, 0, 0, CYF + .3)],
  ['Pathar Basti', () => spawn(38, -34, .46, 0)], ['Ghar Andar', () => houseRoom && spawn(houseRoom.x, houseRoom.z, Math.PI - Math.atan2(houseRoom.s, houseRoom.c), 0, houseRoom.y0 + .5)],
  ['Treehouse Seedhi', () => spawn(TH3[0][0] + Math.cos(th1) * 9.6, TH3[0][1] + Math.sin(th1) * 9.6, Math.atan2(-Math.cos(th1), Math.sin(th1)), .15, THY + .5)], ['Pahadi', () => spawn(-34, -34, -.82, .1)], ['Jungle Home', () => spawn(30, 30, 1.85, 0)]];

/* ---- camera (3rd person with wall collision / 1st person) ---- */
const CAMV = { eye: [0, 0, 0], k: 1, dist: 0, f: [0, 0, -1] };
function camBlocked(p) { const x = p[0], y = p[1], z = p[2]; if (!inUG(x, z) && H(x, z) > y - .12) return true;
  for (const c of nearCols(x, z)) if (!c.nocam && y > c.y0 - .05 && y < c.y1 + .05 && inRect(c, x, z, .1)) return true; return false; }
function updCam() {
  if (PL.st === 2) cam.pitch = clamp(cam.pitch, CFG.third ? -.7 : -.28, .6);
  const cp = Math.cos(cam.pitch), f = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp], eh = eyeH(); CAMV.f = f;
  if (PL.air) PL.cy = PL.y; else PL.cy += (PL.y - PL.cy) * (1 - Math.exp(-28 * dt));
  PL.sy += (PL.y - PL.sy) * (1 - Math.exp(-9 * dt)); PL.sy = clamp(PL.sy, PL.y - 1.2, PL.y + 1.2);
  if (!CFG.third) { const g0 = groundY(PL.x, PL.z, PL.y + STEP + .01, STEP), ey = Math.max(PL.sy + eh, (g0 < -1e8 ? PL.y : g0) + .22); CAMV.eye = [PL.x + Math.sin(cam.yaw) * .05, ey, PL.z - Math.cos(cam.yaw) * .05]; CAMV.dist = 0; return; }
  const pv = [PL.x, PL.sy + Math.max(eh * .97, .3), PL.z], up = CFG.camUp * eh / eyeStand(), rx = Math.cos(cam.yaw), rz = Math.sin(cam.yaw);
  const want = [-f[0] * CFG.camD + rx * .45, -f[1] * CFG.camD + .15 + up, -f[2] * CFG.camD + rz * .45], len = Math.hypot(want[0], want[1], want[2]), n = Math.ceil(len / .1);
  let ok = len; for (let i = 1; i <= n; i++) { const t = i / n; if (camBlocked([pv[0] + want[0] * t, pv[1] + want[1] * t, pv[2] + want[2] * t])) { ok = Math.max(0, (i - 1) / n * len - .2); break; } }
  const k = ok / len; CAMV.k += (k - CAMV.k) * (1 - Math.exp(-(k < CAMV.k ? 25 : 6) * dt));
  CAMV.eye = [pv[0] + want[0] * CAMV.k, pv[1] + want[1] * CAMV.k, pv[2] + want[2] * CAMV.k]; CAMV.dist = len * CAMV.k; }

await STG(64);
/* ================= WEAPON (AK-47) + LOOT + EFFECTS ================= */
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
const W = { has: false, out: false, sel: 0, scope: 0, ads: false, adsK: 0, mag: 30, magMax: 30, cd: 0, flash: 0, kick: 0, aimT: 0, aimK: 0, reload: 0, med: 0, last: null };
const FLASHL = { x: 0, y: 0, z: 0, r: 9 }, TRACERS = [], SPARKS = [], LOOT = [], JS = { x: 0, y: 0 };
let muzzleW = [0, 0, 0], hudFire = false, mouseFire = false;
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
const LENS = prog(`#version 300 es
uniform mat4 uVP,uM; layout(location=0) in vec3 aP; out vec2 vL;
void main(){ vL=aP.xz*2.; gl_Position=uVP*uM*vec4(aP,1.); }`, `#version 300 es
precision highp float; in vec2 vL; out vec4 o; uniform sampler2D uZoom; uniform vec2 uRes; uniform float uOn; uniform int uType;
void main(){
  float rr=length(vL);
  if(uType==2 && rr>1.) discard;
  if(uType==1 && length(max(abs(vL*vec2(.056,.045))-vec2(.032,.021),0.))>.024) discard;
  vec2 d=(gl_FragCoord.xy-uRes*.5)/uRes.y; float px=1./uRes.y, L=length(d);
  vec3 glass=uType==2?vec3(.05,.09,.15):vec3(.12,.17,.2);
  vec3 col=mix(glass,texture(uZoom,gl_FragCoord.xy/uRes).rgb,uOn);
  float a=1.;
  if(uType==1){ a=mix(.3,1.,uOn);
    float dot_=1.-smoothstep(.0045,.0065,L), ring=1.-smoothstep(px,2.*px,abs(L-.028));
    col=mix(col,vec3(1.,.14,.08),max(dot_,ring*.8)*uOn); a=max(a,max(dot_,ring)*uOn);
  } else {
    float lx=step(abs(d.y),px)*step(.012,abs(d.x)), ly=step(abs(d.x),px)*step(.012,abs(d.y));
    float tick=0.; for(int i=1;i<=3;i++){ float y=-.035*float(i); tick=max(tick,step(abs(d.y-y),px)*step(abs(d.x),.022-.004*float(i))); }
    col=mix(col,vec3(0.),max(max(lx,ly),tick)*uOn);
    col=mix(col,vec3(1.,.1,.08),(1.-smoothstep(.0025,.004,L))*uOn);
    col*=1.-.85*smoothstep(.8,1.,rr);
  }
  o=vec4(col,a); }`, 'uVP uM uZoom uRes uOn uType');
const zoomTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, zoomTex);
for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, null); gl.activeTexture(gl.TEXTURE0);
function drawLenses(list, VP, w, h) { if (!list.length) return;
  const cull = gl.isEnabled(gl.CULL_FACE); gl.disable(gl.CULL_FACE); gl.useProgram(LENS.p); gl.uniformMatrix4fv(LENS.uVP, false, VP);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, zoomTex); gl.uniform1i(LENS.uZoom, 1); gl.uniform2f(LENS.uRes, w, h);
  gl.uniform1f(LENS.uOn, CFG.third ? 0 : clamp((W.adsK - .3) / .5, 0, 1));
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  for (const it of list) { gl.uniform1i(LENS.uType, it.lens); gl.uniformMatrix4fv(LENS.uM, false, it.M); gl.bindVertexArray(it.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n); }
  gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0); if (cull) gl.enable(gl.CULL_FACE); }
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
function flashItems(parent) { return [{ mesh: M.cone, M: mul(parent, chain(T(0, .012, GUN[W.sel].muz[2] + .1), RX(Math.PI / 2), Sc(.1, .26, .1))), mode: 4, tint: [1, .75, .25], spec: 0, emi: 3.2, sway: 0 },
  { mesh: M.sph, M: mul(parent, chain(T(0, .012, GUN[W.sel].muz[2] + .02), Sc(.14, .14, .14))), mode: 4, tint: [1, .9, .5], spec: 0, emi: 3.5, sway: 0 }]; }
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

/* reload ke steps (seconds me): gun jhukao -> mag nikalo -> naya mag lagao -> bolt khincho -> wapas */
function reloadPose() { if (W.reload <= 0) { const sp = swapPose(); return { tilt: sp ? sp.tilt : 0, mag: 0, grab: 0, tap: 0, bolt: 0, mo: null, hide: false, spawn: false, mk: 1, hw: 0, hand: null, hold: 0, opn: 0 }; }
  const D = RELOAD_T, f = (D - W.reload) / D, e = (a, b) => sm(0, 1, clamp((f - a) / (b - a), 0, 1)), bump = (a, len) => Math.sin(Math.PI * clamp((f - a) / len, 0, 1)), g = GUN[W.sel];
  const ds = g.pist ? [.04, -.2, 0] : [.05, -.3, -.04], H0 = g.pist ? [0, -.15, -.04] : [0, -.19, .07], A1 = [H0[0] + ds[0], H0[1] + ds[1], H0[2] + ds[2]], T1 = [A1[0] + .32, A1[1] + .08, A1[2] + .1], Pk = FPV ? SWPF : (SWK || (PL.st === 2 ? SWP_PRONE : SWP)), L = mix2;
  // krama: magwell tak haath -> mag seedha neeche kheencho -> thoda hold -> side me jhatke se fenko -> haath piche pocket tak -> pocket se naya mag -> magwell ke neeche -> upar dhakel kar lagao -> handguard par wapas
  const Wp = (FPV || !SWW) ? L(T1, Pk, .5) : SWW;   // 3rd person: pocket tak body ke bahar se (waypoint), seedhi line body/thigh ke andar se guzarti thi
  let pos; if (f < .3) pos = L(H0, A1, e(.1, .24)); else if (f < .38) pos = L(A1, T1, e(.3, .36)); else if (f < .47) pos = L(T1, Wp, e(.38, .47)); else if (f < .58) pos = L(Wp, Pk, e(.47, .54)); else if (f < .66) pos = L(Pk, Wp, e(.58, .66)); else if (f < .74) pos = L(Wp, A1, e(.66, .74)); else pos = L(A1, H0, e(.74, .84));
  const hide = f >= .36 && f < .54, mo = [pos[0] - H0[0], pos[1] - H0[1], pos[2] - H0[2]], mk = f < .54 ? 1 : .45 + .55 * e(.54, .62);
  return { tilt: e(0, .12) * (1 - e(.88, 1)) * (1 - .85 * W.adsK), mag: 0, grab: 0, tap: bump(.76, .1), bolt: bump(.85, .11), mo, hide, spawn: f >= .36, mk, hand: pos, hw: e(0, .1) * (1 - e(.84, .97)),
    hold: Math.max(e(.08, .14) * (1 - e(.34, .37)), e(.54, .58) * (1 - e(.82, .88))), opn: e(.34, .38) * (1 - e(.5, .55)) }; }
/* ---- shooting ---- */
function rayHit(o, d, maxD) { for (let t = .4; t <= maxD; t += .35) { const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
    if (!inUG(x, z) && H(x, z) > y) return { t, p: [x, y, z] };
    for (const c of nearCols(x, z)) if (y > c.y0 && y < c.y1 && inRect(c, x, z, .02)) return { t, p: [x, y, z] }; } return null; }
function shoot() {
  if (!(W.has && W.out) || W.reload > 0 || W.med > 0 || W.cd > 0 || mode !== 'walk' || SW.on) return;
  if (W.mag <= 0) { W.cd = .3; sfx('click'); reload(); return; }
  const G = GUN[W.sel]; W.mag--; if (BR) brNoise(PL.x, PL.z, G.name === 'SNIPER' ? 95 : G.pist ? 45 : 70, null); W.cd = G.cd; W.flash = .06; W.kick = 1; W.aimT = .8; if (PL.st !== 2) PL.face = cam.yaw;
  const f = CAMV.f, o = CAMV.eye, st = CFG.third ? CAMV.dist + .5 : .3, org = [o[0] + f[0] * st, o[1] + f[1] * st, o[2] + f[2] * st], hit = rayHit(org, f, 160), dh = rayDummy(org, f, hit ? hit.t : 160) || (BR ? rayBots(org, f, hit ? hit.t : 160) : null), end = dh ? [org[0] + f[0] * dh.t, org[1] + f[1] * dh.t, org[2] + f[2] * dh.t] : hit ? hit.p : [org[0] + f[0] * 160, org[1] + f[1] * 160, org[2] + f[2] * 160];
  TRACERS.push({ a: muzzleW.slice(), b: end, t: 0 }); if (dh) { const dm = Math.round(G.dmg * (dh.head ? G.hs : 1)); if (dh.B) botDamage(dh.B, dm, dh.head, end, PLA); else damageDummy(dh.D, dm, dh.head, end); } else if (hit) for (let i = 0; i < 5; i++) SPARKS.push({ p: hit.p.slice(), v: [(Math.random() - .5) * 3, Math.random() * 3 + 1, (Math.random() - .5) * 3], t: 0, life: .35 });
  FLASHL.x = muzzleW[0]; FLASHL.y = muzzleW[1]; FLASHL.z = muzzleW[2]; const m = CFG.third ? 1 : .9;
  cam.pitch = clamp(cam.pitch + (.0065 + Math.random() * .003) * m * G.rec * (1 - .4 * W.adsK), -1.45, 1.45); cam.yaw += (Math.random() - .5) * .006 * m * G.rec; sfx(G.snd); }
function reload() { if (!(W.has && W.out) || W.reload > 0 || W.mag >= W.magMax || W.med > 0 || SW.on) return; if (BR && AMMO[W.sel] <= 0) { toast('No ammo! Find an Ammo Box'); return; } W.rtake = BR ? Math.min(W.magMax - W.mag, AMMO[W.sel]) : 0; W.reload = RELOAD_T; W.rs1 = W.rs2 = W.rs3 = W.rs4 = 0; sfx('reload'); toast('Reloading...'); }
function holster() { if (!W.has) return toast('No gun'); swapCancel(); if (W.out) W.last = W.sel; W.out = !W.out; W.reload = 0; if (!W.out) W.ads = false; toast(W.out ? GUN[W.sel].name + ' equipped' : 'Gun holstered (fists)'); }
function selectGun(i) { if (!GUN[i] || !invHas(i)) return; swapCancel(); if (GUN[i].pist && W.scope === 2) W.scope = 1; if (W.sel === i && W.out) return; if (W.out) W.last = W.sel; GUN[W.sel].mag = W.mag; W.sel = i; W.mag = GUN[i].mag; W.magMax = GUN[i].magMax; RELOAD_T = GUN[i].rt; W.reload = 0; W.med = 0; W.out = true; W.cd = .35; toast(GUN[i].name + ' equipped'); }
function selectFist() { swapCancel(); if (W.out) W.last = W.sel; W.out = false; W.reload = 0; W.ads = false; toast('Fist mode (F / Fist button)'); }
// gun exchange: pichli equipped gun lagao; agar pehle kuch equip nahi tha to kuch nahi hota
function swapGun() { if (mode !== 'walk' || !W.has || W.last === null || !GUN[W.last] || !invHas(W.last)) return; if (W.out && W.sel === W.last) return; selectGun(W.last); }
function cycleWeapon() { const o = [slotGun(0), slotGun(1), slotGun(2)].filter(g => g !== null); if (!o.length) return toast('No gun'); if (!W.out) selectGun(o[0]); else { const n = o.indexOf(W.sel) + 1; if (n > 0 && n < o.length) selectGun(o[n]); else selectFist(); } }
function setScope(i) { if (i === 2 && GUN[W.sel].pist) return toast('Pistol: 3x scope not available'); startScope(i); }
const cycleScope = () => { const n = ((SW.on ? SW.to : W.scope) + 1) % 3; setScope(GUN[W.sel].pist && n === 2 ? 0 : n); };
function toggleAds() { if (!(W.has && W.out) || mode !== 'walk') return toast('Equip a gun first (tap a weapon slot)'); W.ads = !W.ads; if (W.ads) setRun(false); }

/* ================= SCOPE SWAP ANIMATION (part 26) ================= */
const DEB = [];   // girte hue purane mag
const SW = { on: false, t: 0, rem: 0, ins: 0, from: 0, to: 0, done: false };
const SWT = .95, SWI = .95, SWN = 1.5, SWO = .5, SWV = { y: .095, z: ADS_Z[0], vz: 1, t: -9 };   // scope kholna ~1.5-2 sec: nikalna .95 + lagana .95 (khali haath se 1.5, hatana 1.45)
const swIns = (to, rem) => to ? (rem > 0 ? SWI : SWN) : SWO;
const SWP = [.36, -.3, -.15], SWP_PRONE = [.42, 0, -.35], SWPF = [.42, -.5, -1.05];   // SWPF: 1st person reload pocket = camera ke peeche (haath screen se bahar jata hai)   // FP me pocket (gun ke local axes me; +x = player ka left)
let SWENV = 0, SWK = null, FPV = false;   // SWENV: body ka jhukna/mudna (0..1);  SWK: 3rd person me pocket, gun ke local axes me (har frame)
function invPt(m, p) { const r = [p[0] - m[12], p[1] - m[13], p[2] - m[14]], c0 = [m[0], m[1], m[2]], c1 = [m[4], m[5], m[6]], c2 = [m[8], m[9], m[10]];
  const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], det = D(c0, X(c1, c2)) || 1e-6;
  return [D(r, X(c1, c2)) / det, D(c0, X(r, c2)) / det, D(c0, X(c1, r)) / det]; }
// pocket (left hip belt pouch): khade/crouch me torso frame me, prone me zameen (base) frame me
const swBodyPocket = prone => prone ? [.23, .2, -.02] : [.27, .07, .05];   // khade/crouch: left hip ke mag-pouch ke bahar (pouch x~.2 tak), thigh/body ke andar nahi
const swBodyWay = prone => prone ? [.34, .3, .1] : [.37, .2, .17];            // pocket tak jaane ka raasta: body ke bahar ki taraf (kandhe ke side se)
/* STAND: khade hue (run nahi) gun ko seene ke aage tirchi (muzzle neeche, left ki taraf) pakadna. sirf rifle/sniper, sirf standing; crouch/prone/run/fire/ADS/reload me pehle jaisa */
let STAND = 0; const STAND_YAW3 = 1.0, STAND_PIT3 = .55, STAND_YAW1 = .78, STAND_PIT1 = .42;
function updateStand() { const G = GUN[W.sel], want = (W.has && W.out && !G.pist && mode === 'walk' && PL.st === 0 && !PL.air && W.aimT <= 0 && !W.ads && W.reload <= 0 && W.med <= 0 && !SW.on) ? 1 : 0;
  STAND += (want - STAND) * (1 - Math.exp(-(want ? 9 : 16) * dt)); }
let SWW = null;
const swSetK = (gm, P, Wp) => { const on = SW.on || W.reload > 0; SWK = on ? invPt(gm, P) : null; SWW = on ? invPt(gm, Wp) : null; };
function swapCancel() { if (SW.on) { W.scope = SW.to; SW.on = false; SWENV = 0; } }
function startScope(i) {
  if (SW.on) { if (SW.t < SW.rem) { SW.to = i; SW.ins = swIns(i, SW.rem); toast('Scope: ' + SCOPEN[i]); } return; }
  const cur = W.scope; if (i === cur) return toast('Scope: ' + SCOPEN[i]);
  if (!(W.has && W.out) || mode !== 'walk' || W.reload > 0 || W.med > 0) { W.scope = i; return toast('Scope: ' + SCOPEN[i]); }
  const rem = cur ? SWT : 0;
  Object.assign(SW, { on: true, t: 0, rem, ins: swIns(i, rem), from: cur, to: i, done: false }); sfx('click'); toast('Scope: ' + SCOPEN[i]); }
function updateSwap() {
  for (let i = DEB.length - 1; i >= 0; i--) { const d = DEB[i]; d.t += dt; if (!d.land) { d.a = d.w * d.t; d.p = [d.v[0] * d.t, d.v[1] * d.t - 6 * d.t * d.t, d.v[2] * d.t]; const gy = H(d.c0[0] + d.p[0], d.c0[2] + d.p[2]) + .05; if (d.c0[1] + d.p[1] < gy && d.t > .08) { d.p[1] = gy - d.c0[1]; d.land = true; } } if (d.t > 5) DEB.splice(i, 1); }
  const k = 1 - Math.exp(-14 * dt), tv = W.scope === 0 ? 1 + (ZOOM[0] - 1) * W.adsK : 1; SWV.vz += (tv - SWV.vz) * k;
  if (!SW.on) { if (W.reload > 0) { const f = (RELOAD_T - W.reload) / RELOAD_T; SWENV = sm(0, .12, f) * (1 - sm(.88, 1, f)); } else SWENV = 0; return; }
  if (!(W.has && W.out) || mode !== 'walk') return swapCancel();
  SW.t += dt; if (!SW.done && SW.t >= SW.rem) { SW.done = true; W.scope = SW.to; if (SW.rem) sfx('click'); }
  const tot = SW.rem + SW.ins, qq = clamp(SW.t / tot, 0, 1); SWENV = sm(0, .16, qq) * (1 - sm(.84, 1, qq));
  if (SW.t >= tot) { SW.on = false; SWENV = 0; if (SW.to) sfx('click'); } }
/* scope ka safar (P: 0 = gun ki rail par, 1 = pocket me):  pehle aage ki taraf slide (rail se kheench kar), phir thoda upar, phir pocket tak haath ke saath */
function swapPose() { if (!SW.on) return null;
  const rem = SW.t < SW.rem; let u, P, g, vk = 1;
  if (rem) { u = SW.t / SW.rem; g = sm(0, .3, u); P = clamp((u - .24) / .76, 0, 1); }                    // haath scope tak -> kheencho -> pocket
  else { u = clamp((SW.t - SW.rem) / SW.ins, 0, 1);
    if (SW.to) { const a = SW.rem > 0 ? 0 : .28;                                                         // khali haath se: pehle pocket se scope uthao
      P = 1 - clamp((u - a) / (.82 - a), 0, 1); g = (a ? sm(0, a, u) : 1) * (1 - sm(.86, 1, u)); vk = a ? sm(a * .55, a, u) : 1; }
    else { P = 1; g = 1 - sm(0, 1, u); vk = 0; } }
  const sl = sm(0, .38, P), li = sm(.2, .52, P), c = sm(.42, 1, P), M0 = [0, GUN[W.sel].rail + .075, .07], Pk = SWK || (PL.st === 2 ? SWP_PRONE : SWP);
  const A = [M0[0], M0[1] + .09 * li, M0[2] + .13 * sl], pos = [A[0] + (Pk[0] - A[0]) * c, A[1] + (Pk[1] - A[1]) * c, A[2] + (Pk[2] - A[2]) * c];
  const k = Math.max(.02, (1 - .88 * sm(.3, 1, c)) * vk), tot = SW.rem + SW.ins, qq = SW.t / tot, tilt = .5 * sm(0, .16, qq) * (1 - sm(.84, 1, qq)) * (1 - W.adsK);
  return { sk: rem ? SW.from : SW.to, g, tilt, hand: pos, Xf: chain(T(pos[0] - M0[0], pos[1] - M0[1], pos[2] - M0[2]), T(M0[0], M0[1], M0[2]), Sc(k, k, k), T(-M0[0], -M0[1], -M0[2])) }; }
function adsSmooth() { const ty = SIGHT_Y(GUN[W.sel], W.scope), tz = ADS_Z[W.scope], k = (time - SWV.t > .25) ? 1 : 1 - Math.exp(-16 * dt); SWV.t = time; SWV.y += (ty - SWV.y) * k; SWV.z += (tz - SWV.z) * k; }
const zoomNow = () => 1 + (ZOOM[W.scope] - 1) * W.adsK, viewZoom = () => SWV.vz;
let zpass = false;
function useMed() { if (PL.med <= 0) return toast('No medkit (find loot)'); if (PL.hp >= 100) return toast('HP already full'); if (W.med > 0 || SW.on) return; W.med = MED_T; PL.med--; W.reload = 0; toast('Using medkit...'); }
function hurt(n, by) { if (n <= 0 || (BR && BRS.over)) return; PL.hp -= n; toast('-' + n + ' HP'); const e = $$('dmg'); e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 160);
  if (PL.hp <= 0) { if (BR) return brPlayerDown(by); PL.hp = 100; toast('You fell! Respawning at a random spot'); randomTeleport(); } }
function updateWeapon() {
  for (const D of DUM) { D.hit = Math.max(0, D.hit - dt); if (D.dead > 0) { D.fall = Math.min(1, D.fall + dt * 4); if ((D.dead -= dt) <= 0) { D.hp = 100; D.fall = 0; D.dead = 0; } } }
  for (let i = DMGN.length - 1; i >= 0; i--) if (time - DMGN[i].born > .9) { DMGN[i].el.remove(); DMGN.splice(i, 1); }
  if (hitT > 0 && (hitT -= dt) <= 0) $$('hitm').style.opacity = 0;
  W.cd = Math.max(0, W.cd - dt); W.flash = Math.max(0, W.flash - dt); W.kick = Math.max(0, W.kick - dt * 9); W.aimT = Math.max(0, W.aimT - dt);
  updateSwap(); updateStand();
  if (!(W.has && W.out)) W.ads = false;
  { const want = W.ads && W.has && W.out; if (want && CFG.third && !W.fpAuto) { W.fpAuto = true; CFG.third = false; CAMV.k = 1; syncUI(); } else if (!want && W.fpAuto) { W.fpAuto = false; CFG.third = true; CAMV.k = 1; syncUI(); } } W.adsT = clamp((W.adsT || 0) + (W.ads && (W.reload <= 0 || W.reload < .12) ? dt / .11 : -dt / .09), 0, 1); W.adsK = W.adsT * W.adsT * (3 - 2 * W.adsT); if (W.ads) W.aimT = Math.max(W.aimT, .15);
  W.aimK += (((W.aimT > 0 && W.reload <= 0 && W.med <= 0) ? 1 : 0) - W.aimK) * (1 - Math.exp(-12 * dt));
  if (W.reload > 0) { W.reload -= dt; const rf = (RELOAD_T - W.reload) / RELOAD_T; if (rf > .36 && !W.rs1) { W.rs1 = 1; sfx('click'); } if (rf > .55 && !W.rs2) { W.rs2 = 1; sfx('click'); } if (rf > .8 && !W.rs3) { W.rs3 = 1; sfx('click'); } if (W.reload <= 0) { if (BR) { const tk = Math.min(W.rtake || 0, AMMO[W.sel]); W.mag += tk; AMMO[W.sel] -= tk; } else W.mag = W.magMax; toast('Reloaded'); } }
  if (W.med > 0) { W.med -= dt; if (W.med <= 0) { PL.hp = Math.min(100, PL.hp + 50); toast('+50 HP'); } }
  if ((mouseFire || hudFire || keys.fire) && !bagOpen) { attackStopsRun(); if (W.has && W.out) shoot(); else if (PL.st !== 2) punch(); }
  for (let i = TRACERS.length - 1; i >= 0; i--) { TRACERS[i].t += dt; if (TRACERS[i].t > .07) TRACERS.splice(i, 1); }
  for (let i = SPARKS.length - 1; i >= 0; i--) { const s = SPARKS[i]; s.t += dt; s.v[1] -= 9 * dt; s.p[0] += s.v[0] * dt; s.p[1] += s.v[1] * dt; s.p[2] += s.v[2] * dt; if (s.t > s.life) SPARKS.splice(i, 1); }
  // loot near me
  let best = null, bd = 1.8; for (const L of LOOT) { if (L.got) continue; const d = Math.hypot(L.x - PL.x, L.z - PL.z); if (d < bd && Math.abs(L.y - PL.y) < 1.5) { bd = d; best = L; } } W.near = best; }

/* ================= INVENTORY + BACKPACK (part 25) ================= */
const INV = { big: [0, 1], pis: 2 }, GICON = ['#ic-ak', '#ic-sn', '#ic-pt'], LOOTG = { ak: 0, sn: 1, pt: 2 }, GLOOT = ['ak', 'sn', 'pt'];
let bagOpen = false, bagSel = null;
const invHas = i => INV.big.includes(i) || INV.pis === i, slotGun = k => k === 2 ? INV.pis : INV.big[k];
function syncHas() { W.has = slotGun(0) !== null || slotGun(1) !== null || slotGun(2) !== null; if (!W.has) { W.out = false; W.ads = false; } }
function invChanged() { syncHas(); hsc = ''; if (bagOpen) renderBag(); }
// neeche ke 3 khane: jo cheez haath me hai wo upar card me, baaki bachi hui cheezein [bada gun 1, bada gun 2, pistol, fist] ke order me
function slotList() { const eq = (W.has && W.out) ? W.sel : 'f'; return [INV.big[0], INV.big[1], INV.pis, 'f'].filter(x => x !== null && x !== undefined && x !== eq).slice(0, 3); }
function selectSlot(k) { const it = slotList()[k]; if (it === undefined) return toast('Empty slot'); if (it === 'f') selectFist(); else selectGun(it); }
let dropN = 0;
function spawnDrop(t, back) { const d = back ? -1.2 : 1.2, a = cam.yaw + (dropN++ % 3 - 1) * .5, x = PL.x + Math.sin(a) * d, z = PL.z - Math.cos(a) * d, gy = groundY(x, z, PL.y + .5, STEP);
  LOOT.push({ t, x, y: gy < -1e8 ? PL.y : gy, z, ph: Math.random() * 6, got: false }); }
function dropGun(i, quiet, back) { if (i === null || i === undefined || !invHas(i)) return;
  if (W.sel === i) { GUN[i].mag = W.mag; if (W.out) { W.out = false; W.reload = 0; W.ads = false; } }
  const k = INV.big.indexOf(i); if (k >= 0) INV.big[k] = null; if (INV.pis === i) INV.pis = null;
  spawnDrop(GLOOT[i], back); syncHas(); if (!quiet) toast(GUN[i].name + ' dropped'); invChanged(); }
function dropMed() { if (PL.med <= 0) return toast('No medkit to drop'); PL.med--; spawnDrop('med'); toast('Medkit dropped (' + PL.med + ' left)'); invChanged(); }
function swapBig() { const t = INV.big[0]; INV.big[0] = INV.big[1]; INV.big[1] = t; toast('Guns swapped: slot 1 <-> slot 2'); invChanged(); }
function giveGun(i) { const had = invHas(i); if (!(BR && had)) { GUN[i].mag = GUN[i].magMax; if (W.sel === i) W.mag = W.magMax; } if (BR) AMMO[i] = Math.min(AMMO_CAP[i], AMMO[i] + AMMO_PICK[i]);
  if (had) toast(GUN[i].name + (BR ? ': you already have it, ammo added' : ': you already have it, ammo refilled'));
  else if (i === 2) INV.pis = 2;
  else { const e = INV.big.indexOf(null); if (e >= 0) INV.big[e] = i; else { const k = (W.out && INV.big.includes(W.sel)) ? INV.big.indexOf(W.sel) : 0; dropGun(INV.big[k], true, true); INV.big[k] = i; } }
  syncHas(); selectGun(i); W.out = true; if (!had) toast(GUN[i].name + (BR ? ' picked up!' : ' picked up! Unlimited ammo')); }
const BIGIT = ['big0', 'big1'], ITK = { big0: 0, big1: 1, pis: 2 };
const itGun = it => it in ITK ? slotGun(ITK[it]) : null;
const canDrop = it => (it in ITK && itGun(it) !== null) || (it === 'res:med' && PL.med > 0);
function doDrop(it) { if (it in ITK) dropGun(itGun(it)); else if (it === 'res:med') dropMed(); else if (it === 'res:ammo') toast(BR ? 'Ammo cannot be dropped' : 'Ammo is unlimited - nothing to drop'); else if (it === 'fist') toast('Fist cannot be dropped'); }
function bagSlotHtml(g, n) { if (g === null) return '<small>' + n + '</small><span class="n" style="opacity:.45">EMPTY</span>';
  return '<small>' + n + '</small><svg viewBox="0 0 100 30"><use href="' + GICON[g] + '"/></svg><span class="n">' + GUN[g].name + '</span><span class="a">' + (W.sel === g ? W.mag : GUN[g].mag) + ' / ' + (BR ? AMMO[g] : '∞') + '</span>'; }
function renderBag() { const armed = W.has && W.out;
  for (const it in ITK) { const k = ITK[it], g = slotGun(k), e = document.querySelector('#bag [data-it="' + it + '"]');
    e.innerHTML = bagSlotHtml(g, k + 1); e.classList.toggle('empty', g === null); e.classList.toggle('eq', g !== null && armed && W.sel === g); e.classList.toggle('sel', bagSel === it); }
  const f = $$('bsf'); f.innerHTML = '<small>F</small><svg viewBox="0 0 24 24"><use href="#ic-fist"/></svg><span class="n">FIST</span><span class="a">∞ ammo</span>'; f.classList.toggle('eq', !armed); f.classList.toggle('sel', bagSel === 'fist');
  const R = [['ammo', 'Ammo', (BR ? (armed ? AMMO[W.sel] : AMMO[0] + AMMO[1] + AMMO[2]) : '∞'), '<svg viewBox="0 0 24 24"><path d="M9 21V9c0-2.5 1.2-4.5 3-6 1.8 1.5 3 3.5 3 6v12zM8 21h8" /></svg>'], ['med', 'Medkit', PL.med, '<svg viewBox="0 0 24 24"><rect x="3.5" y="7" width="17" height="12.5" rx="2.6"/><path d="M12 10v6.4M8.8 13.2h6.4M8.5 7V5h7v2"/></svg>']];
  if (!PL.med && bagSel === 'res:med') bagSel = null;
  $$('reslist').innerHTML = R.filter(r => r[0] !== 'med' || PL.med > 0).map(([k, n, q, ic]) => '<div class="bres' + (bagSel === 'res:' + k ? ' sel' : '') + '" data-it="res:' + k + '">' + ic + '<span class="rn">' + n + '</span><b>' + q + '</b></div>').join('');
  const hv = bagSel === 'helmet' || bagSel === 'vest'; $$('bagequip').disabled = !(bagSel in ITK && itGun(bagSel) !== null || bagSel === 'fist'); $$('bagdrop').disabled = !(bagSel && canDrop(bagSel)); void hv; }
function toggleBag(force) { const b = $$('bag'), open = force !== undefined ? force : b.hidden; if (open && (!$$('panel').hidden || editing)) return;
  b.hidden = !open; bagOpen = open; resetInput(); bagSel = null; if (open) { $$('bigmap').hidden = true; setRun(false); releaseMouse(); renderBag(); } updMouse(); }
(() => { const bagEl = $$('bag'); let bd = null;
  const endDrag = () => { if (!bd) return; clearTimeout(bd.timer); if (bd.ghost) bd.ghost.remove(); bd.src.classList.remove('dragging'); bd = null; };
  const tap = it => {
    if (it === 'helmet' || it === 'vest') return toast((it === 'helmet' ? 'Helmet' : 'Vest') + ' slot: no armour in the game yet');
    if (bagSel && bagSel !== it && BIGIT.includes(bagSel) && BIGIT.includes(it)) { swapBig(); bagSel = null; return renderBag(); }
    if (bagSel === it) { if (it in ITK) { if (itGun(it) !== null && !(W.out && W.sel === itGun(it))) selectGun(itGun(it)); } else if (it === 'fist') selectFist(); return renderBag(); }
    bagSel = it; renderBag(); };
  bagEl.addEventListener('pointerdown', e => { const s = e.target.closest('[data-it]'); if (!s || (e.button && e.button !== 0)) return; e.preventDefault();
    bd = { it: s.dataset.it, x0: e.clientX, y0: e.clientY, drag: false, ghost: null, src: s, timer: 0 };
    if (canDrop(bd.it)) bd.timer = setTimeout(() => { if (bd && !bd.drag) { const i = bd.it; endDrag(); bagSel = null; doDrop(i); } }, 750); });
  window.addEventListener('pointermove', e => { if (!bd) return;
    if (!bd.drag && Math.hypot(e.clientX - bd.x0, e.clientY - bd.y0) > 10 && canDrop(bd.it)) { clearTimeout(bd.timer); bd.drag = true; bd.ghost = el('div', 'bghost'); bd.ghost.innerHTML = bd.src.innerHTML; document.body.appendChild(bd.ghost); bd.src.classList.add('dragging'); }
    if (bd.drag) { bd.ghost.style.left = e.clientX + 'px'; bd.ghost.style.top = e.clientY + 'px'; } });
  window.addEventListener('pointerup', e => { if (!bd) return; const b = bd; endDrag();
    if (b.drag) { const hit = document.elementFromPoint(e.clientX, e.clientY), inside = hit && bagEl.contains(hit), t = hit && hit.closest ? hit.closest('[data-it]') : null, to = t ? t.dataset.it : null;
      if (!inside) { bagSel = null; return doDrop(b.it); }
      if (BIGIT.includes(b.it) && BIGIT.includes(to) && to !== b.it) { bagSel = null; return swapBig(); }
      if (to && to !== b.it && (b.it in ITK) && (to in ITK)) toast(b.it === 'pis' || to === 'pis' ? 'Pistol only fits the pistol slot' : '');
      return renderBag(); }
    if (Math.hypot(e.clientX - b.x0, e.clientY - b.y0) < 14) tap(b.it); });
  window.addEventListener('pointercancel', endDrag);
  $$('bagclose').onclick = () => toggleBag(false); $$('bagbtn').onclick = () => toggleBag();
  $$('bagequip').onclick = () => { if (bagSel in ITK && itGun(bagSel) !== null) selectGun(itGun(bagSel)); else if (bagSel === 'fist') selectFist(); renderBag(); };
  $$('bagdrop').onclick = () => { const i = bagSel; if (i && canDrop(i)) { if (i === 'res:med' && PL.med > 1) { doDrop(i); } else { bagSel = null; doDrop(i); } } }; })();
const LOOTN = { ak: 'AK-47', sn: 'Sniper', pt: 'Pistol', ammo: 'Ammo Box', med: 'Medkit' };
function pickLoot() { const L = W.near; if (!L || L.got || (BR && BRS.over)) return;
  if (L.t === 'med' && PL.med >= 5) return toast('Medkits full (5)');
  L.got = true; sfx('pick');
  if (L.t in LOOTG) giveGun(LOOTG[L.t]);
  else if (L.t === 'ammo') { if (BR) brAmmoPickup(); else { W.mag = W.magMax; GUN.forEach(g => g.mag = g.magMax); toast('Ammo box: magazine full (unlimited ammo)'); } }
  else { PL.med = Math.min(5, PL.med + 1); toast('Medkit picked up (' + PL.med + ')'); } W.near = null; invChanged(); }
function spawnLoot() {
  const add = (x, z, y, t) => LOOT.push({ t, x, y, z, ph: Math.random() * 6, got: false }), roll = () => { const r = Math.random(); return r < .32 ? 'med' : r < .62 ? 'ammo' : r < .75 ? 'ak' : r < .87 ? 'sn' : 'pt'; };
  const at = (x, z, hint, t) => { const sp = findSpot(x, z, hint); if (sp) add(sp[0], sp[1], sp[2], t || roll()); };
  for (const r of ROOMS) { if (!/Ghar/.test(r.name)) continue;
    if (Math.random() < .6) for (let k = 0, n = Math.random() < .35 ? 2 : 1; k < n; k++) { const lx = (Math.random() * 2 - 1) * (r.hx - .9), lz = (Math.random() * 2 - 1) * (r.hz - .9); at(r.x + lx * r.c + lz * r.s, r.z - lx * r.s + lz * r.c, r.y0 + .6); }
    if (Math.random() < .5) { const lz = r.hz + 1.4; at(r.x + lz * r.s, r.z + lz * r.c, r.y0 + .6); } }
  at(0, 1.2, FF + .3, 'ak'); at(-1.9, 2, FF + .3, 'med'); at(-6, -82, CYF + .3, 'ak'); at(-14, -84, CYF + .3, 'med'); at(-3.6, -81, CYF + .3, 'ammo'); at(-8, -82, CYF + .3, 'sn'); at(1.4, 1.2, FF + .3, 'sn'); at(-1.4, 1.2, FF + .3, 'pt'); at(-4.5, -81, CYF + .3, 'pt'); at(-10, -79, CYF + .3, 'med');
  at(TH3[0][0] + 1.8, TH3[0][1] + 3.6, THY + 9.4, 'med'); at(TH3[1][0] + 1.8, TH3[1][1] + 3.6, THY + 9.4, 'sn'); at(PB[0] + 2, PB[1] + 2, H(PB[0], PB[1]) + .6, 'ammo'); at(PB[0] - 2, PB[1] + 3, H(PB[0], PB[1]) + .6, 'med'); }
function lootItems() { const out = [], eye = CAMV.eye;
  for (const L of LOOT) { if (L.got) continue; const dx = L.x - eye[0], dz = L.z - eye[2]; if (dx * dx + dz * dz > 2500) continue; const bob = Math.sin(time * 2 + L.ph) * .04, base = chain(T(L.x, L.y + .12 + bob, L.z), RY(time * .7 + L.ph)), mk = (mesh, m, tint, spec, emi) => out.push({ mesh, M: m, mode: 4, tint, spec: spec || .1, emi: emi || 0, sway: 0 });
    if (L.t in LOOTG) gunItems(chain(base, T(0, .06, 0), RZ(Math.PI / 2), Sc(GS)), false, LOOTG[L.t], 0).forEach(it => out.push(it));
    else if (L.t === 'ammo') { mk(M.box, chain(base, T(0, .1, 0), Sc(.34, .2, .22)), [.22, .27, .15], .1); mk(M.box, chain(base, T(0, .205, 0), Sc(.35, .02, .06)), [.85, .7, .2], .3); for (let i = -1; i <= 1; i++) mk(M.cylH, chain(base, T(i * .08, .26, 0), Sc(.035, .09, .035)), [.8, .6, .2], .8); }
    else { mk(M.box, chain(base, T(0, .1, 0), Sc(.32, .2, .2)), [.93, .93, .9], .2); mk(M.box, chain(base, T(0, .205, 0), Sc(.14, .01, .04)), [.85, .1, .1], .1); mk(M.box, chain(base, T(0, .205, 0), Sc(.04, .01, .14)), [.85, .1, .1], .1); mk(M.box, chain(base, T(0, .1, .102), Sc(.14, .04, .005)), [.85, .1, .1], .1); }
    const col = L.t === 'ak' ? [1, .5, .1] : L.t === 'sn' ? [.4, .7, 1] : L.t === 'pt' ? [.85, .45, 1] : L.t === 'ammo' ? [1, .85, .2] : [.3, 1, .4]; mk(M.cone, chain(T(L.x, L.y + 1.05 + bob * 2, L.z), RY(time * 2), RX(Math.PI), Sc(.16, .28, .16)), col, .2, 2.2); }
  return out; }
function fxItems() { const out = [];
  for (const t of TRACERS) { const u = t.t / .07, p0 = mix2(t.a, t.b, clamp(u * 1.4 - .35, 0, 1)), p1 = mix2(t.a, t.b, clamp(u * 1.4, 0, 1)); out.push({ mesh: M.box, M: zbeam(p0, p1, .014), mode: 4, tint: [1, .85, .4], spec: 0, emi: 3, sway: 0 }); }
  for (const d of DEB) { const k = d.t > 4.4 ? clamp(1 - (d.t - 4.4) / .6, .02, 1) : 1; d.parts.forEach(([mesh, m, tint, spec]) => out.push({ mesh, M: chain(T(d.p[0], d.p[1], d.p[2]), T(d.c0[0], d.c0[1], d.c0[2]), RZ(d.a), RX(d.a * .6), Sc(k, k, k), T(-d.c0[0], -d.c0[1], -d.c0[2]), d.PM, m), mode: 4, tint, spec: spec || 0, emi: 0, sway: 0 })); }
  for (const s of SPARKS) out.push({ mesh: M.sph, M: chain(T(s.p[0], s.p[1], s.p[2]), Sc(.05 * (1 - s.t / s.life) + .01)), mode: 4, tint: [1, .7, .25], spec: 0, emi: 3, sway: 0 });
  return out; }
/* ---- sound (WebAudio, no files) ---- */
let AC = null, NB = null;
function sfx(kind, vs) { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } const a = AC, v = CFG.vol * (vs === undefined ? 1 : vs); if (!a || v <= 0) return; if (a.state === 'suspended') a.resume(); const t = a.currentTime;
  const tone = (f0, f1, dur, gain, type) => { const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(gain * v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + .02); };
  if (kind === 'shot' || kind === 'snipe') { const big = kind === 'snipe'; if (!NB) { const len = a.sampleRate * .22; NB = a.createBuffer(1, len, a.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); n.buffer = NB; f.type = 'lowpass'; f.frequency.value = 2400; g.gain.value = (big ? .9 : .55) * v; n.connect(f); f.connect(g); g.connect(a.destination); n.start(t); tone(big ? 90 : 150, big ? 25 : 40, big ? .32 : .12, big ? .8 : .5); }
  else if (kind === 'hit') tone(1500, 900, .05, .22, 'square'); else if (kind === 'kill') { tone(1800, 1000, .06, .3, 'square'); setTimeout(() => tone(900, 500, .1, .3, 'square'), 70); } else if (kind === 'click') tone(900, 600, .04, .25, 'square'); else if (kind === 'reload') { tone(500, 300, .08, .25, 'square'); setTimeout(() => tone(700, 420, .09, .25, 'square'), 900); } else if (kind === 'pick') { tone(600, 900, .1, .3); } }


await STG(72);
/* ---- soldier model (lobby wale soldier ka smooth version, 1.5 m) ---- */
const OLV = [.3, .35, .21], DRK = [.22, .27, .16], VEST = [.2, .24, .15], PACK = [.2, .22, .14], TAN = [.45, .36, .22], SKN = [.9, .69, .53], BLK = [.1, .09, .09], GLV = [.2, .2, .19], HELM = [.22, .28, .18], GLASS = [.07, .09, .11];
const PZ = { thL: 0, thR: 0, kL: .05, kR: .05, aL: 0, aR: 0, eL: -.2, eR: -.2, lean: 0, prone: 0, hL: 0, hR: 0, w: 0 };
/* crouch: front leg knee ~85 deg (thigh forward, shin slightly back), rear leg lower and further back; both heels raised, weight on the ball of the foot */
const legDropF = (th, k, h) => .38 * Math.cos(th) + .35 * Math.cos(th + k) + .09 * Math.cos(h) + .12 * Math.sin(h);
const CRH = (() => { const thF = -1.3, knF = 1.72, hF = .45, thB = -.55, hB = .95, d = legDropF(thF, knF, hF);
  const ca = clamp((d - .09 * Math.cos(hB) - .12 * Math.sin(hB) - .38 * Math.cos(thB)) / .35, -1, 1); return { thF, knF, hF, thB, knB: Math.acos(ca) - thB, hB }; })();
const TR_D = .38;   // time (s) of the get-down / get-up animation to and from prone
const GA = { m: 0, r: 0, land: 0, wasAir: false, draw: 0, key: '', lean: 0, yaw: 0, stPrev: 0, trT: 9, trDir: 0 };
function animate() {
  const sp = PL.speed, mv = sp > .15, ph = PL.phase;
  { const k = 1 - Math.exp(-9 * dt); GA.m += (clamp(sp / CFG.walk, 0, 1) - GA.m) * k; GA.r += (clamp((sp - CFG.walk) / (CFG.run - CFG.walk), 0, 1) - GA.r) * k;
    if (GA.wasAir && !PL.air) GA.land = 1; GA.wasAir = PL.air; GA.land = Math.max(0, GA.land - dt * 3.6);       // kood ke baad ghutne dabna
    const key = (W.has && W.out) ? 'g' + W.sel : 'f'; if (GA.key && key !== GA.key) GA.draw = 1; GA.key = key; GA.draw = Math.max(0, GA.draw - dt * 3.5);   // gun nikalna
    const turn = angd(cam.yaw, GA.yaw) / Math.max(dt, .001); GA.yaw = cam.yaw; GA.lean += (clamp(turn * .025, -.1, .1) * GA.m - GA.lean) * k; }   // mudte waqt jhukna
  const s0 = Math.sin(ph), s1 = Math.sin(ph + Math.PI), c0 = Math.cos(ph), c1 = Math.cos(ph + Math.PI);
  const amp = mv ? clamp(.12 + .85 * sp / CFG.run, 0, 1.05) : 0, run = mv ? clamp((sp - CFG.walk) / (CFG.run - CFG.walk + .001), 0, 1) : 0, guard = PL.fight > 0;
  const T = { thL: 0, thR: 0, kL: .05, kR: .05, aL: 0, aR: 0, eL: -.2, eR: -.2, lean: 0, prone: 0, hL: 0, hR: 0, w: 0 };
  if (GA.stPrev !== PL.st) { if (GA.stPrev === 2 || PL.st === 2) { GA.trT = 0; GA.trDir = PL.st === 2 ? 1 : -1; } GA.stPrev = PL.st; } GA.trT += dt;
  if (PL.air) { const up = PL.vy > 0; Object.assign(T, { thL: -.8, thR: -.25, kL: 1.1, kR: .7, aL: up ? -2.4 : -1.3, aR: up ? -2.2 : -1.1, eL: -.5, eR: -.5, lean: .08 }); }
  else if (PL.st === 0) { const m = GA.m, r = GA.r, leg = m * (.48 + .36 * r), knee = c => .06 + m * (.12 * (1 - r) + (.75 + .85 * r) * Math.pow((1 + c) / 2, 2.2)), arm = m * (.42 + .5 * r);
    // walk: haath seedhe jhoolte hain;  run: kohni mudi hui, kandhe se tez swing
    Object.assign(T, { thL: -s0 * leg - .12 * r, thR: -s1 * leg - .12 * r, kL: knee(c0), kR: knee(c1), aL: s0 * arm - .1 * r, aR: s1 * arm - .1 * r, eL: -(.18 + 1.25 * r + .22 * m * Math.max(0, -s0)), eR: -(.18 + 1.25 * r + .22 * m * Math.max(0, -s1)), lean: .02 + .05 * m + .17 * r }); }
  else if (PL.st === 1) {
    if (!mv) Object.assign(T, { thL: CRH.thF, thR: CRH.thB, kL: CRH.knF, kR: CRH.knB, hL: CRH.hF, hR: CRH.hB, w: 1, aL: -.4, aR: -.4, eL: -.7, eR: -.7, lean: .3 });       // crouch idle: front knee ~85 deg, rear leg back on toes
    else { const m = clamp(sp / 1.4, 0, 1); Object.assign(T, { thL: -1.1 - s0 * .3 * m, thR: -1.1 - s1 * .3 * m, kL: 1.8 + Math.max(0, c0) * .35 * m, kR: 1.8 + Math.max(0, c1) * .35 * m, hL: .5, hR: .5, w: 1, aL: -.4 + s0 * .3 * m, aR: -.4 + s1 * .3 * m, eL: -.9, eR: -.9, lean: .3 }); } }
  else { const m = clamp(sp / .8, 0, 1); Object.assign(T, { prone: 1, thL: -.03, thR: -.03, kL: .04, kR: .04, aL: 2.5, aR: 2.5, eL: .5, eR: .5, lean: -.4 }); }
  if (guard && PL.st !== 2 && !PL.air) { T.aL = T.aR = -.85; T.eL = T.eR = -1.9; }
  if (SWENV > 0 && !PL.air) T.lean += (PL.st === 2 ? -.4 : PL.st === 1 ? .06 : .08) * SWENV;   // scope badalte waqt: prone me seena uthta hai, baki me halka aage jhukna
  // get down: drop into a deep forward crouch with hands reaching the ground, then lay out.  get up: push up to hands + bent knees, then stand / crouch
  const tr = GA.trT < TR_D, u = GA.trT / TR_D;
  if (tr && !PL.air) { if (GA.trDir > 0 && u < .42) Object.assign(T, { prone: 0, thL: -1.25, thR: -1.05, kL: 2.1, kR: 2.25, hL: .6, hR: .8, w: 1, lean: .75, aL: -1.0, aR: -1.0, eL: -.25, eR: -.25 });
    else if (GA.trDir < 0 && u < .5) Object.assign(T, { prone: .38, thL: -.7, thR: -.7, kL: 1.7, kR: 1.7, hL: .5, hR: .5, w: 1, lean: .4, aL: -1.1, aR: -1.1, eL: -.2, eR: -.2 }); }
  const k = 1 - Math.exp(-(tr ? 15 : 22) * dt); for (const q in PZ) PZ[q] += (T[q] - PZ[q]) * k;
}
function charItems() {
  FPV = false;
  const S = CFG.h / 1.5, out = [], z = PZ, br = Math.sin(time * 1.7), armed = W.has && W.out;
  let slope = 0;
  if (z.prone > .01) { const dx = Math.sin(PL.face) * .6, dz = -Math.cos(PL.face) * .6, a = groundY(PL.x + dx, PL.z + dz, PL.y + STEP, STEP), b = groundY(PL.x - dx, PL.z - dz, PL.y + STEP, STEP);
    if (a > -1e8 && b > -1e8) slope = clamp(Math.atan2(a - b, 1.2), -.5, .5) * z.prone; }
  const base = chain(T(PL.x, PL.cy, PL.z), RY(Math.PI - PL.face), RX(-slope), Sc(S, S, S));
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
/* lete hue: kohni zameen par, gun zameen se upar; sab base (zameen) ke hisaab se */
function proneArms(base, tor, add, out, armed) {
  const ph = PL.phase, m = clamp(PL.speed / .8, 0, 1), s = Math.sin(ph), sd0 = pt3(tor, [-.2, .31, 0]), sd1 = pt3(tor, [.2, .31, 0]), inv = base;
  // tor world me hai, isliye kandhe wapas base ke local me laao
  const toLocal = p => { const v = [p[0] - inv[12], p[1] - inv[13], p[2] - inv[14]], L = c => (v[0] * inv[c] + v[1] * inv[c + 1] + v[2] * inv[c + 2]) / (inv[c] * inv[c] + inv[c + 1] * inv[c + 1] + inv[c + 2] * inv[c + 2]); return [L(0), L(4), L(8)]; };
  const SR = toLocal(sd0), SL = toLocal(sd1);
  if (armed) { const rp = reloadPose(), rl = rp.tilt, pit = -clamp(cam.pitch, -.1, .35) * W.aimK;
    const gm = chain(T(-.07 + s * .035 * m, .205 + Math.abs(Math.cos(ph)) * .012 * m + .07 * rl, .62 + Math.cos(ph) * .04 * m - .045 * W.kick),
      RY(s * .1 * m), RX(pit - .07 * W.kick - .09 * rp.tap - .12 * rl + .45 * GA.draw), RZ(.7 * rl + s * .12 * m), Sc(GS, GS, GS)), gp = mul(base, gm);
    swSetK(gm, swBodyPocket(true), swBodyWay(true));
    gunItems(gp, true).forEach(it => out.push(it)); if (W.flash > 0) flashItems(gp).forEach(it => out.push(it)); muzzleW = pt3(gp, GUN[W.sel].muz);
    twoHandArms(base, gm, SR, SL, [-1, -.45, 0], [1, -.45, 0], add, rp, 1); return; }
  // khali haath: hatheli zameen par, bari bari aage badhti hai
  for (const [S0, sd, w] of [[SR, -1, -s], [SL, 1, s]]) {
    const Hh = [sd * .23, .055 + Math.max(0, Math.cos(ph) * sd) * .07 * m, .66 + w * .16 * m], [E, Wr] = ik2(S0, Hh, [sd, -.35, 0], .28, .26);
    arm3(add, base, S0, E, Wr, 1); proneHand(add, base, E, Wr, sd, m, Hh); } }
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
/* 1st person: dono haath + gun (ya mukke), zameen aur haath dono dikhte hain */
function fpItems() { const f = CAMV.f, r = [Math.cos(cam.yaw), 0, Math.sin(cam.yaw)], up = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]], eye = CAMV.eye, out = [];
  const Mb = new Float32Array([r[0], r[1], r[2], 0, up[0], up[1], up[2], 0, -f[0], -f[1], -f[2], 0, eye[0], eye[1], eye[2], 1]);
  const add = (mesh, m, tint, spec) => out.push({ mesh, M: m, mode: 4, tint, spec: spec === undefined ? .1 : spec, emi: 0, sway: 0 });
  const sp = PL.speed, mvk = clamp(sp / CFG.run, 0, 1), ph = PL.phase; SWK = null; FPV = true;
  if (W.has && W.out) {
    
    const run = (sp > CFG.walk + .4 && W.aimT <= 0 && W.reload <= 0 && !PL.air && PL.st === 0) ? 1 : 0, rp = reloadPose(), rl = rp.tilt, kick = W.kick, free0 = 1 - W.adsK;
    const r = GA.r, bx = Math.sin(ph) * GA.m * (.009 + .02 * r), by = -Math.cos(2 * ph) * GA.m * (.005 + .009 * r) + Math.sin(time * 1.7) * .002 - .05 * Math.sin(Math.PI * GA.land), sway = Math.sin(ph) * GA.m * free0;
    adsSmooth(); const a = W.adsK, free = 1 - .9 * a, mx = (u, v) => u + (v - u) * a;
    const pr = PZ.prone, cr = pr * clamp(sp / .8, 0, 1) * free, cs = Math.sin(ph), px = cs * .035 * cr, py2 = (Math.abs(Math.cos(ph)) * .016 - .008) * cr;
    // hip se ADS: sight line seedha screen ke beech me; gun ka muzzle aage (PI ghumaav)
    const sd1 = STAND * (1 - GA.r) * (1 - a), gm = chain(T(mx(.13 - .04 * run, 0) + bx * free * (1 - pr) - .03 * rl + px + .03 * sd1, mx(-.15, -SWV.y * GS) + by * free * (1 - pr) + .035 * rl - .05 * run - .2 * GA.draw + py2 + .02 * pr * free - .015 * sd1, mx(-.42, SWV.z - (innerHeight > innerWidth ? .045 : 0)) - .1 * rl + .04 * kick * (1 - .5 * a) + .035 * rp.bolt + .03 * sd1),
      RY(Math.PI + .03 * (1 - a) - .5 * run + sway * (.015 + .09 * run) + STAND_YAW1 * sd1), RX(-.1 * kick * (1 - .8 * a) - .22 * rl - .09 * rp.tap + .5 * run + .5 * GA.draw + STAND_PIT1 * sd1), RZ(.55 * rl + GA.lean * .6 * free0 + sway * .02 * (1 - pr) + cs * .09 * cr), Sc(GS, GS, GS)), gp = mul(Mb, gm);
    gunItems(gp, false).forEach(it => out.push(it)); if (W.flash > 0) flashItems(gp).forEach(it => out.push(it)); muzzleW = pt3(gp, GUN[W.sel].muz);
    const sz = sway * (.015 + .04 * run) * (1 - pr) + cs * .09 * cr;
    const pa = pr * (1 - a);   // lete hue kohni bahar, zameen par tiki
    twoHandArms(Mb, gm, [.27 + .08 * pa, -.42 + .13 * pa, .12 + sz], [-.27 - .08 * pa, -.42 + .13 * pa, .12 - sz], [mx(.6, .6) + .4 * pa, -1 + .7 * pa, .5 - .3 * pa], [-.6 - .4 * pa, -1 + .7 * pa, .5 - .3 * pa], add, rp, 1 - .3 * W.adsK);
  } else {
    const e = PL.punch > 0 ? (() => { const u = 1 - PL.punch / PUNCH_T; return u < .35 ? sm(0, .35, u) : 1 - sm(.35, 1, u); })() : 0;
    [-1, 1].forEach(sd => { const ex = (PL.punch > 0 && ((PL.hand === 0) === (sd === 1))) ? e : 0, g = PL.fight > 0 ? 1 : 0, lx = sd * (.2 - .1 * ex - .03 * g), ly = -.2 + .05 * g + .03 * ex, lz = -.42 - .38 * ex - .05 * g;
      const sw = Math.sin(ph) * sd * (PZ.prone > .5 ? clamp(PL.speed / .8, 0, 1) * 2.2 : GA.m) * (1 - ex) * (1 - g), lyy = ly + sw * (.025 + .07 * GA.r) - .12 * GA.draw, lzz = lz - sw * (.06 + .09 * GA.r);
      fpFist(add, Mb, sd, lx, lyy, lzz, ex, g); });
  }
  return out; }

await STG(80);
/* ---- rendering ---- */
function setItem(U, it) {
  gl.uniformMatrix4fv(U.uM, false, it.M); gl.uniform1f(U.uSway, it.sway || 0);
  if (U === MAIN) { gl.uniform3fv(U.uTint, it.tint); gl.uniform1f(U.uSpec, it.spec || 0); gl.uniform1i(U.uMode, it.mode || 0);
    gl.uniform1f(U.uEmi, it.flick ? it.emi * (1 + .25 * Math.sin(time * 13 + it.ph)) : it.emi || 0); }
  gl.bindVertexArray(it.mesh.vao); if (it.mesh.ix) gl.drawElements(gl.TRIANGLES, it.mesh.n, gl.UNSIGNED_INT, 0); else gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n); }
let rsz = true; const dirty = () => { rsz = true; };
window.addEventListener('orientationchange', dirty); try { new ResizeObserver(dirty).observe(cv); } catch (e) {}
function resize() { if (!rsz) return; rsz = false; let d = Math.min(window.devicePixelRatio || 1, 2); const r = cv.getBoundingClientRect();
  if (r.width * r.height * d * d > GFX.t.maxPix) d = Math.sqrt(GFX.t.maxPix / (r.width * r.height)); d *= GFX.res;
  const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
window.addEventListener('resize', dirty);
const zMin = new Float32Array(12), zMax = new Float32Array(12), lampU = new Float32Array(16);
const MARK = { mesh: M.sph, M: I4(), mode: 4, tint: [1, .2, .1], spec: 0, emi: 3, sway: 0 };

function render(zv) {
  resize(); const w = cv.width, h = cv.height, asp = w / h, f = CAMV.f, top = mode === 'top';
  const eye = top ? [0, 330, 0] : CAMV.eye, fov0 = (asp < 1 ? CFG.fov * 1.2 : CFG.fov) * Math.PI / 180, fovY = top ? .63 : 2 * Math.atan(Math.tan(fov0 / 2) / (zv === undefined ? viewZoom() : zv));
  const V = top ? look(eye, [0, 0, 0], [0, 0, -1]) : look(eye, [eye[0] + f[0], eye[1] + f[1], eye[2] + f[2]], [0, 1, 0]), VP = mul(persp(fovY, asp, CFG.third ? .12 : .04, 2500), V);
  const hw = top ? 115 : 48, lc = top ? [0, 0, 0] : [PL.x + f[0] * 10, 0, PL.z + f[2] * 10];
  const LV = look([lc[0] + SUN[0] * 170, lc[1] + SUN[1] * 170, lc[2] + SUN[2] * 170], lc, [0, 1, 0]), LVP = mul(ortho(hw, 10, 380), LV);
  let body = zpass ? [] : (((CFG.third && CAMV.dist > .8 && !top) || top) ? charItems() : []), fp = (!CFG.third && !top && !zpass) ? fpItems() : [];
  const bodyL = body.filter(it => it.lens), fpL = fp.filter(it => it.lens); body = body.filter(it => !it.lens); fp = fp.filter(it => !it.lens);
  shFrame++;
  const shKey = top ? 1 : 0, shMoved = GFX.sh && (!shCache || shCache.key !== shKey || (!top && Math.hypot(lc[0] - shCache.lc[0], lc[2] - shCache.lc[2]) > 3));
  const doShadow = GFX.sh && !shadowReady && (shMoved || shFrame % GFX.t.shEvery === 0);
  if (doShadow) {
  shCache = { M: LVP, lc: lc.slice(), key: shKey };
  const sc = gl.isEnabled(gl.SCISSOR_TEST); gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shFB); gl.viewport(0, 0, SHN, SHN); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(SHAD.p); gl.uniformMatrix4fv(SHAD.uVP, false, LVP); gl.uniform1f(SHAD.uT, time); setItem(SHAD, TERRI);
  const near = it => Math.hypot(it.x - lc[0], it.z - lc[2]) < hw + (it.ch ? 45 : 8);
  chunkItems.forEach(it => { if (near(it)) setItem(SHAD, it); }); items.forEach(it => { if (it.cast && near(it)) setItem(SHAD, it); }); body.forEach(it => setItem(SHAD, it));
  if (sc) gl.enable(gl.SCISSOR_TEST);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h); gl.clearColor(.1, .06, .12, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); gl.useProgram(SKY.p); gl.bindVertexArray(emptyVAO);
  gl.uniform3f(SKY.uR, V[0], V[4], V[8]); gl.uniform3f(SKY.uU, V[1], V[5], V[9]); gl.uniform3f(SKY.uF, -V[2], -V[6], -V[10]);
  gl.uniform3fv(SKY.uSun, SUN); gl.uniform3fv(SKY.uFog, FOG); gl.uniform2f(SKY.uK, Math.tan(fovY / 2) * asp, Math.tan(fovY / 2)); gl.uniform2f(SKY.uRes, w, h);
  gl.uniform1f(SKY.uT, time); gl.uniform1f(SKY.uShift, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);

  gl.useProgram(MAIN.p); gl.uniformMatrix4fv(MAIN.uVP, false, VP); gl.uniformMatrix4fv(MAIN.uLVP, false, shCache ? shCache.M : LVP);
  gl.uniform3fv(MAIN.uCam, eye); gl.uniform3fv(MAIN.uSun, SUN); gl.uniform3fv(MAIN.uFog, FOG); gl.uniform1f(MAIN.uFogD, top ? .0007 : .0042); gl.uniform1f(MAIN.uT, time);
  for (let i = 0; i < 4; i++) { const z = ZONES[i]; zMin.set(z ? z[0].map(q => q - .4) : [1e9, 1e9, 1e9], i * 3); zMax.set(z ? z[1].map(q => q + .4) : [-1e9, -1e9, -1e9], i * 3); }
  gl.uniform3fv(MAIN['uZmin[0]'], zMin); gl.uniform3fv(MAIN['uZmax[0]'], zMax);
  const ls = (W.flash > 0 ? LAMPS.concat([FLASHL]) : LAMPS).map(l => [(l.x - eye[0]) ** 2 + (l.y - eye[1]) ** 2 + (l.z - eye[2]) ** 2, l]).sort((a, b) => a[0] - b[0]).slice(0, GFX.t.lamps);
  lampU.fill(0); ls.forEach(([d, l], i) => lampU.set([l.x, l.y, l.z, d < 6400 ? l.r : 0], i * 4)); gl.uniform4fv(MAIN['uLamp[0]'], lampU);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(MAIN.uSh, 0);
  setItem(MAIN, TERRI);
  const fl = Math.hypot(f[0], f[2]), fx = f[0] / (fl || 1), fz = f[2] / (fl || 1), hfov = Math.atan(Math.tan(fovY / 2) * asp) + .22, dd = GFX.t.dd;
  const vis = (it, maxD, rad) => { if (top) return true; const dx = it.x - eye[0], dz = it.z - eye[2], d = Math.hypot(dx, dz); if (d > maxD) return false; if (d < rad + 2 || fl < .35) return true;
    return !((dx * fx + dz * fz) / d <= Math.cos(Math.min(3.1, hfov + Math.asin(Math.min(1, rad / d))))); };
  chunkItems.forEach(it => { if (vis(it, 380 * dd, 60)) setItem(MAIN, it); });
  items.forEach(it => { if (vis(it, 300 * dd, 30)) setItem(MAIN, it); });
  body.forEach(it => setItem(MAIN, it)); lootItems().forEach(it => setItem(MAIN, it)); dummyItems().forEach(it => setItem(MAIN, it)); if (BR) brItems().forEach(it => setItem(MAIN, it)); fxItems().forEach(it => setItem(MAIN, it));
  if (top) { MARK.M = chain(T(PL.x, PL.y + 6, PL.z), Sc(7, 7, 7)); setItem(MAIN, MARK); }
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
  setItem(MAIN, WFARI); setItem(MAIN, WATI); gl.depthMask(true); gl.disable(gl.BLEND);
  if (zpass) return;
  drawLenses(bodyL, VP, w, h); gl.useProgram(MAIN.p);
  if (fp.length) { const FVP = mul(persp(fov0, asp, .02, 2500), V); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(MAIN.uVP, false, FVP); fp.forEach(it => setItem(MAIN, it)); drawLenses(fpL, FVP, w, h); }
  const inside = mode === 'walk' && roomAt();
  uiOverlays(VP, eye, top, inside); if (BR) brOverlays(VP, eye, top, inside);
}

/* ---- per-frame update ---- */
let lastLoc = '', hudT = 0;
function update() {
  if (BR) brUpdate();
  const L = (keys.lkleft ? -1 : 0) + (keys.lkright ? 1 : 0), U = (keys.lkup ? 1 : 0) + (keys.lkdown ? -1 : 0); cam.yaw += L * 1.8 * dt; cam.pitch = clamp(cam.pitch + U * 1.4 * dt, -1.45, 1.45);
  if (toastT > 0 && (toastT -= dt) <= 0) $$('toast').classList.remove('on');
  if (mode === 'walk') {
    walk(); updateWeapon();
    PL.punch = Math.max(0, PL.punch - dt); PL.fight = Math.max(0, PL.fight - dt); PL.phase += PL.speed * dt * (2.6 - .95 * GA.r);
    if (PL.punch > 0 || !CFG.third || W.aimT > 0 || W.adsK > .2) PL.face = cam.yaw;
    else if (PL.speed > .3) PL.face = lerpAng(PL.face, Math.atan2(PL.vx, -PL.vz), 1 - Math.exp(-14 * dt));
    else if (PL.fight > 0) PL.face = lerpAng(PL.face, cam.yaw, 1 - Math.exp(-10 * dt));
    animate(); updCam();
    hudT -= dt; if (hudT <= 0) { hudT = .1; hudSlow(); }
    hudFast();
  } else updCam();
}

// scope laga ho to pehle zoomed picture (sirf duniya) banao, phir normal view; zoomed picture lens me dikhti hai
let shadowReady = false, zoomW = 0, zoomH = 0;
function renderAll() {
  shadowReady = false;
  if (mode === 'walk' && !CFG.third && W.has && W.out && W.scope > 0 && W.adsK > .25) {
    resize(); const w = cv.width, h = cv.height;
    // scope poora khula ho to sirf lens wala beech ka hissa draw karo
    const part = W.adsK > .99 && W.reload <= 0, bw = part ? Math.min(w, Math.round(h * .72)) : w, bh = part ? Math.round(h * .72) : h, bx = (w - bw) >> 1, by = (h - bh) >> 1;
    if (part) { gl.enable(gl.SCISSOR_TEST); gl.scissor(bx, by, bw, bh); }
    zpass = true; render(ZOOM[W.scope]); zpass = false; shadowReady = true; gl.disable(gl.SCISSOR_TEST);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, zoomTex);
    if (zoomW !== w || zoomH !== h) { zoomW = w; zoomH = h; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null); }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, bx, by, bx, by, bw, bh); gl.activeTexture(gl.TEXTURE0); }
  render(); shadowReady = false; updMap(); }

/* ================= PRACTICE RANGE: 100 HP putle ================= */
const DUM = [], DMGN = [], HEADR = .17, BODYR = .27, BODYH = 1.25, HEADY = 1.4; let RANGE = null, hitT = 0;
function rayDummy(o, d, maxT) { let best = null;
  for (const D of DUM) { if (D.dead > 0) continue; const ox = o[0] - D.x, oy = o[1] - D.y, oz = o[2] - D.z;
    { const cy = oy - HEADY, b = ox * d[0] + cy * d[1] + oz * d[2], c = ox * ox + cy * cy + oz * oz - HEADR * HEADR, di = b * b - c; if (di >= 0) { const t = -b - Math.sqrt(di); if (t > 0 && t < maxT && (!best || t < best.t)) best = { t, D, head: true }; } }
    const a = d[0] * d[0] + d[2] * d[2]; if (a > 1e-8) { const b = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - BODYR * BODYR, di = b * b - a * c; if (di >= 0) { const t = (-b - Math.sqrt(di)) / a, y = oy + d[1] * t; if (t > 0 && t < maxT && y > -.02 && y < BODYH && (!best || t < best.t)) best = { t, D, head: false }; } } }
  return best; }
function damageDummy(D, dmg, head, p) { if (D.dead > 0) return; D.hp = Math.max(0, D.hp - dmg); D.hit = .18; const kill = D.hp <= 0; if (kill) { D.dead = 3.2; D.fall = 0; }
  const e = document.createElement('div'); e.className = 'dn' + (head ? ' hs' : ''); e.textContent = (head ? 'HEADSHOT ' : '') + dmg + (kill ? ' ☠' : ''); document.body.appendChild(e); DMGN.push({ p: p.slice(), born: time, el: e });
  for (let i = 0; i < 6; i++) SPARKS.push({ p: p.slice(), v: [(Math.random() - .5) * 3, Math.random() * 2 + .5, (Math.random() - .5) * 3], t: 0, life: .3 });
  const hm = $$('hitm'); hm.classList.toggle('k', head || kill); hm.style.opacity = 1; hitT = .14; sfx(kill ? 'kill' : 'hit'); if (kill) toast('Dummy down! (back up in 3 sec)'); }
function dummyItems() { const out = [];
  for (const D of DUM) { const dx = D.x - CAMV.eye[0], dz = D.z - CAMV.eye[2]; if (dx * dx + dz * dz > 25600) continue;
    const fall = D.dead > 0 ? sm(0, 1, D.fall) : 0, base = chain(T(D.x, D.y, D.z), RY(D.yaw), RX(-fall * 1.5)), fl = D.hit > 0, col = fl ? [1, .12, .08] : [.92, .48, .12], col2 = fl ? [1, .2, .15] : [.2, .22, .27];
    const mk = (mesh, m, tint, spec, emi) => out.push({ mesh, M: mul(base, m), mode: 4, tint, spec: spec || .1, emi: emi || 0, sway: 0 });
    mk(M.box, TRS(-.1, .38, 0, 0, .16, .76, .18), col2); mk(M.box, TRS(.1, .38, 0, 0, .16, .76, .18), col2); mk(M.box, TRS(0, 1.0, 0, 0, .44, .5, .24), col);
    mk(M.box, TRS(-.3, 1.0, 0, 0, .13, .5, .15), col); mk(M.box, TRS(.3, 1.0, 0, 0, .13, .5, .15), col); mk(M.box, TRS(0, 1.28, 0, 0, .1, .1, .1), col2);
    mk(M.sphH, chain(T(0, HEADY, 0), Sc(.28)), fl ? [1, .3, .2] : [.96, .8, .62]); mk(M.cylH, chain(T(0, 1.02, .125), RX(Math.PI / 2), Sc(.34, .012, .34)), [.95, .95, .95]); mk(M.cylH, chain(T(0, 1.02, .132), RX(Math.PI / 2), Sc(.17, .012, .17)), [.9, .1, .1]);
    out.push({ mesh: M.cylH, M: chain(T(D.x, D.y + .02, D.z), Sc(.75, .04, .75)), mode: 4, tint: [.18, .19, .22], spec: .1, emi: 0, sway: 0 }); }
  return out; }
function initRange() {
  const offs = [[0, 7], [-3, 14], [3, 14], [0, 22], [-5, 22], [5, 22], [0, 32], [-7, 32], [7, 32], [0, 45], [-8, 50], [8, 50], [0, 65], [0, 85], [0, 105]]; let best = null;
  for (let px = -70; px <= 70; px += 7) for (let pz = -70; pz <= 70; pz += 7) { if (inUG(px, pz)) continue; const h = H(px, pz); if (h < 1.2) continue; const sp = findSpot(px, pz, h + .5); if (!sp || Math.hypot(sp[0] - px, sp[1] - pz) > 1) continue;
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832, fx = Math.sin(a), fz = -Math.cos(a), lx = Math.cos(a), lz = Math.sin(a), ok = [];
      for (const [lt, fw] of offs) { const x = sp[0] + fx * fw + lx * lt, z = sp[1] + fz * fw + lz * lt; if (inUG(x, z)) continue; const y = H(x, z); if (y < .8 || Math.abs(y - sp[2]) > 6 || blockedAt(x, z, y, CFG.h, .45, .5, STEP)) continue;
        const o = [sp[0], sp[2] + 1.4, sp[1]], t = [x, y + 1.1, z], dd = Math.hypot(t[0] - o[0], t[1] - o[1], t[2] - o[2]), dir = [(t[0] - o[0]) / dd, (t[1] - o[1]) / dd, (t[2] - o[2]) / dd]; if (rayHit(o, dir, dd - .6)) continue; ok.push([x, z, y]); }
      if (!best || ok.length > best.ok.length) best = { sp, a, ok }; } }
  if (!best) return; RANGE = { x: best.sp[0], z: best.sp[1], y: best.sp[2], yaw: best.a };
  best.ok.forEach(([x, z, y]) => { const lab = document.createElement('div'); lab.className = 'dlab'; lab.innerHTML = '<span></span><i><b></b></i>'; document.body.appendChild(lab); DUM.push({ x, z, y, hp: 100, hit: 0, dead: 0, fall: 0, yaw: Math.atan2(RANGE.x - x, RANGE.z - z), lab }); }); }
function goRange() { if (!RANGE) return randomTeleport(); place(RANGE.x, RANGE.z, RANGE.y, RANGE.yaw, 'Practice Range'); cam.pitch = 0; }
// x, y percent me: kya ye point scope lens ke andar aata hai?
const inLens = (x, y) => mode === 'walk' && !CFG.third && W.out && W.adsK > .5 && Math.hypot((x - 50) / 100 * cv.width / cv.height, (y - 50) / 100) < [.09, .17, .32][W.scope];
const TLAB = LABELS.map(([n]) => { const d = document.createElement('div'); d.className = 'plab'; d.textContent = n; document.body.appendChild(d); return d; });
function uiOverlays(VP, eye, top, inside) {
  const pj = (x, y, z) => { const c = [VP[0] * x + VP[4] * y + VP[8] * z + VP[12], VP[1] * x + VP[5] * y + VP[9] * z + VP[13], VP[3] * x + VP[7] * y + VP[11] * z + VP[15]]; return c[2] > 0 ? [(c[0] / c[2] * .5 + .5) * 100, (1 - (c[1] / c[2] * .5 + .5)) * 100] : null; };
  LABELS.forEach(([n, x, z], i) => { const l = TLAB[i], p = top ? pj(x, H(x, z) + 2, z) : null; if (!p) { if (l.style.display !== 'none') l.style.display = 'none'; return; } l.style.display = 'block'; l.style.left = p[0] + '%'; l.style.top = p[1] + '%'; });
  for (const D of DUM) { const dd = Math.hypot(D.x - eye[0], D.z - eye[2]), cf = CAMV.f, cs = ((D.x - eye[0]) * cf[0] + (D.y + 1 - eye[1]) * cf[1] + (D.z - eye[2]) * cf[2]) / Math.hypot(D.x - eye[0], D.y + 1 - eye[1], D.z - eye[2]), p = (D.dead > 0 || top || inside || dd > 130 || !(dd < 30 || cs > .9985)) ? null : pj(D.x, D.y + 1.85, D.z), l = D.lab;
    if (!p || inLens(p[0], p[1])) { l.style.display = 'none'; continue; } l.style.display = 'block'; l.style.left = p[0] + '%'; l.style.top = p[1] + '%'; l.firstChild.textContent = Math.round(dd) + 'm  ' + D.hp + ' HP'; l.lastChild.firstChild.style.width = D.hp + '%'; }
  for (const n of DMGN) { const age = time - n.born, p = pj(n.p[0], n.p[1] + age * .9, n.p[2]); if (!p) { n.el.style.display = 'none'; continue; } n.el.style.display = 'block'; n.el.style.left = p[0] + '%'; n.el.style.top = p[1] + '%'; n.el.style.opacity = clamp(1 - age / .9, 0, 1); } }
const fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;left:50%;top:3px;transform:translateX(-50%);z-index:30;pointer-events:none;font:700 12px/1.2 Bahnschrift,Segoe UI,sans-serif;color:#7CFF8A;background:rgba(0,0,0,.55);padding:2px 8px;border-radius:99px;display:none;white-space:nowrap'; document.body.appendChild(fpsEl);
let pfN = 0, pfT = 0, pfSlow = 0, pfChange = 0, pfWarned = false;
function perfTick(ms, ts) {
  if (ms > 400) { pfN = 0; pfT = 0; return; }   // tab hidden / long hitch: ignore
  pfN++; pfT += ms; if (pfT < 1000) return;
  const fps = pfN * 1000 / pfT, tgt = CFG.fpsCap || 60; pfN = 0; pfT = 0;
  if (CFG.showFps) { fpsEl.style.display = 'block'; fpsEl.style.color = fps >= tgt * .9 ? '#7CFF8A' : fps >= tgt * .6 ? '#ffd35c' : '#ff6b5c'; fpsEl.textContent = Math.round(fps) + ' FPS · ' + GFX.tn.toUpperCase() + (GFX.auto ? ' auto' : '') + ' · ' + Math.round(GFX.res * 100) + '%'; } else if (fpsEl.style.display !== 'none') fpsEl.style.display = 'none';
  if (GFX.auto && ts > 4000 && ts - pfChange > 3500) { if (fps < tgt * .82) pfSlow++; else pfSlow = 0;
    if (pfSlow >= 2) { pfSlow = 0; pfChange = ts; if (stepDown() && !pfWarned) { pfWarned = true; toast('Graphics lowered automatically for smoother play'); } } } }
function frame(ts) { requestAnimationFrame(frame);
  const iv = CFG.fpsCap ? 1000 / CFG.fpsCap : 0, ms = ts - last;
  if (iv && ms < iv - 2.5) return;
  dt = Math.min(.05, ms / 1000 || 0); last = ts; time = ts / 1000;
  if (!window.__pause) { update(); renderAll(); }
  perfTick(ms, ts); }

await STG(88);
/* ---- UI: HUD, mouse, keys, settings (Free Fire / BGMI jaisa) ---- */
const LABELN = { fwd: 'Move forward', back: 'Move back', left: 'Left', right: 'Right', jump: 'Jump', crouch: 'Crouch', prone: 'Prone', reload: 'Reload', loot: 'Pick up loot', med: 'Use medkit', run: 'Sprint on / off', view: '1st / 3rd person', punch: 'Fist', holster: 'Take out / holster gun', weap: 'Switch weapon (gun 1 / gun 2 / pistol / fist)', scope: 'Switch scope', ads: 'Scope zoom (ADS)', settings: 'Settings', sc0: 'No scope', sc1: 'Red dot', sc2: '3x scope', map: 'Big map', swap: 'Gun exchange (previous gun)', bag: 'Open / close backpack' };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const keyLabel = k => k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;
const actOf = k => { for (const a in CFG.km) if (CFG.km[a] === k) return a; return null; };
let binding = null, panelTab = 0;
const XHN = ['Dot + Circle', 'Dot + Plus (+)', 'Dot + Cross (x)', 'Dot + 4 Arcs'];
const XHC = [['White', '#ffffff'], ['Green', '#39ff5a'], ['Red', '#ff3b30'], ['Yellow', '#ffe03b'], ['Cyan', '#35e6ff'], ['Pink', '#ff5fd2']];
function xhSvg(st) { const line = d => '<path d="' + d + '"/>', ring = () => '<circle cx="50" cy="50" r="46"/>';
  const shape = [ring(), line('M50 2V30M50 70V98M2 50H30M70 50H98'), line('M15 15L35 35M65 65L85 85M85 15L65 35M35 65L15 85'), line('M93.7 64.2A46 46 0 0 1 64.2 93.7M35.8 93.7A46 46 0 0 1 6.3 64.2M6.3 35.8A46 46 0 0 1 35.8 6.3M64.2 6.3A46 46 0 0 1 93.7 35.8')][st] || ring();
  return '<svg viewBox="0 0 100 100">' + shape + '</svg>'; }
function applyXh() { const x = document.getElementById('xh'), c = XHC[CFG.xhColor] || XHC[0]; x.innerHTML = xhSvg(CFG.xhStyle); x.style.color = c[1]; x.style.setProperty('--dot', CFG.xhColor ? c[1] : '#ff4b3a'); }
function xhTab(b) { const dot = CFG.xhColor ? XHC[CFG.xhColor][1] : '#ff4b3a';
  const pick = (cls, on, html, title, set) => { const e = el('button', cls + (on ? ' on' : '')); e.type = 'button'; e.innerHTML = html; e.title = title; e.setAttribute('aria-label', title); e.onclick = () => { set(); saveCfg(); applyXh(); buildPanel(); }; return e; };
  const styles = el('div', 'tbtns'), colors = el('div', 'tbtns');
  XHN.forEach((n, i) => styles.appendChild(pick('xhpick', CFG.xhStyle === i, '<span class="xhprev" style="color:' + XHC[CFG.xhColor][1] + ';--dot:' + dot + '">' + xhSvg(i) + '</span><small>' + n + '</small>', n, () => { CFG.xhStyle = i; })));
  XHC.forEach(([n, hex], i) => colors.appendChild(pick('xhcol', CFG.xhColor === i, '<i style="background:' + hex + '"></i><small>' + n + '</small>', n, () => { CFG.xhColor = i; })));
  b.append(el('div', 'note', 'Design chuno:'), styles, el('div', 'note', 'Color chuno:'), colors); }
function applyHud() { applyXh(); applyLayAll();  const s = document.documentElement.style; s.setProperty('--hs', CFG.hudS); s.setProperty('--ho', CFG.hudO); $$('ctl').style.display = CFG.hud ? '' : 'none'; }
const ICO_3P = '<svg class="bi" viewBox="0 0 24 24"><circle cx="12" cy="7.2" r="3.2"/><path d="M5.5 20.5c0-4.2 2.9-7 6.5-7s6.5 2.8 6.5 7"/></svg>', ICO_1P = '<svg class="bi" viewBox="0 0 24 24"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
function syncUI() { $$('viewbtn').innerHTML = CFG.third ? ICO_3P : ICO_1P; $$('viewbtn').title = CFG.third ? '3rd person (V = 1st person)' : '1st person (V = 3rd person)'; if (mode === 'top') releaseMouse(); }
function setMode(m) { mode = m; syncUI(); }
const toggleTop = () => { if (BR) return; setMode(mode === 'top' ? 'walk' : 'top'); }, toggleView = () => { W.fpAuto = false; CFG.third = !CFG.third; CAMV.k = 1; saveCfg(); syncUI(); if (!$$('panel').hidden) buildPanel(); };
function releaseMouse() { try { document.exitPointerLock(); } catch (e) {} }
function lockMouse() { if (mode !== 'top' && $$('panel').hidden && !bagOpen) try { cv.requestPointerLock(); } catch (e) {} }
function updMouse() { locked = document.pointerLockElement === cv; $$('lockhint').style.display = (!locked && $$('panel').hidden && $$('bigmap').hidden && !bagOpen) ? 'block' : 'none'; }
document.addEventListener('pointerlockchange', updMouse);
// zameen par attack se run band; hawa me (jump) chalta rehta hai
function attackStopsRun() { if (!PL.air && PL.jumpBuf <= 0) setRun(false); }
function setRun(on) { runLock = on; $$('runbtn').classList.toggle('on', on); }
// ek click = daudna shuru, dobara click = ruk jao
function toggleRun() { if (mode !== 'walk') return; if (!runLock) { if (PL.st !== 0) setStance(0); if (PL.st !== 0) return; W.ads = false; } setRun(!runLock); }
function sensNow() { return (CFG.third ? CFG.sens : CFG.sens1) * ((mouseFire || hudFire) ? CFG.sensF : 1); }
const scopeSens = () => 1 + ([CFG.sensNo, CFG.sensRed, CFG.sens3x][W.scope] - 1) * (W.has && W.out ? W.adsK : 0);
function lookBy(dx, dy) { const s = .0026 * sensNow() * scopeSens() / zoomNow(); cam.yaw += dx * s; cam.pitch = clamp(cam.pitch - dy * s * (CFG.invert ? -1 : 1), -1.45, 1.45); }
cv.addEventListener('click', () => { if (!locked) lockMouse(); });
cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('mousedown', e => { if (e.button === 2) { toggleAds(); return; } drag = true; if (locked && e.button === 0) { attackStopsRun(); mouseFire = true; } }); window.addEventListener('mouseup', e => { drag = false; if (e.button === 0) mouseFire = false; });
window.addEventListener('mousemove', e => { if (!(locked || drag) || mode === 'top') return; lookBy(e.movementX, e.movementY); });
let lookId = null, lx0 = 0, ly0 = 0;
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !(CFG.joyFloat && !editing && e.clientX < innerWidth * .5)) { lookId = e.pointerId; lx0 = e.clientX; ly0 = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (x) {} } });
cv.addEventListener('pointermove', e => { if (e.pointerId === lookId) { lookBy((e.clientX - lx0) * 1.6, (e.clientY - ly0) * 1.6); lx0 = e.clientX; ly0 = e.clientY; } });
const lookEnd = e => { if (e.pointerId === lookId) lookId = null; }; cv.addEventListener('pointerup', lookEnd); cv.addEventListener('pointercancel', lookEnd);
let spotAt = 0;
const nextSpot = () => { SPOTS[spotAt][1](); spotAt = (spotAt + 1) % SPOTS.length; };   // 4: har click par agli jagah
window.addEventListener('keydown', e => {
  if (binding) { e.preventDefault(); const k = e.key.toLowerCase(); if (k !== 'escape') { const old = CFG.km[binding]; for (const a in CFG.km) if (CFG.km[a] === k && a !== binding) CFG.km[a] = old; CFG.km[binding] = k; saveCfg(); } binding = null; buildPanel(); return; }
  if (e.target && e.target.tagName === 'INPUT') return;
  // settings / layout editor open: the game keeps running, but your keys do not control the character
  if (bagOpen && !editing) { const kk = e.key.toLowerCase(); if (kk === CFG.km.bag || e.key === 'Escape') { e.preventDefault(); if (!e.repeat) toggleBag(false); } else if ((e.key === 'Delete' || e.key === 'Backspace') && bagSel && canDrop(bagSel)) { e.preventDefault(); const i = bagSel; if (!(i === 'res:med' && PL.med > 1)) bagSel = null; doDrop(i); } return; }
  if (!$$('panel').hidden || editing) { if (!editing && e.key.toLowerCase() === CFG.km.settings) { e.preventDefault(); if (!e.repeat) togglePanel(false); } return; }
  if (e.key === 'Escape' && !$$('bigmap').hidden) { toggleMap(false); return; }
  const k = e.key.toLowerCase(), a = actOf(k); if (k === 'shift') keys.sprint = true; if (a) { keys[a] = true; if (k === ' ') e.preventDefault(); }
  if (k.startsWith('arrow')) { keys['lk' + k.slice(5)] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (runLock && (a === 'fwd' || a === 'back' || a === 'left' || a === 'right')) setRun(false);
  if (a === 'jump') PL.jumpBuf = .15; else if (a === 'crouch') { setRun(false); toggleSit(); } else if (a === 'prone') { setRun(false); toggleLie(); } else if (a === 'reload') reload(); else if (a === 'loot') pickLoot(); else if (a === 'med') useMed();
  else if (a === 'run') toggleRun(); else if (a === 'view') toggleView(); else if (a === 'punch') punch(); else if (a === 'holster') holster(); else if (a === 'weap') cycleWeapon(); else if (a === 'swap') swapGun(); else if (a === 'scope') cycleScope(); else if (a === 'ads') toggleAds(); else if (a === 'settings') togglePanel(); else if (a === 'map') toggleMap(); else if (a === 'bag') toggleBag(); else if (a === 'sc0' || a === 'sc1' || a === 'sc2') setScope(+a[2]);
  if (k === 'q' || k === 'tab') { releaseMouse(); e.preventDefault(); } if (!BR) { if (k === 't') toggleTop(); if (k === 'y') randomTeleport(); if (k === 'u') goRange(); if (k === '4' && !a) nextSpot(); } });
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(), a = actOf(k); if (k === 'shift') keys.sprint = false; if (a) keys[a] = false; if (k.startsWith('arrow')) keys['lk' + k.slice(5)] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseFire = false; hudFire = false; setRun(false); });
/* ---- on-screen controls ---- */
let joyReset = () => {};
/* joystick: touch jaha karo wahi joystick aa jata hai (left half); chhodte hi wapas apni jagah */
(() => { const base = $$('joy'), knob = $$('knob'); let id = null, cx = 0, cy = 0, R0 = 1;
  const mv = e => { let dx = (e.clientX - cx) / R0, dy = (e.clientY - cy) / R0; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } JS.x = dx; JS.y = -dy; if (runLock && l > .15) setRun(false); const k = base.offsetWidth * .25; knob.style.transform = 'translate(' + (dx * k) + 'px,' + (dy * k) + 'px)'; };
  const begin = e => { if (editing) return false; id = e.pointerId;
    if (CFG.joyFloat) { const sc = (CFG.lay.joy && CFG.lay.joy.s) || 1; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.style.right = 'auto'; base.style.bottom = 'auto'; base.style.transform = 'translate(-50%,-50%) scale(' + sc + ')'; cx = e.clientX; cy = e.clientY; }
    else { const r = base.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    R0 = base.getBoundingClientRect().width / 2; mv(e); return true; };
  base.addEventListener('pointerdown', e => { if (begin(e)) { try { base.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); } });
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && CFG.joyFloat && e.clientX < innerWidth * .5 && begin(e)) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} } });
  window.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
  const end = e => { if (e.pointerId === id) { id = null; JS.x = JS.y = 0; knob.style.transform = ''; applyLay('joy'); } }; window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); joyReset = () => { id = null; JS.x = JS.y = 0; knob.style.transform = ''; applyLay('joy'); }; })();
const press = (id, down, up) => { const b = $$(id); b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} down(); }); if (up) { b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); } };
press('firebtn', () => { attackStopsRun(); hudFire = true; }, () => { hudFire = false; }); press('jumpbtn', () => { PL.jumpBuf = .15; }); press('crouchbtn', () => { setRun(false); toggleSit(); }); press('pronebtn', () => { setRun(false); toggleLie(); }); press('reloadbtn', reload); press('swapbtn', swapGun);
press('medbtn', useMed); press('runbtn', toggleRun); press('fistbtn', punch); press('adsbtn', toggleAds); press('slot0', () => selectSlot(0)); press('slot1', () => selectSlot(1)); press('slot2', () => selectSlot(2)); press('sc0', () => setScope(0)); press('sc1', () => setScope(1)); press('sc2', () => setScope(2)); press('lootp', pickLoot); $$('viewbtn').onclick = toggleView; $$('setbtn').onclick = () => togglePanel(); $$('closepanel').onclick = () => togglePanel();
/* ---- har button ka location / size / opacity (drag editor) ---- */
const LAYIDS = [['joy', 'Joystick'], ['firebtn', 'Fire'], ['jumpbtn', 'Jump'], ['reloadbtn', 'Reload'], ['swapbtn', 'Gun exchange'], ['adsbtn', 'Scope'], ['crouchbtn', 'Crouch'], ['pronebtn', 'Prone'], ['runbtn', 'Run'], ['fistbtn', 'Fist'], ['medbtn', 'Medkit'], ['wpanel', 'Weapon panel'], ['bagbtn', 'Backpack'], ['hpwrap', 'Health bar'], ['viewbtn', '1P / 3P view'], ['fullbtn', 'Full screen'], ['setbtn', 'Settings']];
LAYIDS.forEach(([id]) => $$(id).setAttribute('data-lay', id));
const LAYPROPS = ['left', 'top', 'right', 'bottom', 'transform', 'opacity'];
function applyLay(id) { const e = $$(id), L = CFG.lay[id]; if (!L) { LAYPROPS.forEach(p => { e.style[p] = ''; }); return; }
  e.style.left = L.x + '%'; e.style.top = L.y + '%'; e.style.right = 'auto'; e.style.bottom = 'auto'; e.style.transform = 'translate(-50%,-50%) scale(' + L.s + ')'; e.style.opacity = L.o; }
function applyLayAll() { for (const [id] of LAYIDS) applyLay(id); }
function defLay(id) { const e = $$(id), c = $$('ctl'), cd = c.style.display; c.style.display = ''; LAYPROPS.forEach(p => { e.style[p] = ''; });
  const r = e.getBoundingClientRect(); c.style.display = cd; applyLay(id);
  return { x: +((r.left + r.width / 2) / innerWidth * 100).toFixed(2), y: +((r.top + r.height / 2) / innerHeight * 100).toFixed(2), s: 1, o: CFG.hudO }; }
let editing = false, selId = null, dragL = null;
function setLay(id, patch) { const L = Object.assign({}, CFG.lay[id] || defLay(id), patch); L.x = clamp(L.x, 0, 100); L.y = clamp(L.y, 0, 100); L.s = clamp(L.s, .5, 2.2); L.o = clamp(L.o, .15, 1); CFG.lay[id] = L; applyLay(id); }
function syncEd() { if (!selId) return; const L = CFG.lay[selId] || defLay(selId);
  $$('edname').textContent = (LAYIDS.find(v => v[0] === selId) || ['', ''])[1];
  [['x', L.x, 1], ['y', L.y, 1], ['s', L.s, 2], ['o', L.o, 2]].forEach(([k, v, d]) => { $$('ed' + k).value = v; $$('ed' + k + 'v').textContent = k === 'o' ? Math.round(v * 100) + '%' : (+v).toFixed(d === 1 ? 0 : 2); }); }
function selectLay(id) { selId = id; document.querySelectorAll('[data-lay].sel').forEach(x => x.classList.remove('sel')); $$(id).classList.add('sel'); syncEd(); }
['x', 'y', 's', 'o'].forEach(k => { const i = $$('ed' + k); i.oninput = () => { if (selId) { setLay(selId, { [k]: +i.value }); syncEd(); } }; i.onchange = saveCfg; });
$$('edreset1').onclick = () => { if (selId) { delete CFG.lay[selId]; applyLay(selId); saveCfg(); syncEd(); } };
$$('edresetall').onclick = () => { CFG.lay = {}; applyLayAll(); saveCfg(); syncEd(); };
$$('eddone').onclick = () => exitEdit();
$$('hud').addEventListener('pointerdown', e => { if (!editing) return; const t = e.target.closest('[data-lay]'); if (!t) return; e.stopPropagation(); e.preventDefault(); selectLay(t.id);
  const L = CFG.lay[t.id] || defLay(t.id); dragL = { id: t.id, pid: e.pointerId, px: e.clientX, py: e.clientY, x: L.x, y: L.y }; }, true);
$$('hud').addEventListener('click', e => { if (editing) { e.stopPropagation(); e.preventDefault(); } }, true);
window.addEventListener('pointermove', e => { if (!dragL || e.pointerId !== dragL.pid) return; setLay(dragL.id, { x: dragL.x + (e.clientX - dragL.px) / innerWidth * 100, y: dragL.y + (e.clientY - dragL.py) / innerHeight * 100 }); syncEd(); });
const dragEnd = e => { if (dragL && e.pointerId === dragL.pid) { dragL = null; saveCfg(); } }; window.addEventListener('pointerup', dragEnd); window.addEventListener('pointercancel', dragEnd);
function enterEdit() { togglePanel(false); editing = true; mouseFire = hudFire = false; JS.x = JS.y = 0; document.body.classList.add('editing'); $$('ctl').style.display = ''; $$('edbar').hidden = false; selectLay(selId || 'firebtn'); updMouse(); }
function exitEdit() { editing = false; dragL = null; document.body.classList.remove('editing'); $$('edbar').hidden = true; document.querySelectorAll('[data-lay].sel').forEach(x => x.classList.remove('sel')); saveCfg(); applyHud(); togglePanel(true); }
/* ---- mini map + bada map ---- */
const MAPR = 100, MAPN = 500, MINIR = 38;   // duniya -100..100 m;  mini map me aas-paas 38 m
let mapImg = null, mark = null;
const toPx = v => (v + MAPR) / (2 * MAPR) * MAPN;
function buildMapImg() {
  const c = document.createElement('canvas'); c.width = c.height = MAPN; const g = c.getContext('2d'), img = g.createImageData(MAPN, MAPN), step = 2 * MAPR / MAPN;
  for (let j = 0; j < MAPN; j++) for (let i = 0; i < MAPN; i++) { const x = -MAPR + (i + .5) * step, z = -MAPR + (j + .5) * step, h = H(x, z); let col;
    if (h < 0) { const dp = clamp(-h / 5, 0, 1); col = mix3([.30, .66, .72], [.09, .27, .45], dp); }
    else { const shade = clamp(1 + (H(x - 1.2, z - 1.2) - h) * -.22, .62, 1.3); col = terrColor(x, z, h, 1, .5).map(v => Math.pow(clamp(v, 0, 1), .85) * shade * 1.08); }
    const o = (j * MAPN + i) * 4; for (let k = 0; k < 3; k++) img.data[o + k] = clamp(col[k], 0, 1) * 255; img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0);
  const s = MAPN / (2 * MAPR);
  // raste
  g.lineCap = g.lineJoin = 'round';
  for (const [wd, color] of [[3.8, 'rgba(70,52,30,.2)'], [2.4, 'rgba(217,199,154,.38)']]) { g.strokeStyle = color; g.lineWidth = wd * s;
    g.beginPath(); g.arc(toPx(TEMP[0]), toPx(TEMP[1]), 47 * s, 0, 6.2832); g.stroke();
    for (const p of PATHS) { g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](toPx(q[0]), toPx(q[1]))); g.stroke(); } }
  // ped
  for (const q of COLS) if (q.hx === q.hz && q.hx <= .41 && q.y1 - q.y0 > 5.9) { g.fillStyle = 'rgba(22,66,24,.85)'; g.beginPath(); g.arc(toPx(q.x), toPx(q.z), 1.4 * s, 0, 6.2832); g.fill(); }
  // deewar
  const rect = (x, z, hx, hz, cs, sn, fill, line) => { g.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](toPx(x + a * hx * cs + b * hz * sn), toPx(z - a * hx * sn + b * hz * cs))); g.closePath(); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); } };
  for (const q of COLS) if (Math.max(q.hx, q.hz) > .9 && q.y1 > H(q.x, q.z) + .8) rect(q.x, q.z, q.hx, q.hz, q.c, q.s, '#a9a08c');
  // ghar
  for (const r of ROOMS) if (!r.name.startsWith('Gufaa')) rect(r.x, r.z, r.hx + .4, r.hz + .4, r.c, r.s, '#c8743c', '#4a2a14');
  return c; }
// jagah ke naam
function mapNames(g, s, rot) { g.font = '700 ' + s + 'px "Bahnschrift","Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = s / 4; g.strokeStyle = 'rgba(0,0,0,.65)'; g.fillStyle = '#fff';
  for (const [n, x, z] of LABELS) rot(x, z, (px, py) => { g.strokeText(n, px, py); g.fillText(n, px, py); }); }
// minimap: jagah ke naam. Paas ki jagah map par, door ki jagah kinare par (naam + doori) taaki hamesha dikhe
function miniNames(g, W0, h, rel) { const s = W0 * .05, m = W0 * .03, lim = h - W0 * .11, put = []; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const [n, x, z] of LABELS) { const p = rel(x, z), dx = p[0] - h, dy = p[1] - h, inside = Math.abs(dx) <= lim && Math.abs(dy) <= lim; let px = p[0], py = p[1], t = n, fs = s;
    if (inside) { if (Math.hypot(dx, dy) < W0 * .1) continue; }
    else { const f = Math.max(Math.abs(dx), Math.abs(dy)) / lim; px = h + dx / f; py = h + dy / f; t = n + ' ' + Math.round(Math.hypot(x - PL.x, z - PL.z)) + 'm'; fs = s * .86; }
    g.font = '800 ' + fs + 'px "Bahnschrift","Segoe UI",sans-serif'; const tw = g.measureText(t).width / 2 + m; px = clamp(px, tw, W0 - tw); py = clamp(py, fs, W0 - fs);
    for (let k = 0; k < 4; k++) { const hit = put.find(q => Math.abs(q[1] - py) < fs * 1.05 && Math.abs(q[0] - px) < q[2] + tw); if (!hit) break; py = clamp(py + (py < h ? 1 : -1) * fs * 1.1, fs, W0 - fs); } put.push([px, py, tw]);
    g.globalAlpha = inside ? 1 : .92; g.lineWidth = fs / 3.2; g.strokeStyle = 'rgba(0,0,0,.8)'; g.fillStyle = inside ? '#fff' : '#ffe27a'; g.strokeText(t, px, py); g.fillText(t, px, py); g.globalAlpha = 1; } }
function drawArrow(g, x, y, ang, s) { g.save(); g.translate(x, y); g.rotate(ang); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .75, s * .75); g.lineTo(0, s * .35); g.lineTo(-s * .75, s * .75); g.closePath();
  g.fillStyle = '#27e6e0'; g.strokeStyle = '#06323a'; g.lineWidth = s * .18; g.stroke(); g.fill(); g.restore(); }
function drawTorch(g, x, y, ang, len) { g.save(); g.translate(x, y); g.rotate(ang); const gr = g.createRadialGradient(0, 0, 0, 0, 0, len); gr.addColorStop(0, 'rgba(70,255,240,.7)'); gr.addColorStop(1, 'rgba(70,255,240,.06)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, len, -Math.PI / 2 - .55, -Math.PI / 2 + .55); g.closePath(); g.fill(); g.restore(); }
function drawPin(g, x, y, s) { g.save(); g.translate(x, y); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s * .3, -s * .7, -s * .75, -s, -s * .75, -s * 1.5); g.arc(0, -s * 1.5, s * .75, Math.PI, 0); g.bezierCurveTo(s * .75, -s, s * .3, -s * .7, 0, 0);
  g.fillStyle = '#ffd12e'; g.strokeStyle = '#4a3200'; g.lineWidth = s * .16; g.stroke(); g.fill(); g.beginPath(); g.arc(0, -s * 1.5, s * .28, 0, 6.2832); g.fillStyle = '#4a3200'; g.fill(); g.restore(); }
function fitCanvas(c) { const d = Math.min(2, window.devicePixelRatio || 1), n = Math.round(c.clientWidth * d); if (n && c.width !== n) c.width = c.height = n; return c.getContext('2d'); }
function updMap() {
  if (!mapImg) mapImg = buildMapImg();
  const mc = $$('minimap'), g = fitCanvas(mc), W0 = mc.width, h = W0 / 2, k = h / MINIR, yaw = cam.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw);
  // duniya -> mini map (camera ki disha hamesha upar)
  const rel = (x, z) => { const dx = x - PL.x, dz = z - PL.z; return [h + (dx * cs + dz * sn) * k, h + (-dx * sn + dz * cs) * k]; };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#174573'; g.fillRect(0, 0, W0, W0);
  g.save(); g.translate(h, h); g.rotate(-yaw); g.scale(k, k); g.translate(-PL.x, -PL.z); g.drawImage(mapImg, -MAPR, -MAPR, 2 * MAPR, 2 * MAPR); g.restore();
  miniNames(g, W0, h, rel); if (BR) brZoneMini(g, W0, h, k, rel);
  drawTorch(g, h, h, 0, h * .8); drawArrow(g, h, h, angd(PL.face, yaw), W0 * .062);
  { const p = rel(PL.x, PL.z - 500), a = Math.atan2(p[0] - h, h - p[1]), r = h - W0 * .07;        // N (uttar) kidhar hai
    g.font = '700 ' + W0 * .08 + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = r / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
    g.fillStyle = 'rgba(0,0,0,.65)'; g.beginPath(); g.arc(h + Math.sin(a) * m, h - Math.cos(a) * m, W0 * .052, 0, 6.2832); g.fill(); g.fillStyle = '#fff'; g.fillText('N', h + Math.sin(a) * m, h - Math.cos(a) * m + W0 * .005); }
  if (mark) { let [x, y] = rel(mark.x, mark.z); const dx = x - h, dy = y - h, lim = h - W0 * .09, f = Math.max(Math.abs(dx), Math.abs(dy)) / lim, far = f > 1;
    if (far) { x = h + dx / f; y = h + dy / f; }
    g.strokeStyle = 'rgba(255,209,46,.9)'; g.lineWidth = W0 * .01; g.setLineDash([W0 * .03, W0 * .02]); g.beginPath(); g.moveTo(h, h); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
    drawPin(g, x, y + (far ? W0 * .055 : 0), W0 * .05);
    const t = Math.round(Math.hypot(mark.x - PL.x, mark.z - PL.z)) + ' m'; g.font = '700 ' + W0 * .08 + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineWidth = W0 * .02; g.strokeStyle = '#000'; g.fillStyle = '#ffd12e'; g.strokeText(t, h, W0 - W0 * .14); g.fillText(t, h, W0 - W0 * .14); }
  if (!$$('bigmap').hidden) drawBig(); }
function drawBig() {
  const c = $$('bigcv'), g = fitCanvas(c), n = c.width, k = n / (2 * MAPR), P2 = (x, z) => [(x + MAPR) * k, (z + MAPR) * k];
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(mapImg, 0, 0, n, n);
  mapNames(g, n * .027, (x, z, put) => { const p = P2(x, z); put(p[0], p[1]); });
  if (BR) brZoneBig(g, n, k, P2);
  const [px, py] = P2(PL.x, PL.z); drawTorch(g, px, py, cam.yaw, n * .11); drawArrow(g, px, py, PL.face, n * .024);
  if (mark) { const [mx, my] = P2(mark.x, mark.z); g.strokeStyle = '#ffd12e'; g.lineWidth = n * .004; g.setLineDash([n * .014, n * .01]); g.beginPath(); g.moveTo(px, py); g.lineTo(mx, my); g.stroke(); g.setLineDash([]); drawPin(g, mx, my, n * .022); }
  $$('mapinfo').textContent = mark ? 'Mark: ' + Math.round(Math.hypot(mark.x - PL.x, mark.z - PL.z)) + ' m away' : 'Tap anywhere on the map to set a mark';
  $$('mapclear').disabled = !mark; }
function toggleMap(force) { const m = $$('bigmap'), open = force !== undefined ? force : m.hidden; m.hidden = !open;
  if (open) { toggleBag(false); releaseMouse(); mouseFire = hudFire = false; updMap(); } updMouse(); }
$$('minimap').addEventListener('click', () => toggleMap());
$$('bigcv').addEventListener('pointerdown', e => { const r = e.currentTarget.getBoundingClientRect(); mark = { x: (e.clientX - r.left) / r.width * 2 * MAPR - MAPR, z: (e.clientY - r.top) / r.height * 2 * MAPR - MAPR }; updMap(); });
$$('mapclear').onclick = e => { e.currentTarget.blur(); mark = null; updMap(); };
$$('mapclose').onclick = () => toggleMap(false);
/* ---- full screen ---- */
function toggleFull() { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => toast('Could not enter full screen')); }
$$('fullbtn').onclick = e => { e.currentTarget.blur(); toggleFull(); };
document.addEventListener('fullscreenchange', () => { $$('fullbtn').classList.toggle('on', !!document.fullscreenElement); rsz = true; resize(); });
/* ---- settings panel ---- */
const helpBox = t => el('div', 'note', t);
function sliderRow(label, key, mn, mx, st, help) { const wrap = document.createDocumentFragment(), row = el('label', 'row'), v = el('b'), inp = el('input'); inp.type = 'range'; inp.min = mn; inp.max = mx; inp.step = st; inp.value = CFG[key]; const show = () => { v.textContent = (+CFG[key]).toFixed(2); }; show();
  inp.oninput = () => { CFG[key] = +inp.value; show(); saveCfg(); applyHud(); }; row.append(el('span', '', label), v, inp); wrap.append(row); if (help) { const q = el('button', 'qm', '?'); q.type = 'button'; const h = el('div', 'help', help); h.hidden = true; q.onclick = e => { e.preventDefault(); h.hidden = !h.hidden; q.classList.toggle('on', !h.hidden); }; row.firstChild.append(q); wrap.append(h); } return wrap; }
function toggleRow(label, key, after, help) { const wrap = document.createDocumentFragment(), row = el('div', 'row tg'), b = el('button', 'sw'); const show = () => { b.textContent = CFG[key] ? 'ON' : 'OFF'; b.classList.toggle('on', !!CFG[key]); }; show();
  b.onclick = () => { CFG[key] = !CFG[key]; saveCfg(); show(); if (after) after(); applyHud(); }; const lab = el('span', '', label); row.append(lab, b); wrap.append(row);
  if (help) { const q = el('button', 'qm', '?'); q.type = 'button'; q.setAttribute('aria-label', 'What is this?'); const h = el('div', 'help', help); h.hidden = true; q.onclick = () => { h.hidden = !h.hidden; q.classList.toggle('on', !h.hidden); }; lab.append(q); wrap.append(h); } return wrap; }
const TABS = [['Basic', b => { b.append(toggleRow('Third person view', 'third', () => { CAMV.k = 1; syncUI(); }, 'ON = camera behind the soldier (3rd person). OFF = you see through the soldier\'s eyes (1st person). Shortcut: V.'), toggleRow('Invert look (Y axis)', 'invert', null, 'ON = dragging up looks down, like a flight stick. OFF = dragging up looks up.'), sliderRow('FOV (degree)', 'fov', 50, 100, 1, 'Field of view. A higher number shows more of the world around you but makes things look smaller.')); }],
  ['Sensitivity', b => { b.append(sliderRow('Camera sensitivity (3rd person)', 'sens', .3, 3, .05, 'How fast the camera turns in 3rd person view.'), sliderRow('Camera sensitivity (1st person)', 'sens1', .3, 3, .05, 'How fast the camera turns in 1st person view.'), sliderRow('Sensitivity while firing', 'sensF', .3, 1.2, .05, 'Camera speed multiplier while you hold Fire. Lower = steadier aim.'), sliderRow('Scope sensitivity: No scope', 'sensNo', .2, 2, .05, 'Turn speed when aiming down sights without a scope.'), sliderRow('Scope sensitivity: Red dot', 'sensRed', .2, 2, .05, 'Turn speed when aiming with the Red dot scope.'), sliderRow('Scope sensitivity: 3x', 'sens3x', .2, 2, .05, 'Turn speed when aiming with the 3x scope.')); }],
  ['Aim', xhTab],
  ['Controls', b => { const eb = el('button', 'kbtn wide', 'Layout (Size / Location)'); eb.onclick = enterEdit; const rl = el('button', 'kbtn wide', 'Reset Layout'); rl.onclick = () => { CFG.lay = {}; applyLayAll(); saveCfg(); toast('Layout reset'); };
    b.append(toggleRow('Show on-screen buttons', 'hud', null, 'ON = touch buttons are visible on the screen. Turn OFF if you play with keyboard and mouse.'), toggleRow('Floating joystick', 'joyFloat', null, 'ON = the joystick appears wherever you touch on the left half of the screen. OFF = it stays fixed in one place.'), sliderRow('All buttons size', 'hudS', .7, 1.4, .05, 'Makes every on-screen button bigger or smaller together. Use Layout to resize one button.'), sliderRow('All buttons transparency', 'hudO', .4, 1, .05, 'Opacity of every button together. A button whose opacity you set in Layout ignores this.'), eb, rl,
      helpBox('Layout lets you drag each button anywhere and change its Size and Opacity (Joystick, Fire, Jump, Reload, Gun exchange, Scope, Crouch, Prone, Run, Fist, Medkit, Weapon panel, Health bar and more). Gun exchange (key O) equips your previous gun. If you had nothing equipped before, it does nothing.')); }],
  ['Keymap', b => { const g = el('div', 'kmap'); for (const a in DEFKM) { const row = el('div', 'krow'), bt = el('button', 'kbtn', binding === a ? 'Press a key...' : keyLabel(CFG.km[a])); bt.onclick = () => { binding = a; buildPanel(); }; row.append(el('span', '', LABELN[a]), bt); g.appendChild(row); }
    const r = el('button', 'kbtn wide', 'Reset Keymap'); r.onclick = () => { CFG.km = Object.assign({}, DEFKM); saveCfg(); buildPanel(); }; b.append(g, r, el('div', 'note', 'Fixed keys: Shift = sprint (hold), Left-click = fire, Q / Tab = release cursor, Arrow keys = look, T = top view, Y = random teleport, U = practice range, 4 = next spot.')); }],
  ['Graphics', b => {
    const seg = (label, key, opts, after, help) => { const wrap = document.createDocumentFragment(), row = el('div', 'row'), lab = el('span', '', label), box = el('div'); box.style.cssText = 'grid-column:1/3;display:flex;gap:6px;flex-wrap:wrap';
      opts.forEach(([v, t]) => { const x = el('button', 'sw' + (CFG[key] === v ? ' on' : ''), t); x.type = 'button'; x.onclick = () => { CFG[key] = v; saveCfg(); if (after) after(v); buildPanel(); }; box.append(x); });
      row.append(lab, box); wrap.append(row); if (help) wrap.append(el('div', 'help', help)); return wrap; };
    b.append(seg('Graphics quality', 'gq', [['auto', 'Auto'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High']], q => { if (aaFor(q) !== AA_ON) { toast('Applying anti-aliasing...'); setTimeout(() => { const qs = new URLSearchParams(location.search); qs.delete('play'); qs.delete('layout'); location.replace(location.pathname + (qs.toString() ? '?' + qs : '')); }, 350); } else { pfSlow = 0; pfChange = performance.now(); initGfx(); toast('Graphics: ' + q.toUpperCase()); } },
      'Auto starts at the best level for your device and lowers itself if the game gets slow. Pick Low if your phone lags. Lower quality = smaller resolution, no/soft shadows, simpler sky and ground, shorter view distance.'),
      seg('FPS limit', 'fpsCap', [[30, '30'], [45, '45'], [60, '60'], [0, 'Max']], null, '30 saves battery and heat on weak phones. 60 is smooth. Max = as high as your screen allows.'),
      toggleRow('Disable shadows', 'shOff', () => applyGfx(GFX.tn, GFX.res), 'ON = no shadows at all. This gives a big speed boost on weak phones.'),
      toggleRow('Show FPS', 'showFps', () => { if (!CFG.showFps) fpsEl.style.display = 'none'; }, 'Shows the frame rate, quality level and resolution at the top of the screen.'),
      helpBox('Now: ' + GFX.tn.toUpperCase() + (GFX.auto ? ' (auto)' : '') + ', resolution ' + Math.round(GFX.res * 100) + '%, shadows ' + (GFX.sh ? 'on' : 'off') + '.'));
  }],
  ['Audio', b => { b.append(sliderRow('Volume', 'vol', 0, 1, .05, 'Master volume for all game sounds.')); }],
  ['Test', b => { const g = el('div', 'tbtns'); SPOTS.forEach(s => { const x = el('button', 'kbtn', s[0]); x.onclick = () => { s[1](); togglePanel(); }; g.appendChild(x); });
    const a = el('button', 'kbtn', 'Random teleport'); a.onclick = () => { randomTeleport(); togglePanel(); }; const c = el('button', 'kbtn', 'Nearest loot'); c.onclick = () => { let bl = null, bd = 1e9; for (const L of LOOT) if (!L.got) { const d = Math.hypot(L.x - PL.x, L.z - PL.z); if (d < bd) { bd = d; bl = L; } } if (bl) { const sp = findSpot(bl.x + 1.2, bl.z, bl.y + .5); if (sp) place(sp[0], sp[1], sp[2], Math.atan2(bl.x - sp[0], -(bl.z - sp[1])), 'Loot'); } togglePanel(); };
    const t = el('button', 'kbtn', 'Top view'); t.onclick = () => { toggleTop(); togglePanel(); }; if (!BR) g.append(a, c, t); b.append(g, el('div', 'note', 'These are only for testing. In a normal game you spawn at a random spot.')); }]];
function buildPanel() { const tb = $$('tabs'), body = $$('tabbody'); tb.textContent = ''; body.textContent = '';
  TABS.forEach(([n], i) => { const b = el('button', 'tab' + (i === panelTab ? ' on' : ''), n); b.onclick = () => { panelTab = i; binding = null; buildPanel(); }; tb.appendChild(b); }); TABS[panelTab][1](body); }
function resetInput() { mouseFire = hudFire = false; lookId = null; JS.x = JS.y = 0; for (const k in keys) keys[k] = false; joyReset(); }
function togglePanel(force) { const p = $$('panel'); p.hidden = force !== undefined ? !force : !p.hidden; resetInput(); if (!p.hidden) { toggleBag(false); $$('bigmap').hidden = true; setRun(false); releaseMouse(); buildPanel(); } updMouse(); }
$$('resetcfg').onclick = () => { Object.assign(CFG, { sens: 1, sens1: 1, sensF: .75, sensNo: 1, sensRed: 1, sens3x: 1, xhStyle: 0, xhColor: 0, fov: 70, third: true, invert: false, autorun: false, vol: .6, hudS: 1, hudO: .85, hud: true, joyFloat: true, lay: {} }); CFG.km = Object.assign({}, DEFKM); saveCfg(); applyHud(); syncUI(); buildPanel(); };
/* ---- HUD refresh ---- */
let hsc = '';
function hudFast() { const hp = Math.max(0, Math.round(PL.hp)), nm = W.near ? LOOTN[W.near.t] : '', armed = W.has && W.out, s = [hp, PL.med, W.has, W.out, W.sel, INV.big.join(), INV.pis, W.scope, SW.on ? SW.to : -1, W.ads, W.mag, AMMO.join(), W.reload > 0, W.med > 0, runLock, nm, PL.st, CFG.third].join('|');
  if (s !== hsc) { hsc = s; $$('hpfill').style.width = hp + '%'; $$('hpfill').style.background = hp > 60 ? '#5fd35f' : hp > 30 ? '#e6c437' : '#e5533d'; $$('hptxt').textContent = hp + ' HP'; $$('medcnt').textContent = PL.med; $$('medbtn').classList.toggle('busy', W.med > 0);
    const gd = GUN[W.sel]; $$('wname').textContent = armed ? gd.name : 'FIST'; $$('ammo').textContent = armed ? (W.reload > 0 ? 'RELOAD...' : W.mag + ' / ' + (BR ? AMMO[W.sel] : '∞')) : (BR ? '-' : '∞');
    $$('wuse').setAttribute('href', armed ? GICON[W.sel] : '#ic-fist');
    { const L = slotList(); for (let k = 0; k < 3; k++) { const it = L[k], e = $$('slot' + k); e.classList.remove('on'); e.classList.toggle('empty', it === undefined); e.querySelector('use').setAttribute('href', it === undefined ? '#ic-ak' : it === 'f' ? '#ic-fist' : GICON[it]); } }
    if (bagOpen) renderBag();
    for (let i = 0; i < 3; i++) $$('sc' + i).classList.toggle('on', (SW.on ? SW.to : W.scope) === i); $$('adsbtn').classList.toggle('on', W.ads);
    $$('runbtn').classList.toggle('on', runLock); $$('crouchbtn').classList.toggle('on', PL.st === 1); $$('pronebtn').classList.toggle('on', PL.st === 2);
    const lp = $$('lootp'); lp.style.display = nm ? 'flex' : 'none'; lp.firstChild.textContent = 'LOOT ' + nm + ' '; }
  const sp = clamp(PL.speed / CFG.run, 0, 1) * 10 + W.kick * 10 + (PL.air ? 8 : 0); $$('xh').style.setProperty('--g', (7 + sp) + 'px'); $$('xh').style.display = (mode === 'walk' && W.has && W.out && !(W.adsK > .5)) ? 'block' : 'none'; }
function hudSlow() { const r = roomAt(), t = (r || placeName()); if (t !== lastLoc) { lastLoc = t; $$('loc').textContent = (r ? 'Inside: ' : 'Here: ') + t; } }
/* ================= BATTLE ROYALE : Mandir Khandhar main mode (25 players = you + 24 AI bots) =================
   Only active when the page is opened with ?mode=main. Training mode never runs any of this code. */
const BOTS = [], PLA = { player: true, name: 'You' };
const BRS = { t: 0, alive: 1 + BR_N, kills: 0, over: false, won: false, rank: 0, hudT: 0, feed: [], zoneTick: 0 };
const rr = (a, b) => a + Math.random() * (b - a), gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / .5;
const BOT_NAMES = ['Rudra', 'Veer', 'Kabir', 'Arjun', 'Bhima', 'Karan', 'Vikram', 'Raja', 'Shera', 'Naga', 'Yodha', 'Dhruv', 'Tej', 'Agni', 'Vayu', 'Kaal', 'Rana', 'Sultan', 'Bajrang', 'Zorawar', 'Baaz', 'Cheeta', 'Toofan', 'Sher'];
const TIERN = ['EASY', 'MEDIUM', 'PRO'];
const TIERC = [{ body: [.5, .46, .3], vest: [.62, .56, .34], helm: [.55, .5, .3] }, { body: [.22, .3, .46], vest: [.18, .24, .4], helm: [.2, .26, .4] }, { body: [.36, .1, .1], vest: [.22, .08, .08], helm: [.15, .05, .05] }];
const dimsOf = st => st === 0 ? [1.25, 1.4] : st === 1 ? [.95, 1.08] : [.3, .3];   // [body height, head centre height]

/* ---- ray vs a standing soldier (body cylinder + head sphere) ---- */
function rayActor(o, d, maxT, ax, ay, az, st) { let best = null; const [bh, hy] = dimsOf(st), ox = o[0] - ax, oy = o[1] - ay, oz = o[2] - az;
  { const cy = oy - hy, b = ox * d[0] + cy * d[1] + oz * d[2], c = ox * ox + cy * cy + oz * oz - HEADR * HEADR, di = b * b - c; if (di >= 0) { const t = -b - Math.sqrt(di); if (t > 0 && t < maxT) best = { t, head: true }; } }
  const a = d[0] * d[0] + d[2] * d[2]; if (a > 1e-8) { const b = ox * d[0] + oz * d[2], c = ox * ox + oz * oz - BODYR * BODYR, di = b * b - a * c; if (di >= 0) { const t = (-b - Math.sqrt(di)) / a, y = oy + d[1] * t; if (t > 0 && t < maxT && y > -.02 && y < bh && (!best || t < best.t)) best = { t, head: false }; } }
  return best; }
function rayBots(o, d, maxT) { let best = null;
  for (const B of BOTS) { if (B.dead) continue; const h = rayActor(o, d, best ? best.t : maxT, B.x, B.y, B.z, B.crouch ? 1 : 0); if (h && (!best || h.t < best.t)) best = { t: h.t, B, head: h.head }; }
  return best; }

/* ---- bots ---- */
function botMove(B, wx, wz, sp) {
  const rad = RAD(), ph = CFG.h * (B.crouch ? .78 : 1), dist = sp * dt, n = Math.max(1, Math.ceil(dist / .1)), seg = dist / n, rise = seg * 1.35 + .03; let moved = 0;
  for (let i = 0; i < n; i++) { const nx = B.x + wx * seg, nz = B.z + wz * seg;
    if (!blockedAt(nx, nz, B.y, ph, rad, rise, STEP)) { B.x = nx; B.z = nz; moved += seg; } else if (!blockedAt(nx, B.z, B.y, ph, rad, rise, STEP)) { B.x = nx; moved += seg * Math.abs(wx); } else if (!blockedAt(B.x, nz, B.y, ph, rad, rise, STEP)) { B.z = nz; moved += seg * Math.abs(wz); } else break; }
  const g = groundY(B.x, B.z, B.y, STEP); if (g > -1e8) B.y = g < B.y ? Math.max(g, B.y - 10 * dt) : g;
  return moved; }
function makeBots() {
  const lv = []; for (let i = 0; i < 8; i++) lv.push(1 + (Math.random() * 15 | 0)); for (let i = 0; i < 10; i++) lv.push(16 + (Math.random() * 26 | 0)); for (let i = 0; i < 6; i++) lv.push(42 + (Math.random() * 19 | 0));
  for (let i = lv.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [lv[i], lv[j]] = [lv[j], lv[i]]; }
  const names = BOT_NAMES.slice().sort(() => Math.random() - .5), used = [[PL.x, PL.z, 50]];
  for (let i = 0; i < BR_N; i++) {
    const L = lv[i], s = (L - 1) / 59, tier = L < 16 ? 0 : L < 42 ? 1 : 2; let sp = null;
    for (let t = 0; t < 400 && !sp; t++) { let cx, cz, hint;
      if (Math.random() < .22 && ROOMS.length) { const r = ROOMS[Math.random() * ROOMS.length | 0]; cx = r.x; cz = r.z; hint = r.y0 + .5; }
      else { cx = rr(-88, 88); cz = rr(-88, 88); if (inUG(cx, cz)) continue; const h = H(cx, cz); if (h < 1.2) continue; hint = h + .5; }
      const q = findSpot(cx, cz, hint); if (!q) continue; if (used.some(u => Math.hypot(u[0] - q[0], u[1] - q[1]) < (u[2] || 17))) continue; sp = q; }
    if (!sp) { sp = findSpot(rr(-60, 60), rr(-60, 60), 3) || [0, 46, groundY(0, 46, H(0, 46) + .5, STEP)]; }
    used.push([sp[0], sp[1], 17]);
    const gun = tier === 0 ? (Math.random() < .55 ? 2 : 0) : tier === 1 ? (Math.random() < .12 ? 1 : 0) : (Math.random() < .35 ? 1 : 0);
    const lab = document.createElement('div'); lab.className = 'dlab'; lab.innerHTML = '<span></span><i><b></b></i>'; document.body.appendChild(lab);
    BOTS.push({ id: i, name: names[i], lvl: L, s, tier, hp: 100, x: sp[0], y: sp[2], z: sp[1], yaw: Math.random() * 6.283, ph: Math.random() * 6, amp: 0, sp: 0, crouch: 0, gun,
      walk: 1.7 + 1.6 * s, run: 3.4 + 2.2 * s, sight: 24 + 46 * s, react: 1.25 - 1.0 * s, err: (8.5 - 6.1 * s) * Math.PI / 180, dm: .4 + .25 * s, hs: tier === 2 ? .22 : tier === 1 ? .08 : .02, turn: 3 + 7 * s,
      cd: 1, rt: 0, bs: 0, burstN: 3, dead: false, fall: 0, hit: 0, flash: 0, hurtT: 0, scanT: Math.random() * .3, tgt: null, vis: false, lost: 9, lk: null, wp: null, wpT: 0, idle: Math.random() * 2, stk: 0, det: 0, detDir: 1,
      strafe: 1, strT: 0, crT: 0, med: tier === 2 ? 2 : tier === 1 ? 1 : 0, heal: 0, alert: 0, kills: 0, outZ: false, lab }); }
}
function botWp(B) {
  const inNext = Math.hypot(B.x - Z.nx, B.z - Z.nz) < Z.nr - 4, goZone = !inNext && (Z.st !== 'wait' || B.outZ || Z.t < 20) || B.outZ;
  for (let t = 0; t < 8; t++) { let px, pz;
    if (goZone) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * Math.max(2, Z.nr * .8); px = Z.nx + Math.cos(a) * r; pz = Z.nz + Math.sin(a) * r; }
    else { const a = Math.random() * 6.283, r = rr(10, 34), pull = .25, cxn = Z.cx - B.x, czn = Z.cz - B.z, cl = Math.hypot(cxn, czn) || 1; px = B.x + Math.cos(a) * r + cxn / cl * 8 * pull * (cl > Z.r * .5 ? 1 : 0); pz = B.z + Math.sin(a) * r + czn / cl * 8 * pull * (cl > Z.r * .5 ? 1 : 0); }
    if (Math.abs(px) > 94 || Math.abs(pz) > 94) continue; if (!inUG(px, pz) && H(px, pz) < .6) continue; B.wp = [px, pz]; B.wpT = 14; return; }
  B.wp = [B.x + rr(-15, 15), B.z + rr(-15, 15)]; B.wpT = 8; }
function scanBot(B) {
  const eye = [B.x, B.y + (B.crouch ? 1.0 : 1.35), B.z], vis = []; let best = null, bd = 1e9, cur = false;
  const cand = []; if (!BRS.over) cand.push(PLA); for (const C of BOTS) if (C !== B && !C.dead) cand.push(C);
  for (const C of cand) { const cx = C.player ? PL.x : C.x, cy = C.player ? PL.y : C.y, cz = C.player ? PL.z : C.z, dx = cx - B.x, dz = cz - B.z, d = Math.hypot(dx, dz), st = C.player ? PL.st : (C.crouch ? 1 : 0);
    let rng = B.sight * (st === 2 ? .55 : st === 1 ? .8 : 1) * (C.player ? 1 : .65); if (d > rng) continue;
    if (d > 12 && C !== B.tgt && !(B.hurtT > 0) && Math.abs(angd(Math.atan2(dx, dz), B.yaw)) > 1.25) continue;
    const tp = [cx, cy + (st === 2 ? .3 : st === 1 ? .8 : 1.05), cz], dd = Math.hypot(tp[0] - eye[0], tp[1] - eye[1], tp[2] - eye[2]) || 1, dir = [(tp[0] - eye[0]) / dd, (tp[1] - eye[1]) / dd, (tp[2] - eye[2]) / dd];
    if (rayHit(eye, dir, dd - .5)) continue; if (C === B.tgt) cur = true; if (d < bd) { bd = d; best = C; } }
  if (cur) best = B.tgt;
  if (best) { if (B.tgt !== best) { B.tgt = best; B.rt = B.react * rr(.8, 1.2); B.bs = 0; } B.vis = true; B.lost = 0; B.lk = best.player ? [PL.x, PL.z] : [best.x, best.z]; } else B.vis = false; }
function brNoise(x, z, r, src) { for (const B of BOTS) { if (B.dead || B === src || B.vis || B.heal > 0) continue; const d = Math.hypot(B.x - x, B.z - z), hr = r * (B.tier === 0 ? .5 : B.tier === 1 ? .8 : 1); if (d < hr && d > 6 && Math.random() < .5 + .4 * B.s) { B.wp = [x + rr(-6, 6), z + rr(-6, 6)]; B.wpT = 10; B.alert = 4; B.idle = 0; } } }
function botShoot(B, C) {
  const G = GUN[B.gun], o = [B.x, B.y + (B.crouch ? 1.0 : 1.3), B.z], tx = C.player ? PL.x : C.x, ty = C.player ? PL.y : C.y, tz = C.player ? PL.z : C.z, st = C.player ? PL.st : (C.crouch ? 1 : 0);
  const head = Math.random() < B.hs && st !== 2, tp = [tx, ty + (head ? dimsOf(st)[1] : st === 2 ? .3 : st === 1 ? .65 : .95), tz];
  let dx = tp[0] - o[0], dy = tp[1] - o[1], dz = tp[2] - o[2]; const dist = Math.hypot(dx, dy, dz) || 1; dx /= dist; dy /= dist; dz /= dist;
  const mv = C.player ? clamp(PL.speed / 4, 0, 1) : clamp((C.sp || 0) / 4, 0, 1), er = B.err * (1 + mv * .8) * (G.name === 'SNIPER' ? .55 : 1), e1 = gauss() * er, e2 = gauss() * er * .6, hl = Math.hypot(dx, dz) || 1, rx = dz / hl, rz = -dx / hl;
  let d = [dx + rx * e1, dy + e2, dz + rz * e1]; const dl = Math.hypot(d[0], d[1], d[2]); d = [d[0] / dl, d[1] / dl, d[2] / dl];
  const range = G.name === 'SNIPER' ? 130 : G.pist ? 45 : 80, wall = rayHit(o, d, range), tw = wall ? wall.t : range; let best = null;
  const acts = [PLA].concat(BOTS.filter(b => b !== B && !b.dead)); if (BRS.over) acts.shift();
  for (const A of acts) { const ax = A.player ? PL.x : A.x, ay = A.player ? PL.y : A.y, az = A.player ? PL.z : A.z, h = rayActor(o, d, best ? best.t : tw, ax, ay, az, A.player ? PL.st : (A.crouch ? 1 : 0)); if (h && (!best || h.t < best.t)) best = { t: h.t, head: h.head, A }; }
  const tt = best ? best.t : wall ? wall.t : range, end = [o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt], mz = [o[0] + dx * .9, o[1] - .12, o[2] + dz * .9];
  TRACERS.push({ a: mz, b: end, t: 0 }); B.flash = .05;
  if (best) { const dmg = Math.round(G.dmg * B.dm * (best.head ? 1.4 : 1)); if (best.A.player) hurt(dmg, B); else botDamage(best.A, Math.max(1, Math.round(dmg * .55)), best.head, end, B); }
  else if (wall) for (let i = 0; i < 3; i++) SPARKS.push({ p: wall.p.slice(), v: [(Math.random() - .5) * 3, Math.random() * 3 + 1, (Math.random() - .5) * 3], t: 0, life: .3 });
  const pd = Math.hypot(B.x - PL.x, B.z - PL.z), vol = clamp(1 - pd / 85, 0, 1) * .55; if (vol > .04) sfx(G.snd, vol);
  brNoise(B.x, B.z, 45, B);
  const burst = G.name === 'SNIPER' ? 1 : G.pist ? 2 : B.burstN; B.cd = G.cd * (G.name === 'SNIPER' ? 1.5 : 2.3 - 1.1 * B.s);
  if (++B.bs >= burst) { B.bs = 0; B.burstN = 3 + (Math.random() * 4 | 0); B.cd += (.3 + (1 - B.s) * .9) * rr(.7, 1.3) + (G.name === 'SNIPER' ? .6 : 0); } }
function botDamage(B, dmg, head, p, by) {
  if (B.dead) return; B.hp -= dmg; B.hit = .15; B.hurtT = 3; B.heal = 0;
  if (by && by !== B && !(B.vis && B.tgt && !B.tgt.dead)) { B.tgt = by; B.rt = Math.min(B.rt, .25 + (1 - B.s) * .5); B.vis = false; B.lost = 0; B.lk = by.player ? [PL.x, PL.z] : [by.x, by.z]; }
  const kill = B.hp <= 0;
  if (by && by.player) { const e = document.createElement('div'); e.className = 'dn' + (head ? ' hs' : ''); e.textContent = (head ? 'HEADSHOT ' : '') + dmg + (kill ? ' ☠' : ''); document.body.appendChild(e); DMGN.push({ p: p.slice(), born: time, el: e });
    const hm = $$('hitm'); hm.classList.toggle('k', head || kill); hm.style.opacity = 1; hitT = .14; sfx(kill ? 'kill' : 'hit'); }
  for (let i = 0; i < 5; i++) SPARKS.push({ p: p.slice(), v: [(Math.random() - .5) * 3, Math.random() * 2 + .5, (Math.random() - .5) * 3], t: 0, life: .3 });
  if (kill) botKill(B, by); }
function botKill(B, by) {
  B.dead = true; B.hp = 0; B.fall = 0; B.lab.style.display = 'none'; BRS.alive--;
  const who = by ? (by.player ? 'You' : by.name) : 'The zone'; if (by && by.player) { BRS.kills++; toast('Eliminated ' + B.name + ' (Lv ' + B.lvl + ')'); } else if (by && !by.player) by.kills++;
  brFeed(who + ' eliminated ' + B.name, by && by.player); brCheckWin(); }
function botTick(B, grace) {
  B.hit = Math.max(0, B.hit - dt); B.flash = Math.max(0, B.flash - dt);
  if (B.dead) { B.fall = Math.min(1, B.fall + dt * 3.5); return; }
  B.cd -= dt; B.hurtT -= dt; B.alert -= dt; B.outZ = Math.hypot(B.x - Z.cx, B.z - Z.cz) > Z.r - 2;
  if (B.heal > 0) { B.heal -= dt; B.sp = 0; B.amp += (0 - B.amp) * Math.min(1, dt * 8); if (B.heal <= 0) B.hp = Math.min(100, B.hp + 50); return; }
  B.scanT -= dt; if (B.scanT <= 0) { B.scanT = .2 + Math.random() * .1; if (grace) { B.tgt = null; B.vis = false; } else scanBot(B); }
  if (!B.vis) B.lost += dt; if (B.tgt && (B.tgt.dead || BRS.over && B.tgt.player || B.lost > 5)) { B.tgt = null; B.vis = false; }
  let wx = 0, wz = 0, spd = 0; const G = GUN[B.gun], sn = G.name === 'SNIPER';
  if (B.tgt) {
    const tg = B.tgt, tx = tg.player ? PL.x : tg.x, tz = tg.player ? PL.z : tg.z, dx = tx - B.x, dz = tz - B.z, dist = Math.hypot(dx, dz) || 1, want = Math.atan2(dx, dz);
    B.yaw = lerpAng(B.yaw, want, 1 - Math.exp(-B.turn * dt)); B.rt -= dt;
    const fx = dx / dist, fz = dz / dist, rxv = fz, rzv = -fx, ideal = sn ? 55 : G.pist ? 14 : B.tier === 2 ? 18 : B.tier === 1 ? 24 : 30;
    if (!B.vis) { if (B.lk) { const ld = Math.hypot(B.lk[0] - B.x, B.lk[1] - B.z); if (ld > 2.5) { wx = (B.lk[0] - B.x) / ld; wz = (B.lk[1] - B.z) / ld; spd = B.run * (B.tier === 0 ? .6 : 1); } } B.crouch = 0; }
    else {
      let fw = 0, sd = 0; B.strT -= dt; if (B.strT <= 0) { B.strT = B.tier === 2 ? rr(.5, 1.3) : rr(1, 2.4); B.strafe = Math.random() < .5 ? -1 : 1; }
      if (dist > ideal * 1.4) fw = 1; else if (dist < ideal * .55 && B.tier > 0) fw = -.7;
      if (B.tier === 1) sd = B.strafe * .6; else if (B.tier === 2) sd = B.strafe;
      B.crT -= dt; if (B.crT <= 0) { B.crT = rr(1.1, 2.6); B.crouch = (B.tier === 2 && Math.random() < .5) || B.hp < 35 ? 1 : 0; } if (B.tier < 2 && B.hp >= 35) B.crouch = 0;
      let mx = fx * fw + rxv * sd, mz = fz * fw + rzv * sd; const ml = Math.hypot(mx, mz);
      if (ml > .05) { wx = mx / ml; wz = mz / ml; spd = (B.crouch ? 1.4 : (fw > 0 && B.tier > 0 ? B.run : B.walk * (B.tier === 2 ? 1.25 : 1))) * Math.min(1, ml); }
      if (B.rt <= 0 && B.cd <= 0 && dist <= (sn ? 130 : G.pist ? 45 : 80)) botShoot(B, tg); }
  } else {
    B.crouch = 0; B.wpT -= dt;
    if (B.hp < 45 && B.med > 0 && B.hurtT < -2 && !B.outZ) { B.med--; B.heal = 2.5; return; }
    if (B.idle > 0) B.idle -= dt;
    else { if (!B.wp || B.wpT <= 0) botWp(B); const dx = B.wp[0] - B.x, dz = B.wp[1] - B.z, d = Math.hypot(dx, dz);
      if (d < 1.8) { B.wp = null; B.idle = rr(.6, 3.5) * (B.outZ ? 0 : 1); }
      else { wx = dx / d; wz = dz / d; spd = (B.outZ || B.alert > 0 || Z.st === 'shrink' ? B.run : B.walk * (B.tier === 2 ? 1.2 : 1)); } } }
  if (B.det > 0) { B.det -= dt; const a = B.detDir * 1.35, c = Math.cos(a), s = Math.sin(a), nx = wx * c - wz * s, nz = wx * s + wz * c; wx = nx; wz = nz; if (!spd) spd = B.walk; }
  let moved = 0; if (spd > 0) { moved = botMove(B, wx, wz, spd); if (!B.tgt || !B.vis) B.yaw = lerpAng(B.yaw, Math.atan2(wx, wz), 1 - Math.exp(-8 * dt));
    if (moved < spd * dt * .3) { B.stk += dt; if (B.stk > .8) { B.stk = 0; B.det = rr(.7, 1.4); B.detDir = Math.random() < .5 ? -1 : 1; if (!B.tgt) B.wp = null; } } else B.stk = Math.max(0, B.stk - dt * 2); }
  B.sp += ((moved / Math.max(dt, .001)) - B.sp) * Math.min(1, dt * 10); B.amp += (clamp(B.sp / 4.5, 0, 1) - B.amp) * Math.min(1, dt * 8); B.ph += B.sp * dt * 2.7; }

/* ---- safe zone ---- */
const ZPH = [{ r: 75, w: 35, s: 28, d: 1 }, { r: 52, w: 30, s: 24, d: 2 }, { r: 34, w: 26, s: 20, d: 4 }, { r: 20, w: 22, s: 16, d: 7 }, { r: 10, w: 18, s: 12, d: 11 }, { r: 3, w: 14, s: 10, d: 16 }];
const Z = { cx: 0, cz: 0, r: 105, nx: 0, nz: 0, nr: 75, i: 0, st: 'wait', t: 0, T: 1, sx: 0, sz: 0, sr: 0, dps: 1 };
function zoneNext() { const p = ZPH[Z.i], off = Math.max(0, Z.r - p.r) * .85, a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * off;
  Z.nx = Z.cx + Math.cos(a) * d; Z.nz = Z.cz + Math.sin(a) * d; Z.nr = p.r; Z.dps = p.d; Z.t = p.w; Z.st = 'wait'; }
function zoneInit() { Z.cx = rr(-10, 10); Z.cz = rr(-10, 10); Z.r = 105; Z.i = 0; zoneNext(); Z.t = 40; }
function zoneUpdate() {
  if (Z.st === 'final') { } else { Z.t -= dt;
    if (Z.st === 'wait') { if (Z.t <= 0) { Z.st = 'shrink'; Z.sx = Z.cx; Z.sz = Z.cz; Z.sr = Z.r; Z.T = Z.t = ZPH[Z.i].s; toast('Zone is shrinking! Move inside the white circle'); } }
    else { const u = 1 - Math.max(0, Z.t) / Z.T; Z.cx = Z.sx + (Z.nx - Z.sx) * u; Z.cz = Z.sz + (Z.nz - Z.sz) * u; Z.r = Z.sr + (Z.nr - Z.sr) * u;
      if (Z.t <= 0) { Z.cx = Z.nx; Z.cz = Z.nz; Z.r = Z.nr; Z.i++; if (Z.i >= ZPH.length) { Z.st = 'final'; Z.dps = ZPH[ZPH.length - 1].d; } else { zoneNext(); toast('New zone marked on the map (damage ' + Z.dps + '/s outside)'); } } } }
  BRS.zoneTick -= dt;
  if (BRS.zoneTick <= 0) { BRS.zoneTick = 1;
    if (!BRS.over && Math.hypot(PL.x - Z.cx, PL.z - Z.cz) > Z.r) hurt(Z.dps, 'zone');
    for (const B of BOTS) if (!B.dead && Math.hypot(B.x - Z.cx, B.z - Z.cz) > Z.r) { B.hp -= Z.dps; B.hit = .15; if (B.hp <= 0) botKill(B, null); } } }
function zoneItems() { const out = [], eye = CAMV.eye, R = Z.r; if (R < 1) return out;
  const da = Math.atan2(eye[2] - Z.cz, eye[0] - Z.cx), dc = Math.hypot(eye[0] - Z.cx, eye[2] - Z.cz); if (Math.abs(dc - R) > 90) return out;
  const step = 2.4 / R, span = Math.min(Math.PI, 90 / Math.max(R, 20) + 1.2);
  const a0 = Math.round((da - span) / step) * step;
  for (let a = a0; a <= da + span; a += step) { const x = Z.cx + Math.cos(a) * R, z = Z.cz + Math.sin(a) * R, ddx = x - eye[0], ddz = z - eye[2]; if (ddx * ddx + ddz * ddz > 8100) continue;
    out.push({ mesh: M.box, M: TRS(x, 28, z, 0, .3, 70, .3), mode: 4, tint: [.25, .55, 1], spec: 0, emi: 1.7, sway: 0 }); }
  return out; }

/* ---- drawing: bots ---- */
function botItems() { const out = [], eye = CAMV.eye;
  for (const B of BOTS) { const dx = B.x - eye[0], dz = B.z - eye[2], d2 = dx * dx + dz * dz; if (d2 > 14400) continue;
    const near = d2 < 1600, fall = B.dead ? sm(0, 1, B.fall) : 0, base = chain(T(B.x, B.y, B.z), RY(B.yaw), RX(-fall * 1.5), Sc(1, B.crouch ? .8 : 1, 1)), fl = B.hit > 0, C = TIERC[B.tier];
    const body = fl ? [1, .15, .1] : C.body, vest = fl ? [1, .22, .15] : C.vest, pants = fl ? [.9, .2, .2] : [.2, .22, .18], skin = fl ? [1, .35, .25] : [.9, .7, .54];
    const mk = (mesh, m, tint, spec) => out.push({ mesh, M: mul(base, m), mode: 4, tint, spec: spec || .1, emi: 0, sway: 0 });
    const sw = Math.sin(B.ph) * B.amp * .3;
    for (const sd of [-1, 1]) { const s = sd * sw, hip = [sd * .1, .8, 0], ft = [sd * .1, .06 + Math.max(0, -Math.cos(B.ph + (sd > 0 ? 0 : Math.PI))) * B.amp * .1, s];
      mk(M.cylH, limbM(hip, ft, .16), pants); mk(M.box, TRS(ft[0], ft[1] - .01, s + .06, 0, .13, .1, .28), [.1, .09, .09], .2); }
    mk(M.box, TRS(0, 1.03, 0, 0, .42, .46, .24), body); mk(M.box, TRS(0, 1.06, .02, 0, .45, .34, .27), vest, .15); mk(M.box, TRS(0, .8, 0, 0, .34, .1, .22), [.16, .15, .12]); mk(M.box, TRS(0, 1.06, -.19, 0, .3, .38, .14), [.2, .22, .14], .05);
    mk(M.cylH, chain(T(0, 1.27, 0), Sc(.09, .1, .09)), skin); mk(M.sphH, chain(T(0, 1.4, 0), Sc(.27)), skin, .2);
    mk(M.dome, chain(T(0, 1.43, -.005), Sc(.32, .28, .32)), fl ? vest : C.helm, .25); mk(M.box, TRS(0, 1.42, .125, 0, .19, .05, .06), [.07, .09, .11], .9);
    const SH = [[.26, 1.2, 0], [-.26, 1.2, 0]], HD = [[.1, 1.05, .34], [-.05, 1.1, .58]];
    for (let i = 0; i < 2; i++) { mk(M.cylH, limbM(SH[i], HD[i], .11), body); mk(M.sphH, chain(T(HD[i][0], HD[i][1], HD[i][2]), Sc(.1)), [.18, .18, .17]); }
    if (near) gunItems(chain(base, T(.08, 1.09, .2), Sc(GS)), true, B.gun, 0).forEach(it => out.push(it));
    else mk(M.box, TRS(.08, 1.09, .5, 0, .06, .1, B.gun === 2 ? .35 : .85), [.1, .1, .11], .6);
    if (B.flash > 0 && !B.dead) out.push({ mesh: M.sph, M: mul(base, chain(T(.08, 1.1, .2 + (GUN[B.gun].muz[2] + .1) * GS), Sc(.2))), mode: 4, tint: [1, .85, .4], spec: 0, emi: 3.4, sway: 0 });
    if (!B.dead) out.push({ mesh: M.cylH, M: chain(T(B.x, B.y + .02, B.z), Sc(.75, .04, .75)), mode: 4, tint: [.12, .13, .1], spec: .05, emi: 0, sway: 0 }); }
  return out; }
const brItems = () => botItems().concat(zoneItems());
function brOverlays(VP, eye, top, inside) {
  const pj = (x, y, z) => { const c = [VP[0] * x + VP[4] * y + VP[8] * z + VP[12], VP[1] * x + VP[5] * y + VP[9] * z + VP[13], VP[3] * x + VP[7] * y + VP[11] * z + VP[15]]; return c[2] > 0 ? [(c[0] / c[2] * .5 + .5) * 100, (1 - (c[1] / c[2] * .5 + .5)) * 100] : null; };
  for (const B of BOTS) { const l = B.lab, dd = Math.hypot(B.x - eye[0], B.z - eye[2]), cf = CAMV.f, cs = ((B.x - eye[0]) * cf[0] + (B.y + 1 - eye[1]) * cf[1] + (B.z - eye[2]) * cf[2]) / Math.hypot(B.x - eye[0], B.y + 1 - eye[1], B.z - eye[2]);
    let p = (B.dead || top || inside || dd > 60 || !(dd < 25 || cs > .992)) ? null : pj(B.x, B.y + 1.85, B.z);
    if (p && dd > 3) { const hd = Math.hypot(B.x - eye[0], B.y + 1.5 - eye[1], B.z - eye[2]) || 1; if (rayHit(eye, [(B.x - eye[0]) / hd, (B.y + 1.5 - eye[1]) / hd, (B.z - eye[2]) / hd], hd - .6)) p = null; }   // no name tag through walls
    if (!p || inLens(p[0], p[1])) { if (l.style.display !== 'none') l.style.display = 'none'; continue; }
    l.style.display = 'block'; l.style.left = p[0] + '%'; l.style.top = p[1] + '%'; l.firstChild.textContent = B.name + ' Lv' + B.lvl + ' ' + Math.round(dd) + 'm'; l.lastChild.firstChild.style.width = Math.max(0, B.hp) + '%'; } }

/* ---- minimap / big map zone ---- */
function brZoneMini(g, W0, h, k, rel) {
  const [cx, cy] = rel(Z.cx, Z.cz), r = Z.r * k;
  g.save(); g.beginPath(); g.rect(0, 0, W0, W0); g.arc(cx, cy, Math.max(.5, r), 0, 6.2832, true); g.fillStyle = 'rgba(40,110,255,.34)'; g.fill('evenodd'); g.restore();
  g.lineWidth = W0 * .012; g.strokeStyle = '#5aa9ff'; g.beginPath(); g.arc(cx, cy, Math.max(.5, r), 0, 6.2832); g.stroke();
  if (Z.st !== 'final') { const [nx, ny] = rel(Z.nx, Z.nz); g.strokeStyle = '#fff'; g.lineWidth = W0 * .01; g.beginPath(); g.arc(nx, ny, Math.max(.5, Z.nr * k), 0, 6.2832); g.stroke(); } }
function brZoneBig(g, n, k, P2) {
  const [cx, cy] = P2(Z.cx, Z.cz), r = Z.r * k;
  g.save(); g.beginPath(); g.rect(0, 0, n, n); g.arc(cx, cy, Math.max(.5, r), 0, 6.2832, true); g.fillStyle = 'rgba(40,110,255,.34)'; g.fill('evenodd'); g.restore();
  g.lineWidth = n * .005; g.strokeStyle = '#5aa9ff'; g.beginPath(); g.arc(cx, cy, Math.max(.5, r), 0, 6.2832); g.stroke();
  if (Z.st !== 'final') { const [nx, ny] = P2(Z.nx, Z.nz); g.strokeStyle = '#fff'; g.lineWidth = n * .004; g.beginPath(); g.arc(nx, ny, Math.max(.5, Z.nr * k), 0, 6.2832); g.stroke(); } }

/* ---- loot: spread over the whole island (grid + jitter) ---- */
function brLoot() {
  const roll = () => { const r = Math.random(); return r < .30 ? 'med' : r < .64 ? 'ammo' : r < .78 ? 'pt' : r < .94 ? 'ak' : 'sn'; };
  for (let gx = -90; gx <= 90; gx += 12) for (let gz = -90; gz <= 90; gz += 12) { if (Math.random() > .55) continue;
    const x = gx + rr(-5, 5), z = gz + rr(-5, 5); if (inUG(x, z)) continue; const h = H(x, z); if (h < 1) continue; const sp = findSpot(x, z, h + .5); if (!sp) continue;
    LOOT.push({ t: roll(), x: sp[0], y: sp[2], z: sp[1], ph: Math.random() * 6, got: false }); } }
function brAmmoPickup() { const have = [0, 1, 2].filter(i => invHas(i)), tg = have.length ? have : [0, 1, 2], txt = [];
  for (const i of tg) { const add = Math.min(AMMO_PICK[i], AMMO_CAP[i] - AMMO[i]); if (add > 0) { AMMO[i] += add; txt.push('+' + add + ' ' + GUN[i].name); } }
  toast(txt.length ? 'Ammo: ' + txt.join(', ') : 'Ammo full'); }

/* ---- HUD, feed, end screen ---- */
let brEls = null;
function brHud() {
  const st = document.createElement('style'); st.textContent = `
#brtop{position:fixed;left:50%;top:calc(var(--u)*2);transform:translateX(-50%);display:flex;gap:8px;z-index:12;pointer-events:none;font-family:"Bahnschrift","Segoe UI",sans-serif;color:#fff;text-shadow:0 1px 3px #000}
.brp{background:rgba(20,14,30,.8);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:calc(var(--u)*.5) calc(var(--u)*1.7);display:flex;align-items:baseline;gap:6px;font-weight:800;white-space:nowrap}
.brp b{font-size:calc(var(--u)*2.4);color:#f2c14e}.brp small{font-size:calc(var(--u)*1.25);opacity:.85;letter-spacing:1px}
#brzone b{color:#8fc4ff}#brzone.out{border-color:#ff5a4a;background:rgba(90,16,12,.82)}#brzone.out b{color:#ff9a8c}
#brout{position:fixed;inset:0;pointer-events:none;z-index:9;box-shadow:inset 0 0 140px 40px rgba(40,110,255,.6);opacity:0;transition:opacity .35s}#brout.on{opacity:1}
#brfeed{position:fixed;left:1.2%;top:calc(2.2% + var(--u)*32);z-index:12;pointer-events:none;display:flex;flex-direction:column;gap:3px;font:700 calc(var(--u)*1.5) "Bahnschrift","Segoe UI",sans-serif;color:#fff;text-shadow:0 1px 3px #000}
#brfeed div{background:rgba(20,14,30,.7);padding:2px 10px;border-radius:999px;width:fit-content;transition:opacity .4s}#brfeed div.me{border:1px solid #f2c14e;color:#ffe08a}
#brend{position:fixed;inset:0;z-index:90;background:rgba(10,5,20,.82);display:none;align-items:center;justify-content:center;flex-direction:column;gap:14px;color:#fff;font-family:"Bahnschrift","Segoe UI",sans-serif;text-align:center;touch-action:auto;pointer-events:auto}
#brend.on{display:flex}#brend h1{margin:0;font-size:calc(var(--u)*7);letter-spacing:4px;color:#f2c14e;text-shadow:0 3px 14px #000}#brend h1.lose{color:#ff6a5a}
#brend .rk{font-size:calc(var(--u)*3.2);font-weight:800}#brend .st{font-size:calc(var(--u)*2);opacity:.85}
#brend .bt{display:flex;gap:14px;margin-top:10px}#brend button{font:800 calc(var(--u)*2.2) "Bahnschrift","Segoe UI",sans-serif;padding:calc(var(--u)*1.3) calc(var(--u)*4);border-radius:10px;border:1px solid rgba(255,255,255,.5);background:rgba(255,255,255,.12);color:#fff;cursor:pointer}#brend button.go{background:#e8743b;border-color:#ffd9a8}`;
  document.head.appendChild(st);
  const mk = (tag, id, html) => { const e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
  mk('div', 'brtop', '<div class="brp"><b id="bralive">25</b><small>ALIVE</small></div><div class="brp"><b id="brkills">0</b><small>KILLS</small></div><div class="brp" id="brzone"><small>ZONE</small><b id="brzt">-</b><small id="brzd"></small></div>');
  mk('div', 'brout'); mk('div', 'brfeed'); mk('div', 'brend', '<h1 id="brh"></h1><div class="rk" id="brrank"></div><div class="st" id="brstat"></div><div class="bt"><button id="brlobby" type="button">LOBBY</button><button id="bragain" class="go" type="button">PLAY AGAIN</button></div>');
  brEls = { alive: $$('bralive'), kills: $$('brkills'), zt: $$('brzt'), zd: $$('brzd'), zone: $$('brzone'), out: $$('brout'), feed: $$('brfeed'), end: $$('brend') };
  $$('brlobby').onclick = () => { location.href = 'index.html'; }; $$('bragain').onclick = () => { location.reload(); }; }
function brFeed(txt, me) { if (!brEls) return; const e = document.createElement('div'); e.textContent = txt; if (me) e.className = 'me'; brEls.feed.appendChild(e);
  while (brEls.feed.children.length > 5) brEls.feed.firstChild.remove(); setTimeout(() => { e.style.opacity = 0; setTimeout(() => e.remove(), 450); }, 5200); }
const fmtT = s => { s = Math.max(0, Math.ceil(s)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };
function brHudTick() { if (!brEls) return; BRS.hudT -= dt; if (BRS.hudT > 0) return; BRS.hudT = .2;
  brEls.alive.textContent = BRS.alive; brEls.kills.textContent = BRS.kills;
  const out = !BRS.over && Math.hypot(PL.x - Z.cx, PL.z - Z.cz) > Z.r; brEls.zone.classList.toggle('out', out); brEls.out.classList.toggle('on', out);
  const ph = Math.min(Z.i + 1, ZPH.length) + '/' + ZPH.length;
  brEls.zt.textContent = Z.st === 'wait' ? ph + '  ' + fmtT(Z.t) : Z.st === 'shrink' ? ph + '  SHRINKING' : 'FINAL';
  brEls.zd.textContent = out ? 'OUTSIDE  -' + Z.dps + ' HP/s' : 'dmg ' + Z.dps + '/s'; }
function brEnd(won, by) {
  BRS.over = true; BRS.won = won; BRS.rank = won ? 1 : BRS.alive + 1; mode = 'dead'; mouseFire = hudFire = false; JS.x = JS.y = 0; for (const k in keys) keys[k] = false; releaseMouse(); setRun(false);
  $$('brh').textContent = won ? 'WINNER WINNER!' : 'YOU WERE ELIMINATED'; $$('brh').className = won ? '' : 'lose';
  $$('brrank').textContent = won ? 'You are the last one standing' : 'Rank #' + BRS.rank + ' of ' + (1 + BR_N) + (by ? '  ·  by ' + (by === 'zone' ? 'the zone' : by === 'fall' ? 'a fall' : by.name + ' (Lv ' + by.lvl + ' ' + TIERN[by.tier] + ')') : '');
  $$('brstat').textContent = 'Eliminations: ' + BRS.kills + '  ·  Survived ' + fmtT(BRS.t);
  brEls.out.classList.remove('on'); setTimeout(() => brEls.end.classList.add('on'), won ? 600 : 1100); }
function brPlayerDown(by) { if (BRS.over) return; PL.hp = 0; brFeed((by && by.name ? by.name : by === 'fall' ? 'A fall' : 'The zone') + ' eliminated You', true); BRS.alive--; brEnd(false, by); }
function brCheckWin() { if (!BRS.over && BRS.alive <= 1) { const aliveBots = BOTS.some(b => !b.dead); if (!aliveBots) brEnd(true); } }
function brUpdate() { if (BRS.over && BRS.won) { } BRS.t += dt; zoneUpdate(); const grace = BRS.t < 15; for (const B of BOTS) botTick(B, grace); brHudTick(); }
function brStart() {
  INV.big[0] = INV.big[1] = null; INV.pis = null; syncHas(); W.out = false; PL.med = 0; PL.hp = 100;
  brLoot(); randomTeleport(); zoneInit(); makeBots(); brHud(); brHudTick(); updCam();
  setTimeout(() => toast('Battle Royale: 24 bots on the island. Find guns, ammo and medkits. Stay inside the zone!'), 1800); }
window.__br = { BOTS, BRS, Z, ZPH, AMMO, brStart, botDamage, botKill, brEnd, zoneUpdate };

await STG(93);
/* ---- init ---- */
initGfx(); resize(); applyHud(); syncUI(); updMouse(); spawnLoot(); syncHas(); if (BR) brStart(); else { W.out = true; initRange(); SPOTS.push(['Practice Range', goRange]); goRange(); updCam();
setTimeout(() => toast('Practice Range: aim at the dummies (U = back to range)'), 1700); } if (/[?&]layout=1/.test(location.search)) setTimeout(() => { try { enterEdit(); } catch (e) {} }, 2200); requestAnimationFrame(frame);
if (_cover && _cover.classList.contains('on')) { await STG(97); for (let n = 0; n < 3; n++) await new Promise(r => requestAnimationFrame(r)); try { gl.finish(); } catch (e) {} setLoad(100); await new Promise(r => setTimeout(r, 350)); _cover.classList.add('out'); setTimeout(() => _cover.classList.remove('on', 'out'), 600); }
window.__v = { slotList, INV, giveGun, SW, SWV, DUM, goRange, damageDummy, rayDummy, GUN, selectGun, selectFist, setScope, toggleAds, cycleWeapon, zoomNow, blockedAt, groundY, H, RAD, STEP, TH3, PB, COLS, SPOTS, PL, CFG, cam, keys, render, update, setMode, randomTeleport, punch, toggleSit, toggleLie, spawn, place, W, LOOT, shoot, reload, useMed, pickLoot, hurt, spawnLoot, togglePanel, get mode() { return mode; }, jumpMax, jumpV, step: n => { for (let i = 0; i < n; i++) { dt = 1 / 60; time += dt; update(); } renderAll(); }, CAMV };
})();
