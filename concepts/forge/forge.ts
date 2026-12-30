import './forge.css';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { site, hero, featured, builds, researchItems, contact } from '../../src/content';

const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll(s)] as T[];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)').matches;
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const ss = (a: number, b: number, x: number) => smoothstep(x, a, b);

// ---------- page ----------
const projects = [...featured, ...builds];
const research = researchItems;
const STAGES = [['hero', 'Boot'], ['build', 'Build'], ['work', 'Work'], ['research', 'Research'], ['contact', 'Contact']];
$('.stages').innerHTML = STAGES.map(([id, n], i) => `<li><a href="#${id}"><span>0${i + 1}</span>${n}</a></li>`).join('');
const panel = (p: (typeof projects)[number]) => `<p class="p-kick">${esc(p.kicker)}</p><h2>${esc(p.name)}</h2><p class="p-sum">${esc(p.summary)}</p>
  <ul class="p-pts">${p.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><ul class="chips">${p.stack.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
  ${p.links?.length ? `<p>${p.links.map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join(' · ')}</p>` : ''}`;
$('main').innerHTML = `
<section class="st hero-st" id="hero" aria-labelledby="h1"><p class="eye">${esc(site.fullName)} · Dubai / Kharagpur</p>
  <h1 id="h1"><span>I build</span><span><em>systems that</em></span><span>run companies.</span></h1><p class="lead">${esc(hero.intro)}</p></section>
<section class="st r" id="build" aria-labelledby="bh"><div><p class="eye">From drawing to machine</p><h2 id="bh">Every system starts <em>as a drawing.</em></h2>
  <p class="lead">I design the whole thing first, then build it end to end: data, logic, AI and the screens people use.</p>
  <dl class="stats">${hero.stats.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join('')}</dl></div></section>
<section class="st" id="work" aria-labelledby="wh"><div class="sticky"><p class="eye" id="wh">Work · <span class="wn">01</span> / ${String(projects.length).padStart(2, '0')}</p>
  <div class="panel" aria-live="polite">${panel(projects[0])}</div>
  <ul class="plist">${projects.map((p, i) => `<li><button type="button" data-i="${i}" aria-current="${i === 0}">${esc(p.name)}</button></li>`).join('')}</ul></div></section>
<section class="st r" id="research" aria-labelledby="rh"><div><p class="eye">Research archive</p><h2 id="rh">${research.length} research <em>projects.</em></h2>
  <p class="lead">Every point is one project: company world models in gold, commodities and carbon in red. Hover or tap a point to read its finding.</p></div></section>
<section class="st" id="contact" aria-labelledby="ch"><div><p class="eye">Open channel</p><h2 id="ch">${esc(contact.title)}</h2><p class="lead">${esc(contact.lead)}</p>
  <form class="cform" novalidate><label>Name<input name="name" required autocomplete="name"></label><label>Email<input name="email" type="email" required autocomplete="email"></label>
  <label>About<select name="topic">${contact.topics.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label><label>Message<textarea name="message" rows="4" required></textarea></label>
  <input type="text" name="_honey" hidden tabindex="-1" autocomplete="off"><button class="btn">Send message</button><p class="fst" role="status"></p></form></div></section>`;

let current = 0;
function selectProject(i: number, fromScroll = false) {
  if (i === current && fromScroll) return;
  current = i; $('#work .panel').innerHTML = panel(projects[i]); $('.wn').textContent = String(i + 1).padStart(2, '0');
  $$('.plist button').forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
  $$('.node').forEach((n, k) => n.classList.toggle('on', k === i));
}
function goProject(i: number) {
  const w = $('#work'); if (mobile) return selectProject(i);
  const span = w.offsetHeight - innerHeight; scrollTo({ top: w.offsetTop + (span * (i + 0.5)) / projects.length, behavior: reduced ? 'auto' : 'smooth' }); selectProject(i);
}
$$('.plist button').forEach((b) => b.addEventListener('click', () => goProject(+b.dataset.i!)));
$('.cform').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target as HTMLFormElement; const st = $('.fst', f);
  if (!f.checkValidity()) { st.textContent = 'Please fill in your name, a valid email and a message.'; (f.querySelector(':invalid') as HTMLElement)?.focus(); return; }
  const d = Object.fromEntries(new FormData(f)); if (d._honey) return;
  try { const r = await fetch(site.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...d, _subject: 'pritvik.com: ' + d.topic }) }); st.textContent = r.ok ? contact.success : contact.failure; if (r.ok) f.reset(); }
  catch { st.textContent = contact.failure; }
});

// ---------- 3D ----------
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (!webgl) document.documentElement.classList.add('no3d');
else start();

async function start() {
  const canvas = $<HTMLCanvasElement>('#c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1; renderer.localClippingEnabled = true;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#050404'); scene.fog = new THREE.FogExp2('#050404', 0.035);
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 200);
  const hdr = await new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}env/studio.hdr`); hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(hdr).texture; scene.environmentIntensity = 0.55; scene.environmentRotation.y = 1.2;
  const key = new THREE.DirectionalLight('#ffd9a8', 2.2); key.position.set(-4, 5, 6); const rimL = new THREE.DirectionalLight('#ff2a1a', 4); rimL.position.set(5, -1, -4); scene.add(key, rimL);

  // ---- the machine core: built from machined rings, shown first as a gold blueprint and scanned into metal ----
  const reveal = new THREE.Plane(new THREE.Vector3(-1, 0, 0), -3); // solid where x < reveal
  const hide = new THREE.Plane(new THREE.Vector3(1, 0, 0), 3); // wireframe where x > reveal
  const red = new THREE.MeshPhysicalMaterial({ color: '#9c0c14', metalness: 0.75, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.08, clippingPlanes: [reveal] });
  const gold = new THREE.MeshPhysicalMaterial({ color: '#e9b45a', metalness: 1, roughness: 0.2, clippingPlanes: [reveal] });
  const dark = new THREE.MeshPhysicalMaterial({ color: '#2a2524', metalness: 0.9, roughness: 0.35, clippingPlanes: [reveal] });
  const wire = new THREE.LineBasicMaterial({ color: '#f2b84b', transparent: true, opacity: 0.55, clippingPlanes: [hide], toneMapped: false });
  const core = new THREE.Group(); scene.add(core);
  const rings: { g: THREE.Group; sp: number; z: number }[] = [], metals: THREE.Object3D[] = [], wires: THREE.Object3D[] = [];
  const spec: [number, number, number, THREE.Material, number][] = [[0.62, 0.78, 6, gold, 0.16], [0.86, 1.08, 14, red, 0.3], [1.14, 1.2, 1, dark, 0.1], [1.26, 1.6, 20, red, 0.22], [1.66, 1.72, 1, gold, 0.12], [1.8, 2.06, 9, dark, 0.18], [2.12, 2.18, 1, gold, 0.08], [2.26, 2.4, 36, red, 0.06]];
  spec.forEach(([r0, r1, n, m, d], i) => {
    const g = new THREE.Group(); const gap = n > 1 ? 0.05 : 0; const a = (Math.PI * 2) / n; const solid: THREE.BufferGeometry[] = [], edges: THREE.BufferGeometry[] = [];
    for (let k = 0; k < n; k++) {
      const sh = new THREE.Shape(); const a0 = k * a + gap / 2, a1 = (k + 1) * a - gap / 2;
      sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, r0, a1, a0, true);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: n > 1 ? 12 : 96 }); geo.translate(0, 0, -d / 2);
      solid.push(geo); edges.push(new THREE.EdgesGeometry(geo, 30));
    }
    // one draw call per ring instead of one per tooth
    const metal = new THREE.Mesh(mergeGeometries(solid), m), lines = new THREE.LineSegments(mergeGeometries(edges), wire);
    [...solid, ...edges].forEach((x) => x.dispose()); g.add(metal, lines); metals.push(metal); wires.push(lines);
    core.add(g); rings.push({ g, sp: (i % 2 ? -1 : 1) * (0.1 + i * 0.03), z: (i - 3.5) * 0.4 });
  });
  const uPow = { value: 0 }, uTime = { value: 0 };
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.46, 64, 32), new THREE.ShaderMaterial({ uniforms: { uPow, uTime },
    vertexShader: 'varying vec3 n,e,o; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=-p.xyz; o=position; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec3 n,e,o; uniform float uPow,uTime; void main(){ float f=max(dot(normalize(n),normalize(e)),0.);
      float w=.5+.5*sin(o.x*9.+uTime*1.3)*sin(o.y*9.-uTime)*sin(o.z*9.+uTime*.7);
      vec3 c=mix(vec3(.35,.02,.02),vec3(1.,.25,.12),f); c=mix(c,vec3(1.,.86,.55),smoothstep(.55,1.,f+w*.25)*uPow);
      gl_FragColor=vec4(c*mix(.35,1.7,uPow),1.); }` }));
  core.add(heart);
  const coreLight = new THREE.PointLight('#ff6a3a', 0, 9, 1.6); core.add(coreLight);
  // scan bar
  const scanBar = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 6.4), new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.9, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false }));
  const scanGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 6.4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 v; void main(){ float a=exp(-pow((v.x-.5)*7.,2.))*(1.-pow(abs(v.y-.5)*2.,4.)); gl_FragColor=vec4(1.,.25,.15,a*.5); }' }));
  const scanner = new THREE.Group(); scanner.add(scanBar, scanGlow); scene.add(scanner);

  // floor grid + dust
  const grid = new THREE.GridHelper(80, 80, '#5a0d10', '#2a0a0a'); grid.position.y = -3.2; (grid.material as THREE.Material).transparent = true; (grid.material as THREE.LineBasicMaterial).opacity = 0.7; scene.add(grid);
  const nd = mobile ? 400 : 1200, dp = new Float32Array(nd * 3); for (let i = 0; i < nd; i++) dp.set([(Math.random() - 0.5) * 40, (Math.random() - 0.3) * 14, (Math.random() - 0.5) * 40], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: '#f2b84b', size: 0.03, transparent: true, opacity: 0.6, depthWrite: false })));

  // ---- circuits from the core out to each project ----
  const N = projects.length, nodes: THREE.Vector3[] = [], circuits: { line: THREE.Line; pts: THREE.Vector3[]; len: number; pulse: THREE.Mesh }[] = [];
  const circuitM = new THREE.LineBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.85, toneMapped: false });
  const nodeG = new THREE.Group(); scene.add(nodeG);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + 0.3, R = 5.2 + (i % 2) * 1.3, y = ((i % 3) - 1) * 1.3;
    const end = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R); nodes.push(end);
    const mid = new THREE.Vector3(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6);
    const pts = [new THREE.Vector3(Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0), mid, new THREE.Vector3(mid.x, y, mid.z), new THREE.Vector3(Math.cos(a) * (R - 0.9), y, Math.sin(a) * (R - 0.9)), end];
    let len = 0; for (let k = 1; k < pts.length; k++) len += pts[k].distanceTo(pts[k - 1]);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), circuitM); line.geometry.setDrawRange(0, 0);
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd28a', toneMapped: false }));
    const hex = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.cos(k * Math.PI / 3) * 0.32, 0, Math.sin(k * Math.PI / 3) * 0.32))), new THREE.LineBasicMaterial({ color: '#f2b84b', toneMapped: false }));
    hex.position.copy(end);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 6), new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false, side: THREE.DoubleSide })); dot.position.copy(end); dot.rotation.x = -Math.PI / 2;
    nodeG.add(line, pulse, hex, dot); circuits.push({ line, pts, len, pulse });
  }
  const labels = $('.labels');
  labels.innerHTML = projects.map((p, i) => `<button type="button" class="node${i === 0 ? ' on' : ''}" data-i="${i}" tabindex="-1">${String(i + 1).padStart(2, '0')} ${esc(p.name)}</button>`).join('');
  const nodeEls = $$('.node', labels); nodeEls.forEach((b) => b.addEventListener('click', () => goProject(+b.dataset.i!)));
  const along = (c: (typeof circuits)[number], f: number, o: THREE.Vector3) => {
    let d = f * c.len; for (let k = 1; k < c.pts.length; k++) { const s = c.pts[k].distanceTo(c.pts[k - 1]); if (d <= s) return o.lerpVectors(c.pts[k - 1], c.pts[k], d / s); d -= s; }
    return o.copy(c.pts[c.pts.length - 1]);
  };

  // ---- research: one point per project on a sphere ----
  const M = research.length, rp = new Float32Array(M * 3), rc = new Float32Array(M * 3), rs = new Float32Array(M);
  research.forEach((r, i) => {
    const y = 1 - (i / (M - 1)) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.39996; const R = 3.3;
    rp.set([Math.cos(th) * rad * R, y * R, Math.sin(th) * rad * R], i * 3);
    const c = new THREE.Color(r.track === 'AI for Companies' ? '#f2b84b' : '#ff3b30'); rc.set([c.r, c.g, c.b], i * 3); rs[i] = r.feature ? 2 : 1;
  });
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.BufferAttribute(rc, 3)); rg.setAttribute('aS', new THREE.BufferAttribute(rs, 1));
  const uR = { uO: { value: 0 }, uPx: { value: renderer.getPixelRatio() }, uHot: { value: -1 } };
  const rMat = new THREE.ShaderMaterial({ uniforms: uR, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: 'uniform float uPx,uHot; attribute float aS; varying vec3 vC; varying float vH; void main(){ vC=color; vH=float(abs(float(gl_VertexID)-uHot)<.5); vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(5.+aS*4.+vH*10.)*uPx*(8./-mv.z); }',
    fragmentShader: 'uniform float uO; varying vec3 vC; varying float vH; void main(){ float d=length(gl_PointCoord-.5); if(d>.5)discard; float a=smoothstep(.5,.0,d); gl_FragColor=vec4(mix(vC,vec3(1.),vH*.6+smoothstep(.2,0.,d)*.5),a*uO); }' });
  const sphere = new THREE.Group(); const rPts = new THREE.Points(rg, rMat); sphere.add(rPts);
  const lat = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(3.3, 2)), new THREE.LineBasicMaterial({ color: '#f2b84b', transparent: true, opacity: 0, toneMapped: false }));
  sphere.add(lat); scene.add(sphere);

  // ---- post ----
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.4, 0.82);
  const bloomSize = bloom.setSize.bind(bloom); bloom.setSize = (w: number, h: number) => bloomSize(Math.ceil(w / 2), Math.ceil(h / 2)); // glow is soft, so quarter resolution is enough
  composer.addPass(bloom); const output = new OutputPass(); output.needsSwap = false; composer.addPass(output); // without this the two buffers trade places every frame, and only one has edge smoothing

  // Quality steps, best first. The page starts at the best one the screen size allows and steps down while frames are slow.
  const LEVELS = [{ ratio: 1.5, aa: 4, glow: true }, { ratio: 1.25, aa: 2, glow: true }, { ratio: 1, aa: 2, glow: true }, { ratio: 0.8, aa: 0, glow: true }, { ratio: 0.6, aa: 0, glow: false }];
  const forced = new URLSearchParams(location.search).get('q'); // ?q=0..4 pins a step, for testing
  let level = forced !== null ? clamp(+forced || 0, 0, LEVELS.length - 1) : mobile ? 1 : 0, slowSum = 0, frames = 0, settle = 0;
  const applyQuality = () => {
    const L = LEVELS[level], budget = Math.sqrt(3.2e6 / (innerWidth * innerHeight)); // never more than about 3.2 million pixels
    const ratio = Math.min(devicePixelRatio * Math.min(1, L.ratio), L.ratio, budget * Math.min(1, L.ratio));
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
    if (composer.renderTarget2.samples !== L.aa) { composer.renderTarget2.dispose(); composer.renderTarget2.samples = L.aa; } // the scene is drawn into this one
    composer.setPixelRatio(ratio); composer.setSize(innerWidth, innerHeight); bloom.enabled = L.glow; uR.uPx.value = ratio;
    document.documentElement.dataset.quality = String(level); slowSum = frames = 0; settle = 20;
  };
  const watchSpeed = (ms: number) => {
    if (forced !== null || ms > 1000) return; // a gap this long is a hidden tab, not a slow frame
    if (settle > 0) { settle--; return; }
    slowSum += ms; frames++;
    if (frames < 40 && slowSum < 1500) return;
    const avg = slowSum / frames; slowSum = frames = 0;
    if (avg > 21 && level < LEVELS.length - 1) { level = Math.min(LEVELS.length - 1, level + (avg > 45 ? 2 : 1)); applyQuality(); }
  };

  // ---- scroll stages ----
  const secs = STAGES.map(([id]) => document.getElementById(id)!);
  let S = 0, Ss = 0, mx = 0, my = 0, sx = 0, sy = 0, px = -1, py = -1;
  let tops: number[] = [], docH = 1, workH = 1, stage = -1; // page positions, read only when the layout changes
  const layout = () => { tops = secs.map((x) => x.offsetTop); docH = document.documentElement.scrollHeight; workH = secs[2].offsetHeight; measure(); };
  const stageLinks = $$('.stages a'), bar = $('.hud-bar i');
  const measure = () => {
    const y = scrollY + innerHeight * 0.5; let i = 0; while (i < secs.length - 1 && y >= tops[i + 1]) i++;
    const top = tops[i], h = (tops[i + 1] ?? docH) - top; S = i + clamp((y - top) / Math.max(1, h), 0, 0.999);
    if (i !== stage) { stage = i; stageLinks.forEach((a, k) => a.classList.toggle('on', k === i)); }
    bar.style.transform = `scaleX(${scrollY / Math.max(1, docH - innerHeight)})`;
    if (i === 2 && !mobile) { const f = clamp((scrollY - tops[2]) / Math.max(1, workH - innerHeight), 0, 0.999); selectProject(Math.floor(f * N), true); }
  };
  addEventListener('scroll', measure, { passive: true }); addEventListener('resize', () => { applyQuality(); layout(); }); new ResizeObserver(layout).observe($('main'));
  const ret = $('.reticle'), retL = $('.ret-label'), tip = $('.tip');
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; px = e.clientX; py = e.clientY; ret.style.transform = `translate(${px}px, ${py}px)`; ret.classList.add('on'); }, { passive: true });
  const ray = new THREE.Raycaster(); ray.params.Points = { threshold: 0.12 }; let hot = -1, pinned = -1;
  const showTip = (i: number, x: number, y: number) => { const r = research[i]; tip.hidden = false; tip.innerHTML = `<b>${esc(r.code)} · ${esc(r.track)}</b><strong>${esc(r.title)}</strong>${esc(r.finding)}`; tip.style.left = `${Math.min(x + 24, innerWidth - 340)}px`; tip.style.top = `${Math.min(y + 18, innerHeight - 180)}px`; };
  addEventListener('click', (e) => { if (Ss > 2.6 && Ss < 3.9 && hot >= 0) { pinned = hot === pinned ? -1 : hot; if (pinned >= 0) showTip(pinned, e.clientX, e.clientY); } });

  const wide = () => camera.aspect > 1.1;
  const K = [ // per stage: camera position, look target (core at origin)
    { p: [0, 0.9, 9.5], t: [-2.4, 0, 0] }, { p: [-3.4, 1.8, 7.5], t: [1.9, 0.1, 0] }, { p: [0, 9, 13], t: [0, -0.5, 0] }, { p: [0, 0.6, 10.5], t: [2.6, 0, 0] }, { p: [1.0, 0.4, 9.5], t: [-2.6, 0, 0] }, { p: [1.0, 0.4, 9.5], t: [-2.6, 0, 0] }];
  const cp = new THREE.Vector3(), ct = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), tmp = new THREE.Vector3();
  const clock = $('.clock'), pwr = $('.pwr b'), retLabels = ['ANALYSING', 'BLUEPRINT LOCK', 'ROUTING', 'SAMPLING', 'CHANNEL OPEN'];
  let last = performance.now(); const t0 = last; let focusA = Math.atan2(nodes[0].z, nodes[0].x);
  let shownPwr = '', shownRet = ''; let nodesShown: boolean | null = null; const ndc = new THREE.Vector2();
  applyQuality(); layout();
  // compile and upload everything now, so nothing stutters the first time it scrolls into view
  await renderer.compileAsync(scene, camera); composer.render(); last = performance.now();
  const loop = (now: number) => {
    const gap = Math.max(0, now - last), dt = Math.min(0.05, gap / 1000), real = Math.min(0.25, gap / 1000); last = now; watchSpeed(gap); const t = reduced ? 0 : (now - t0) / 1000; uTime.value = t;
    Ss += (S - Ss) * (reduced ? 1 : 1 - Math.exp(-real * 7)); sx += (mx - sx) * (1 - Math.exp(-real * 5)); sy += (my - sy) * (1 - Math.exp(-real * 5));
    if (!Number.isFinite(Ss)) Ss = S;
    const i = clamp(Math.floor(Ss), 0, 4), f = Ss - i, e = ss(0.35, 1, f);
    const A = K[i], B = K[i + 1];
    a.fromArray(A.p).lerp(b.fromArray(B.p), e); cp.copy(a); a.fromArray(A.t).lerp(b.fromArray(B.t), e); ct.copy(a);
    if (!wide()) { cp.z += 9; ct.x = 0; ct.y -= 2.9; }
    // work stage: fly toward the selected project's node
    const wk = ss(1.6, 2.2, Ss) * (1 - ss(2.75, 3.2, Ss));
    if (wk > 0 && !mobile) {
      const n = nodes[current]; const an = Math.atan2(n.z, n.x); focusA += (an - focusA + Math.PI * 3) % (Math.PI * 2) - Math.PI === 0 ? 0 : (((an - focusA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 2.5);
      const ca = focusA + 0.75; tmp.set(Math.cos(ca) * 11.5, 4.2, Math.sin(ca) * 11.5); cp.lerp(tmp, wk);
      b.set(Math.cos(focusA) * 3.2, -0.2, Math.sin(focusA) * 3.2); ct.lerp(b, wk);
    }
    camera.position.copy(cp).add(tmp.set(sx * 0.8, -sy * 0.5, 0)); camera.lookAt(ct);

    // build: scan from right to left during stages 0..1
    const scan = ss(0.35, 1.7, Ss); const x = lerp(2.7, -2.7, scan); // metal to the right of the bar, blueprint to the left
    reveal.normal.set(1, 0, 0); hide.normal.set(-1, 0, 0); reveal.constant = scan >= 1 ? 100 : -x; hide.constant = scan <= 0 ? 100 : x;
    const anyMetal = scan > 0, anyWire = scan < 1; metals.forEach((m) => (m.visible = anyMetal)); wires.forEach((m) => (m.visible = anyWire));
    scanner.position.set(x, 0, 0); scanner.visible = scan > 0.001 && scan < 0.999; scanner.quaternion.copy(camera.quaternion);
    wire.opacity = 0.55 * (1 - scan * 0.6);
    const power = ss(1.5, 2.1, Ss); uPow.value = 0.15 + power * 0.85 * (0.9 + 0.1 * Math.sin(t * 4)); coreLight.intensity = power * 22; const pw = String(Math.round(scan * 60 + power * 40)).padStart(3, '0'); if (pw !== shownPwr) pwr.textContent = shownPwr = pw;
    const explode = ss(0.8, 1.5, Ss) * (1 - ss(1.6, 2.2, Ss)) + ss(4.2, 4.8, Ss) * 0.4;
    rings.forEach((r, k) => { r.g.rotation.z += dt * r.sp * (1 + power * 4); r.g.position.z = r.z * explode * 1.6; r.g.rotation.x = explode * (k - 3.5) * 0.06; });
    core.rotation.set(-0.35 + (1 - power) * 0.1 + Ss * 0.05, 0.6 - power * 0.6 + Math.sin(t * 0.25) * 0.05, 0);
    if (Ss > 2) core.rotation.x = lerp(core.rotation.x, -Math.PI / 2 + 0.2, ss(2, 2.4, Ss) * (1 - ss(3.6, 4.2, Ss)));
    const coreScale = 1 - ss(2.7, 3.2, Ss) * 0.55 + ss(3.6, 4.4, Ss) * 0.55; core.scale.setScalar(coreScale);

    // circuits grow out with the power, pulses run along them
    const grow = ss(1.6, 2.3, Ss) * (1 - ss(2.8, 3.2, Ss));
    circuits.forEach((c, k) => { c.line.geometry.setDrawRange(0, Math.round(grow * c.pts.length + 0.49)); (c.line.material as THREE.LineBasicMaterial).opacity = 0.85; c.pulse.visible = grow > 0.9; along(c, (t * 0.35 + k * 0.13) % 1, c.pulse.position); });
    nodeG.visible = grow > 0.01;
    const showNodes = grow > 0.85 && !mobile;
    if (showNodes !== nodesShown) { nodesShown = showNodes; labels.style.display = showNodes ? '' : 'none'; }
    if (showNodes) nodeEls.forEach((el, k) => {
      tmp.copy(nodes[k]).project(camera); const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
      el.style.opacity = vis ? '1' : '0'; el.style.pointerEvents = vis ? 'auto' : 'none';
      el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth + 14}px, ${(-tmp.y * 0.5 + 0.5) * innerHeight}px) translateY(-50%)`;
    });

    // research sphere
    const ro = ss(2.75, 3.25, Ss) * (1 - ss(3.7, 4.2, Ss)); uR.uO.value = ro; (lat.material as THREE.LineBasicMaterial).opacity = ro * 0.12; sphere.visible = ro > 0.01;
    sphere.rotation.y = t * 0.06 + sx * 0.4; sphere.rotation.x = sy * 0.2;
    const wasHot = hot; hot = -1;
    if (ro > 0.5 && px >= 0) { ray.setFromCamera(ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1), camera); const hit = ray.intersectObject(rPts)[0]; if (hit && hit.index !== undefined) hot = hit.index; }
    uR.uHot.value = pinned >= 0 ? pinned : hot;
    if (pinned < 0) { if (hot >= 0) { if (hot !== wasHot) showTip(hot, px, py); } else if (!tip.hidden) tip.hidden = true; } if (ro < 0.5 && !tip.hidden) { tip.hidden = true; pinned = -1; }
    ret.classList.toggle('hot', hot >= 0); const rl = hot >= 0 ? research[hot].code : retLabels[i]; if (rl !== shownRet) retL.textContent = shownRet = rl;

    grid.position.y = -3.2 - ss(2, 2.6, Ss) * 0.4;
    if (Math.floor(now / 1000) !== Math.floor((now - dt * 1000) / 1000)) clock.textContent = 'DXB ' + new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai' });
    composer.render(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop); document.documentElement.classList.add('ready');
  (window as unknown as { __go: (s: number) => void }).__go = (s: number) => { S = Ss = s; };
}
