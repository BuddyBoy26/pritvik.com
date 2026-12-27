// Renders the whole readable page from content.ts at build time, so it works without JS or WebGL.
import * as C from './content';
import type { Project } from './content';

const e = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const links = (p: Project) =>
  p.links.length
    ? `<p class="links">${p.links
        .map((l) => `<a href="${e(l.href)}" target="_blank" rel="noopener">${e(l.label)}<span class="sr-only"> (opens in a new tab)</span> <span aria-hidden="true">↗</span></a>`)
        .join('')}</p>`
    : '';

const chips = (xs: string[]) => `<ul class="chips" aria-label="Built with">${xs.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`;

function landmark(p: Project, i: number, label: string) {
  const side = i % 2 ? 'left' : 'right';
  return `
<section class="chapter landmark ${side}" id="${p.id}" data-target="${p.id}" aria-labelledby="${p.id}-h">
  <article class="panel">
    <p class="kicker"><span class="tag">${e(label)}</span>${e(p.kicker)}</p>
    <h2 id="${p.id}-h">${e(p.name)}</h2>
    <p class="summary">${e(p.summary)}</p>
    ${p.points.length ? `<ul class="points">${p.points.map((x) => `<li>${e(x)}</li>`).join('')}</ul>` : ''}
    <div class="meta"><span class="status">${e(p.status)}</span>${chips(p.stack)}</div>
    ${links(p)}
  </article>
</section>`;
}

function research() {
  const R = C.researchItems;
  const groups = [...new Set(R.map((r) => `${r.track}|${r.group}`))];
  return `
<section class="chapter wide" id="research" data-wp="high" aria-labelledby="research-h">
  <div class="panel">
    <p class="kicker"><span class="tag">Archive</span>Research</p>
    <h2 id="research-h">${e(C.researchIntro.title)}</h2>
    <p class="summary">${e(C.researchIntro.lead)}</p>
    <div class="tracks">${C.researchIntro.tracks
      .map((t) => `<div class="track"><b>${t.count}</b><span>${e(t.name)}</span><small>${e(t.line)}</small></div>`)
      .join('')}</div>
    <p class="caveat">${e(C.researchIntro.caveat)}</p>
    <form class="filters" role="search" aria-label="Filter research projects" hidden>
      <label class="f-search"><span>Search</span><input type="search" name="q" placeholder="e.g. carbon, hedging, cash" autocomplete="off"></label>
      <label><span>Programme</span><select name="track"><option value="">All</option>${C.researchIntro.tracks
        .map((t) => `<option>${e(t.name)}</option>`)
        .join('')}</select></label>
      <label><span>Status</span><select name="status"><option value="">All</option><option>Done</option><option>Partial</option></select></label>
      <label class="f-check"><input type="checkbox" name="feature"> <span>Highlights only</span></label>
    </form>
    <p class="count" aria-live="polite" hidden></p>
    <div class="archive">
    ${groups
      .map((g) => {
        const [track, group] = g.split('|');
        const items = R.filter((r) => r.track === track && r.group === group);
        return `<div class="rgroup" data-track="${e(track)}"><h3><span>${e(track)}</span> ${e(group)}</h3><ul>${items
          .map(
            (r) =>
              `<li class="ritem${r.feature ? ' feat' : ''}" data-track="${e(r.track)}" data-status="${r.status}" data-feature="${r.feature ? 1 : 0}"><span class="code">${e(r.code)}</span><div><b>${e(r.title)}</b><p>${e(r.finding)}</p>${
                r.status === 'Partial' ? `<p class="partial">Partial: ${e(r.note)}</p>` : ''
              }</div>${r.feature ? '<span class="star" title="Highlight">Highlight</span>' : ''}</li>`,
          )
          .join('')}</ul></div>`;
      })
      .join('')}
    </div>
    <button type="button" class="btn ghost more-btn" hidden>Show all 187</button>
  </div>
</section>`;
}

export function renderBody() {
  const h = C.hero;
  return `
<a class="skip" href="#main">Skip to content</a>
<canvas id="city" aria-hidden="true"></canvas>
<p class="loading" aria-hidden="true" hidden></p><p class="attrib"></p>
<div class="hud" aria-hidden="true">
  <div class="visor"></div><div class="scan"></div>
  <div class="hud-top"><div class="compass"><div class="compass-strip"></div></div><span class="hdg">HDG 000</span></div>
  <div class="hud-left"><span class="lbl">ALT</span><b class="alt">0000</b><div class="tape"></div></div>
  <div class="hud-right"><span class="lbl">SPD</span><b class="spd">000</b><span class="lbl">PWR</span><b class="pwr">100%</b></div>
  <svg class="reticle" viewBox="-60 -60 120 120"><circle r="34" /><circle r="3" class="dot"/><path d="M-52 0h12M40 0h12M0 -52v12M0 40v12"/><path class="arc" d="M-24 -24 A34 34 0 0 1 24 -24"/></svg>
  <div class="lock"><i></i><i></i><i></i><i></i><span class="lock-label"></span></div>
  <div class="hud-bottom"><span class="callsign">${e(C.site.callsign)}</span><span class="sect">LAUNCH</span><span class="prog"><i></i></span></div>
</div>
<header class="topbar">
  <a class="brand" href="#launch" aria-label="${e(C.site.name)}, back to top"><span class="mark" aria-hidden="true">P</span><span class="brand-name">${e(C.site.name)}</span></a>
  <nav aria-label="Sections"><ul>
    <li><a href="#dawncore">Work</a></li><li><a href="#research">Research</a></li><li><a href="#achievements">Record</a></li><li><a href="#contact">Contact</a></li>
  </ul></nav>
  <button type="button" class="mode" aria-pressed="true" hidden><span class="mode-dot" aria-hidden="true"></span><span class="mode-text">Flight on</span></button>
</header>
<main id="main" tabindex="-1">
<section class="chapter hero" id="launch" aria-labelledby="hero-h">
  <div class="panel bare">
    <p class="eyebrow">${e(h.eyebrow)}</p>
    <h1 id="hero-h"><span class="sr-only">${e(C.site.fullName)}: </span>${h.lines.map((l, i) => `<span class="line l${i}">${e(l)}</span>`).join('')}</h1>
    <p class="who"><b>${e(C.site.fullName)}</b></p>
    <p class="intro">${e(h.intro)}</p>
    <dl class="stats">${h.stats.map((s) => `<div><dt>${e(s.label)}</dt><dd>${e(s.value)}</dd></div>`).join('')}</dl>
    <p class="hint" aria-hidden="true"><span></span>${e(h.hint)}</p>
  </div>
</section>
${C.featured.map((p, i) => landmark(p, i, 'Featured')).join('')}
<section class="chapter interlude" id="builds" aria-labelledby="builds-h">
  <div class="panel bare center"><p class="eyebrow">Second district</p><h2 id="builds-h">Things I have shipped</h2><p class="intro">Quant research, systems and client work. Fly on.</p></div>
</section>
${C.builds.map((p, i) => landmark(p, i + 1, 'Build')).join('')}
<section class="chapter wide" id="more" aria-labelledby="more-h">
  <div class="panel">
    <p class="kicker"><span class="tag">Also</span>Smaller builds</p>
    <h2 id="more-h">More from the workshop</h2>
    <ul class="mini">${C.more
      .map((p) => `<li><h3>${e(p.name)}</h3><p class="k">${e(p.kicker)} · ${e(p.status)}</p><p>${e(p.summary)}</p>${chips(p.stack)}${links(p)}</li>`)
      .join('')}</ul>
    <h3 class="sub">Experience</h3>
    <ol class="timeline">${C.experience
      .map((x) => `<li><span class="when">${e(x.when)}</span><div><b>${e(x.role)}</b> · ${e(x.org)}<p>${e(x.line)}</p></div></li>`)
      .join('')}</ol>
  </div>
</section>
${research()}
<section class="chapter wide" id="achievements" aria-labelledby="ach-h">
  <div class="panel">
    <p class="kicker"><span class="tag">Record</span>Achievements</p>
    <h2 id="ach-h">Service record</h2>
    <ul class="ach">${C.achievements
      .map((a) => `<li><b class="big">${e(a.big)}</b><h3>${e(a.title)}</h3><p>${e(a.line)}</p></li>`)
      .join('')}</ul>
    <h3 class="sub">Toolkit</h3>
    <dl class="skills">${Object.entries(C.skills)
      .map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${v.map(e).join(' · ')}</dd></div>`)
      .join('')}</dl>
  </div>
</section>
<section class="chapter contact" id="contact" aria-labelledby="contact-h">
  <div class="panel">
    <p class="kicker"><span class="tag">Comms</span>Contact</p>
    <h2 id="contact-h">${e(C.contact.title)}</h2>
    <p class="summary">${e(C.contact.lead)}</p>
    <form class="cform" action="${e(C.site.formEndpoint.replace('/ajax/', '/'))}" method="POST" novalidate>
      <input type="hidden" name="_subject" value="New message from pritvik.com">
      <input type="hidden" name="_template" value="table">
      <input type="hidden" name="_captcha" value="false">
      <input type="hidden" name="_next" value="${e(C.site.url)}/#contact">
      <div class="hp" aria-hidden="true"><label>Leave this empty <input type="text" name="_honey" tabindex="-1" autocomplete="off"></label></div>
      <div class="row">
        <label for="f-name">Name</label><input id="f-name" name="name" required autocomplete="name" aria-describedby="f-name-err"><p class="err" id="f-name-err"></p>
      </div>
      <div class="row">
        <label for="f-email">Email</label><input id="f-email" name="email" type="email" required autocomplete="email" aria-describedby="f-email-err"><p class="err" id="f-email-err"></p>
      </div>
      <div class="row">
        <label for="f-topic">About</label><select id="f-topic" name="topic">${C.contact.topics.map((t) => `<option>${e(t)}</option>`).join('')}</select>
      </div>
      <div class="row full">
        <label for="f-msg">Message</label><textarea id="f-msg" name="message" rows="5" required aria-describedby="f-msg-err"></textarea><p class="err" id="f-msg-err"></p>
      </div>
      <div class="row full actions"><button class="btn" type="submit"><span>Send transmission</span></button><p class="fstatus" role="status" aria-live="polite"></p></div>
    </form>
    <p class="social">${C.site.social.map((s) => `<a href="${e(s.href)}" target="_blank" rel="noopener">${e(s.label)}<span class="sr-only"> (opens in a new tab)</span> ↗</a>`).join('')}</p>
  </div>
</section>
</main>
<footer class="foot"><p>© ${new Date().getFullYear()} ${e(C.site.fullName)} · ${e(C.footer.line)}</p></footer>`;
}

export const head = { title: C.site.title, description: C.site.description, url: C.site.url };
