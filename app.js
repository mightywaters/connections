/* Connected — network maps in the style of editorial graph graphics:
   square hubs, starburst lines, small tiles, typewriter labels, numbered index. */
(() => {
'use strict';
const main = document.getElementById('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'connected-maps-v1';

/* ---------- storage ---------- */
let maps;
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { const m = JSON.parse(raw); if (Array.isArray(m) && m.length) return m; } } catch (e) {}
  return JSON.parse(JSON.stringify(window.CN_SAMPLES));
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(maps)); } catch (e) {} }
maps = load();
const uid = p => p + '-' + Math.random().toString(36).slice(2, 8);
const getMap = id => maps.find(m => m.id === id);

/* ---------- state ---------- */
let selected = null, editing = false, revealed = false;
const posCache = {};

/* ---------- graph helpers ---------- */
const near = (m, id) => m.links.filter(l => l.includes(id)).map(l => l[0] === id ? l[1] : l[0]);
const sig = m => m.areas.map(a => a.id).join(',') + '|' + m.links.map(l => l.join('-')).join(',');

function dims(n) { const s = Math.max(1, Math.sqrt(n / 16)); return { W: Math.round(1000 * Math.max(.8, s)), H: Math.round(1180 * Math.max(.8, s)) }; }

function layout(m) {
  const key = m.id + ':' + sig(m);
  if (posCache[key]) return posCache[key];
  const { W, H } = dims(m.areas.length), n = m.areas.length;
  const P = m.areas.map((a, i) => { const t = i / Math.max(1, n) * 6.283; return { x: W / 2 + Math.cos(t) * W * .33, y: H / 2 + Math.sin(t) * H * .34, vx: 0, vy: 0 }; });
  const idx = Object.fromEntries(m.areas.map((a, i) => [a.id, i]));
  for (let it = 0; it < 600; it++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d2 = dx * dx + dy * dy + 1, f = 150000 / d2, d = Math.sqrt(d2);
      P[i].vx -= f * dx / d; P[i].vy -= f * dy / d; P[j].vx += f * dx / d; P[j].vy += f * dy / d;
    }
    for (const [a, b] of m.links) {
      const p = P[idx[a]], q = P[idx[b]]; if (!p || !q) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, f = (d - 280) * .02;
      p.vx += f * dx / d; p.vy += f * dy / d; q.vx -= f * dx / d; q.vy -= f * dy / d;
    }
    for (const p of P) {
      p.vx += (W / 2 - p.x) * .004; p.vy += (H / 2 - p.y) * .004;
      p.x += p.vx * .5; p.y += p.vy * .5; p.vx *= .6; p.vy *= .6;
      p.x = Math.max(120, Math.min(W - 120, p.x)); p.y = Math.max(110, Math.min(H - 110, p.y));
    }
  }
  return (posCache[key] = P);
}

function svgMap(m, sel) {
  const P = layout(m), { W, H } = dims(m.areas.length);
  let rs = 29; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  const idx = Object.fromEntries(m.areas.map((a, i) => [a.id, i]));
  const hot = sel ? new Set([sel, ...near(m, sel)]) : null;
  let bursts = '', tiles = '', hubs = '', edges = '', labels = ''; const placed = [];
  m.areas.forEach((h, i) => {
    const p = P[i], dim = hot && !hot.has(h.id) ? .18 : 1, on = sel === h.id;
    const away = Math.atan2(p.y - H / 2, p.x - W / 2);
    const nDots = 16 + h.s.length * 2;
    for (let k = 0; k < nDots; k++) {
      const a = away + (rnd() - .5) * 5.2, r = 50 + rnd() * 130, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      bursts += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="lm-ray" style="opacity:${(on ? .7 : .32) * dim}"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(1.8 + rnd() * 2).toFixed(1)}" class="lm-dot" style="opacity:${.9 * dim}"/>`;
    }
    h.s.forEach((s, k) => {
      const a = away + (k - (h.s.length - 1) / 2) * .62 + (rnd() - .5) * .2, r = 95 + rnd() * 60, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, sz = 13 + rnd() * 8;
      tiles += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="lm-ray lm-ray-s" style="opacity:${(on ? .9 : .45) * dim}"/><rect x="${(x - sz / 2).toFixed(0)}" y="${(y - sz * .38).toFixed(0)}" width="${sz.toFixed(0)}" height="${(sz * .76).toFixed(0)}" class="lm-tile" style="opacity:${dim}"><title>${esc(s)}</title></rect>`;
    });
    hubs += `<g class="lm-hub${on ? ' on' : ''}" data-hub="${h.id}" style="opacity:${dim}"><rect x="${p.x - 11}" y="${p.y - 11}" width="22" height="22"/><circle cx="${p.x}" cy="${p.y}" r="46" fill="transparent" stroke="none"/></g>`;
    const lw = h.t.length * 24.5 + 40, opts = [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [1, -2], [-1, -2], [1, 2], [-1, 2]];
    let best = null;
    for (const [sx, sy] of opts) {
      const x0 = sx > 0 ? p.x + 26 : sx < 0 ? p.x - 26 - lw : p.x - lw / 2, y0 = sy === -1 ? p.y - 54 : sy === 1 ? p.y + 16 : sy === -2 ? p.y - 100 : p.y + 62, box = [x0, y0, x0 + lw, y0 + 42];
      const out = box[0] < 6 || box[2] > W - 6;
      const hit = placed.some(q => !(box[2] < q[0] || box[0] > q[2] || box[3] < q[1] || box[1] > q[3])) || P.some((q, j) => j !== i && q.x > box[0] - 14 && q.x < box[2] + 14 && q.y > box[1] - 14 && q.y < box[3] + 14);
      const score = (out ? 10 : 0) + (hit ? 5 : 0) + (Math.abs(sy) === 2 ? .5 : 0) + (sx === 0 ? .3 : 0);
      if (!best || score < best.score) best = { score, sx, sy, box };
      if (score < .1) break;
    }
    placed.push(best.box);
    labels += `<text x="${best.sx > 0 ? p.x + 26 : best.sx < 0 ? p.x - 26 : p.x}" y="${({ '-1': p.y - 20, '1': p.y + 50, '-2': p.y - 66, '2': p.y + 96 })[best.sy]}" text-anchor="${best.sx > 0 ? 'start' : best.sx < 0 ? 'end' : 'middle'}" class="lm-label" style="opacity:${dim}" data-hub="${h.id}">${esc(h.t)}<tspan class="lm-n" dx="8" dy="-10">${h.s.length}</tspan></text>`;
  });
  for (const [a, b] of m.links) {
    const p = P[idx[a]], q = P[idx[b]]; if (!p || !q) continue;
    const lit = sel && (a === sel || b === sel);
    edges += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${q.x.toFixed(0)}" y2="${q.y.toFixed(0)}" class="lm-edge${lit ? ' lit' : ''}" style="opacity:${hot ? (lit ? 1 : .08) : .5}"/>`;
  }
  const cx = W / 2, cy = H / 2, ct = m.center || '';
  const cr = Math.max(30, ct.length * 7 + 14);
  const you = ct ? `<circle cx="${cx}" cy="${cy}" r="${cr}" class="lm-you"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" class="lm-you-t">${esc(ct)}</text>` : '';
  const spokes = ct ? m.areas.map((h, i) => `<line x1="${cx}" y1="${cy}" x2="${P[i].x.toFixed(0)}" y2="${P[i].y.toFixed(0)}" class="lm-spoke" style="opacity:${hot ? (hot.has(h.id) ? .5 : .05) : .22}"/>`).join('') : '';
  return `<svg class="lm-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.title)}: a map of ${m.areas.length} connected areas. Use the numbered list to explore each one.">
    <g class="lm-reveal${revealed ? ' done' : ''}">${spokes}${edges}${bursts}${tiles}</g>${you}${hubs}${labels}</svg>`;
}

/* ---------- views ---------- */
function viewList() {
  selected = null; editing = false;
  main.innerHTML = `<header class="top"><div class="brand"><span class="mark" aria-hidden="true"></span>Connected</div></header>
  <section class="hero"><h1 class="lm-title">See how everything connects</h1>
  <p class="muted">Make a map of any big topic. Each area becomes a hub, its parts become tiles, and the lines show how the areas pull on each other.</p></section>
  <ol class="maplist">${maps.map((m, i) => `<li><a href="#/m/${encodeURIComponent(m.id)}" class="mapcard">
    <span class="lm-num">${String(i + 1).padStart(2, '0')}</span>
    <span class="mc-t">${esc(m.title)}</span>
    <span class="lm-mono">${m.areas.length} areas · ${m.links.length} connections</span></a></li>`).join('')}</ol>
  <div class="row"><button class="btn gold" id="newMap">New map</button><button class="btn" id="importBtn">Import a map</button>
  <input type="file" id="importFile" accept=".json,application/json" hidden></div>`;
  document.getElementById('newMap').onclick = () => {
    const m = { id: uid('map'), title: 'Untitled map', intro: '', center: 'Me', areas: [{ id: uid('a'), t: 'First area', x: '', s: [] }], links: [] };
    maps.push(m); save(); editing = true; location.hash = '#/m/' + m.id;
  };
  document.getElementById('importBtn').onclick = () => document.getElementById('importFile').click();
  document.getElementById('importFile').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      try {
        const m = JSON.parse(t);
        if (!m || !Array.isArray(m.areas) || !Array.isArray(m.links)) throw 0;
        m.id = uid('map'); m.title = String(m.title || 'Imported map');
        m.areas = m.areas.map(a => ({ id: String(a.id), t: String(a.t || ''), x: String(a.x || ''), s: Array.isArray(a.s) ? a.s.map(String) : [] }));
        const ids = new Set(m.areas.map(a => a.id));
        m.links = m.links.filter(l => Array.isArray(l) && ids.has(l[0]) && ids.has(l[1]));
        maps.push(m); save(); location.hash = '#/m/' + m.id;
      } catch (err) { alertBox('That file is not a Connected map.'); }
    });
  };
}

function viewMap(id) {
  const m = getMap(id); if (!m) { location.hash = '#/'; return; }
  if (selected && !m.areas.some(a => a.id === selected)) selected = null;
  main.innerHTML = `<header class="top"><a href="#/" class="back" aria-label="All maps">‹ Maps</a>
    <button class="btn sm${editing ? ' gold' : ''}" id="editToggle" aria-pressed="${editing}">${editing ? 'Done' : 'Edit'}</button></header>
  <div class="lm-wrap">
    <div class="page-h" id="head">${head(m)}</div>
    <div class="lm-grid">
      <div class="lm-map" id="lmMap">${svgMap(m, selected)}</div>
      <aside class="lm-side">
        <div id="lmDetail" aria-live="polite">${detail(m, selected)}</div>
        <ol class="lm-index" id="lmIndex" aria-label="Areas">${index(m)}</ol>
        ${editing ? `<div class="row"><button class="btn gold" id="addArea">Add an area</button></div>` : ''}
        <div class="row tools"><button class="btn sm" id="exportBtn">Export</button><button class="btn sm" id="dupBtn">Duplicate</button>${editing ? `<button class="btn sm danger" id="delMap">Delete map</button>` : ''}</div>
      </aside>
    </div></div>`;
  wire(m);
  setTimeout(() => { revealed = true; }, 1700);
}
function head(m) {
  if (editing) return `<label class="fl">Map title<input id="fTitle" value="${esc(m.title)}"></label>
    <label class="fl">Short description<textarea id="fIntro" rows="2">${esc(m.intro)}</textarea></label>
    <label class="fl">Center label (leave blank for none)<input id="fCenter" value="${esc(m.center)}" maxlength="14"></label>`;
  return `<h1 class="lm-title">${esc(m.title)}</h1>${m.intro ? `<p class="muted">${esc(m.intro)}</p>` : ''}`;
}
function index(m) {
  return m.areas.map((h, i) => `<li><button data-pick="${h.id}" aria-pressed="${selected === h.id}"><span>${esc(h.t)}</span><span class="lm-num">${String(i + 1).padStart(2, '0')}</span></button></li>`).join('');
}
function detail(m, id) {
  const byId = Object.fromEntries(m.areas.map(a => [a.id, a]));
  if (!id) {
    const ex = m.links.slice(0, 3).map(([a, b]) => `${esc(byId[a]?.t)} ↔ ${esc(byId[b]?.t)}`).join(' · ');
    return `<div class="lm-card"><p class="lm-mono">${m.areas.length} areas · ${m.links.length} connections</p><p>${editing ? 'Tap an area to rename it, list what is inside it and choose what it connects to.' : (ex ? ex + '. Start anywhere.' : 'Tap any area to start.')}</p></div>`;
  }
  const h = byId[id], n = near(m, id), num = String(m.areas.indexOf(h) + 1).padStart(2, '0');
  if (editing) return `<div class="lm-card on"><p class="lm-mono">${num} / editing</p>
    <label class="fl">Area name<input id="eName" value="${esc(h.t)}" maxlength="28"></label>
    <label class="fl">What it means<textarea id="eDesc" rows="2">${esc(h.x)}</textarea></label>
    <label class="fl">What's inside (one per line)<textarea id="eItems" rows="5">${esc(h.s.join('\n'))}</textarea></label>
    <p class="lm-mono" style="margin-top:12px">Connects to (tap to turn on or off)</p>
    <div class="chips">${m.areas.filter(a => a.id !== id).map(a => `<button class="chip${n.includes(a.id) ? ' lit' : ''}" data-link="${a.id}" aria-pressed="${n.includes(a.id)}">${esc(a.t)}</button>`).join('')}</div>
    <div class="row"><button class="btn sm" id="moveUp">Move up</button><button class="btn sm" id="moveDown">Move down</button><button class="btn sm danger" id="delArea">Delete area</button></div></div>`;
  return `<div class="lm-card on"><p class="lm-mono">${num} / ${esc(h.t)}</p><h2>${esc(h.t)}</h2>${h.x ? `<p>${esc(h.x)}</p>` : ''}
    ${h.s.length ? `<div class="chips lm-sub">${h.s.map(s => `<span class="lm-chip">${esc(s)}</span>`).join('')}</div>` : ''}
    ${n.length ? `<p class="lm-mono" style="margin-top:14px">Connects to</p><div class="chips">${n.map(k => `<button class="chip" data-pick="${k}">${esc(byId[k].t)}</button>`).join('')}</div>` : ''}</div>`;
}

function refresh(m, keepFocus) {
  document.getElementById('lmMap').innerHTML = svgMap(m, selected);
  if (!keepFocus) document.getElementById('lmDetail').innerHTML = detail(m, selected);
  document.getElementById('lmIndex').innerHTML = index(m);
  wire(m, true);
}
function pick(m, id) {
  selected = selected === id ? null : id; revealed = true;
  refresh(m);
  if (selected && innerWidth < 900) document.getElementById('lmDetail').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function wire(m, partial) {
  main.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => pick(m, b.dataset.pick));
  main.querySelectorAll('.lm-svg [data-hub]').forEach(g => g.onclick = () => pick(m, g.dataset.hub));
  const $ = s => document.getElementById(s);
  /* edit fields for the selected area */
  if (editing && selected) {
    const h = m.areas.find(a => a.id === selected);
    const upd = () => { save(); refreshLight(m); };
    $('eName').oninput = e => { h.t = e.target.value; upd(); };
    $('eDesc').oninput = e => { h.x = e.target.value; save(); };
    $('eItems').oninput = e => { h.s = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); upd(); };
    main.querySelectorAll('[data-link]').forEach(b => b.onclick = () => {
      const k = b.dataset.link, i = m.links.findIndex(l => l.includes(selected) && l.includes(k));
      if (i >= 0) m.links.splice(i, 1); else m.links.push([selected, k]);
      save(); refresh(m);
    });
    $('delArea').onclick = () => confirmBox(`Delete "${h.t || 'this area'}" and its connections?`, () => {
      m.areas = m.areas.filter(a => a.id !== h.id); m.links = m.links.filter(l => !l.includes(h.id)); selected = null; save(); refresh(m);
    });
    const move = d => { const i = m.areas.indexOf(h), j = i + d; if (j < 0 || j >= m.areas.length) return; [m.areas[i], m.areas[j]] = [m.areas[j], m.areas[i]]; save(); refresh(m); };
    $('moveUp').onclick = () => move(-1); $('moveDown').onclick = () => move(1);
  }
  if (partial) return;
  $('editToggle').onclick = () => { editing = !editing; viewMap(m.id); };
  if (editing) {
    $('fTitle').oninput = e => { m.title = e.target.value; save(); };
    $('fIntro').oninput = e => { m.intro = e.target.value; save(); };
    $('fCenter').oninput = e => { m.center = e.target.value; save(); refreshLight(m); };
    $('addArea').onclick = () => { const a = { id: uid('a'), t: 'New area', x: '', s: [] }; m.areas.push(a); selected = a.id; save(); refresh(m); $('eName').focus(); $('eName').select(); };
    $('delMap').onclick = () => confirmBox(`Delete the map "${m.title}"? This can't be undone.`, () => {
      maps = maps.filter(x => x.id !== m.id); if (!maps.length) maps = JSON.parse(JSON.stringify(window.CN_SAMPLES)); save(); location.hash = '#/';
    });
  }
  $('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify({ title: m.title, intro: m.intro, center: m.center, areas: m.areas, links: m.links }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (m.title || 'map').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.json';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  $('dupBtn').onclick = () => { const c = JSON.parse(JSON.stringify(m)); c.id = uid('map'); c.title = m.title + ' (copy)'; maps.push(c); save(); location.hash = '#/m/' + c.id; };
}
/* redraw map + index without replacing the edit form (keeps typing focus) */
let lightT;
function refreshLight(m) {
  clearTimeout(lightT);
  lightT = setTimeout(() => {
    document.getElementById('lmMap').innerHTML = svgMap(m, selected);
    document.getElementById('lmIndex').innerHTML = index(m);
    main.querySelectorAll('.lm-index [data-pick]').forEach(b => b.onclick = () => pick(m, b.dataset.pick));
    main.querySelectorAll('.lm-svg [data-hub]').forEach(g => g.onclick = () => pick(m, g.dataset.hub));
  }, 250);
}

/* ---------- small dialogs (no browser alerts) ---------- */
function confirmBox(msg, yes) {
  const d = document.createElement('div'); d.className = 'dlg';
  d.innerHTML = `<div class="dlg-box" role="alertdialog" aria-modal="true"><p>${esc(msg)}</p><div class="row"><button class="btn" data-no>Cancel</button><button class="btn danger" data-yes>Delete</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector('[data-no]').onclick = () => d.remove();
  d.querySelector('[data-yes]').onclick = () => { d.remove(); yes(); };
  d.querySelector('[data-no]').focus();
}
function alertBox(msg) {
  const d = document.createElement('div'); d.className = 'dlg';
  d.innerHTML = `<div class="dlg-box" role="alertdialog" aria-modal="true"><p>${esc(msg)}</p><div class="row"><button class="btn gold">OK</button></div></div>`;
  document.body.appendChild(d); const b = d.querySelector('button'); b.onclick = () => d.remove(); b.focus();
}

/* ---------- router ---------- */
let lastMap = null;
function route() {
  const h = location.hash.replace(/^#/, '');
  const mm = h.match(/^\/m\/(.+)$/);
  if (mm) { const id = decodeURIComponent(mm[1]); if (id !== lastMap) { selected = null; revealed = false; } lastMap = id; viewMap(id); }
  else { lastMap = null; revealed = false; viewList(); }
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claudeusercontent|claude\.ai/.test(location.host)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
