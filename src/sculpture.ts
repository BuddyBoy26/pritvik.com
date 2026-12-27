import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

export type Chapter = { id: string; kind: 'hero' | 'landmark' | 'interlude' | 'wide' | 'research' | 'achievements' | 'contact'; side: number; label: string };
type Pose = { x: number; y: number; s: number; open: number; yaw: number; glow: number; tilt: number };

const PETALS = 10, R = 1.25, GAP = 0.035;

// One red-lacquer and gold sculpture: a closed orb of petals around a glowing core. Scrolling opens it.
export async function createSculpture(canvas: HTMLCanvasElement, chapters: Chapter[], opts: { mobile: boolean; reduced: boolean; base: string }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, opts.mobile ? 1.75 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !opts.mobile; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0.35, 10); camera.lookAt(0, 0, 0);

  const hdr = await new HDRLoader().loadAsync(`${opts.base}env/studio.hdr`);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); pmrem.dispose();
  scene.environmentRotation.set(0, 1.1, 0);

  const key = new THREE.DirectionalLight('#ffe2bf', 2.2); key.position.set(-4, 6, 5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
  const rim = new THREE.DirectionalLight('#ffb27a', 2.6); rim.position.set(5, 2, -4);
  scene.add(key, rim, new THREE.HemisphereLight('#fff4e6', '#d9a07a', 0.35));

  // ---------- materials ----------
  const lacquer = new THREE.MeshPhysicalMaterial({ color: '#7e0a14', metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.4, sheenColor: new THREE.Color('#ff6a4d'), envMapIntensity: 1.3 });
  const gold = new THREE.MeshPhysicalMaterial({ color: '#e7b25a', metalness: 1, roughness: 0.16, envMapIntensity: 1.4 });
  const brushed = new THREE.MeshPhysicalMaterial({ color: '#c48b3a', metalness: 1, roughness: 0.36, anisotropy: 0.7, side: THREE.BackSide, envMapIntensity: 1.2 });
  const coreMat = new THREE.MeshPhysicalMaterial({ color: '#f3c46f', metalness: 1, roughness: 0.12, emissive: new THREE.Color('#ff9a3c'), emissiveIntensity: 0.0 });

  // ---------- petals: meridian slices of an orb, hinged at the base ----------
  const orb = new THREE.Group(); scene.add(orb);
  const sculpt = new THREE.Group(); orb.add(sculpt);
  const hinge = new THREE.Vector3(0, -R * 0.98, 0);
  const petals: { pivot: THREE.Group; dir: THREE.Vector3; axis: THREE.Vector3; lift: number; phi: number }[] = [];
  const step = (Math.PI * 2) / PETALS;
  for (let i = 0; i < PETALS; i++) {
    const phi0 = i * step + GAP / 2, len = step - GAP, th0 = 0.05, thL = Math.PI - 0.16;
    const outer = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 48, phi0, len, th0, thL), lacquer);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(R * 0.965, 24, 48, phi0, len, th0, thL), brushed);
    outer.castShadow = inner.castShadow = true; outer.receiveShadow = true;
    // gold trim along both long edges and the tip
    const edge = (phi: number) => new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, k) => {
      const th = th0 + (thL * k) / 24; return new THREE.Vector3(-R * 0.985 * Math.cos(phi) * Math.sin(th), R * 0.985 * Math.cos(th), R * 0.985 * Math.sin(phi) * Math.sin(th));
    }));
    const trimG = new THREE.TubeGeometry(edge(phi0), 64, 0.018, 8, false);
    const trimH = new THREE.TubeGeometry(edge(phi0 + len), 64, 0.018, 8, false);
    const trim1 = new THREE.Mesh(trimG, gold), trim2 = new THREE.Mesh(trimH, gold);
    const pc = phi0 + len / 2;
    const dir = new THREE.Vector3(-Math.cos(pc), 0, Math.sin(pc)).normalize();
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), gold);
    stud.position.set(dir.x * R * Math.sin(0.55), R * Math.cos(0.55), dir.z * R * Math.sin(0.55)).multiplyScalar(1.0);
    const pivot = new THREE.Group(); pivot.position.copy(hinge);
    const body = new THREE.Group(); body.position.copy(hinge).negate();
    body.add(outer, inner, trim1, trim2); void stud; pivot.add(body); sculpt.add(pivot);
    petals.push({ pivot, dir, axis: new THREE.Vector3(0, 1, 0).cross(dir).normalize(), lift: 0, phi: pc });
  }
  // base collar + core + gyroscope rings
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 24, 64), gold); collar.rotation.x = Math.PI / 2; collar.position.y = -R * 0.97; sculpt.add(collar);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 0.42, 3), coreMat); core.castShadow = true; sculpt.add(core);
  const rings = [0.62, 0.74, 0.86].map((r, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R * r, 0.012 + i * 0.002, 12, 160), gold);
    m.rotation.set(i * 0.9 + 0.4, i * 1.3, 0); sculpt.add(m); return m;
  });
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,140,1)'); r.addColorStop(0.35, 'rgba(255,170,80,.45)'); r.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.scale.setScalar(R * 2.6); sculpt.add(glow);

  // soft contact shadow under the orb
  const shTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(70,30,15,.55)'); r.addColorStop(1, 'rgba(70,30,15,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -R - 0.55; shadow.scale.set(R * 3.2, R * 1.6, 1); orb.add(shadow);

  // gold dust
  const nDust = opts.mobile ? 160 : 420; const dp = new Float32Array(nDust * 3);
  for (let i = 0; i < nDust; i++) { const r = 1.8 + Math.random() * 3.2, a = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 4; dp.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); }
  const dustG = new THREE.BufferGeometry(); dustG.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustG, new THREE.PointsMaterial({ color: '#d9a347', size: 0.03, transparent: true, opacity: 0.7, depthWrite: false }));
  orb.add(dust);

  // ---------- one pose per chapter ----------
  const nLand = chapters.filter((c) => c.kind === 'landmark').length; let k = 0;
  const poses: Pose[] = chapters.map((c, i) => {
    const yaw = i * 0.75;
    switch (c.kind) {
      case 'hero': return { x: 0.66, y: 0, s: 0.84, open: 0, yaw, glow: 0.15, tilt: 0.12 };
      case 'landmark': { const f = nLand > 1 ? k++ / (nLand - 1) : 1; return { x: c.side > 0 ? 0.56 : -0.56, y: -0.1, s: 0.95 - 0.2 * f, open: 0.3 + 0.7 * f, yaw, glow: 0.4 + 0.6 * f, tilt: 0.18 }; }
      case 'interlude': return { x: 0, y: -0.1, s: 1.0, open: 0.55, yaw, glow: 0.7, tilt: 0.35 };
      case 'contact': return { x: -0.76, y: -0.05, s: 0.62, open: 0.2, yaw, glow: 0.9, tilt: 0.1 };
      default: return { x: 0.62, y: 0.1, s: 0.8, open: 1, yaw, glow: 1, tilt: 0.25 };
    }
  });
  const cur: Pose = { ...poses[0] }; const target: Pose = { ...poses[0] };
  let mx = 0, my = 0, sx = 0, sy = 0, last = performance.now();
  function setChapter(i: number, f: number) {
    const a = poses[i], b = poses[Math.min(i + 1, poses.length - 1)];
    (Object.keys(a) as (keyof Pose)[]).forEach((key) => (target[key] = a[key] + (b[key] - a[key]) * f));
  }
  function setPointer(x: number, y: number) { mx = x; my = y; }
  const halfW = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect;
  const tmpQ = new THREE.Quaternion(), camDir = new THREE.Vector3();

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const damp = opts.reduced ? 1 : 1 - Math.exp(-dt * 3.2);
    (Object.keys(cur) as (keyof Pose)[]).forEach((key) => (cur[key] += (target[key] - cur[key]) * damp));
    if (!opts.reduced) { sx += (mx - sx) * Math.min(1, dt * 3); sy += (my - sy) * Math.min(1, dt * 3); }
    const narrow = camera.aspect < 0.9;
    orb.position.set(narrow ? 0 : cur.x * halfW(), narrow ? 0.55 + cur.y : cur.y, 0);
    orb.scale.setScalar(cur.s * (narrow ? 0.78 : 1));
    const t = opts.reduced ? 0 : now / 1000;
    sculpt.rotation.set(cur.tilt * 0.6 + sy * 0.18, cur.yaw + t * 0.08 + sx * 0.35, 0);
    // which petal faces the viewer: lift it a little further
    camDir.set(0, 0, 1).applyQuaternion(tmpQ.copy(sculpt.quaternion).invert());
    let best = 0, bd = -2; petals.forEach((p, i) => { const d = p.dir.dot(camDir); if (d > bd) { bd = d; best = i; } });
    const ease = cur.open * cur.open * (3 - 2 * cur.open);
    petals.forEach((p, i) => {
      p.lift += ((i === best && cur.open > 0.15 ? 0.22 : 0) - p.lift) * Math.min(1, dt * 3);
      p.pivot.quaternion.setFromAxisAngle(p.axis, ease * 1.05 + p.lift * ease + Math.sin(t * 0.9 + i) * 0.012 * ease);
    });
    coreMat.emissiveIntensity = 0.15 + cur.glow * 1.4 * (0.92 + Math.sin(t * 1.6) * 0.08);
    core.rotation.y = t * 0.25; core.position.y = Math.sin(t * 0.7) * 0.05 + ease * 0.12;
    rings.forEach((r, i) => { r.rotation.x += dt * (0.12 + i * 0.05); r.rotation.y += dt * (0.08 - i * 0.03); r.position.y = core.position.y; });
    glow.material.opacity = 0.15 + cur.glow * 0.75 * ease; glow.position.y = core.position.y;
    dust.rotation.y = t * 0.03; (dust.material as THREE.PointsMaterial).opacity = 0.35 + 0.4 * ease;
    renderer.render(scene, camera);
  }
  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); }
  addEventListener('resize', resize);
  return { frame, setChapter, setPointer, resize };
}
