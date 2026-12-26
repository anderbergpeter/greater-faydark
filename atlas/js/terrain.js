// Quadtree terrain: tiles stream in by distance, morph between levels and are shaded with photographed ground.
import * as THREE from 'three';
import { U, mat, depthMat } from './gfx.js';

const K = 1.45; // a node splits when closer than K * span
const VERT = /* glsl */`
attribute vec3 aGrid; attribute vec2 aH; uniform vec4 uT; uniform float uRange; varying vec3 vW; varying vec2 vT;
void main(){ vec2 g=aGrid.xy; vec3 w=vec3(uT.x+g.x*uT.z,aH.x,uT.y+g.y*uT.z); float d=distance(uCam,w); float m=smoothstep(.74,.98,d/uRange); w.y=mix(aH.x,aH.y,m)-aGrid.z*uT.z*.018; vW=w; vT=g; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const FRAG = /* glsl */`
#ifdef HOLES
uniform vec4 uHole[HOLES]; uniform float uHoleY[HOLES];
#endif
varying vec3 vW; varying vec2 vT; uniform vec4 uT; uniform sampler2D tCol,tMat,tNrm,tWave; uniform sampler2DArray tG,tGN; uniform vec3 uMean[8]; uniform float uLayerTint;
vec3 dn; vec2 gx_,gy_; float lam;
vec3 one(int L, vec2 p, vec2 dx, vec2 dy, float s, out vec2 n){ vec4 c=textureGrad(tG,vec3(p/s,float(L)),dx/s,dy/s); vec3 m=textureGrad(tGN,vec3(p/s,float(L)),dx/s,dy/s).xyz*2.-1.; n=m.xy; return c.rgb*c.rgb; }
// detail that keeps the same size on screen at every zoom level
vec3 smp(int L, vec2 p, vec2 dx, vec2 dy, float base, out vec2 n){ float l=max(lam,0.),f=fract(l),s=base*exp2(floor(l)); vec2 a,b; vec3 c0=one(L,p,dx,dy,s,a), c1=one(L,mat2(.8,.6,-.6,.8)*p+37.,mat2(.8,.6,-.6,.8)*dx,mat2(.8,.6,-.6,.8)*dy,s*2.,b); f=smoothstep(.25,.75,f); n=mix(a,b*mat2(.8,.6,-.6,.8),f); return mix(c0,c1,f); }
void main(){
#ifdef HOLES
  for(int i=0;i<HOLES;i++){ vec4 b=uHole[i]; if(vW.x>b.x&&vW.z>b.y&&vW.x<b.z&&vW.z<b.w&&vW.y<uHoleY[i]) discard; } // no ground inside a house with a cellar
#endif
  vec3 V=uCam-vW; float d=length(V); V/=d; vec2 uv=vT; vec4 nt=texture2D(tNrm,(uv*128.+.5)/129.); vec3 N; N.xz=(nt.xy*2.-1.)*(1.+.75*smoothstep(9000.,70000.,d)); N.y=sqrt(max(.02,1.-dot(N.xz,N.xz))); float ao=nt.z;
  vec2 cu=(uv*255.+.5)/256.; vec4 col=texture2D(tCol,cu), mt=texture2D(tMat,cu);
  float nA=texture2D(uNoise,vW.xz/2300.).r, nB=texture2D(uNoise,vW.xz/310.).g, nC=texture2D(uNoise,vW.xz/47.).b;
  vec3 base=min(toLin(col.rgb)*1.95,vec3(.66)); base*=vec3(.97,1.05,.93);
  float w[8]; float steep=1.-N.y; float green=smoothstep(.02,.034,mt.y)*(1.-smoothstep(.05,.075,mt.y)); float rk=max(mt.y*(1.-green),smoothstep(.30,.46,steep+(nB-.5)*.16)*(1.-mt.w*.6)*(1.-green*(1.-smoothstep(.58,.78,steep)))); float snow=mt.w*(1.-smoothstep(.34,.52,steep+(nB-.5)*.2)); float sand=mt.z*(1.-rk); float dirt=mt.x*(1.-rk); float fo=col.a; float rest=max(0.,1.-max(dirt+sand+snow,rk));
  fo=sat(fo*1.3+(nB-.5)*.8)*rest; float gr=rest-fo; w[0]=gr*(1.-nA*.7); w[7]=gr*nA*.7; w[1]=dirt; float cl=smoothstep(.42,.6,steep); w[2]=rk*(1.-cl); w[6]=rk*cl; w[3]=sand; w[4]=snow; w[5]=fo;
  lam=log2(max(d,1.)/70.); gx_=dFdx(vW.xz); gy_=dFdy(vW.xz); bool xz=abs(N.x)>abs(N.z); vec2 pv=xz?vW.zy:vW.xy; vec2 px=dFdx(pv),py=dFdy(pv);
  vec3 acc=vec3(0.),tone=vec3(0.); vec2 an=vec2(0.); float tw=0.;
  for(int i=0;i<8;i++){ if(w[i]<.035) continue; vec2 n; vec3 c; if(i==6) c=smp(i,pv,px,py,34.,n); else c=smp(i,vW.xz,gx_,gy_,i==5?6.5:i==2?17.:10.,n); float lum=dot(c,vec3(.33))/max(dot(uMean[i],vec3(.33)),.01); float q=w[i]*(.25+lum*lum); acc+=c/max(uMean[i],vec3(.02))*q; tone+=uMean[i]*q; an+=n*q*(i==4?.5:i==6||i==2?1.4:1.); tw+=q; }
  acc/=tw; tone/=tw; an/=tw; acc=mix(vec3(dot(acc,vec3(.3,.55,.15))),acc,mix(.62,.35,w[5])); float fd=mix(1.,.45,smoothstep(3000.,40000.,d));
  vec3 rel=mix(vec3(1.),clamp(acc,vec3(.15),vec3(2.6)),fd*.85); vec3 alb=base;
  // steep rock in the invented mountains takes the photographed stone colour, grass keeps the client's hue
  vec3 stone=vec3(.17,.155,.135)*(.7+.6*nB); alb=mix(alb,mix(base,stone,.55),rk*(1.-snow)); alb=mix(alb,vec3(.62,.67,.74),snow*.7); alb=mix(alb,tone*vec3(.8,.85,.6),fo*.25); alb=mix(alb,vec3(.040,.052,.017),fo*.5);
  alb*=rel*(.72+.38*nA+.22*nB)*(.92+.16*nC);
  vec3 nn=N; { float s=fd*(.85-.45*snow)*(1.+.75*uUltra); vec3 t=normalize(vec3(N.y,-N.x,0.)), b=cross(t,N); nn=normalize(N+(t*an.x+b*-an.y)*s); }
  // shore: wet sand, foam lines, and water that swallows light with depth
  float y=vW.y; float foam=0.; if(y<14.&&uIndoor<.5){ float wet=1.-smoothstep(.5,7.+nB*4.,y); alb*=mix(1.,.52,wet); float wv=texture2D(uNoise,vW.xz/900.+uTime*.004).r; float ph=y*.42+uTime*.55+wv*9.; foam=smoothstep(.72,1.,sin(ph))*smoothstep(-9.,-1.5,y)*(1.-smoothstep(1.,3.2,y))*(.45+.8*texture2D(uNoise,vW.xz/38.+uTime*.01).g); foam+=smoothstep(1.3,.0,abs(y-.4-.8*sin(uTime*.5+wv*9.)))*.55*smoothstep(.35,.6,texture2D(uNoise,vW.xz/26.).b); foam*=1.-smoothstep(5000.,14000.,d)*.6; }
  float sh=shadowAt(vW,N)*cloudShade(vW); vec3 c;
  c=lit(alb,nn,vW,ao*(.75+.25*min(1.,dot(rel,vec3(.33)))),sh);
  { vec3 Hh=normalize(V+uSun); float sp=pow(sat(dot(nn,Hh)),mix(18.,60.,snow)); float wet=(1.-smoothstep(.0,5.,y)); c+=uSunC*sp*sh*(.018+snow*.07+wet*.10)*ao; }
  if(snow>.3&&d<900.){ float g=hash12(floor(vW.xz*3.)); c+=uSunC*step(.9965,g)*sh*pow(sat(dot(nn,normalize(V+uSun))),6.)*1.4*(1.-d/900.); }
  if(y<0.&&uIndoor<.5){ float dp=-y; vec3 ab=exp(-dp*vec3(.060,.018,.0135)*1.6); vec3 sc=vec3(.012,.105,.125)*(dot(uSunC,vec3(.25))*.55*max(uSun.y,.1)+dot(uSkyC,vec3(.5))); float ca=1.; if(d<2500.){ float k=texture2D(tWave,vW.xz/64.+uTime*.02).b*texture2D(tWave,vW.xz/47.-uTime*.017).b; ca=1.+smoothstep(.28,.55,k)*1.4*exp(-dp*.06)*(1.-d/2500.);} c=c*ab*ca+sc*(1.-exp(-dp*.021)); }
  c=mix(c,(uSunC*sat(uSun.y+.1)*sh*.62+uSkyC*.8),sat(foam)*.85);
  gl_FragColor=vec4(aerial(c,vW),1.);
}`;

export class Terrain {
  constructor(scene, shadowScene, W, base, tex) {
    this.W = W; this.base = base; this.scene = scene; this.shadow = shadowScene; this.has = new Set(W.tiles); this.tiles = new Map(); this.pending = new Map(); this.queue = []; this.frame = 0; this.maxTiles = 420; this.drawn = [];
    this.grid = { 64: this._grid(64), 128: this._grid(128) };
    this.u = { uT: { value: new THREE.Vector4() }, uRange: { value: 1 }, tCol: { value: null }, tMat: { value: null }, tNrm: { value: null }, tG: { value: tex.ground }, tGN: { value: tex.groundN }, uMean: { value: tex.means }, tWave: { value: tex.wave } };
    this.mat = mat({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u }); this.dmat = depthMat({ vertexShader: VERT, uniforms: { uT: this.u.uT, uRange: this.u.uRange }, side: THREE.DoubleSide }); this.holes = [];
    this.workers = Array.from({ length: 4 }, () => { const w = new Worker(new URL('./tileworker.js', import.meta.url)); w.busy = 0; w.onmessage = (e) => { w.busy--; this._loaded(e.data); this._pump(); }; return w; }); this.n = 0;
  }
  _grid(Q) { const V = Q + 1, a = new Float32Array((V * V + V * 4) * 3), ix = []; let o = 0; for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { a[o++] = i / Q; a[o++] = j / Q; a[o++] = 0; } for (let e = 0; e < 4; e++) for (let t = 0; t < V; t++) { const s = t / Q; const [x, y] = [[s, 0], [s, 1], [0, s], [1, s]][e]; a[o++] = x; a[o++] = y; a[o++] = 1; } for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const p = j * V + i; ix.push(p, p + V, p + 1, p + 1, p + V, p + V + 1); } const edge = [(t) => t, (t) => Q * V + t, (t) => t * V, (t) => t * V + Q]; for (let e = 0; e < 4; e++) for (let t = 0; t < Q; t++) { const p = edge[e](t), q = edge[e](t + 1), s = V * V + e * V + t; if (e === 0 || e === 3) ix.push(p, q, s, q, s + 1, s); else ix.push(p, s, q, q, s, s + 1); } return { attr: new THREE.BufferAttribute(a, 3), index: new THREE.BufferAttribute(new Uint32Array(ix), 1) }; }
  // boxes [x0, z0, x1, z1] where the ground is left out
  setHoles(l) { this.holes = l; const n = 14; this.matH = mat({ vertexShader: VERT, fragmentShader: `#define HOLES ${n}\n` + FRAG, uniforms: { ...this.u, uHole: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uHoleY: { value: new Array(n).fill(-1e6) } } }); }
  span(l) { return this.W.half * 2 / (1 << l); }
  _request(k, l, x, z, pr) { if (this.pending.has(k)) { this.pending.get(k).pr = pr; return; } const q = { k, l, x, z, pr, id: ++this.n }; this.pending.set(k, q); this.queue.push(q); }
  _pump() { if (!this.queue.length) return; this.queue.sort((a, b) => a.pr - b.pr); for (const w of this.workers) while (w.busy < 2 && this.queue.length) { const q = this.queue.shift(); if (this.frame - (q.want ?? this.frame) > 90 && q.l > 2) { this.pending.delete(q.k); continue; } w.busy++; w.postMessage({ id: q.k, url: new URL(`${this.base}t/${q.k}.bin`, location.href).href, span: this.span(q.l), hmin: this.W.hmin, hstep: this.W.hstep, fine: q.l === this.W.leaf }); } }
  _loaded(m) { const q = this.pending.get(m.id); this.pending.delete(m.id); if (!q || m.err) { if (m.err) this.has.delete(m.id); return; }
    const { l, x, z } = q, sp = this.span(l), X = -this.W.half + x * sp, Z = -this.W.half + z * sp; const tx = (d, s, mip) => { const t = new THREE.DataTexture(d, s, s, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; t.anisotropy = mip ? 4 : 1; t.needsUpdate = true; return t; };
    const g = new THREE.BufferGeometry(), G = this.grid[l === this.W.leaf ? 128 : 64]; g.setIndex(G.index); g.setAttribute('aGrid', G.attr); g.setAttribute('aH', new THREE.BufferAttribute(m.a, 2)); const c = new THREE.Vector3(X + sp / 2, (m.mn + m.mx) / 2, Z + sp / 2); g.boundingSphere = new THREE.Sphere(c, Math.hypot(sp, sp, m.mx - m.mn) / 2 + sp * 0.02);
    const t = { k: m.id, l, x, z, X, Z, sp, h: m.h, mn: m.mn, mx: m.mx, col: tx(m.col, 256, true), mat: tx(m.mat, 256, true), nrm: tx(m.nrm, 129, false), cols: m.col, mats: m.mat, used: this.frame }; const bind = (u) => { u.uT.value.set(X, Z, sp, l); u.uRange.value = l === 0 ? 1e9 : K * sp * 2; };
    const m0 = this.holes.some((b) => b[0] < X + sp && b[2] > X && b[1] < Z + sp && b[3] > Z) ? this.matH : this.mat; t.mesh = new THREE.Mesh(g, m0); t.mesh.matrixAutoUpdate = false; t.mesh.visible = false; const own = m0 === this.matH ? this.holes.filter((b) => b[0] < X + sp && b[2] > X && b[1] < Z + sp && b[3] > Z).slice(0, 14) : null; t.mesh.onBeforeRender = () => { if (own) for (let i = 0; i < 14; i++) { const b = own[i]; if (b) m0.uniforms.uHole.value[i].set(b[0], b[1], b[2], b[3]); m0.uniforms.uHoleY.value[i] = b ? b[4] ?? 1e6 : -1e6; } bind(this.u); this.u.tCol.value = t.col; this.u.tMat.value = t.mat; this.u.tNrm.value = t.nrm; m0.uniformsNeedUpdate = true; }; t.sm = new THREE.Mesh(g, this.dmat); t.sm.matrixAutoUpdate = false; t.sm.visible = false; t.sm.onBeforeRender = () => { bind(this.u); this.dmat.uniformsNeedUpdate = true; }; this.scene.add(t.mesh); this.shadow.add(t.sm); this.tiles.set(m.id, t); this.version = (this.version || 0) + 1; }
  _drop(t) { this.scene.remove(t.mesh); this.shadow.remove(t.sm); t.mesh.geometry.deleteAttribute('aGrid'); t.mesh.geometry.setIndex(null); t.mesh.geometry.dispose(); t.col.dispose(); t.mat.dispose(); t.nrm.dispose(); this.tiles.delete(t.k); }
  update(cam, frustum) { this.frame++; for (const t of this.drawn) { t.mesh.visible = false; t.sm.visible = false; } this.drawn.length = 0; const c = cam.position; const L = this.W.leaf, half = this.W.half; const want = (l, x, z, d) => { const k = `${l}_${x}_${z}`; this._request(k, l, x, z, d / this.span(l)); const q = this.pending.get(k); if (q) q.want = this.frame; };
    const rec = (l, x, z) => { const k = `${l}_${x}_${z}`; const t = this.tiles.get(k); if (!t) return; t.used = this.frame; const sp = t.sp; const dx = Math.max(t.X - c.x, 0, c.x - t.X - sp), dz = Math.max(t.Z - c.z, 0, c.z - t.Z - sp), dy = Math.max(t.mn - c.y, 0, c.y - t.mx); const d = Math.hypot(dx, dy, dz); if (l < L && d < K * sp) { let ok = true; const ch = []; for (let i = 0; i < 4; i++) { const a = x * 2 + (i & 1), b = z * 2 + (i >> 1), q = `${l + 1}_${a}_${b}`; if (!this.has.has(q)) continue; ch.push([a, b]); if (!this.tiles.has(q)) { ok = false; want(l + 1, a, b, d); } } if (ok) { for (const [a, b] of ch) rec(l + 1, a, b); return; } } t.sm.visible = true; t.vis = frustum.intersectsSphere(t.mesh.geometry.boundingSphere); t.mesh.visible = t.vis && !this.below; this.drawn.push(t); };
    if (!this.tiles.has('0_0_0')) want(0, 0, 0, 0); rec(0, 0, 0); this._pump(); if (this.tiles.size > this.maxTiles && this.frame % 20 === 0) { const old = [...this.tiles.values()].filter((t) => this.frame - t.used > 60 && t.l > 3).sort((a, b) => a.used - b.used); for (const t of old.slice(0, this.tiles.size - this.maxTiles)) this._drop(t); } }
  cascade(f, r) { for (const t of this.drawn) { const dx = Math.max(t.X - f.x, 0, f.x - t.X - t.sp), dz = Math.max(t.Z - f.z, 0, f.z - t.Z - t.sp); t.sm.visible = Math.hypot(dx, dz) < r * 1.35 + (t.mx - t.mn) * 1.5; } }
  setVisible(v) { this.hidden = !v; if (!v) for (const t of this.drawn) { t.mesh.visible = false; t.sm.visible = false; } }
  find(x, z) { const h = this.W.half; for (let l = this.W.leaf; l >= 0; l--) { const s = this.span(l); const t = this.tiles.get(`${l}_${Math.floor((x + h) / s)}_${Math.floor((z + h) / s)}`); if (t) return t; } return null; }
  height(x, z, t = this.find(x, z)) { if (!t) return 0; const u = (x - t.X) / t.sp * 128 + 1, v = (z - t.Z) / t.sp * 128 + 1; const a = Math.max(0, Math.min(129, Math.floor(u))), b = Math.max(0, Math.min(129, Math.floor(v))), f = u - a, g = v - b, i = b * 131 + a, h = t.h; return (h[i] * (1 - f) + h[i + 1] * f) * (1 - g) + (h[i + 131] * (1 - f) + h[i + 132] * f) * g; }
  ground(x, z) { const t = this.find(x, z); if (!t) return null; const i = Math.max(0, Math.min(255, Math.round((x - t.X) / t.sp * 255))), j = Math.max(0, Math.min(255, Math.round((z - t.Z) / t.sp * 255))), o = (j * 256 + i) * 4; return { t, c: t.cols, m: t.mats, o }; }
}
