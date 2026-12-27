// Original night city + flight camera. Procedural: no models, no textures to download.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type Chapter = { id: string; kind: 'hero' | 'landmark' | 'interlude' | 'wide' | 'research' | 'contact'; side: number; tower?: string; label?: string };
export type Landmark = { id: string; label: string; pos: THREE.Vector3; top: number };

const FOG = new THREE.Color('#1d0b0d');
const rand = mulberry(26);
function mulberry(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const common = /* glsl */ `
uniform vec3 uFog; uniform float uFogD; uniform vec3 uCam; uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 fogit(vec3 c, vec3 p){ float d = length(p - uCam); float f = 1.0 - exp(-uFogD * uFogD * d * d); return mix(c, uFog, clamp(f, 0.0, 1.0)); }`;

const bVert = /* glsl */ `
attribute vec3 aInfo; varying vec3 vPos; varying vec3 vN; varying vec3 vInfo;
uniform vec3 uAccentInfo;
void main(){
  #ifdef USE_INSTANCING
    mat4 m = modelMatrix * instanceMatrix; vInfo = aInfo;
  #else
    mat4 m = modelMatrix; vInfo = uAccentInfo;
  #endif
  vec4 wp = m * vec4(position, 1.0); vPos = wp.xyz; vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const bFrag = /* glsl */ `
${common}
varying vec3 vPos; varying vec3 vN; varying vec3 vInfo;
void main(){
  vec3 n = normalize(vN); float seed = vInfo.x; float accent = vInfo.y;
  float hy = clamp(vPos.y / 220.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.020, 0.013, 0.016), vec3(0.060, 0.030, 0.034), hy);
  if (abs(n.y) > 0.5) { c = vec3(0.018, 0.012, 0.014); }
  else {
    float u = abs(n.x) > 0.5 ? vPos.z : vPos.x;
    vec2 g = vec2(u / 2.7, (vPos.y - 1.5) / 3.7);
    vec2 cell = floor(g); vec2 f = fract(g);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.80) * step(1.5, vPos.y);
    float r = hash(cell + seed * 97.0);
    float lit = step(0.70 - accent * 0.30, r);
    float k = hash(cell * 1.7 + seed);
    vec3 wc = k > 0.93 ? vec3(1.0, 0.92, 0.80) : (k > 0.86 ? vec3(1.2, 0.22, 0.16) : vec3(1.25, 0.62, 0.20));
    wc *= 0.25 + 0.6 * hash(cell + 7.0 + seed);
    wc = mix(wc, vec3(1.5, 0.95, 0.35), accent * 0.6);
    vec3 glass = vec3(0.03, 0.025, 0.035) + vec3(0.10, 0.03, 0.03) * hy;
    c = mix(c, lit > 0.5 ? wc : glass, win);
    // ground-level street glow
    c += vec3(0.55, 0.18, 0.05) * exp(-vPos.y / 5.0) * 0.35;
    // landmark gold bands
    c += vec3(1.6, 0.9, 0.25) * accent * step(fract(vPos.y / 24.0), 0.035);
  }
  gl_FragColor = vec4(fogit(c, vPos), 1.0);
}`;

function mat(frag: string, vert: string, extra: Record<string, THREE.IUniform> = {}, opts: THREE.ShaderMaterialParameters = {}) {
  return new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { ...shared, ...extra }, ...opts });
}
const shared = {
  uFog: { value: FOG }, uFogD: { value: 0.00085 }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 },
};

export function createCity(canvas: HTMLCanvasElement, chapters: Chapter[], opts: { mobile: boolean; reduced: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.25 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene();
  scene.background = FOG.clone();
  const camera = new THREE.PerspectiveCamera(opts.mobile ? 70 : 58, innerWidth / innerHeight, 1, 9000);

  // ---------- flight plan from chapters ----------
  const pos: THREE.Vector3[] = []; const look: THREE.Vector3[] = []; const landmarks: (Landmark | null)[] = [];
  const clear: { x: number; z: number; r: number }[] = [];
  let z = 860;
  const towerSpecs: { id: string; label: string; kind: string; x: number; z: number; h: number; dawn?: boolean }[] = [];
  chapters.forEach((ch, k) => {
    let lm: Landmark | null = null;
    switch (ch.kind) {
      case 'hero': pos.push(new THREE.Vector3(0, 30, z)); look.push(new THREE.Vector3(0, 46, z - 300)); break;
      case 'landmark': {
        z -= 210; const side = ch.side; const lx = side * 72, lz = z - 210;
        const h = ch.tower === 'spire' ? 300 : ch.tower === 'crown' ? 230 : ch.tower === 'needle' ? 260 : ch.tower === 'blade' ? 240 : ch.tower === 'block' ? 170 : 210;
        towerSpecs.push({ id: ch.id, label: ch.label || ch.id, kind: ch.tower || 'block', x: lx, z: lz, h, dawn: ch.tower === 'spire' });
        clear.push({ x: lx, z: lz, r: 40 });
        const alt = 64 + (k % 3) * 22;
        pos.push(new THREE.Vector3(-side * 10, alt, z));
        look.push(new THREE.Vector3(lx - side * 52, alt * 0.55 + h * 0.25, lz));
        lm = { id: ch.id, label: ch.label || ch.id, pos: new THREE.Vector3(lx, 0, lz), top: h };
        break;
      }
      case 'interlude': z -= 170; pos.push(new THREE.Vector3(0, 150, z)); look.push(new THREE.Vector3(0, 110, z - 500)); break;
      case 'wide': z -= 170; pos.push(new THREE.Vector3(14, 58, z)); look.push(new THREE.Vector3(-10, 70, z - 320)); break;
      case 'research': z -= 220; pos.push(new THREE.Vector3(-60, 560, z + 260)); look.push(new THREE.Vector3(0, 0, z - 760)); break;
      case 'contact': {
        z -= 300; const tz = z - 110;
        towerSpecs.push({ id: ch.id, label: 'Landing pad', kind: 'pad', x: 0, z: tz, h: 150 });
        clear.push({ x: 0, z: tz, r: 44 });
        pos.push(new THREE.Vector3(0, 172, tz + 46)); look.push(new THREE.Vector3(0, 150, tz - 700));
        break;
      }
    }
    landmarks.push(lm);
  });
  const pathPos = new THREE.CatmullRomCurve3(pos, false, 'centripetal');
  const pathLook = new THREE.CatmullRomCurve3(look, false, 'centripetal');

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTime: shared.uTime },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){ vec3 d = normalize(vD); float y = d.y;
        float north = smoothstep(0.2, -1.0, d.z) * 0.6 + 0.4;
        vec3 top = vec3(0.012, 0.008, 0.02), mid = vec3(0.09, 0.02, 0.035), hor = vec3(0.85, 0.20, 0.06) * north, low = vec3(0.11, 0.04, 0.04);
        vec3 c = y > 0.0 ? mix(mix(hor, mid, smoothstep(0.0, 0.10, y)), top, smoothstep(0.10, 0.6, y)) : mix(low, vec3(0.03,0.015,0.02), smoothstep(0.0, -0.2, y));
        c += vec3(1.1, 0.55, 0.12) * pow(max(0.0, 1.0 - abs(y) * 9.0), 3.0) * north * 0.55;
        vec2 sp = floor(vec2(atan(d.x, d.z) * 600.0, y * 600.0)); float s = h(sp);
        c += step(0.9985, s) * smoothstep(0.08, 0.4, y) * vec3(1.0, 0.9, 0.8) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 90.0));
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(sky);

  // ---------- ground, streets, water ----------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 3800).rotateX(-Math.PI / 2).translate(0, 0, -850), mat(`${common}
    varying vec3 vPos; void main(){ vec3 c = vec3(0.025,0.016,0.018);
      float ax = abs(vPos.x); float av = step(mod(vPos.x + 30.0, 60.0), 14.0) + step(ax, 30.0);
      float st = step(mod(vPos.z, 26.0), 7.0);
      float road = clamp(av + st, 0.0, 1.0);
      c = mix(c, vec3(0.035, 0.022, 0.022), road);
      float dash = step(ax, 0.35) * step(fract(vPos.z / 9.0), 0.5);
      c += vec3(1.2, 0.7, 0.2) * dash * 0.5;
      gl_FragColor = vec4(fogit(c, vPos), 1.0); }`,
    `varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`));
  scene.add(ground);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2).translate(0, -0.8, -900), mat(`${common}
    varying vec3 vPos; void main(){
      vec3 v = normalize(vPos - uCam); float fres = pow(1.0 - abs(v.y), 4.0);
      float n = hash(floor(vPos.xz * vec2(0.6, 0.08) + vec2(0.0, uTime * 0.6)));
      vec3 c = vec3(0.012, 0.008, 0.012) + vec3(0.55, 0.16, 0.05) * fres * 0.5;
      c += vec3(1.2, 0.6, 0.18) * step(0.985, n) * fres * 1.2;
      gl_FragColor = vec4(fogit(c, vPos), 1.0); }`,
    `varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`));
  scene.add(water);

  // ---------- buildings (instanced) ----------
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const lots: number[][] = []; // x, z, w, d, h, seed, accent
  const isClear = (x: number, zz: number, w: number, d: number) => {
    if (Math.abs(x) - w / 2 < 32) return false;
    for (const c of clear) if (Math.hypot(x - c.x, zz - c.z) < c.r + Math.max(w, d) / 2) return false;
    return true;
  };
  const density = (zz: number) => {
    const down = Math.exp(-((zz - 560) ** 2) / (2 * 260 ** 2));
    const mid = Math.exp(-((zz + 1050) ** 2) / (2 * 420 ** 2));
    return 0.18 + 0.9 * down + 1.15 * mid;
  };
  const step = opts.mobile ? 1.35 : 1;
  for (let zz = 890; zz > -2550; zz -= 26) {
    for (let ax = -270; ax < 270; ax += 60) {
      // block between avenues: [ax+14, ax+60]
      let x = ax + 14 + 1;
      while (x < ax + 59) {
        const w = (8 + rand() * 10) * step; const d = 15 + rand() * 3;
        const cx = x + w / 2; x += w + 1.2;
        if (cx > ax + 59) break;
        if (!isClear(cx, zz - 13 - 3.5, w, d)) continue;
        const dens = density(zz);
        let h = 10 + rand() * 30 * dens + (rand() < 0.08 * dens ? rand() * 150 * dens : 0);
        if (Math.abs(cx) < 70) h *= 1.15;
        lots.push([cx, zz - 3.5 - d / 2 - 2, w, d, Math.min(h, 230), rand(), 0]);
        if (h > 70 && rand() < 0.6) lots.push([cx, zz - 3.5 - d / 2 - 2, w * 0.66, d * 0.66, Math.min(h, 230) + 8 + rand() * 30, rand(), 0]);
      }
    }
  }
  // far boroughs across the water
  for (let i = 0; i < (opts.mobile ? 1600 : 3200); i++) {
    const side = rand() < 0.5 ? -1 : 1; const x = side * (360 + rand() * 1500); const zz = 1400 - rand() * 4400;
    const w = 8 + rand() * 14; lots.push([x, zz, w, w, 6 + rand() * rand() * 60, rand(), 0]);
  }
  for (let i = 0; i < (opts.mobile ? 500 : 1100); i++) {
    const x = -1300 + rand() * 2600; const zz = -2700 - rand() * 1600;
    const w = 8 + rand() * 14; lots.push([x, zz, w, w, 10 + rand() * rand() * 120, rand(), 0]);
  }
  const city = new THREE.InstancedMesh(box, mat(bFrag, bVert), lots.length);
  const info = new Float32Array(lots.length * 3); const m4 = new THREE.Matrix4();
  const beaconPts: number[] = [];
  lots.forEach((l, i) => {
    m4.makeScale(l[2], l[4], l[3]).setPosition(l[0], 0, l[1]); city.setMatrixAt(i, m4);
    info.set([l[5], l[6], l[4]], i * 3);
    if (l[4] > 95 && Math.abs(l[0]) < 300) beaconPts.push(l[0], l[4] + 1.5, l[1], rand() * 6.28);
  });
  box.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
  city.frustumCulled = false;
  scene.add(city);

  // aircraft warning lights
  const bGeo = new THREE.BufferGeometry();
  const bp = new Float32Array(beaconPts.length / 4 * 3); const bph = new Float32Array(beaconPts.length / 4);
  for (let i = 0; i < bph.length; i++) { bp.set(beaconPts.slice(i * 4, i * 4 + 3), i * 3); bph[i] = beaconPts[i * 4 + 3]; }
  bGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bGeo.setAttribute('aPh', new THREE.BufferAttribute(bph, 1));
  const beacons = new THREE.Points(bGeo, mat(`${common} varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(3.0, 0.25, 0.15) * vA * (1.0 - d * 2.0), 1.0); }`,
    `uniform float uTime; attribute float aPh; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vA = 0.25 + 0.75 * step(0.5, fract(uTime * 0.5 + aPh)); gl_PointSize = 900.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    {}, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(beacons);

  // ---------- traffic ----------
  const lanes = [-25, -19, 19, 25, ...Array.from({ length: 9 }, (_, i) => -270 + 60 * i + 7).filter((x) => Math.abs(x) > 40)];
  const nCars = opts.mobile ? 700 : 1600;
  const carGeo = new THREE.InstancedBufferGeometry();
  carGeo.index = new THREE.BoxGeometry(0.9, 0.5, 3.4).translate(0, 0.6, 0).index;
  const cb = new THREE.BoxGeometry(0.9, 0.5, 3.4).translate(0, 0.6, 0);
  carGeo.setAttribute('position', cb.getAttribute('position'));
  const ca = new Float32Array(nCars * 4);
  for (let i = 0; i < nCars; i++) {
    const x = lanes[Math.floor(rand() * lanes.length)] + (rand() - 0.5) * 3;
    const dir = rand() < 0.5 ? 1 : -1;
    ca.set([x, rand() * 3400, (10 + rand() * 18) * dir, dir], i * 4);
  }
  carGeo.setAttribute('aCar', new THREE.InstancedBufferAttribute(ca, 4)); carGeo.instanceCount = nCars;
  const cars = new THREE.Mesh(carGeo, mat(`${common} varying float vDir; varying vec3 vPos; void main(){ vec3 c = vDir > 0.0 ? vec3(3.2, 0.25, 0.12) : vec3(3.0, 1.9, 0.7); gl_FragColor = vec4(fogit(c, vPos), 1.0); }`,
    `uniform float uTime; attribute vec4 aCar; varying float vDir; varying vec3 vPos;
     void main(){ float zz = 900.0 - mod(aCar.y + uTime * aCar.z, 3400.0); vec3 p = position + vec3(aCar.x, 0.0, zz); vDir = aCar.w; vec4 w = modelMatrix * vec4(p,1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`));
  cars.frustumCulled = false;
  scene.add(cars);

  // ---------- bridges ----------
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.95, 0.35) });
  const dark = mat(bFrag, bVert, { uAccentInfo: { value: new THREE.Vector3(0.3, 0, 0) } });
  for (const bz of [420, -620, -1700]) {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(700, 3, 22).translate(0, 30, 0), dark); g.add(deck);
    const lights = new THREE.Mesh(new THREE.BoxGeometry(700, 0.6, 0.6).translate(0, 32, 11), gold); g.add(lights);
    const lights2 = lights.clone(); lights2.position.z = -22; g.add(lights2);
    for (const tx of [-210, 210]) {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(10, 120, 26).translate(tx, 60, 0), dark));
    }
    for (const side of [-11, 11]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 60; i++) { const x = -350 + (700 * i) / 60; const ax = Math.abs(x);
        const y = ax < 210 ? 34 + 86 * (ax / 210) ** 2 : 120 - 86 * ((ax - 210) / 140); pts.push(new THREE.Vector3(x, Math.max(y, 32), side)); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.35, 4), gold));
    }
    g.position.set(620, 0, bz); scene.add(g);
  }

  // ---------- landmarks ----------
  const rings: THREE.Mesh[] = []; const orbs: THREE.Mesh[] = [];
  for (const t of towerSpecs) {
    const g = new THREE.Group(); g.position.set(t.x, 0, t.z);
    const m = mat(bFrag, bVert, { uAccentInfo: { value: new THREE.Vector3(rand(), 1, 0) } });
    const add = (geo: THREE.BufferGeometry, y = 0) => { const me = new THREE.Mesh(geo, m); me.position.y = y; g.add(me); return me; };
    const H = t.h;
    if (t.kind === 'spire') {
      add(new THREE.BoxGeometry(38, H * 0.55, 38).translate(0, H * 0.275, 0));
      add(new THREE.BoxGeometry(28, H * 0.25, 28).translate(0, H * 0.125, 0), H * 0.55);
      add(new THREE.BoxGeometry(18, H * 0.12, 18).translate(0, H * 0.06, 0), H * 0.8);
      add(new THREE.CylinderGeometry(0.6, 3, H * 0.22, 6).translate(0, H * 0.11, 0), H * 0.92);
    } else if (t.kind === 'crown') {
      add(new THREE.BoxGeometry(36, H * 0.6, 36).translate(0, H * 0.3, 0));
      for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(13 - i * 3, 16 - i * 3, 14, 8).translate(0, 7, 0), H * 0.6 + i * 14);
      add(new THREE.ConeGeometry(4, 30, 8).translate(0, 15, 0), H * 0.6 + 56);
    } else if (t.kind === 'blade') {
      const b = add(new THREE.BoxGeometry(48, H, 12).translate(0, H / 2, 0)); b.rotation.y = 0.5;
      const b2 = add(new THREE.BoxGeometry(30, H * 0.12, 10).translate(0, H * 0.06, 0), H); b2.rotation.y = 0.5;
    } else if (t.kind === 'needle') {
      add(new THREE.CylinderGeometry(10, 16, H * 0.85, 16).translate(0, H * 0.425, 0));
      add(new THREE.CylinderGeometry(0.4, 1.6, H * 0.3, 6).translate(0, H * 0.15, 0), H * 0.85);
    } else if (t.kind === 'stepped') {
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(40 - i * 7, H * 0.2, 40 - i * 7).translate(0, H * 0.1, 0), i * H * 0.2);
    } else if (t.kind === 'pad') {
      add(new THREE.BoxGeometry(46, H, 46).translate(0, H / 2, 0));
      const pad = new THREE.Mesh(new THREE.RingGeometry(14, 16, 48).rotateX(-Math.PI / 2), gold); pad.position.y = H + 0.3; g.add(pad);
      const cross = new THREE.Mesh(new THREE.PlaneGeometry(2, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.3, 0.2) })); cross.position.y = H + 0.3; g.add(cross);
      const c2 = cross.clone(); c2.rotation.y = Math.PI / 2; g.add(c2);
    } else {
      add(new THREE.BoxGeometry(46, H, 40).translate(0, H / 2, 0));
      add(new THREE.BoxGeometry(30, 18, 24).translate(0, 9, 0), H);
    }
    if (t.kind !== 'pad') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(40, 0.5, 6, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.0, 0.3), transparent: true, opacity: 0.85 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = H * 0.62; g.add(ring); rings.push(ring);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(t.dawn ? 7 : 2.2, 20, 12), new THREE.MeshBasicMaterial({ color: t.dawn ? new THREE.Color(3, 1.4, 0.4) : new THREE.Color(3, 0.3, 0.2) }));
      beacon.position.y = H + (t.dawn ? 10 : 2); g.add(beacon); orbs.push(beacon);
    }
    scene.add(g);
  }

  // ---------- post ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.45, 0.72);
  composer.addPass(bloom); composer.addPass(new OutputPass());

  // ---------- flight state ----------
  let u = 0, target = 0, last = performance.now(), mx = 0, my = 0, sx = 0, sy = 0, prevPos = new THREE.Vector3();
  const tmpL = new THREE.Vector3(); let roll = 0; let speed = 0;
  const state = { speed: 0, alt: 0, heading: 0, u: 0 };

  function setProgress(p: number) { target = THREE.MathUtils.clamp(p, 0, 1); if (opts.reduced) u = target; }
  function setPointer(x: number, y: number) { mx = x; my = y; }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    shared.uTime.value = now / 1000;
    if (!opts.reduced) u += (target - u) * (1 - Math.exp(-dt * 2.6));
    const p = pathPos.getPointAt(Math.min(u, 0.9999)); const l = pathLook.getPointAt(Math.min(u, 0.9999));
    if (!opts.reduced) { p.y += Math.sin(now / 900) * 0.6; sx += (mx - sx) * dt * 3; sy += (my - sy) * dt * 3; }
    camera.position.copy(p);
    tmpL.copy(l).sub(p);
    const yawOff = -sx * 0.14, pitchOff = -sy * 0.07;
    tmpL.applyAxisAngle(new THREE.Vector3(0, 1, 0), yawOff); tmpL.y += pitchOff * tmpL.length();
    camera.lookAt(tmpL.add(p));
    const vel = p.clone().sub(prevPos); prevPos.copy(p);
    const side = new THREE.Vector3().crossVectors(camera.getWorldDirection(new THREE.Vector3()), camera.up).dot(vel);
    roll += (THREE.MathUtils.clamp(-side * 0.04, -0.25, 0.25) - roll) * Math.min(1, dt * 3);
    if (!opts.reduced) camera.rotateZ(roll);
    speed += (vel.length() / Math.max(dt, 0.001) - speed) * Math.min(1, dt * 4);
    shared.uCam.value.copy(p);
    for (const r of rings) r.rotation.z += dt * 0.25;
    composer.render();
    const dir = camera.getWorldDirection(new THREE.Vector3());
    state.speed = speed; state.alt = p.y; state.heading = (Math.atan2(dir.x, -dir.z) * 180 / Math.PI + 360) % 360; state.u = u;
  }
  function project(v: THREE.Vector3) { const q = v.clone().project(camera); return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight, behind: q.z > 1, dist: v.distanceTo(camera.position) }; }
  return { frame, setProgress, setPointer, resize, landmarks, project, state, renderer, dispose: () => renderer.dispose() };
}
