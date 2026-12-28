import './style.css';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const NAMES = ['Molten gold', 'Engine core', 'Gold dust', 'Red glass', 'Silk ribbon'];
const q = new URLSearchParams(location.search); const C = Math.min(5, Math.max(1, +(q.get('c') || 1)));
document.querySelector('.pick')!.innerHTML = NAMES.map((n, i) => `<a href="?c=${i + 1}"${i + 1 === C ? ' aria-current="page"' : ''}>${i + 1} · ${n}</a>`).join('');
if (C === 3) document.body.classList.add('dark');

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 200); camera.position.set(0, 0, 10);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let p = 0, ps = 0, mx = 0, my = 0, sx = 0, sy = 0;
addEventListener('scroll', () => { p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight); }, { passive: true });
addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); });
const narrow = () => camera.aspect < 0.9;
const lane = () => { const k = [1, -1, 1, 0]; const f = Math.min(2.999, ps * 3); const i = Math.floor(f); let e = f - i; e = e < 0.4 ? 0 : (e - 0.4) / 0.6; e = e * e * (3 - 2 * e); return (k[i] + (k[i + 1] - k[i]) * e) * side(); };
const side = () => (narrow() ? 0 : Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect * 0.5);

async function env(rot = 0) {
  const hdr = await new HDRLoader().loadAsync('./env/studio.hdr'); hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; scene.environmentRotation.y = rot;
}
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;} vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);} vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
i=mod289(i);vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}`;

type Tick = (t: number, dt: number) => void;
const builders: Record<number, () => Promise<Tick>> = {
  // 1. Molten gold: liquid chrome-gold that keeps reshaping; red light pooled in the folds
  1: async () => {
    await env(0.6);
    const u = { uT: { value: 0 }, uA: { value: 0.16 }, uF: { value: 0.6 } };
    const mat = new THREE.MeshPhysicalMaterial({ color: '#f0be63', metalness: 1, roughness: 0.08, clearcoat: 0.6, iridescence: 0.25, iridescenceIOR: 1.6 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT,uA,uF;\n${NOISE}\nfloat dsp(vec3 p){return snoise(p*uF+vec3(0.,0.,uT*.35))*uA+snoise(p*uF*1.7-uT*.2)*uA*.25;}\nvarying float vD;`)
        .replace('#include <beginnormal_vertex>', `vec3 nrm=normalize(position);vec3 tg=normalize(cross(nrm,abs(nrm.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.)));vec3 bt=cross(nrm,tg);float e=.01;
          vec3 p0=nrm*(1.4+dsp(nrm*1.4));vec3 p1=normalize(nrm+tg*e);p1*=1.4+dsp(p1*1.4);vec3 p2=normalize(nrm+bt*e);p2*=1.4+dsp(p2*1.4);
          vec3 objectNormal=normalize(cross(p1-p0,p2-p0));vD=dsp(nrm*1.4);`)
        .replace('#include <begin_vertex>', 'vec3 transformed=p0;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.55,.04,.05)*smoothstep(.05,-.35,vD)*.9;');
    };
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 90), mat); scene.add(blob);
    const l1 = new THREE.PointLight('#ff2a2a', 40, 20); l1.position.set(-3, -1, 3); const l2 = new THREE.PointLight('#ffd28a', 30, 20); l2.position.set(3, 3, 4);
    scene.add(l1, l2);
    return (t) => {
      u.uT.value = t; u.uA.value = 0.14 + Math.sin(ps * Math.PI) * 0.3; u.uF.value = 0.55 + ps * 0.6;
      blob.position.x = lane();
      blob.position.y = narrow() ? 1.35 : 0; blob.rotation.set(sy * 0.3, t * 0.1 + sx * 0.5, 0); blob.scale.setScalar(narrow() ? 0.62 : 1);
    };
  },
  // 2. Engine core: machined red and gold rings that spin up and assemble
  2: async () => {
    await env(1.2);
    const red = new THREE.MeshPhysicalMaterial({ color: '#a3101b', metalness: 0.7, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
    const gold = new THREE.MeshPhysicalMaterial({ color: '#e8b45c', metalness: 1, roughness: 0.18 });
    const steel = new THREE.MeshPhysicalMaterial({ color: '#d8d2c8', metalness: 1, roughness: 0.3, anisotropy: 0.8 });
    const g = new THREE.Group(); scene.add(g);
    const rings: { m: THREE.Group; sp: number; z: number }[] = [];
    const spec = [[0.55, 0.75, 3, gold], [0.85, 1.05, 12, red], [1.12, 1.18, 1, steel], [1.25, 1.55, 18, red], [1.62, 1.68, 1, gold], [1.75, 2.0, 7, steel], [2.08, 2.14, 1, gold]] as const;
    spec.forEach(([r0, r1, n, m], i) => {
      const grp = new THREE.Group(); const gap = n > 1 ? 0.06 : 0; const a = (Math.PI * 2) / n;
      for (let k = 0; k < n; k++) {
        const sh = new THREE.Shape(); const a0 = k * a + gap / 2, a1 = (k + 1) * a - gap / 2;
        sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, r0, a1, a0, true);
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12 + (i % 3) * 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3, curveSegments: 48 });
        geo.translate(0, 0, -0.06); grp.add(new THREE.Mesh(geo, m));
      }
      g.add(grp); rings.push({ m: grp, sp: (i % 2 ? -1 : 1) * (0.15 + i * 0.05), z: (i - 3) * 0.55 });
    });
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 64, 32), new THREE.MeshPhysicalMaterial({ color: '#ffd9a0', metalness: 1, roughness: 0.05, emissive: '#ff8a3d', emissiveIntensity: 0.6 }));
    g.add(hub); const glow = new THREE.PointLight('#ff9a4a', 12, 6); g.add(glow);
    for (let i = 0; i < 24; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 12), gold); const a = (i / 24) * Math.PI * 2; b.position.set(Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0.16); b.rotation.x = Math.PI / 2; rings[3].m.add(b); }
    return (t) => {
      const ex = Math.sin(Math.min(1, ps * 1.6) * Math.PI); // explode mid-scroll, reassemble at the end
      rings.forEach((r, i) => { r.m.rotation.z += 0.016 * r.sp * (1 + ex * 3); r.m.position.z = r.z * ex * 1.3; r.m.rotation.x = ex * (i - 3) * 0.08; });
      g.position.x = lane();
      g.position.y = narrow() ? 1.35 : 0; g.scale.setScalar(narrow() ? 0.5 : 0.95);
      g.rotation.set(-0.45 + ex * 0.2 + sy * 0.2, 0.55 - ex * 0.9 + sx * 0.4 + Math.sin(t * 0.3) * 0.05, 0);
      (hub.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.5 + ex * 1.5;
    };
  },
  // 3. Gold dust: 60k particles on rich crimson; they form the P, then DawnCore, then 187, then a sphere
  3: async () => {
    const N = innerWidth < 760 ? 26000 : 60000;
    const sample = (text: string, font: string, w = 1024, h = 512): Float32Array => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2);
      const d = g.getImageData(0, 0, w, h).data; const pts: number[] = [];
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 128) pts.push(x, y);
      const out = new Float32Array(N * 3); const sc = 6.2 / w;
      for (let i = 0; i < N; i++) { const k = (Math.random() * (pts.length / 2)) | 0; out.set([(pts[k * 2] - w / 2) * sc + (Math.random() - .5) * .02, -(pts[k * 2 + 1] - h / 2) * sc + (Math.random() - .5) * .02, (Math.random() - .5) * 0.25], i * 3); }
      return out;
    };
    await document.fonts.load('600 400px "Cormorant Garamond"');
    const sphere = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(1.7 + Math.random() * 0.05); sphere.set([v.x, v.y, v.z], i * 3); }
    const shapes = [sample('P', '600 440px "Cormorant Garamond"'), sample('DawnCore', '600 230px "Cormorant Garamond"'), sample('187', '600 380px "Cormorant Garamond"'), sphere];
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const rnd = new Float32Array(N); for (let i = 0; i < N; i++) rnd[i] = Math.random(); geo.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
    shapes.forEach((s, i) => geo.setAttribute(`aS${i}`, new THREE.BufferAttribute(s, 3)));
    const u = { uT: { value: 0 }, uP: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uOff: { value: new THREE.Vector3() } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uT,uP,uPx; uniform vec3 uOff; attribute vec3 aS0,aS1,aS2,aS3; attribute float aR; varying float vR;
        ${NOISE}
        void main(){ float s=uP*3.; float k=clamp(s-floor(s),0.,1.); float st=floor(s);
          float e=smoothstep(.15+aR*.25,.85+aR*.1,k);
          vec3 a=st<1.?aS0:st<2.?aS1:st<3.?aS2:aS3; vec3 b=st<1.?aS1:st<2.?aS2:aS3;
          vec3 p=mix(a,b,e); float sw=sin(e*3.14159);
          p+=vec3(snoise(p*.7+uT*.15),snoise(p*.7+9.+uT*.15),snoise(p*.7+19.))*(.03+sw*1.1);
          p+=uOff; vR=aR; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
          gl_PointSize=(1.2+aR*2.2+sw*1.5)*uPx*(9./-mv.z); }`,
      fragmentShader: `uniform float uT; varying float vR; void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); if(d>.5)discard;
          float tw=.65+.35*sin(uT*3.+vR*60.); vec3 col=mix(vec3(1.,.72,.32),vec3(1.,.93,.75),vR*vR);
          gl_FragColor=vec4(col*tw,(1.-d*2.)*.55); }` });
    const pts = new THREE.Points(geo, mat); scene.add(pts);
    renderer.setClearColor(0x000000, 0);
    document.body.style.background = 'radial-gradient(90% 70% at 70% 30%, #c8302c, #8c0f19 60%, #5e0a12)';
    return (t) => { u.uT.value = t; u.uP.value = Math.min(0.999, ps); pts.position.set(narrow() ? 0 : side() * (ps < 0.33 ? 1 : ps < 0.66 ? -1 : ps < 0.9 ? 0.9 : 0) * (0.9), narrow() ? 1.4 : 0, 0); pts.scale.setScalar(narrow() ? 0.5 : 1); pts.rotation.set(sy * 0.15, sx * 0.3 + Math.sin(t * .2) * .08, 0); };
  },
  // 4. Red glass: a slab of ruby glass refracting gold lettering behind it
  4: async () => {
    await env(2.2);
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d')!;
    await document.fonts.load('600 300px "Cormorant Garamond"');
    g.fillStyle = '#f8f2ea'; g.fillRect(0, 0, 2048, 1024);
    const grad = g.createLinearGradient(0, 300, 0, 760); grad.addColorStop(0, '#e8b45c'); grad.addColorStop(1, '#a4701a');
    g.fillStyle = grad; g.font = '600 900px "Cormorant Garamond"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 1024, 560);
    g.strokeStyle = 'rgba(179,20,31,.5)'; g.lineWidth = 3; for (let i = 0; i < 30; i++) { g.beginPath(); g.moveTo(400 + i * 42, 0); g.lineTo(400 + i * 42, 1024); g.globalAlpha = .22; g.stroke(); } g.globalAlpha = 1; const fade = g.createRadialGradient(1024, 512, 300, 1024, 512, 1000); fade.addColorStop(0, 'rgba(248,242,234,0)'); fade.addColorStop(1, 'rgba(248,242,234,1)'); g.fillStyle = fade; g.fillRect(0, 0, 2048, 1024);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); back.position.z = -4; scene.add(back);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#ffd6d6', metalness: 0, roughness: 0.0, transmission: 1, thickness: 1.2, ior: 1.5, dispersion: 6, attenuationColor: new THREE.Color('#e0303a'), attenuationDistance: 2.2, clearcoat: 1, specularIntensity: 1 });
    const slab = new THREE.Mesh(new RoundedBoxGeometry(1.5, 3.4, 1.2, 8, 0.22), glass); scene.add(slab);
    const goldM = new THREE.MeshPhysicalMaterial({ color: '#e8b45c', metalness: 1, roughness: 0.12 });
    const orbs = [0.32, 0.18, 0.24].map((r, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), i === 1 ? goldM : glass); scene.add(m); return m; });
    return (t) => {
      const x = lane();
      slab.position.set(x, narrow() ? 1.35 : 0, 0); slab.scale.setScalar(narrow() ? 0.55 : 1);
      slab.rotation.set(0.15 + sy * 0.25, t * 0.25 + ps * 4 + sx * 0.6, 0.18 - ps * 0.3);
      orbs.forEach((o, i) => { const a = t * (0.4 + i * 0.15) + i * 2.1; o.position.set(x + Math.cos(a) * (1.5 + i * 0.25), slab.position.y + Math.sin(a * 1.3) * 1.1, Math.sin(a) * 1.2); });
      back.position.set(x, slab.position.y, -3.5); back.scale.setScalar(narrow() ? 0.7 : 1);
    };
  },
  // 5. Silk ribbon: one long red satin and gold ribbon, flowing through space as you scroll
  5: async () => {
    await env(0.3);
    const SEG = 420, W = 0.5;
    const geo = new THREE.BufferGeometry(); const pos = new Float32Array(SEG * 2 * 3); const uv = new Float32Array(SEG * 2 * 2); const idx: number[] = [];
    for (let i = 0; i < SEG; i++) { uv.set([i / (SEG - 1), 0, i / (SEG - 1), 1], i * 4); if (i < SEG - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const front = new THREE.MeshPhysicalMaterial({ color: '#b0101c', roughness: 0.42, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color('#ff8a7a'), side: THREE.FrontSide, clearcoat: 0.3 });
    const backM = new THREE.MeshPhysicalMaterial({ color: '#e8b45c', metalness: 1, roughness: 0.22, side: THREE.BackSide });
    const geos = [geo, geo.clone(), geo.clone()]; const strands = geos.map((gg, k) => { const f = k === 1 ? new THREE.MeshPhysicalMaterial({ color: '#e8b45c', metalness: 1, roughness: 0.2, side: THREE.DoubleSide }) : front; const a = new THREE.Mesh(gg, f), b = new THREE.Mesh(gg, backM); scene.add(a, b); return gg; });
    const key = new THREE.DirectionalLight('#fff1dc', 2.5); key.position.set(-3, 4, 5); scene.add(key);
    const P = new THREE.Vector3(), T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), Q = new THREE.Vector3();
    let ph = 0; const path = (s: number, t: number, o: THREE.Vector3) => o.set(Math.sin(s * 5.2 + t * 0.3 + ph) * 1.6 + Math.sin(s * 2.1 + ph * 2) * 0.6 + 2.3, Math.cos(s * 4.3 + t * 0.25 + ph) * 1.0 + Math.sin(s * 9 + t * .4) * 0.2, (s - 0.5) * 16);
    return (t) => {
      geos.forEach((gg, k) => { ph = k * 0.55; const pos = gg.attributes.position.array as Float32Array;
      for (let i = 0; i < SEG; i++) {
        const s = i / (SEG - 1); path(s, t, P); path(s + 0.002, t, Q); T.subVectors(Q, P).normalize();
        B.crossVectors(T, up).normalize(); Nn.crossVectors(B, T);
        const tw = s * 7 + t * 0.5 + ps * 6 + k; const w = W * (0.5 + 0.5 * Math.sin(s * Math.PI)) * (k === 1 ? 0.55 : 1);
        const d = B.clone().multiplyScalar(Math.cos(tw)).addScaledVector(Nn, Math.sin(tw)).multiplyScalar(w);
        pos.set([P.x - d.x, P.y - d.y, P.z - d.z, P.x + d.x, P.y + d.y, P.z + d.z], i * 6);
      }
      gg.attributes.position.needsUpdate = true; gg.computeVertexNormals(); });
      const z = 9 - ps * 12; const cx = narrow() ? 1.9 : -0.2; camera.position.set(cx + sx * 0.5, 0.2 - sy * 0.4 + (narrow() ? -1.2 : 0), z); camera.lookAt(cx, narrow() ? -2.2 : 0, z - 10);
    };
  },
};

builders[C]().then((tick) => {
  let last = performance.now(), t0 = last;
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = reduced ? 0 : (now - t0) / 1000;
    ps += (p - ps) * Math.min(1, dt * 4); sx += (mx - sx) * Math.min(1, dt * 3); sy += (my - sy) * Math.min(1, dt * 3);
    tick(t, dt); renderer.render(scene, camera); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop); document.documentElement.classList.add('ready');
  (window as unknown as { __set: (v: number) => void }).__set = (v: number) => { p = ps = v; };
});
