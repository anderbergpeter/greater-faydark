// The realistic mode: what a strong graphics card can add on top of the ordinary picture. Everything here works on the
// finished frame and its depth: corners that darken and light that bounces, shadows where things touch the ground,
// sunbeams through the haze, clouds with a body, and a sea that mirrors its shores.
import * as THREE from 'three';
import { U, mat, CLOUD_Y } from './gfx.js';
import { WATER } from './sky.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const HEAD = /* glsl */`
varying vec2 vUv; uniform sampler2D tC,tZ; uniform mat4 uIV,uVP; uniform vec2 uSz;
float zAt(vec2 u){ return texture2D(tZ,u).r; }
vec3 rel(vec2 u,float z){ vec4 q=uIV*vec4(vec3(u,z)*2.-1.,1.); return q.xyz/q.w; } // from the camera
vec3 relAt(vec2 u){ return rel(u,zAt(u)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 nrm(vec2 u,vec3 p){ vec2 e=1./uSz; vec3 a=relAt(u+vec2(e.x,0.))-p,b=p-relAt(u-vec2(e.x,0.)),c=relAt(u+vec2(0.,e.y))-p,d=p-relAt(u-vec2(0.,e.y)); vec3 h=dot(a,a)<dot(b,b)?a:b,v=dot(c,c)<dot(d,d)?c:d; vec3 n=normalize(cross(h,v)); return dot(n,p)>0.?-n:n; }
`;
const GI = HEAD + /* glsl */`uniform float uFov;
void main(){ float z=zAt(vUv); if(z>=1.){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec3 p=rel(vUv,z); float d=length(p); vec3 n=nrm(vUv,p); p+=n*d*.0012; float R=clamp(d*.075,2.5,700.); float px=R/d*uFov; float j=ign(gl_FragCoord.xy)*6.2832; float o=0.; vec3 b=vec3(0.);
  for(int i=0;i<18;i++){ float f=(float(i)+.6)/18.; float a=float(i)*2.39996+j; vec2 u=vUv+vec2(cos(a)*uSz.y/uSz.x,sin(a))*f*f*px; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) continue; vec3 v=relAt(u)-p; float l=length(v)+1e-4; float fall=sat(1.-l/R); fall*=fall; float c=dot(n,v)/l; o+=sat(c-.06)*fall*(1.+2.*f); b+=min(texture2D(tC,u).rgb,vec3(3.))*sat(c+.1)*fall; }
  gl_FragColor=vec4(b/18.,pow(sat(1.-o*2.6/18.),1.35)); }`;
const BLUR = HEAD + /* glsl */`uniform sampler2D tI; uniform vec2 uDir; void main(){ float d0=length(relAt(vUv)); vec4 s=vec4(0.); float w=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+uDir*float(i); float d=length(relAt(u)); float k=exp(-float(i*i)*.16)*exp(-abs(d-d0)/(d0*.02+.4)); s+=texture2D(tI,u)*k; w+=k; } gl_FragColor=s/max(w,1e-4); }`;
const AIR = HEAD + /* glsl */`uniform float uClouds,uMist,uThin; uniform sampler3D t3;
float sh1(vec3 p){ for(int i=0;i<3;i++){ vec4 q=uShM[i]*vec4(p,1.); vec3 e=abs(q.xyz-.5); if(max(e.x,e.y)<.485&&e.z<.5) return shTap(i,q.xyz); } return 1.; }
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(12.566*k*sqrt(k)); }
const float B=${(CLOUD_Y - 500).toFixed(1)},T=${(CLOUD_Y + 3000).toFixed(1)};
// the same clouds that cast the shadows, without the small grain that would stand up as spikes
float cloudL(vec2 p){ p+=vec2(uTime*14.,uTime*5.); const mat2 A=mat2(.799,.602,-.602,.799); vec2 q=(textureLod(uNoise,A*p/31000.+.2,2.).ab-.5)*7000.; return textureLod(uNoise,(p+q)/83000.,2.6).r*.64+textureLod(uNoise,A*(p+q*.6)/21000.+.37,4.2).g*.36; }
float cl(vec3 p,bool fine){ float h=(p.y-B)/(T-B); if(h<0.||h>1.) return 0.; float c=(cloudL(p.xz)-(1.-uCloud))*1.15+.01; float prof=h<.10?(.10-h)*1.1:(h-.10)*.26; float v=c+.052-prof; if(v<=0.) return 0.; vec3 q=p+vec3(uTime*14.,0.,uTime*5.); v-=(1.-textureLod(t3,q/3600.,0.).r)*.075; if(v<=0.) return 0.; if(fine) v-=(1.-textureLod(t3,q/980.+.3,0.).r)*.030; return sat(v*15.); }
void main(){ float z=zAt(vUv); vec3 p=rel(vUv,z); float dist=z>=1.?1e6:length(p); vec3 rd=normalize(p); float cs=dot(rd,uSun); float j=ign(gl_FragCoord.xy); vec3 add=vec3(0.); float tr=1.;
  // haze near the ground, lit through the shadows
  if(uCam.y<5200.&&uMist>0.){ float L=min(dist,5200.); if(rd.y>.02) L=min(L,max(0.,1500.-uCam.y)/rd.y); float t0=0.; float ph=hg(cs,.72)*.75+hg(cs,.2)*.6; for(int i=0;i<22;i++){ float t=(float(i)+j)/22.; t*=t*L; float dt=t-t0; t0=t; vec3 q=uCam+rd*t; float n=texture2D(uNoise,q.xz/1400.+uTime*.0012).r; float k=uMist*.000085*exp(-max(q.y,0.)/330.)*smoothstep(.25,.8,n+.12)*2.; float s=sh1(q); vec3 li=uSunC*ph*s*3.4+(uSkyC*.30+uHorC*.22); float a=1.-exp(-k*dt); add+=tr*a*li; tr*=1.-a; } }
  // clouds
  if(uClouds>.5&&abs(rd.y)>.002){ float ta=(B-uCam.y)/rd.y,tb=(T-uCam.y)/rd.y; if(ta>tb){ float q=ta; ta=tb; tb=q; } ta=max(ta,0.); tb=min(min(tb,dist),190000.); if(tb>ta){ float span=min(tb-ta,40000.); const int N=44; float st=span/float(N),t=ta+st*j; float ct=1.; vec3 cc=vec3(0.); float td=0.,tw=0.; float ph=mix(hg(cs,.78)*1.1,hg(cs,-.25),.35)+.045; float sunK=smoothstep(-.02,.12,uSun.y);
      for(int i=0;i<N;i++){ if(ct<.02) break; vec3 q=uCam+rd*t; float k=cl(q,t<30000.); if(k>.01){ float od=0.; float ls=150.; vec3 s=q; for(int m=0;m<4;m++){ s+=uSun*ls; od+=cl(s,false)*ls; ls*=1.8; } float be=max(exp(-od*.0034),.32*exp(-od*.0009)); float h=(q.y-B)/(T-B); vec3 li=uSunC*be*(1.-exp(-k*2.6)*.55)*ph*7.6*sunK+(uSkyC*(.34+.5*h)+uHorC*.26)*(.55+.6*h)+uGndC*.25; float a=1.-exp(-k*st*.0052); cc+=ct*a*li; td+=t*ct*a; tw+=ct*a; ct*=1.-a; } t+=st; }
      if(tw>.001){ vec3 wp=uCam+rd*(td/tw); vec3 fogd=aerial(cc/tw,wp)*tw; float far=1.-smoothstep(110000.,185000.,td/tw); far*=uThin; add+=tr*fogd*far; tr*=mix(1.,ct,far); } } }
  gl_FragColor=vec4(add,tr); }`;
const COMP = HEAD + WATER + /* glsl */`uniform sampler2D tG,tA; uniform float uDeep, uSea;
vec2 prj(vec3 r){ vec4 q=uVP*vec4(r,1.); return q.w<=0.?vec2(-9.):q.xy/q.w*.5+.5; }
void main(){ vec3 c=texture2D(tC,vUv).rgb; float z=zAt(vUv); vec3 p=rel(vUv,z); float dist=z>=1.?1e6:length(p); vec3 rd=normalize(p); float ws=(uSea>.5&&rd.y<-1e-4&&uCam.y>0.)?uCam.y/-rd.y:1e9; bool sea=ws<dist;
  if(z<1.&&!sea){ vec4 g=texture2D(tG,vUv); float k=1.-smoothstep(9000.,40000.,dist); float lum=dot(c,vec3(.3,.55,.15)); float ao=mix(1.,g.a,.92*k*(1.-.30*sat(lum*.7))); vec3 al=c/(c+.35); vec3 wp=uCam+p;
    // where a thing meets the ground: a short walk towards the sun in the depth picture
    float cs=1.; if(dist<2600.&&uIndoor<.5&&uDeep<.5){ /* no sun reaches under the ground */ vec3 n=nrm(vUv,p); if(dot(n,uSun)>.02){ float L=dist*.035+1.2,j=ign(gl_FragCoord.xy); for(int i=0;i<14;i++){ float t=(float(i)+j)/14.; vec3 r=p*.9985+n*dist*.0008+uSun*L*t*t; vec2 u=prj(r); if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float s=length(relAt(u)),q=length(r); if(s<q-dist*.0006&&s>q-L*.55){ cs=.0; break; } } cs=mix(cs,1.,smoothstep(1400.,2600.,dist)); } }
    c=c*ao*mix(.52,1.,cs)+g.rgb*al*1.15*k; }
  if(sea){ vec3 wp=uCam+rd*ws; vec3 n=waterN(wp.xz,ws,.6); float nv=sat(dot(n,-rd)); float F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(rd,n); R.y=abs(R.y)+.004; R=normalize(R); vec3 r=rd*ws; float st=ws*.012+1.5,j=ign(gl_FragCoord.xy); r+=R*st*j; float hit=0.; vec2 u; vec3 pr=r; for(int i=0;i<34;i++){ r+=R*st; u=prj(r); if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float zz=zAt(u); float s=zz>=1.?1e9:length(rel(u,zz)),q=length(r); if(s<q&&s>q-st*2.6-2.){ vec3 a=pr,b=r; for(int m=0;m<4;m++){ vec3 h=(a+b)*.5; vec2 v=prj(h); if(length(relAt(v))<length(h)) b=h; else a=h; } u=prj(b); if((uCam+relAt(u)).y>.3) hit=1.; break; } pr=r; st*=1.13; }
    if(hit>.5){ vec2 e=smoothstep(vec2(0.),vec2(.10),u)*smoothstep(vec2(0.),vec2(.10),1.-u); float f=e.x*e.y; c=mix(c,min(texture2D(tC,u).rgb,vec3(3.))*.92,sat(F*1.15)*f*(1.-smoothstep(9000.,26000.,ws))); } }
  vec4 a=texture2D(tA,vUv); gl_FragColor=vec4(c*a.a+a.rgb,1.); }`;

// billowing cells in three dimensions, tiling: the shape of a cumulus cloud
function puffs(S = 64) {
  const d = new Uint8Array(S * S * S), f = new Float32Array(S * S * S); let r = 1234; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (const [n, a] of [[4, 0.58], [8, 0.28], [16, 0.14]]) { const p = new Float32Array(n * n * n * 3); for (let i = 0; i < p.length; i++) p[i] = R(); const c = S / n; for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) { const X = x / c, Y = y / c, Z = z / c, i = X | 0, j = Y | 0, k = Z | 0; let m = 9; for (let w = -1; w < 2; w++) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = (((k + w + n) % n * n + (j + v + n) % n) * n + (i + u + n) % n) * 3; const e = i + u + p[q] - X, g = j + v + p[q + 1] - Y, h = k + w + p[q + 2] - Z; m = Math.min(m, e * e + g * g + h * h); } f[o] += a * Math.max(0, 1 - Math.sqrt(m)); } }
  for (let i = 0; i < d.length; i++) d[i] = Math.min(255, f[i] * 330); const t = new THREE.Data3DTexture(d, S, S, S); t.format = THREE.RedFormat; t.unpackAlignment = 1; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Ultra {
  constructor(post, wave) { this.post = post; const u = this.u = { tC: { value: null }, tZ: { value: null }, uIV: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uSz: { value: new THREE.Vector2() }, uFov: { value: 1 }, uClouds: { value: 1 }, uThin: { value: 1 }, t3: { value: puffs() }, uMist: { value: 1 }, tI: { value: null }, uDir: { value: new THREE.Vector2() }, tG: { value: null }, tA: { value: null }, tWave: { value: wave }, uDeep: { value: 0 }, uSea: { value: 1 } }; const M = (f) => mat({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }); this.gi = M(GI); this.blur = M(BLUR); this.air = M(AIR); this.comp = M(COMP); }
  free() { for (const k of ['g', 'g2', 'a', 'a2', 'out']) { this[k]?.dispose(); this[k] = null; } }
  resize(w, h) { this.free(); const T = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); const a = Math.ceil(w / 2), b = Math.ceil(h / 2); this.g = T(a, b); this.g2 = T(a, b); this.a = T(a, b); this.a2 = T(a, b); this.out = T(w, h); this.w = w; this.h = h; }
  /** returns the finished picture as a texture */
  render(cam, { world, clouds, deep }) {
    const P = this.post, u = this.u, V = new THREE.Matrix4().extractRotation(cam.matrixWorldInverse); u.uVP.value.multiplyMatrices(cam.projectionMatrix, V); u.uIV.value.copy(u.uVP.value).invert(); u.tC.value = P.rt.texture; u.tZ.value = P.rt.depthTexture; u.uSz.value.set(this.w, this.h); u.uFov.value = 0.5 / Math.tan(cam.fov * Math.PI / 360); u.uClouds.value = clouds ? 1 : 0; u.uSea.value = world ? 1 : 0; u.uDeep.value = deep ? 1 : 0; u.uThin.value = 1 - 0.6 * THREE.MathUtils.smoothstep(cam.position.y, 14000, 80000); u.uMist.value = world ? 0.18 + 0.62 * (1 - THREE.MathUtils.smoothstep(U.uSun.value.y, 0.05, 0.5)) : 0;
    const ac = P.r.autoClear; P.r.autoClear = false; const soft = (a, b, k) => { u.tI.value = a.texture; u.uDir.value.set(k / a.width, 0); P.pass(this.blur, b); u.tI.value = b.texture; u.uDir.value.set(0, k / a.height); P.pass(this.blur, a); };
    P.pass(this.gi, this.g); soft(this.g, this.g2, 1.3); P.pass(this.air, this.a); soft(this.a, this.a2, 1); u.tG.value = this.g.texture; u.tA.value = this.a.texture; P.pass(this.comp, this.out); P.r.autoClear = ac; return this.out.texture; }
}
