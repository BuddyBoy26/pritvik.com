import './style.css';
import { site, contact } from './content';
import type { Chapter } from './sculpture';

const root = document.documentElement;
const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll(s)] as T[];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)').matches || /Mobi|Android/i.test(navigator.userAgent);

// ---------- flight mode toggle ----------
const modeBtn = $<HTMLButtonElement>('.mode');
const saved = localStorage.getItem('flight');
const webgl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
let flight = webgl && (saved ? saved === 'on' : !reduced);
const sections = $$<HTMLElement>('main > .chapter');

function setMode(on: boolean) {
  flight = on; root.classList.toggle('no-flight', !on);
  modeBtn.setAttribute('aria-pressed', String(on));
  $('.mode-text', modeBtn).textContent = on ? 'Motion on' : 'Motion off';
  modeBtn.setAttribute('aria-label', on ? '3D motion is on. Turn it off' : '3D motion is off. Turn it on');
  if (on) startCity(); else stopCity();
}
if (webgl) { modeBtn.hidden = false; modeBtn.addEventListener('click', () => { localStorage.setItem('flight', flight ? 'off' : 'on'); setMode(!flight); }); }

// ---------- 3D city ----------
let city: Awaited<ReturnType<typeof loadCity>> | null = null; let raf = 0; let starting = false;
async function loadCity() {
  const { createSculpture } = await import('./sculpture');
  const chapters: Chapter[] = sections.map((s) => {
    const kind = s.classList.contains('hero') ? 'hero' : s.classList.contains('landmark') ? 'landmark' : s.classList.contains('interlude') ? 'interlude'
      : s.id === 'research' ? 'research' : s.id === 'achievements' ? 'achievements' : s.classList.contains('contact') ? 'contact' : 'wide';
    return { id: s.id, kind, side: s.classList.contains('right') ? -1 : 1, label: $('h2', s)?.textContent || s.id };
  });
  return createSculpture($<HTMLCanvasElement>('#city'), chapters, { mobile, reduced, base: import.meta.env.BASE_URL });
}
async function startCity() {
  if (starting) return; starting = true;
  try {
    city ??= await loadCity();
    if (location.search.includes('debug')) (window as unknown as { __city: unknown }).__city = city;
    onScroll();
    const loop = (t: number) => { if (!flight || !city) return; city.frame(t); raf = requestAnimationFrame(loop); };
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    requestAnimationFrame(() => root.classList.add('ready'));
  } catch (err) {
    console.warn('3D disabled:', err); modeBtn.hidden = true; setMode(false);
  } finally { starting = false; }
}
function stopCity() { cancelAnimationFrame(raf); root.classList.remove('ready'); }
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCity(); else if (flight) startCity(); });

// scroll -> position on the flight path: each chapter owns one waypoint
let tops: number[] = [];
function measure() { tops = sections.map((s) => s.offsetTop); }
function onScroll() {
  if (!city) return;
  const y = scrollY + innerHeight * 0.5; const n = sections.length;
  let i = 0; while (i < n - 1 && y >= tops[i + 1]) i++;
  const span = (i < n - 1 ? tops[i + 1] : document.documentElement.scrollHeight) - tops[i];
  const f = Math.min(1, Math.max(0, (y - tops[i]) / Math.max(span, 1)));
  // ease into each waypoint so the camera holds while the panel is read
  const hold = f < 0.35 ? 0 : (f - 0.35) / 0.65;
  const eased = hold * hold * (3 - 2 * hold);
  city.setChapter(i, eased);
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', () => { measure(); city?.resize(); onScroll(); });
addEventListener('pointermove', (e) => city?.setPointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });
new ResizeObserver(() => { measure(); onScroll(); }).observe($('main'));

// panels fade in as you arrive
const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.25 });
$$('.landmark .panel').forEach((p) => io.observe(p));

// ---------- research archive ----------
(() => {
  const form = $<HTMLFormElement>('#research .filters'); const count = $('#research .count');
  const items = $$<HTMLLIElement>('#research .ritem'); const groups = $$<HTMLElement>('#research .rgroup');
  const more = $<HTMLButtonElement>('#research .more-btn');
  form.hidden = false; count.hidden = false; more.hidden = false;
  let expanded = false;
  const txt = items.map((li) => li.textContent!.toLowerCase());
  function apply() {
    const q = (form.q as HTMLInputElement).value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const track = (form.track as HTMLSelectElement).value; const status = (form.status as HTMLSelectElement).value;
    const feat = (form.feature as HTMLInputElement).checked;
    const filtering = q.length > 0 || !!track || !!status || feat;
    let shown = 0;
    items.forEach((li, i) => {
      const ok = q.every((w) => txt[i].includes(w)) && (!track || li.dataset.track === track) && (!status || li.dataset.status === status) && (!feat || li.dataset.feature === '1');
      const vis = ok && (filtering || expanded || li.dataset.feature === '1');
      li.hidden = !vis; if (vis) shown++;
    });
    groups.forEach((g) => (g.hidden = !$$('.ritem', g).some((li) => !li.hidden)));
    more.hidden = filtering || expanded;
    count.textContent = filtering || expanded ? `Showing ${shown} of ${items.length} projects` : `Showing ${shown} highlights of ${items.length} projects`;
  }
  form.addEventListener('input', apply); form.addEventListener('submit', (e) => e.preventDefault());
  more.addEventListener('click', () => { expanded = true; apply(); (form.q as HTMLInputElement).focus(); });
  apply();
})();

// ---------- contact form ----------
(() => {
  const form = $<HTMLFormElement>('.cform'); const status = $('.fstatus', form); const btn = $<HTMLButtonElement>('button[type=submit]', form);
  const fields: [string, (v: string) => string][] = [
    ['name', (v) => (v.trim() ? '' : 'Please enter your name.')],
    ['email', (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Please enter a valid email address.')],
    ['message', (v) => (v.trim().length >= 5 ? '' : 'Please write a short message.')],
  ];
  function validate() {
    let first: HTMLElement | null = null;
    for (const [n, check] of fields) {
      const el = form.elements.namedItem(n) as HTMLInputElement; const msg = check(el.value);
      el.setAttribute('aria-invalid', String(!!msg)); $(`#${el.getAttribute('aria-describedby')}`).textContent = msg;
      if (msg && !first) first = el;
    }
    first?.focus(); return !first;
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); status.className = 'fstatus'; status.textContent = '';
    if (!validate()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    if (data._honey) return;
    btn.disabled = true; status.textContent = 'Sending…';
    try {
      const r = await fetch(site.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.success === 'false' || j.success === false) throw new Error(j.message || r.statusText);
      form.reset(); status.classList.add('ok'); status.textContent = contact.success;
    } catch (err) {
      console.warn(err); status.classList.add('bad'); status.textContent = contact.failure;
    } finally { btn.disabled = false; }
  });
})();

// ---------- go ----------
measure();
setMode(flight);
if (!webgl) root.classList.add('no-flight');
