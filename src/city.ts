// Real Manhattan at sunrise, built from open map data (Overture Maps / OpenStreetMap, see scripts/build_nyc.py).
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeAtlas } from './facades';
import { TilesRenderer } from '3d-tiles-renderer';
import { CesiumIonAuthPlugin, GLTFExtensionsPlugin, TilesFadePlugin, TileCompressionPlugin } from '3d-tiles-renderer/plugins';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export type Chapter = { id: string; kind: 'hero' | 'landmark' | 'interlude' | 'wide' | 'research' | 'achievements' | 'contact'; side: number; label?: string };
export type Landmark = { id: string; label: string; pos: THREE.Vector3; top: number };
type Meta = {
  route: number[]; park: [number, number]; tall: { x: number; z: number; h: number; r: number; name: string | null }[];
  chunks: { layer: number; ox: number; oz: number; nv: number; ni: number; p: number; a: number; i: number }[];
  trees: number[]; lanes: { c: string; p: number[] }[]; sun: { az: number; el: number }; attribution: string;
};

const rand = mulberry(26);
function mulberry(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

async function fetchWithProgress(url: string, onBytes: (n: number) => void) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
  const reader = r.body.getReader(); const parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes(n); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}

function skyMesh(sunDir: THREE.Vector3, scale: number) {
  const s = new Sky(); s.scale.setScalar(scale); const u = s.material.uniforms;
  u.turbidity.value = 3.2; u.rayleigh.value = 1.9; u.mieCoefficient.value = 0.0045; u.mieDirectionalG.value = 0.86; u.sunPosition.value.copy(sunDir);
  return s;
}

export async function createCity(canvas: HTMLCanvasElement, chapters: Chapter[], opts: { mobile: boolean; reduced: boolean; base: string; ionToken?: string; ionAsset?: string; onProgress: (f: number) => void }) {
  let metaBytes = 0, binBytes = 0;
  // photo-real mode: Google Photorealistic 3D Tiles through Cesium ion; falls back to the open-data city
  let photo = false;
  if (opts.ionToken) {
    try { const r = await fetch(`https://api.cesium.com/v1/assets/${opts.ionAsset}/endpoint?access_token=${opts.ionToken}`); photo = r.ok; } catch { photo = false; }
  }
  const TOTAL = photo ? 1.1e6 : 14.9e6;
  const tick = () => opts.onProgress(Math.min(0.99, (metaBytes + binBytes) / TOTAL));
  const [metaBuf, bin] = await Promise.all([
    fetchWithProgress(`${opts.base}nyc/meta.json`, (n) => { metaBytes = n; tick(); }),
    photo ? Promise.resolve(new ArrayBuffer(0)) : fetchWithProgress(`${opts.base}nyc/city.bin`, (n) => { binBytes = n; tick(); }),
  ]);
  const meta: Meta = JSON.parse(new TextDecoder().decode(metaBuf));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.mobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.2 : 1.5));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.62;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.mobile ? 68 : 55, innerWidth / innerHeight, 1.5, 26000);
  const timeU = { value: 0 };

  // ---------- sunrise sky, sun, haze ----------
  const az = THREE.MathUtils.degToRad(photo ? 112 : meta.sun.az), el = THREE.MathUtils.degToRad(photo ? 9 : meta.sun.el);
  const sunDir = V(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
  scene.add(skyMesh(sunDir, 20000));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); envScene.add(skyMesh(sunDir, 1000));
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.75;
  scene.fog = new THREE.FogExp2(new THREE.Color('#e7c9b2'), photo ? 0.00006 : 0.000115);
  const sun = new THREE.DirectionalLight(new THREE.Color('#ffd0a1'), 4.2);
  sun.castShadow = true; const smz = opts.mobile ? 1024 : 2048;
  sun.shadow.mapSize.set(smz, smz); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.6;
  Object.assign(sun.shadow.camera, { left: -520, right: 520, top: 520, bottom: -520, near: 10, far: 4000 });
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(new THREE.Color('#bcd4ff'), new THREE.Color('#d8b08c'), 1.15));

  // ---------- buildings + ground from city.bin (fallback mode) ----------
  if (!photo) {
  const atlas = makeAtlas(renderer);
  const bmat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 1, metalness: 1 });
  bmat.onBeforeCompile = (sh) => {
    sh.uniforms.uAtlas = { value: atlas.color }; sh.uniforms.uOrm = { value: atlas.orm };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAttr; varying vec3 vWP; varying float vAttr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz; vAttr = aAttr;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; uniform sampler2D uOrm; varying vec3 vWP; varying float vAttr;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
        vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP)));
        float styl = mod(vAttr, 8.0); float seed = floor(vAttr / 8.0) / 31.0;
        bool roof = abs(fn.y) > 0.6;
        bool glassy = styl < 0.5 || styl > 6.5;
        vec2 mdl = glassy ? vec2(12.0, 16.0) : vec2(12.0, 14.4);
        vec2 hz = normalize(vec2(-fn.z, fn.x) + 1e-5);
        vec2 raw = vec2(dot(vWP.xz, hz) + seed * 37.0, vWP.y - 0.6) / mdl;
        vec2 auv = vec2((styl + fract(raw.x)) / 8.0, fract(raw.y));
        vec2 gx = dFdx(raw) * vec2(0.125, 1.0), gy = dFdy(raw) * vec2(0.125, 1.0);
        vec4 fac = textureGrad(uAtlas, auv, gx, gy);
        vec4 orm = textureGrad(uOrm, auv, gx, gy);
        vec3 tint = mix(vec3(0.88), vec3(1.12), vec3(h21(vec2(seed, 1.0)), h21(vec2(seed, 2.0)), h21(vec2(seed, 3.0))));
        vec3 col = fac.rgb * mix(vec3(1.0), tint, 0.5);
        float rough = orm.g; float metal = orm.b;
        if (!roof && vWP.y < 4.6) {
          float bay = fract(raw.x * 3.0);
          col = mix(vec3(0.07, 0.075, 0.08), vec3(0.55, 0.42, 0.30), step(3.7, vWP.y));
          col = mix(col, vec3(0.75, 0.18, 0.12) * (0.6 + 0.6 * h21(vec2(floor(raw.x * 3.0), seed))), step(3.2, vWP.y) * step(vWP.y, 3.7));
          rough = mix(0.08, 0.8, step(3.2, vWP.y)); metal = mix(0.7, 0.0, step(3.2, vWP.y)); col *= step(0.06, bay) * 0.85 + 0.15;
        }
        if (roof) {
          float n = h21(floor(vWP.xz * 0.5));
          col = mix(vec3(0.42, 0.40, 0.37), vec3(0.55, 0.52, 0.48), n) * (0.85 + 0.3 * seed);
          rough = 0.95; metal = 0.0;
        }
        diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * metal;');
  };
  const water = new THREE.MeshStandardMaterial({ color: '#2f6f93', roughness: 0.1, metalness: 0.2 });
  const groundMats: Record<number, THREE.MeshStandardMaterial> = {
    1: water,
    2: new THREE.MeshStandardMaterial({ color: '#74a04e', roughness: 1 }),
    3: new THREE.MeshStandardMaterial({ color: '#57585c', roughness: 0.92 }),
    4: new THREE.MeshStandardMaterial({ color: '#cbc3b6', roughness: 0.95 }),
  };
  const layerY: Record<number, number> = { 0: 0, 1: 0.05, 2: 0.12, 3: 0.2, 4: 0.16 };
  water.normalMap = makeWaterNormal(); water.normalMap.wrapS = water.normalMap.wrapT = THREE.RepeatWrapping; water.normalScale.set(0.35, 0.35);
  water.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP2 = (modelMatrix * vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vWP2;')
      .replace('#include <normal_fragment_maps>', `
        vec3 n1 = texture2D(normalMap, vWP2.xz / 60.0 + vec2(uTime * 0.012, uTime * 0.008)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(normalMap, vWP2.xz / 23.0 - vec2(uTime * 0.017, -uTime * 0.01)).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3((n1.xy + n2.xy) * normalScale, n1.z * n2.z));
        normal = normalize(tbn * mapN);`);
  };
  for (const Lr of [2, 3, 4]) {
    groundMats[Lr].onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP3;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP3 = (modelMatrix * vec4(position,1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP3; float h31(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
        .replace('#include <map_fragment>', `float nn = h31(floor(vWP3.xz * ${Lr === 2 ? '0.35' : '1.3'})) * 0.5 + h31(floor(vWP3.xz * 0.05)) * 0.5; diffuseColor.rgb *= ${Lr === 2 ? '0.78 + 0.4 * nn' : '0.88 + 0.2 * nn'};`);
    };
  }
  const land = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9a297', roughness: 1 }));
  land.receiveShadow = true; scene.add(land);

  for (const c of meta.chunks) {
    const q = new Int16Array(bin, c.p, c.nv * 3); const pos = new Float32Array(c.nv * 3);
    for (let i = 0; i < c.nv; i++) { pos[i * 3] = q[i * 3] / 4 + c.ox; pos[i * 3 + 1] = q[i * 3 + 1] / 10; pos[i * 3 + 2] = q[i * 3 + 2] / 4 + c.oz; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, c.i, c.ni), 1));
    if (c.layer === 0) g.setAttribute('aAttr', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(bin, c.a, c.nv)), 1));
    else {
      const nrm = new Float32Array(c.nv * 3); for (let i = 0; i < c.nv; i++) nrm[i * 3 + 1] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      const uv = new Float32Array(c.nv * 2); for (let i = 0; i < c.nv; i++) { uv[i * 2] = pos[i * 3] / 40; uv[i * 2 + 1] = pos[i * 3 + 2] / 40; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, c.layer === 0 ? bmat : groundMats[c.layer]);
    m.position.y = layerY[c.layer]; m.receiveShadow = true; m.castShadow = c.layer === 0;
    m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m);
  }
  }

  // ---------- flight path along the real streets ----------
  const Rt = meta.route; const street: THREE.Vector3[] = [];
  for (let i = 0; i < Rt.length; i += 2) street.push(V(Rt[i], 0, Rt[i + 1]));
  const cum = [0]; for (let i = 1; i < street.length; i++) cum.push(cum[i - 1] + street[i].distanceTo(street[i - 1]));
  const L = cum[cum.length - 1];
  const at = (d: number) => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const f = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return street[i - 1].clone().lerp(street[i], THREE.MathUtils.clamp(f, 0, 1)); };
  const proj = (lon: number, lat: number) => V((lon + 73.985) * 84392.6, 0, -(lat - 40.758) * 111052);
  const aerial = new Set(['research', 'achievements', 'contact']);
  const streetCh = chapters.filter((c) => !aerial.has(c.kind));
  const cpt = meta.tall.find((t) => t.name === 'Central Park Tower') || meta.tall[0];
  type WP = { pos: THREE.Vector3; focus?: THREE.Vector3; fw: number; anchor?: Landmark; r?: number };
  const wps: WP[] = []; const used = new Set<number>();
  chapters.forEach((ch, k) => {
    if (!aerial.has(ch.kind)) {
      const si = streetCh.indexOf(ch); const d = (si / Math.max(1, streetCh.length - 1)) * (L - 30);
      const p = at(d);
      p.y = photo ? (ch.kind === 'hero' ? 240 : ch.kind === 'interlude' ? 320 : ch.kind === 'wide' ? 260 : 230 + (k % 3) * 30) : (ch.kind === 'hero' ? 34 : ch.kind === 'interlude' ? 175 : ch.kind === 'wide' ? 105 : 52 + (k % 3) * 16);
      const w: WP = { pos: p, fw: 0 };
      if (ch.kind === 'landmark') {
        const ahead = at(Math.min(L, d + 40)).sub(at(Math.max(0, d - 40))).setY(0).normalize();
        let best = -1, bestScore = -1e9;
        for (let pass = 0; pass < 2 && best < 0; pass++) meta.tall.forEach((t, i) => {
          if (used.has(i)) return; const dx = t.x - p.x, dz = t.z - p.z; const dist = Math.hypot(dx, dz);
          if (dist < 120 || dist > 1100) return; const fw = (dx * ahead.x + dz * ahead.z) / dist; if (fw < 0.35) return;
          const right = (ahead.x * dz - ahead.z * dx) / dist; // >0 means left of heading on screen (z is south)
          if (pass === 0 && Math.sign(-right) !== -ch.side) return;
          const s = t.h - dist * 0.22 + fw * 40; if (s > bestScore) { bestScore = s; best = i; }
        });
        if (best >= 0) {
          used.add(best); const t = meta.tall[best];
          w.anchor = { id: ch.id, label: ch.label || ch.id, pos: V(t.x, 0, t.z), top: t.h }; w.r = t.r;
          w.focus = V(t.x, Math.min(t.h * 0.55, p.y + 70), t.z); w.fw = 0.42;
        }
      }
      wps.push(w);
    } else if (ch.kind === 'research') wps.push({ pos: proj(-73.9612, 40.7884).setY(430), focus: V(150, 120, 300), fw: 0.85 });
    else if (ch.kind === 'achievements') wps.push({ pos: proj(-73.9705, 40.7792).setY(330), focus: V(-60, 220, 1200), fw: 0.8 });
    else wps.push({ pos: V(cpt.x + 18, cpt.h + 16, cpt.z - 22), focus: V(cpt.x - 400, cpt.h - 60, cpt.z + 3000), fw: 0.9 });
  });
  const streetW = wps.slice(0, streetCh.length);
  const wD = streetW.map((w) => { let best = 0, bd = 1e12; street.forEach((s, i) => { const dd = (s.x - w.pos.x) ** 2 + (s.z - w.pos.z) ** 2; if (dd < bd) { bd = dd; best = i; } }); return cum[best]; });
  const altAt = (d: number) => {
    let i = 0; while (i < wD.length - 1 && wD[i + 1] < d) i++;
    if (i >= wD.length - 1) return streetW[streetW.length - 1].pos.y;
    const f = THREE.MathUtils.clamp((d - wD[i]) / Math.max(1, wD[i + 1] - wD[i]), 0, 1); const e = f * f * (3 - 2 * f);
    return THREE.MathUtils.lerp(streetW[i].pos.y, streetW[i + 1].pos.y, e);
  };
  const ctrl: THREE.Vector3[] = [];
  for (let d = 0; d <= L; d += 24) { const p = at(d); p.y = altAt(d); ctrl.push(p); }
  for (const [lon, lat, y] of [[-73.9722, 40.7672, photo ? 200 : 125], [-73.9716, 40.7716, photo ? 230 : 170], [-73.9676, 40.7790, 300]] as const) ctrl.push(proj(lon, lat).setY(y));
  const aw = wps.slice(streetCh.length);
  aw.forEach((w, i) => { ctrl.push(w.pos.clone()); if (i < aw.length - 1) ctrl.push(w.pos.clone().lerp(aw[i + 1].pos, 0.5).setY((w.pos.y + aw[i + 1].pos.y) / 2 + 40)); });
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.5);
  const S = curve.getSpacedPoints(4000);
  const wpU = wps.map((w) => { let best = 0, bd = 1e12; S.forEach((s, i) => { const d = s.distanceToSquared(w.pos); if (d < bd) { bd = d; best = i; } }); return best / (S.length - 1); });
  for (let i = 1; i < wpU.length; i++) if (wpU[i] <= wpU[i - 1]) wpU[i] = Math.min(1, wpU[i - 1] + 0.002);
  const landmarks = wps.map((w) => w.anchor || null);
  const curveLen = curve.getLength();

  // AR rings around anchored towers + landing pad on the final roof
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.5), transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  const rings: THREE.Mesh[] = [];
  wps.forEach((w) => { if (!w.anchor) return; const ring = new THREE.Mesh(new THREE.TorusGeometry((w.r || 20) + 14, 0.5, 6, 120), ringMat); ring.rotation.x = Math.PI / 2; ring.position.set(w.anchor.pos.x, w.anchor.top * 0.62, w.anchor.pos.z); scene.add(ring); rings.push(ring); });
  const pad = new THREE.Group(); pad.position.set(cpt.x, cpt.h + 0.6, cpt.z);
  pad.add(new THREE.Mesh(new THREE.RingGeometry(9, 10.5, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.4, 0.4) })));
  const crossM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.25, 0.2) });
  pad.add(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 12).rotateX(-Math.PI / 2), crossM), new THREE.Mesh(new THREE.PlaneGeometry(12, 1.4).rotateX(-Math.PI / 2), crossM));
  scene.add(pad);

  // ---------- trees (real street-tree points + park woods) ----------
  if (!photo) {
  const T = meta.trees; const nT = Math.floor(T.length / 2); const tStep = opts.mobile ? 3 : 1; const tc = Math.ceil(nT / tStep);
  const canopy = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), tc);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 1 }), tc);
  const m4 = new THREE.Matrix4(); const col = new THREE.Color(); const q0 = new THREE.Quaternion();
  for (let i = 0, j = 0; i < nT; i += tStep, j++) {
    const x = T[i * 2], z = T[i * 2 + 1]; const s = 2.6 + rand() * 3.2; const th = 2.2 + rand() * 2.5;
    m4.compose(V(x, th + s * 0.75, z), q0, V(s, s * (0.8 + rand() * 0.35), s)); canopy.setMatrixAt(j, m4);
    m4.compose(V(x, 0, z), q0, V(1, th + s * 0.4, 1)); trunk.setMatrixAt(j, m4);
    col.setHSL(0.22 + rand() * 0.08, 0.45 + rand() * 0.2, 0.26 + rand() * 0.14); canopy.setColorAt(j, col);
  }
  canopy.castShadow = true; canopy.receiveShadow = true; scene.add(canopy, trunk);
  }
  const m4 = new THREE.Matrix4(); const col = new THREE.Color(); const q0 = new THREE.Quaternion(); void m4; void q0;

  // ---------- traffic and people on the real streets ----------
  const lanes = meta.lanes.map((l) => { const pts: THREE.Vector2[] = []; for (let i = 0; i < l.p.length; i += 2) pts.push(new THREE.Vector2(l.p[i], l.p[i + 1])); const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + pts[i].distanceTo(pts[i - 1])); return { pts, c, len: c[c.length - 1], w: l.c === 'primary' ? 9.5 : l.c === 'secondary' ? 7.5 : l.c === 'tertiary' ? 6.5 : 5.5 }; });
  const totalLen = lanes.reduce((a, l) => a + l.len, 0);
  const pickLane = () => { let r = rand() * totalLen; for (let i = 0; i < lanes.length; i++) { r -= lanes[i].len; if (r <= 0) return i; } return lanes.length - 1; };
  type Mover = { lane: number; s: number; v: number; off: number; seg: number };
  const mk = (n: number, speed: [number, number], off: (w: number) => number): Mover[] => Array.from({ length: n }, () => { const lane = pickLane(); const dir = rand() < 0.5 ? 1 : -1; return { lane, s: rand() * lanes[lane].len, v: dir * (speed[0] + rand() * (speed[1] - speed[0])), off: off(lanes[lane].w) * dir, seg: 1 }; });
  const nCars = photo ? 0 : opts.mobile ? 900 : 2600, nPeople = photo ? 0 : opts.mobile ? 900 : 3200;
  const cars = mk(nCars, [6, 13], (w) => 1.6 + rand() * Math.max(0.5, w - 3.4));
  const people = mk(nPeople, [0.9, 1.6], (w) => (w + 2.2 + rand() * 2.2) * (rand() < 0.5 ? 1 : -1));
  const bodyG = mergeGeometries([new THREE.BoxGeometry(1.82, 0.72, 4.5).translate(0, 0.66, 0), new THREE.BoxGeometry(1.7, 0.3, 4.3).translate(0, 1.0, 0)]);
  const glassG = mergeGeometries([new THREE.BoxGeometry(1.6, 0.52, 2.3).translate(0, 1.38, -0.25), new THREE.BoxGeometry(1.76, 0.36, 3.9).translate(0, 0.3, 0)]);
  const carBody = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.55 }), nCars);
  const carGlass = new THREE.InstancedMesh(glassG, new THREE.MeshStandardMaterial({ color: '#1b2128', roughness: 0.1, metalness: 0.8 }), nCars);
  const paints = ['#f7c518', '#f7c518', '#f4c01e', '#f2f2ef', '#1d1f22', '#9da3a8', '#b71c23', '#1f4f8c', '#f2f2ef', '#5b6268', '#2f5d43'];
  cars.forEach((_, i) => carBody.setColorAt(i, col.set(paints[Math.floor(rand() * paints.length)])));
  carBody.castShadow = true; carBody.receiveShadow = true;
  const person = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 1.15, 2, 6).translate(0, 0.83, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), nPeople);
  const cloth = ['#c0392b', '#2c3e50', '#f1c40f', '#ecf0f1', '#16a085', '#8e44ad', '#d35400', '#34495e', '#e8d8c4', '#1f6fb2'];
  people.forEach((_, i) => person.setColorAt(i, col.set(cloth[Math.floor(rand() * cloth.length)])));
  for (const m of [carBody, carGlass, person]) { m.frustumCulled = false; scene.add(m); }
  function place(list: Mover[], dt: number, meshes: THREE.InstancedMesh[], y: number) {
    const e = meshes[0].instanceMatrix.array as Float32Array;
    for (let i = 0; i < list.length; i++) {
      const m = list[i]; const ln = lanes[m.lane];
      m.s += m.v * dt; if (m.s > ln.len) { m.s = ln.len; m.v = -m.v; m.off = -m.off; } else if (m.s < 0) { m.s = 0; m.v = -m.v; m.off = -m.off; }
      let k = Math.min(Math.max(m.seg, 1), ln.c.length - 1);
      while (k < ln.c.length - 1 && ln.c[k] < m.s) k++; while (k > 1 && ln.c[k - 1] > m.s) k--; m.seg = k;
      const a = ln.pts[k - 1], b = ln.pts[k]; const f = (m.s - ln.c[k - 1]) / Math.max(1e-6, ln.c[k] - ln.c[k - 1]);
      let dx = b.x - a.x, dz = b.y - a.y; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const sg = Math.sign(m.v); const tx = dx * sg, tz = dz * sg;
      const x = a.x + (b.x - a.x) * f - tz * Math.abs(m.off) * Math.sign(m.off * sg), z = a.y + (b.y - a.y) * f + tx * Math.abs(m.off) * Math.sign(m.off * sg);
      const o = i * 16; // local +z -> (tx, tz); local +x -> (tz, -tx)
      e[o] = tz; e[o + 1] = 0; e[o + 2] = -tx; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0;
      e[o + 8] = tx; e[o + 9] = 0; e[o + 10] = tz; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    }
    for (let j = 1; j < meshes.length; j++) (meshes[j].instanceMatrix.array as Float32Array).set(e);
    for (const mm of meshes) mm.instanceMatrix.needsUpdate = true;
  }

  // ---------- birds ----------
  const birdG = new THREE.BufferGeometry();
  birdG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, -0.9, 0.05, -0.05, 0, 0, -0.35, 0, 0, 0.35, 0, 0, -0.35, 0.9, 0.05, -0.05], 3));
  birdG.setAttribute('aWing', new THREE.Float32BufferAttribute([0, 1, 0, 0, 0, 1], 1)); birdG.computeVertexNormals();
  const birdMat = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.8, side: THREE.DoubleSide });
  birdMat.onBeforeCompile = (sh) => { sh.uniforms.uTime = timeU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWing; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += aWing * sin(uTime * 9.0 + float(gl_InstanceID) * 1.7) * 0.55;'); };
  const flocks = wps.map((w) => ({ c: w.pos.clone().add(V(rand() * 60 - 30, 10 + rand() * 18, -70 - rand() * 70)), r: 30 + rand() * 40, ph: rand() * 6.28, sp: 0.12 + rand() * 0.1, n: 16 + Math.floor(rand() * 14) }));
  const nBirds = flocks.reduce((a, f) => a + f.n, 0);
  const birds = new THREE.InstancedMesh(birdG, birdMat, nBirds); birds.frustumCulled = false; scene.add(birds);
  const birdOff = Array.from({ length: nBirds }, () => V(rand() * 16 - 8, rand() * 6 - 3, rand() * 16 - 8));

  // ---------- photo-real tiles ----------
  let tiles: TilesRenderer | null = null; let attribution = meta.attribution; const credits: string[] = [];
  if (photo) {
    tiles = new TilesRenderer();
    tiles.registerPlugin(new CesiumIonAuthPlugin({ apiToken: opts.ionToken!, assetId: opts.ionAsset!, autoRefreshToken: true }));
    const draco = new DRACOLoader().setDecoderPath(`${opts.base}draco/`);
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
    tiles.registerPlugin(new TileCompressionPlugin());
    tiles.registerPlugin(new TilesFadePlugin());
    tiles.errorTarget = opts.mobile ? 20 : 10;
    const enu = new THREE.Matrix4();
    tiles.ellipsoid.getEastNorthUpFrame(THREE.MathUtils.degToRad(40.758), THREE.MathUtils.degToRad(-73.985), -18, enu);
    tiles.group.matrix.makeRotationX(-Math.PI / 2).multiply(enu.invert());
    tiles.group.matrixAutoUpdate = false; tiles.group.updateMatrixWorld(true);
    tiles.setCamera(camera); tiles.setResolutionFromRenderer(camera, renderer);
    // warm the sunrise into the photographed (daylight) textures
    tiles.addEventListener('load-model', ({ scene: s }: { scene: THREE.Object3D }) => {
      s.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m && 'color' in m) { m.color.setRGB(1.12, 0.98, 0.86); m.fog = true; } });
    });
    scene.add(tiles.group);
    attribution = 'Google · Cesium ion · Map data: Overture Maps / OpenStreetMap';
  }
  void credits;
  // ---------- post ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  if (!opts.mobile) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.6, 0.92));
  composer.addPass(new OutputPass());

  // ---------- flight ----------
  let u = 0, target = 0, last = performance.now(), mx = 0, my = 0, sx = 0, sy = 0, roll = 0, speed = 0;
  const prev = V(); const state = { speed: 0, alt: 0, heading: 0, u: 0 };
  const look = V(), tmp = V(), fwd = V(), up = V(0, 1, 0);
  function setChapter(i: number, f: number) {
    const a = wpU[Math.min(i, wpU.length - 1)], b = wpU[Math.min(i + 1, wpU.length - 1)];
    target = i >= wpU.length - 1 ? wpU[wpU.length - 1] : a + (b - a) * f;
    if (opts.reduced) u = target;
  }
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now; timeU.value = now / 1000;
    if (!opts.reduced) u += (target - u) * (1 - Math.exp(-dt * 2.2));
    const uc = THREE.MathUtils.clamp(u, 0, 0.9999);
    const p = curve.getPointAt(uc);
    const ahead = curve.getPointAt(Math.min(0.99999, uc + 60 / curveLen));
    if (ahead.distanceToSquared(p) < 4) ahead.copy(p).add(V(0, 0, -50));
    look.copy(ahead);
    let wsum = 0; tmp.set(0, 0, 0);
    wps.forEach((w, i) => { if (!w.focus) return; const sig = 0.45 * Math.max(0.004, ((wpU[i + 1] ?? wpU[i] + 0.02) - (wpU[i - 1] ?? wpU[i] - 0.02)) / 2); const g = Math.exp(-(((uc - wpU[i]) / sig) ** 2)) * w.fw; tmp.addScaledVector(w.focus, g); wsum += g; });
    if (wsum > 0.001) look.lerp(tmp.divideScalar(wsum), Math.min(1, wsum));
    if (!opts.reduced) { sx += (mx - sx) * Math.min(1, dt * 4); sy += (my - sy) * Math.min(1, dt * 4); p.y += Math.sin(now / 1100) * 0.5; }
    camera.position.copy(p);
    fwd.copy(look).sub(p).applyAxisAngle(up, -sx * 0.85);
    fwd.y -= sy * 0.48 * fwd.length();
    camera.lookAt(fwd.add(p));
    const t0 = curve.getTangentAt(uc), t1 = curve.getTangentAt(Math.min(1, uc + 0.004));
    const turn = t0.x * t1.z - t0.z * t1.x;
    if (!opts.reduced) { roll += (THREE.MathUtils.clamp(turn * 60, -0.32, 0.32) - roll) * Math.min(1, dt * 2.5); camera.rotateZ(roll - sx * 0.05); }
    speed += (p.distanceTo(prev) / Math.max(dt, 0.001) - speed) * Math.min(1, dt * 4); prev.copy(p);
    const fc = p.clone().addScaledVector(camera.getWorldDirection(tmp).setY(0).normalize(), 260).setY(0);
    sun.target.position.copy(fc); sun.position.copy(fc).addScaledVector(sunDir, 1800);
    place(cars, dt, [carBody, carGlass], 0.22); place(people, dt, [person], 0.18);
    let bi = 0; const ba = birds.instanceMatrix.array as Float32Array;
    for (const f of flocks) {
      const a = f.ph + (now / 1000) * f.sp; const cx = f.c.x + Math.cos(a) * f.r, cz = f.c.z + Math.sin(a) * f.r, cy = f.c.y + Math.sin(a * 2) * 4;
      const tx = -Math.sin(a), tz = Math.cos(a);
      for (let k = 0; k < f.n; k++, bi++) {
        const o = birdOff[bi]; const off = bi * 16; const sc = 1.1;
        ba[off] = tz * sc; ba[off + 1] = 0; ba[off + 2] = -tx * sc; ba[off + 3] = 0; ba[off + 4] = 0; ba[off + 5] = sc; ba[off + 6] = 0; ba[off + 7] = 0;
        ba[off + 8] = tx * sc; ba[off + 9] = 0; ba[off + 10] = tz * sc; ba[off + 11] = 0; ba[off + 12] = cx + o.x; ba[off + 13] = cy + o.y + Math.sin(now / 700 + k) * 0.8; ba[off + 14] = cz + o.z; ba[off + 15] = 1;
      }
    }
    birds.instanceMatrix.needsUpdate = true;
    for (const r of rings) r.rotation.z += dt * 0.2;
    if (tiles) { camera.updateMatrixWorld(); tiles.update(); }
    composer.render();
    const dir = camera.getWorldDirection(tmp);
    state.speed = speed; state.alt = p.y; state.heading = ((Math.atan2(dir.x, -dir.z) * 180) / Math.PI + 360) % 360; state.u = uc;
  }
  function project(v: THREE.Vector3) { const q = v.clone().project(camera); return { x: ((q.x + 1) / 2) * innerWidth, y: ((1 - q.y) / 2) * innerHeight, behind: q.z > 1, dist: v.distanceTo(camera.position) }; }
  function resize() { if (tiles) tiles.setResolutionFromRenderer(camera, renderer); renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  function setPointer(x: number, y: number) { mx = x; my = y; }
  opts.onProgress(1);
  return { frame, setChapter, setPointer, resize, landmarks, project, state, attribution, photo, tiles };
}

function makeWaterNormal() {
  const n = 256; const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!;
  const img = g.createImageData(n, n); const h = new Float32Array(n * n); const r = mulberry(7);
  const waves = Array.from({ length: 24 }, () => ({ kx: Math.round(r() * 12 - 6), ky: Math.round(r() * 12 - 6), a: 0.3 + r(), p: r() * 6.28 }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const w of waves) v += w.a * Math.sin(((w.kx * x + w.ky * y) / n) * 6.283 + w.p); h[y * n + x] = v; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    const len = Math.hypot(dx, dy, 2); const o = (y * n + x) * 4;
    img.data[o] = (-dx / len * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy / len * 0.5 + 0.5) * 255; img.data[o + 2] = (2 / len * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}
