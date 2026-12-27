// Facade atlas: 8 styles side by side, each one 256px module (4 bays x 4 floors). Colour + ORM (G rough, B metal).
import * as THREE from 'three';

type Ctx = CanvasRenderingContext2D;
const N = 256;
function rng(s: number) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function makeAtlas(renderer: THREE.WebGLRenderer) {
  const c = document.createElement('canvas'); c.width = N * 8; c.height = N; const g = c.getContext('2d')!;
  const o = document.createElement('canvas'); o.width = N * 8; o.height = N; const h = o.getContext('2d')!;
  const styles: ((g: Ctx, h: Ctx, r: () => number) => void)[] = [glassBlue, limestone(), limestone('#cdb79a'), brick('#9b4b36'), brick('#7a4a3a', true), concrete, brick('#d9cdb8'), glassDark];
  styles.forEach((f, i) => { g.save(); h.save(); g.translate(i * N, 0); h.translate(i * N, 0); g.beginPath(); g.rect(0, 0, N, N); g.clip(); h.beginPath(); h.rect(0, 0, N, N); h.clip(); f(g, h, rng(97 + i * 13)); g.restore(); h.restore(); });
  const mk = (cv: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return { color: mk(c, true), orm: mk(o, false) };
}
const orm = (h: Ctx, rough: number, metal: number, x: number, y: number, w: number, hh: number) => { h.fillStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`; h.fillRect(x, y, w, hh); };
function noise(g: Ctx, r: () => number, a: number) { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${a * r()})`; g.fillRect(r() * N, r() * N, 1 + r() * 3, 1 + r() * 3); } }

function glassBlue(g: Ctx, h: Ctx, r: () => number) {
  const grd = g.createLinearGradient(0, 0, 0, N); grd.addColorStop(0, '#8fb3c9'); grd.addColorStop(1, '#5d8199'); g.fillStyle = grd; g.fillRect(0, 0, N, N);
  orm(h, 0.06, 1, 0, 0, N, N);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `rgba(${200 + r() * 40},${220 + r() * 30},255,${r() * 0.12})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 46); }
  for (let y = 0; y < 4; y++) { g.fillStyle = '#4d6474'; g.fillRect(0, y * 64 + 48, N, 16); orm(h, 0.35, 0.6, 0, y * 64 + 48, N, 16); }
  g.fillStyle = '#c9d3d9'; for (let x = 0; x <= 4; x++) { g.fillRect(x * 64 - 2, 0, 4, N); orm(h, 0.3, 1, x * 64 - 2, 0, 4, N); }
}
function glassDark(g: Ctx, h: Ctx, r: () => number) {
  g.fillStyle = '#3a4a55'; g.fillRect(0, 0, N, N); orm(h, 0.05, 1, 0, 0, N, N);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `rgba(160,190,210,${r() * 0.15})`; g.fillRect(x * 32 + 1, y * 64 + 1, 30, 62); }
  g.fillStyle = '#7c8a93'; for (let x = 0; x <= 8; x++) g.fillRect(x * 32 - 1, 0, 2, N); for (let y = 0; y <= 4; y++) g.fillRect(0, y * 64 - 1, N, 2);
}
function limestone(base = '#ddcfb6') {
  return (g: Ctx, h: Ctx, r: () => number) => {
    g.fillStyle = base; g.fillRect(0, 0, N, N); noise(g, r, 0.08); orm(h, 0.88, 0, 0, 0, N, N);
    g.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = 0; y < N; y += 16) g.fillRect(0, y, N, 1);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const wx = x * 64 + 18, wy = y * 64 + 12, ww = 28, wh = 40;
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(wx - 3, wy - 5, ww + 6, 4); g.fillRect(wx - 2, wy + wh, ww + 4, 4);
      g.fillStyle = '#efe7d8'; g.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      const lit = r(); g.fillStyle = lit < 0.12 ? '#c9b79a' : `rgb(${40 + r() * 30},${55 + r() * 30},${70 + r() * 30})`; g.fillRect(wx, wy, ww, wh);
      orm(h, 0.12, 0.65, wx, wy, ww, wh);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(wx, wy, ww, 3); g.fillStyle = '#efe7d8'; g.fillRect(wx, wy + wh / 2 - 1, ww, 2);
    }
  };
}
function brick(base: string, brown = false) {
  return (g: Ctx, h: Ctx, r: () => number) => {
    g.fillStyle = base; g.fillRect(0, 0, N, N); orm(h, 0.92, 0, 0, 0, N, N);
    for (let y = 0; y < N; y += 4) for (let x = (y / 4) % 2 ? 0 : -4; x < N; x += 8) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,220'},${r() * 0.12})`; g.fillRect(x, y, 7, 3); }
    g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < N; y += 4) g.fillRect(0, y + 3, N, 1);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const wx = x * 64 + 17, wy = y * 64 + 14, ww = 30, wh = 38;
      g.fillStyle = brown ? '#5b3a2d' : '#efe9df'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      g.fillStyle = '#d8d0c2'; g.fillRect(wx - 4, wy + wh + 2, ww + 8, 4);
      g.fillStyle = `rgb(${35 + r() * 30},${45 + r() * 30},${55 + r() * 30})`; g.fillRect(wx, wy, ww, wh);
      orm(h, 0.12, 0.6, wx, wy, ww, wh);
      g.fillStyle = brown ? '#5b3a2d' : '#efe9df'; g.fillRect(wx, wy + wh / 2 - 1, ww, 2); g.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      if (r() < 0.25) { g.fillStyle = '#e8dccb'; g.fillRect(wx + 3, wy + 3, ww - 6, wh / 2 - 5); orm(h, 0.8, 0, wx + 3, wy + 3, ww - 6, wh / 2 - 5); }
    }
    if (!brown && r() < 2) { g.fillStyle = 'rgba(40,40,40,0.5)'; for (let y = 0; y < 4; y++) g.fillRect(48, y * 64 + 54, 40, 2); }
  };
}
function concrete(g: Ctx, h: Ctx, r: () => number) {
  g.fillStyle = '#c7c3bb'; g.fillRect(0, 0, N, N); noise(g, r, 0.06); orm(h, 0.85, 0, 0, 0, N, N);
  for (let y = 0; y < 4; y++) {
    g.fillStyle = '#4a6375'; g.fillRect(0, y * 64 + 16, N, 34); orm(h, 0.08, 0.9, 0, y * 64 + 16, N, 34);
    g.fillStyle = 'rgba(200,225,240,0.15)'; g.fillRect(0, y * 64 + 16, N, 8);
    g.fillStyle = '#9aa3a8'; for (let x = 0; x < N; x += 32) g.fillRect(x, y * 64 + 16, 2, 34);
  }
}
