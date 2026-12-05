/* Roll Map — the first year in a wheelchair, as a network map.
   Home is the map. Tap an area to light its connections, zoom in to see its labeled parts,
   and build your own under My ecosystem. Everything stays on the device. */
(() => {
'use strict';
const main = document.getElementById('main');
const nav = document.getElementById('tabs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'connected-mymaps-v2';
const PINK = '#FF4FA3';

/* ---------- data ---------- */
const SAMPLE = window.CN_SAMPLES[0];
/* creator mode: the app's creator can change the Wheelchair Ecosystem's connections on their phone,
   then download a new data.js to publish them. Turned on by opening #/creator. */
const lk = (a, b) => [a, b].sort().join('|');
const PUB = SAMPLE.links.map(l => l.slice());
let creator = false, cdiff = { add: [], del: [], why: {} };
try { creator = JSON.parse(localStorage.getItem('cn-creator-v1')) === true; const d = JSON.parse(localStorage.getItem('cn-creator-links-v1')); if (d) cdiff = d; } catch (e) {}
(function applyDiff() {
  const ids = new Set(SAMPLE.areas.map(a => a.id)), del = new Set(cdiff.del || []);
  SAMPLE.links = SAMPLE.links.filter(l => !del.has(lk(l[0], l[1])));
  const have = new Set(SAMPLE.links.map(l => lk(l[0], l[1])));
  (cdiff.add || []).forEach(([a, b]) => { if (ids.has(a) && ids.has(b) && a !== b && !have.has(lk(a, b))) { SAMPLE.links.push([a, b, '']); have.add(lk(a, b)); } });
  SAMPLE.links.forEach(l => { const w = (cdiff.why || {})[lk(l[0], l[1])]; if (w != null) l[2] = w; });
})();
function saveCreatorDiff() {
  const pub = Object.fromEntries(PUB.map(l => [lk(l[0], l[1]), l[2] || ''])), now = Object.fromEntries(SAMPLE.links.map(l => [lk(l[0], l[1]), l]));
  cdiff = { add: SAMPLE.links.filter(l => !(lk(l[0], l[1]) in pub)).map(l => [l[0], l[1]]), del: Object.keys(pub).filter(k => !(k in now)), why: {} };
  for (const [k, l] of Object.entries(now)) if ((l[2] || '') !== (pub[k] ?? '')) cdiff.why[k] = l[2] || '';
  try { localStorage.setItem('cn-creator-links-v1', JSON.stringify(cdiff)); } catch (e) {}
}
const creatorChanges = () => cdiff.add.length + cdiff.del.length + Object.keys(cdiff.why).filter(k => !cdiff.add.some(([a, b]) => lk(a, b) === k)).length;
const INJ = Object.fromEntries((SAMPLE.injuries || []).map(i => [i.t, i]));
const norm = it => typeof it === 'string' ? { t: it } : it;
function clean(m) {
  m.areas = (m.areas || []).map(a => ({ id: String(a.id), t: String(a.t || ''), x: String(a.x || ''), s: (a.s || []).map(norm) }));
  const ids = new Set(m.areas.map(a => a.id));
  m.links = (m.links || []).filter(l => Array.isArray(l) && ids.has(l[0]) && ids.has(l[1])).map(l => [l[0], l[1], l[2] || '']);
  return m;
}
let mine = [];
try { const raw = localStorage.getItem(KEY); if (raw) mine = (JSON.parse(raw) || []).map(clean); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (e) {} };
const uid = p => p + '-' + Math.random().toString(36).slice(2, 8);
const getMap = id => id === SAMPLE.id ? SAMPLE : mine.find(m => m.id === id);

/* ---------- state ---------- */
let cur = null;          // current map
let sel = null;          // selected area id
let focus = null;        // { path: [itemIndex...], item: index|null } when zoomed into sel
let editing = false, revealed = false;
let view = { s: 1, x: 0, y: 0 }, gest = null, lastTap = 0, dragged = false;
const posCache = {};
const FL = window.CN_FLOW || { actions: {}, later: [], themes: [], warnings: [], deadlines: [] };
const LATER = new Set(FL.later);
const THEME_OF = {}; FL.themes.forEach(([n, c, ids]) => ids.forEach(id => { THEME_OF[id] = { n, c }; }));
const store = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let profile = store('cn-profile-v1', null), plan = store('cn-plan-v1', []), prefs = store('cn-prefs-v1', { later: false, theme: false });
{ const LY = window.CN_LAYOUTS; if (LY && !LY.list.some(l => l[0] === prefs.layout2)) prefs.layout2 = LY.def; }
let card = store('cn-card-v1', {}), dates = store('cn-dates-v1', {});
const isLater = (aid, t) => !prefs.later && LATER.has(aid + '::' + t);
const vis = h => h.s.map((it, i) => ({ it, i })).filter(o => !isLater(h.id, o.it.t));

const near = (m, id) => m.links.filter(l => l[0] === id || l[1] === id).map(l => ({ id: l[0] === id ? l[1] : l[0], why: l[2] }));
const byId = m => Object.fromEntries(m.areas.map(a => [a.id, a]));
const sig = m => m.areas.map(a => a.id).join(',') + '|' + m.links.map(l => l[0] + '-' + l[1]).join(',');
const pad = n => String(n).padStart(2, '0');

/* ---------- whole-map drawing ---------- */
function dims(n) { const s = Math.max(1, Math.sqrt(n / 14)); return { W: Math.round(1000 * Math.max(.8, s)), H: Math.round(1180 * Math.max(.8, s)) }; }
function layout(m) {
  const key = m.id + ':' + sig(m);
  if (posCache[key]) return posCache[key];
  const n = m.areas.length, { W, H } = dims(n);
  const P = m.areas.map((a, i) => { const t = i / Math.max(1, n) * 6.283; return { x: W / 2 + Math.cos(t) * W * .33, y: H / 2 + Math.sin(t) * H * .34, vx: 0, vy: 0 }; });
  const idx = Object.fromEntries(m.areas.map((a, i) => [a.id, i]));
  const rep = 150000 * Math.max(1, n / 13), rest = 280 * Math.sqrt(Math.max(1, n / 13)), ks = .02 * Math.min(1, 1.6 * n / Math.max(1, m.links.length));
  for (let it = 0; it < 600; it++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d2 = dx * dx + dy * dy + 1, f = rep / d2, d = Math.sqrt(d2);
      P[i].vx -= f * dx / d; P[i].vy -= f * dy / d; P[j].vx += f * dx / d; P[j].vy += f * dy / d;
    }
    for (const [a, b] of m.links) {
      const p = P[idx[a]], q = P[idx[b]]; if (!p || !q) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, f = (d - rest) * ks;
      p.vx += f * dx / d; p.vy += f * dy / d; q.vx -= f * dx / d; q.vy -= f * dy / d;
    }
    for (const p of P) {
      p.vx += (W / 2 - p.x) * .002; p.vy += (H / 2 - p.y) * .002;
      p.x += p.vx * .5; p.y += p.vy * .5; p.vx *= .6; p.vy *= .6;
      p.x = Math.max(190, Math.min(W - 190, p.x)); p.y = Math.max(130, Math.min(H - 130, p.y));
    }
  }
  return (posCache[key] = P);
}
function svgMap(m, s, thumb, co) {
  co = co || (prefs.theme && m === SAMPLE ? { hub: id => (THEME_OF[id] || {}).c, tile: id => (THEME_OF[id] || {}).c } : {});
  const P = layout(m), { W, H } = dims(m.areas.length);
  let rs = 29; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  const idx = Object.fromEntries(m.areas.map((a, i) => [a.id, i]));
  const hot = s ? new Set([s, ...near(m, s).map(n => n.id)]) : null;
  let bursts = '', tiles = '', tlabels = '', hubs = '', edges = '', labels = ''; const placed = [];
  m.areas.forEach((h, i) => {
    const p = P[i], dim = hot && !hot.has(h.id) ? .18 : 1, on = s === h.id;
    const away = Math.atan2(p.y - H / 2, p.x - W / 2);
    const vs = vis(h), tf = co.tile ? co.tile(h.id) : null, top = co.tileOp ? co.tileOp(h.id) : 1;
    vs.forEach(({ it }, k) => {
      const a = away + (k - (vs.length - 1) / 2) * Math.min(.62, 5 / Math.max(1, vs.length)) + (rnd() - .5) * .2, r = 95 + rnd() * 60, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, sz = 13 + rnd() * 8;
      tiles += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="lm-ray lm-ray-s" style="opacity:${(on ? .9 : .45) * dim}"/><rect x="${(x - sz / 2).toFixed(0)}" y="${(y - sz * .38).toFixed(0)}" width="${sz.toFixed(0)}" height="${(sz * .76).toFixed(0)}" class="lm-tile" style="opacity:${dim * top}${tf ? ';fill:' + tf : ''}"/>`;
      if (!thumb) tlabels += `<text x="${(x + sz / 2 + 4).toFixed(0)}" y="${(y + 3).toFixed(0)}" class="lm-tl" style="opacity:${dim}">${esc(it.t)}</text>`;
    });
    hubs += `<g class="lm-hub${on ? ' on' : ''}" data-hub="${h.id}" style="opacity:${dim}"><rect x="${p.x - 11}" y="${p.y - 11}" width="22" height="22"${co.hub && co.hub(h.id) ? ` style="fill:${co.hub(h.id)}"` : ''}/><circle cx="${p.x}" cy="${p.y}" r="46" fill="transparent"/></g>`;
    if (thumb) return;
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
    labels += `<text x="${best.sx > 0 ? p.x + 26 : best.sx < 0 ? p.x - 26 : p.x}" y="${({ '-1': p.y - 20, '1': p.y + 50, '-2': p.y - 66, '2': p.y + 96 })[best.sy]}" text-anchor="${best.sx > 0 ? 'start' : best.sx < 0 ? 'end' : 'middle'}" class="lm-label${on ? ' on' : ''}" style="opacity:${dim}" data-hub="${h.id}">${esc(h.t)}<tspan class="lm-n" dx="8" dy="-10">${vs.length}</tspan></text>`;
  });
  for (const [a, b] of m.links) {
    const p = P[idx[a]], q = P[idx[b]]; if (!p || !q) continue;
    const lit = s && (a === s || b === s);
    edges += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${q.x.toFixed(0)}" y2="${q.y.toFixed(0)}" class="lm-edge${lit ? ' lit' : ''}" style="opacity:${hot ? (lit ? 1 : .08) : .5}"/>`;
  }
  const cx = W / 2, cy = H / 2, ct = m.center || '', cr = Math.max(30, ct.length * 7 + 14);
  const you = ct ? `<circle cx="${cx}" cy="${cy}" r="${cr}" class="lm-you"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" class="lm-you-t">${esc(ct)}</text>` : '';
  const spokes = ct ? m.areas.map((h, i) => `<line x1="${cx}" y1="${cy}" x2="${P[i].x.toFixed(0)}" y2="${P[i].y.toFixed(0)}" class="lm-spoke" style="opacity:${hot ? (hot.has(h.id) ? .5 : .05) : .22}"/>`).join('') : '';
  return `<svg class="lm-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.title)}: a map of ${m.areas.length} connected areas. Use the numbered list to explore each one.">
    <g class="lm-reveal${revealed || thumb ? ' done' : ''}">${spokes}${edges}${bursts}${tiles}</g>${you}<g class="lm-tls">${tlabels}</g>${hubs}${labels}</svg>`;
}

/* ---------- chosen layout (Orbits by default; Original is the force-directed web) ---------- */
function drawMap(m, s, preview) {
  const LY = window.CN_LAYOUTS;
  if (LY) {
    const ids = new Set(m.areas.map(a => a.id)), B = byId(m);
    let groups;
    if (m === SAMPLE && FL.themes.length) {
      groups = FL.themes.map(([n, c, g]) => [n, c, g.filter(i => ids.has(i))]);
      const seen = new Set(groups.flatMap(g => g[2])), rest = m.areas.map(a => a.id).filter(i => !seen.has(i));
      if (rest.length) groups.push(['Other', '#6F8CFF', rest]);
    } else groups = [['All areas', '#6F8CFF', m.areas.map(a => a.id)]];
    const r = LY.draw(prefs.layout2, { areas: m.areas, links: m.links, sel: s, groups, count: id => vis(B[id]).length, center: m.center || '', title: m.title, key: m.id + ':' + sig(m), preview: !!preview });
    if (r) return r;
  }
  const { W, H } = dims(m.areas.length);
  return { W, H, svg: svgMap(m, s) };
}

/* ---------- zoomed-in drawing: labeled tiles fan out from one hub ---------- */
function wrap(t, n) {
  const words = String(t).split(/\s+/), out = []; let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) out.push(line); return out.slice(0, 4);
}
function svgFocus(center, items, on) {
  const W = 780, cx = W / 2, n = items.length, half = Math.ceil(n / 2);
  const cols = [items.slice(0, half), items.slice(half)];
  const hOf = c => c.reduce((s, o) => s + wrap(o.it.t, 14).length * 28 + 30, 0);
  const H = Math.max(760, Math.max(hOf(cols[0]), hOf(cols[1])) + 160), cy = H / 2;
  let rs = 7; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  let deco = '', lines = '', tiles = '', labels = '';
  cols.forEach((col, ci) => {
    const side = ci ? 1 : -1, tot = hOf(col); let y = cy - tot / 2;
    col.forEach(({ it, i }, k) => {
      const ls = wrap(it.t, 14), h = ls.length * 28 + 30; y += h / 2;
      const x = cx + side * (62 + Math.abs((k + .5) / col.length - .5) * 70), lit = on === i, more = it.s && it.s.length;
      lines += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="fz-line${lit ? ' lit' : ''}"/>`;
      tiles += `<g class="fz-item" data-item="${i}"><rect x="${(x - 15).toFixed(0)}" y="${(y - 11).toFixed(0)}" width="30" height="22" class="fz-tile${lit ? ' lit' : ''}"/><rect x="${side > 0 ? x - 20 : x - 300}" y="${(y - h / 2).toFixed(0)}" width="320" height="${h}" fill="transparent"/></g>`;
      const lx = x + side * 28, y0 = y - (ls.length - 1) * 14 + 9;
      labels += `<text class="fz-label${lit ? ' lit' : ''}" data-item="${i}" text-anchor="${side > 0 ? 'start' : 'end'}">${ls.map((l, j) => `<tspan x="${lx.toFixed(0)}" y="${(y0 + j * 28).toFixed(0)}">${esc(l)}${more && j === ls.length - 1 ? `<tspan class="fz-more" dx="6" dy="-9">+${it.s.length}</tspan>` : ''}</tspan>`).join('')}</text>`;
      y += h / 2;
    });
  });
  return `<svg class="lm-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(center)} zoomed in: ${n} labeled parts. Use the list below to explore them.">
    ${deco}${lines}<rect x="${cx - 22}" y="${cy - 22}" width="44" height="44" class="fz-hub"/>${tiles}${labels}</svg>`;
}

/* ---------- shared pieces ---------- */
const brand = `<a href="#/" class="brand"><img src="icon.svg" alt="" width="30" height="30">Roll Map</a>`;
const TABS = [['today', '#/', 'Today', '<path d="M3 11l9-7 9 7v9H3z"/>'], ['map', '#/map', 'Map', '<rect x="3" y="3" width="6" height="6"/><rect x="15" y="15" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><path d="M9 6h6M18 9v6M8 8l8 8"/>'],
  ['plan', '#/plan', 'My plan', '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>'], ['safety', '#/safety', 'Safety', '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16v.5"/>']];
function tabs(which) {
  nav.innerHTML = TABS.map(([k, h, t, ic]) => `<a href="${h}" ${which === k ? 'aria-current="page"' : ''}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${ic}</svg>${t}</a>`).join('');
}
const searchBtn = `<a href="#/search" class="iconbtn" aria-label="Search"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></a>`;
function focusTarget() {
  // returns { name, items, crumbs } for the current zoom level
  const area = byId(cur)[sel]; let items = area.s, name = area.t; const crumbs = [area.t];
  let list = vis(area);
  for (const i of focus.path) { const it = items[i]; if (!it || !it.s) break; name = it.t; items = it.s; crumbs.push(it.t); list = items.map((x, k) => ({ it: x, i: k })); }
  return { name, items, crumbs, vis: list };
}

/* ---------- map screen (home and custom maps) ---------- */
function viewMap() {
  const m = cur, own = m !== SAMPLE;
  if (sel && !m.areas.some(a => a.id === sel)) { sel = null; focus = null; }
  tabs('map');
  main.innerHTML = `<header class="top">${own ? `<a href="#/maps" class="back">‹ My ecosystem</a>` : brand}
    ${own ? `<button class="btn sm${editing ? ' pink' : ''}" id="editToggle" aria-pressed="${editing}">${editing ? 'Done' : 'Edit'}</button>` : `<span class="toprow"><a href="#/maps" class="toplink">My ecosystem ›</a>${searchBtn}</span>`}</header>
  <div class="lm-wrap"><div class="page-h" id="head">${head(m)}</div>
  <div class="lm-grid">
    <div class="lm-main">
      <div class="lm-map" id="lmMap"></div>
      <div class="chips scrollx" id="lmChips" role="list" aria-label="Areas"></div>
    </div>
    <aside class="lm-side" id="lmSide"></aside>
  </div>
  </div>`;
  if (own) document.getElementById('editToggle').onclick = () => { editing = !editing; focus = null; viewMap(); };
  if (editing) wireHead(m);
  paint();
  setTimeout(() => { revealed = true; }, 1700);
}
function head(m) {
  const gridBtn = m !== SAMPLE || creator ? `<a class="btn sm gridbtn" href="#/grid/${encodeURIComponent(m.id)}"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>${m === SAMPLE ? 'Edit connections (creator)' : 'Connection grid'}</a>` : '';
  if (editing) return `<label class="fl">Ecosystem name<input id="fTitle" value="${esc(m.title)}"></label>
    <label class="fl">Short description<textarea id="fIntro" rows="2">${esc(m.intro)}</textarea></label>
    <label class="fl">Center label (leave blank for none)<input id="fCenter" value="${esc(m.center)}" maxlength="14"></label>${gridBtn}`;
  const orig = !window.CN_LAYOUTS;
  const pickL = window.CN_LAYOUTS ? `<label class="lpick">Layout<select id="layoutPick">${window.CN_LAYOUTS.list.map(([k, t]) => `<option value="${k}"${prefs.layout2 === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : '';
  const tg = pickL + (m === SAMPLE ? `<div class="toggles">${orig ? `<button class="tgl" data-pref="theme" aria-pressed="${!!prefs.theme}">Color by theme</button>` : ''}<button class="tgl" data-pref="later" aria-pressed="${!!prefs.later}">Show later items</button></div>
    ${prefs.theme || !orig ? `<div class="legend">${FL.themes.map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>` : ''}` : '');
  return `<h1 class="lm-title">${esc(m.title)}</h1><p class="muted">${m.areas.length} areas, ${m.links.length} connections. ${focus ? 'Tap a label to open it.' : 'Tap any area to see what is inside and what it affects.'}</p>${gridBtn}${tg}`;
}
function wireHead(m) {
  const $ = id => document.getElementById(id);
  $('fTitle').oninput = e => { m.title = e.target.value; save(); };
  $('fIntro').oninput = e => { m.intro = e.target.value; save(); };
  $('fCenter').oninput = e => { m.center = e.target.value; save(); lightMap(); };
}

function paint() {
  const m = cur;
  const box = document.getElementById('lmMap');
  if (focus && sel) {
    const f = focusTarget();
    box.innerHTML = `<div class="crumbs"><button class="linkbtn" data-crumb="-1">Map</button>${f.crumbs.map((c, i) => ` › <button class="linkbtn" data-crumb="${i}">${esc(c)}</button>`).join('')}</div>
      <div class="lm-canvas">${svgFocus(f.name, f.vis, focus.item)}</div>
      <button class="mapbtn wide" id="zoomOut" aria-label="Zoom out to the whole map"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/></svg>Whole map</button>`;
  } else {
    const D = drawMap(m, sel);
    box.innerHTML = `<div class="lm-canvas" id="lmCanvas" style="aspect-ratio:${D.W}/${D.H}"><div class="lm-pan" id="lmPan">${D.svg}</div></div>
      <div class="mapbtns"><button class="mapbtn" id="zIn" aria-label="Zoom in">+</button><button class="mapbtn" id="zOut" aria-label="Zoom out">−</button><button class="mapbtn fit" id="zFit" aria-label="Fit the whole map">Fit</button></div>
      <span class="zhint" id="zHint">Pinch, double-tap or + to zoom</span>`;
  }
  document.getElementById('lmChips').innerHTML = m.areas.map((h, i) => `<button role="listitem" class="chip${sel === h.id ? ' lit' : ''}" data-pick="${h.id}" aria-pressed="${sel === h.id}">${pad(i + 1)} ${esc(h.t)}</button>`).join('') + (editing ? `<button class="chip add" id="addArea">+ Add area</button>` : '');
  document.getElementById('lmSide').innerHTML = side();
  wire();
}
function lightMap() {
  clearTimeout(lightMap.t);
  lightMap.t = setTimeout(() => {
    if (focus) return;
    const z = document.getElementById('lmPan'); if (z) z.innerHTML = drawMap(cur, sel).svg;
    wireSvg();
    document.getElementById('lmChips').querySelectorAll('[data-pick]').forEach((b, i) => { const a = cur.areas[i]; if (a) b.textContent = pad(i + 1) + ' ' + a.t; });
  }, 250);
}

function side() {
  const m = cur, B = byId(m);
  if (!sel) {
    const ex = m.links.slice(0, 2).map(l => `<li><b>${esc(B[l[0]]?.t)} ↔ ${esc(B[l[1]]?.t)}.</b> ${esc(l[2] || '')}</li>`).join('');
    return `<div class="card"><p class="mono">${m.areas.length} areas · ${m.links.length} connections</p>
      <p>${editing ? 'Tap an area to rename it, list what is inside it and choose what it connects to.' : (m.intro ? esc(m.intro) : 'Tap any area to start.')}</p>
      ${!editing && ex ? `<ul class="whys">${ex}</ul>` : ''}</div>`;
  }
  const h = B[sel], n = near(m, sel), i = m.areas.indexOf(h);
  if (editing) return editCard(m, h, n, i);
  if (focus) return itemCard();
  let inside;
  const vs = vis(h);
  if (h.id === 'injury' && h.s.some(it => INJ[it.t])) {
    const groups = {}; vs.forEach(({ it, i: k }) => { const g = (INJ[it.t] || {}).g || 'Other'; (groups[g] = groups[g] || []).push(k); });
    inside = Object.entries(groups).map(([g, ks]) => `<details class="grp"><summary>${esc(g)}<span class="mono">${ks.length}</span></summary>
      <div class="list">${ks.map(k => `<button class="row" data-open="${k}">${esc(h.s[k].t)}<span aria-hidden="true">›</span></button>`).join('')}</div></details>`).join('');
  } else {
    inside = `<div class="list">${vs.map(({ it, i: k }) => `<button class="row" data-open="${k}">${esc(it.t)}${it.s && it.s.length ? `<span class="more">+${it.s.length}</span>` : FL.actions[h.id + '::' + it.t] ? '<span class="step">Step</span>' : '<span aria-hidden="true">›</span>'}</button>`).join('')}</div>`;
  }
  return `<div class="card on"><div class="row-h"><h2>${esc(h.t)}</h2><span class="mono">${pad(i + 1)} / ${pad(m.areas.length)}</span></div>
    ${h.x ? `<p>${esc(h.x)}</p>` : ''}
    ${vs.length ? `<button class="btn pink block" id="zoomIn">Zoom in: ${vs.length} inside</button>` : ''}
    ${vs.length ? `<p class="mono lab">What's inside</p>${inside}` : ''}
    ${n.length ? `<p class="mono lab">If ${esc(h.t)} is hard, watch these</p><div class="list">${n.map(x => `<button class="why" data-pick="${x.id}"><b>${esc(B[x.id].t)}</b>${x.why ? `<span>${esc(x.why)}</span>` : ''}</button>`).join('')}</div>` : ''}
    <div class="row2"><button class="btn" data-step="-1">‹ Prev</button><button class="btn" data-step="1">Next ›</button></div></div>`;
}
function itemCard() {
  const f = focusTarget();
  if (focus.item == null) return `<div class="card on"><div class="row-h"><h2>${esc(f.name)}</h2><span class="mono">${f.vis.length} inside</span></div>
    <p>Tap a label on the map, or pick one here. Items marked <b class="pk">+</b> open into more.</p>
    <div class="list">${f.vis.map(({ it, i: k }) => `<button class="row" data-item="${k}">${esc(it.t)}${it.s && it.s.length ? `<span class="more">+${it.s.length}</span>` : '<span aria-hidden="true">›</span>'}</button>`).join('')}</div>
    ${focus.path.length ? `<button class="btn block" data-up>‹ Back to ${esc(f.crumbs[f.crumbs.length - 2])}</button>` : ''}</div>`;
  const it = f.items[focus.item], inj = INJ[it.t];
  const body = inj ? `<h3>What it is</h3><p>${esc(inj.what)}</p><h3>How it differs</h3><p>${esc(inj.differs)}</p><h3>What to expect in the first year</h3><p>${esc(inj.expect)}</p>
      <p class="note">General information only. Every injury is different, so ask your rehab doctor what your exam means for you.</p>`
    : (it.x ? `<p>${esc(it.x)}</p>` : '');
  const others = f.vis.map(o => o.i).filter(k => k !== focus.item), pos = f.vis.findIndex(o => o.i === focus.item);
  const key = [sel, ...f.crumbs.slice(1), it.t].join('::'), act = cur === SAMPLE || cur.areas === SAMPLE.areas ? FL.actions[key] : FL.actions[key];
  const inPlan = plan.find(p => p.k === key);
  const steps = act ? `<div class="steps"><div class="st"><p class="sl">DO THIS</p><p>${esc(act.do)}</p></div><div class="st when"><p class="sl">WHEN</p><p>${esc(WHEN[act.when] || '')}</p></div><div class="st who"><p class="sl">WHO TO CALL</p><p>${esc(act.who)}</p></div></div>` : '';
  const planBtns = inPlan ? `<div class="row2"><button class="btn${inPlan.done ? '' : ' pink'}" data-done="${esc(key)}">${inPlan.done ? '✓ Done' : 'Mark done'}</button><button class="btn" data-unplan="${esc(key)}">Remove from plan</button></div>`
    : `<button class="btn pink block" data-plan="${esc(key)}">Add to my plan</button>`;
  return `<div class="card on"><div class="row-h"><h2 class="pk">${esc(it.t)}</h2><span class="mono">${pos + 1} / ${f.vis.length}</span></div>
    ${inj ? `<p class="mono">${esc(inj.g)}</p>` : ''}${body}${steps}${planBtns}
    <a class="btn block" href="https://mightywaters.github.io/onward/" target="_blank" rel="noopener">Find help in Onward ↗</a>
    ${it.s && it.s.length ? `<button class="btn pink block" data-down="${focus.item}">Open ${it.s.length} inside</button>` : ''}
    <p class="mono lab">Also in ${esc(f.name)}</p><div class="chips">${others.slice(0, 8).map(k => `<button class="chip" data-item="${k}">${esc(f.items[k].t)}</button>`).join('')}</div>
    <div class="row2"><button class="btn" data-istep="-1">‹ Prev</button><button class="btn" data-istep="1">Next ›</button></div>
    <button class="btn block" data-list>All of ${esc(f.name)}</button></div>`;
}
function editCard(m, h, n, i) {
  const linked = new Set(n.map(x => x.id));
  return `<div class="card on"><p class="mono">Area ${pad(i + 1)} · editing</p>
    <label class="fl">Area name<input id="eName" value="${esc(h.t)}" maxlength="28"></label>
    <label class="fl">What it means<textarea id="eDesc" rows="2">${esc(h.x)}</textarea></label>
    <label class="fl">What's inside (one per line)<textarea id="eItems" rows="6">${esc(h.s.map(s => s.t).join('\n'))}</textarea></label>
    <p class="mono lab">Connects to (tap to link or unlink)</p>
    <div class="chips">${m.areas.filter(a => a.id !== h.id).map(a => `<button class="chip${linked.has(a.id) ? ' lit' : ''}" data-link="${a.id}" aria-pressed="${linked.has(a.id)}">${linked.has(a.id) ? '✓ ' : ''}${esc(a.t)}</button>`).join('')}</div>
    <div class="row2"><button class="btn sm" id="moveUp">Move up</button><button class="btn sm" id="moveDown">Move down</button></div>
    <button class="btn sm danger block" id="delArea">Delete this area</button></div>`;
}

function pick(id) {
  if (editing || !focus) { sel = sel === id && !editing ? null : id; }
  else sel = id;
  focus = null; revealed = true; paint();
}
function setFocus(f, scroll) {
  focus = f; revealed = true; paint();
  document.getElementById('head').innerHTML = head(cur); if (editing) wireHead(cur);
  if (scroll) document.getElementById(scroll).scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function wireSvg() {
  main.querySelectorAll('.lm-svg [data-hub]').forEach(g => g.onclick = () => { if (!dragged) pick(g.dataset.hub); });
  main.querySelectorAll('.lm-svg [data-spin]').forEach(g => g.onclick = e => { e.stopPropagation(); if (dragged) return; window.CN_LAYOUTS.spin(+g.dataset.spin, sel); const z = document.getElementById('lmPan'); if (z) { z.innerHTML = drawMap(cur, sel).svg; wireSvg(); } });
}
function wire() {
  const m = cur, $ = id => document.getElementById(id), q = s => main.querySelectorAll(s);
  q('[data-pick]').forEach(b => b.onclick = () => pick(b.dataset.pick));
  wireSvg();
  if ($('layoutPick')) $('layoutPick').onchange = e => { prefs.layout2 = e.target.value; put('cn-prefs-v1', prefs); viewMap(); };
  q('[data-step]').forEach(b => b.onclick = () => { const i = m.areas.findIndex(a => a.id === sel), n = m.areas.length; pick(m.areas[(i + +b.dataset.step + n) % n].id); });
  if ($('lmCanvas')) wireZoom($('lmCanvas'));
  if ($('zoomIn')) $('zoomIn').onclick = () => setFocus({ path: [], item: null }, 'lmMap');
  q('[data-open]').forEach(b => b.onclick = () => setFocus({ path: [], item: +b.dataset.open }, 'lmMap'));
  if ($('zoomOut')) $('zoomOut').onclick = () => setFocus(null, 'lmMap');
  q('[data-crumb]').forEach(b => b.onclick = () => { const c = +b.dataset.crumb; if (c < 0) setFocus(null); else setFocus({ path: focus.path.slice(0, c), item: null }); });
  q('.lm-svg [data-item], [data-item]').forEach(g => g.onclick = () => { if (dragged) return; focus.item = +g.dataset.item; paint(); });
  q('[data-down]').forEach(b => b.onclick = () => setFocus({ path: [...focus.path, +b.dataset.down], item: null }, 'lmMap'));
  q('[data-up]').forEach(b => b.onclick = () => setFocus({ path: focus.path.slice(0, -1), item: null }, 'lmMap'));
  q('[data-list]').forEach(b => b.onclick = () => { focus.item = null; paint(); });
  q('[data-istep]').forEach(b => b.onclick = () => { const L = focusTarget().vis, n = L.length, p0 = L.findIndex(o => o.i === focus.item); focus.item = L[(p0 + +b.dataset.istep + n) % n].i; paint(); });
  q('[data-plan]').forEach(b => b.onclick = () => { addToPlan(b.dataset.plan); paint(); toast('Added to your plan'); });
  q('[data-unplan]').forEach(b => b.onclick = () => { plan = plan.filter(p => p.k !== b.dataset.unplan); put('cn-plan-v1', plan); paint(); });
  q('[data-done]').forEach(b => b.onclick = () => { toggleDone(b.dataset.done); paint(); });
  q('[data-pref]').forEach(b => b.onclick = () => { prefs[b.dataset.pref] = !prefs[b.dataset.pref]; put('cn-prefs-v1', prefs); viewMap(); });
  if (editing) wireEdit(m);
}

function wireEdit(m) {
  const $ = id => document.getElementById(id);
  if ($('addArea')) $('addArea').onclick = () => { const a = { id: uid('a'), t: 'New area', x: '', s: [] }; m.areas.push(a); sel = a.id; save(); paint(); $('eName').focus(); $('eName').select(); };
  if (!sel || !$('eName')) return;
  const h = m.areas.find(a => a.id === sel);
  $('eName').oninput = e => { h.t = e.target.value; save(); lightMap(); };
  $('eDesc').oninput = e => { h.x = e.target.value; save(); };
  $('eItems').oninput = e => {
    const old = Object.fromEntries(h.s.map(s => [s.t, s]));
    h.s = e.target.value.split('\n').map(s => s.trim()).filter(Boolean).map(t => old[t] || { t });
    save(); lightMap();
  };
  main.querySelectorAll('[data-link]').forEach(b => b.onclick = () => {
    const k = b.dataset.link, i = m.links.findIndex(l => (l[0] === sel && l[1] === k) || (l[1] === sel && l[0] === k));
    if (i >= 0) m.links.splice(i, 1); else m.links.push([sel, k, '']);
    save(); paint();
  });
  const move = d => { const i = m.areas.indexOf(h), j = i + d; if (j < 0 || j >= m.areas.length) return; [m.areas[i], m.areas[j]] = [m.areas[j], m.areas[i]]; save(); paint(); };
  $('moveUp').onclick = () => move(-1); $('moveDown').onclick = () => move(1);
  $('delArea').onclick = () => confirmBox(`Delete "${h.t || 'this area'}" and its connections?`, 'Delete', () => {
    m.areas = m.areas.filter(a => a.id !== h.id); m.links = m.links.filter(l => l[0] !== h.id && l[1] !== h.id); sel = null; save(); paint();
  });
}

/* ---------- pinch, drag and button zoom for the whole map ---------- */
const MAXZ = 5;
function applyView(el) {
  const r = el.getBoundingClientRect(), w = r.width, h = r.height;
  view.s = Math.max(1, Math.min(MAXZ, view.s));
  view.x = Math.min(0, Math.max(w - w * view.s, view.x));
  view.y = Math.min(0, Math.max(h - h * view.s, view.y));
  const pan = document.getElementById('lmPan'); if (pan) pan.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.s})`;
  el.classList.toggle('zoomed', view.s > 1.01);
  el.classList.toggle('z2', view.s >= 3);
  /* keep words readable: area names grow a little, item words stay about the same size on screen */
  el.style.setProperty('--hl', (40 * Math.pow(view.s, -.65)).toFixed(2) + 'px');
  el.style.setProperty('--hs', (6 / view.s).toFixed(2) + 'px');
  el.style.setProperty('--tl', (34 / view.s).toFixed(2) + 'px');
  const hint = document.getElementById('zHint'); if (hint) hint.textContent = view.s >= 3 ? `${Math.round(view.s * 100)}% · words shown · drag to move` : view.s > 1.01 ? `${Math.round(view.s * 100)}% · zoom more to see words` : 'Pinch, double-tap or + to zoom';
}
function zoomAt(el, f, px, py) {
  const s2 = Math.max(1, Math.min(MAXZ, view.s * f)), k = s2 / view.s;
  view.x = px - (px - view.x) * k; view.y = py - (py - view.y) * k; view.s = s2; applyView(el);
}
function wireZoom(el) {
  applyView(el);
  const rel = (cx, cy) => { const r = el.getBoundingClientRect(); return [cx - r.left, cy - r.top]; };
  const mid = t => rel((t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2);
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const btn = f => () => { const r = el.getBoundingClientRect(); zoomAt(el, f, r.width / 2, r.height / 2); };
  document.getElementById('zIn').onclick = btn(1.6);
  document.getElementById('zOut').onclick = btn(1 / 1.6);
  document.getElementById('zFit').onclick = () => { view = { s: 1, x: 0, y: 0 }; applyView(el); };
  el.addEventListener('touchstart', e => {
    if (e.touches.length === 2) { e.preventDefault(); const [mx, my] = mid(e.touches); gest = { pinch: true, d: dist(e.touches), mx, my, s: view.s, x: view.x, y: view.y }; dragged = true; }
    else if (e.touches.length === 1) { const t = e.touches[0]; gest = { pinch: false, cx: t.clientX, cy: t.clientY, x: view.x, y: view.y, moved: false }; dragged = false; }
  }, { passive: false });
  el.addEventListener('touchmove', e => {
    if (!gest) return;
    if (gest.pinch && e.touches.length === 2) {
      e.preventDefault();
      const s2 = Math.max(1, Math.min(MAXZ, gest.s * dist(e.touches) / gest.d)), [mx, my] = mid(e.touches);
      const ax = (gest.mx - gest.x) / gest.s, ay = (gest.my - gest.y) / gest.s;
      view.s = s2; view.x = mx - ax * s2; view.y = my - ay * s2; applyView(el);
    } else if (!gest.pinch && view.s > 1.01 && e.touches.length === 1) {
      e.preventDefault();
      const t = e.touches[0], dx = t.clientX - gest.cx, dy = t.clientY - gest.cy;
      if (Math.abs(dx) + Math.abs(dy) > 8) { gest.moved = true; dragged = true; }
      view.x = gest.x + dx; view.y = gest.y + dy; applyView(el);
    } else if (!gest.pinch) {
      const t = e.touches[0]; if (Math.abs(t.clientX - gest.cx) + Math.abs(t.clientY - gest.cy) > 8) { gest.moved = true; dragged = true; }
    }
  }, { passive: false });
  el.addEventListener('touchend', e => {
    if (gest && !gest.pinch && !gest.moved && e.changedTouches.length === 1) {
      const now = Date.now(), t = e.changedTouches[0];
      if (now - lastTap < 320) { e.preventDefault(); const [x, y] = rel(t.clientX, t.clientY); if (view.s >= MAXZ - .01) { view = { s: 1, x: 0, y: 0 }; applyView(el); } else zoomAt(el, 2, x, y); lastTap = 0; }
      else lastTap = now;
    }
    if (e.touches.length === 0) { gest = null; setTimeout(() => { dragged = false; }, 60); }
  }, { passive: false });
  el.addEventListener('gesturestart', e => e.preventDefault());
  /* mouse and trackpad: ctrl/pinch-wheel zooms, drag pans */
  el.addEventListener('wheel', e => { if (!e.ctrlKey && view.s <= 1.01) return; e.preventDefault(); const [x, y] = rel(e.clientX, e.clientY); if (e.ctrlKey) zoomAt(el, Math.exp(-e.deltaY * .01), x, y); else { view.x -= e.deltaX; view.y -= e.deltaY; applyView(el); } }, { passive: false });
  el.addEventListener('dblclick', e => { const [x, y] = rel(e.clientX, e.clientY); zoomAt(el, 2, x, y); });
  el.onmousedown = e => {
    if (view.s <= 1.01 || e.button) return;
    const sx = e.clientX, sy = e.clientY, ox = view.x, oy = view.y; dragged = false;
    const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.abs(dx) + Math.abs(dy) > 5) dragged = true; view.x = ox + dx; view.y = oy + dy; applyView(el); };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); setTimeout(() => { dragged = false; }, 60); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  };
}
addEventListener('resize', () => { const el = document.getElementById('lmCanvas'); if (el) applyView(el); });

/* ---------- guided flow: plan helpers ---------- */
const WHEN = { week: 'This week', month: 'First month', m2: 'Months 2–6', m6: 'Months 6–12', later: 'Later' };
const WHEN_ORDER = ['week', 'month', 'm2', 'm6', 'later'];
function findKey(key) {
  const [aid, ...ts] = key.split('::'), a = SAMPLE.areas.find(x => x.id === aid); if (!a) return null;
  let items = a.s, path = [], idx = -1, it = null;
  for (let d = 0; d < ts.length; d++) { idx = items.findIndex(x => x.t === ts[d]); if (idx < 0) return null; it = items[idx]; if (d < ts.length - 1) { path.push(idx); items = it.s || []; } }
  return { a, it, path, idx };
}
function addToPlan(key, auto) {
  if (plan.some(p => p.k === key)) return;
  const f = findKey(key); if (!f) return;
  const act = FL.actions[key];
  plan.push({ k: key, t: f.it.t, a: f.a.id, when: act ? act.when : 'month', done: false, s: !!auto });
  put('cn-plan-v1', plan);
}
function toggleDone(key) { const p = plan.find(x => x.k === key); if (p) { p.done = !p.done; put('cn-plan-v1', plan); } }
function seedPlan(d) {
  const add = k => { if (FL.actions[k]) addToPlan(k, true); };
  ['body::Skin and pressure injuries', 'body::Medication management', 'emerg::Medical information card', 'emerg::Emergency go-bag', 'psych::Crisis help: 988', 'peers::Peer mentors'].forEach(add);
  if (d.cause === 'sci') { add('body::Bladder'); add('body::Bowel'); if (d.level !== 'low') add('body::Autonomic dysreflexia'); }
  if (['hospital', 'rehab'].includes(d.staying)) ['hospital::Case manager and discharge planning', 'hospital::Wheelchair seating clinic', 'home::Home assessment by an OT', 'family::Caregiver training', 'edu::Wheelchair skills training', 'care::Home health', 'psych::The first month home'].forEach(add);
  if (d.insurance === 'work') { add('work::FMLA leave'); add('insurance::COBRA'); }
  if (['full', 'part'].includes(d.work)) { add('work::FMLA leave'); add('benefits::Short- and long-term disability insurance'); add('benefits::SSDI'); }
  if (d.work === 'none') { add('benefits::SSDI'); add('benefits::SSI'); }
  if (d.insurance === 'medicaid') { add('transport::Medicaid rides to appointments'); add('benefits::Medicaid waivers'); }
  if ((d.helpers || []).includes('none')) { add('care::Personal care aides'); add('friends::Telling friends what you need'); }
  (d.hard || []).forEach(a => Object.keys(FL.actions).filter(k => k.startsWith(a + '::')).slice(0, 2).forEach(add));
}
const keyHref = k => '#/i/' + encodeURIComponent(k);
const areaName = id => (SAMPLE.areas.find(a => a.id === id) || {}).t || id;
function planRow(p) {
  return `<div class="pl${p.done ? ' done' : ''}"><button class="ck" data-done="${esc(p.k)}" aria-pressed="${p.done}" aria-label="${p.done ? 'Mark not done' : 'Mark done'}: ${esc(p.t)}">${p.done ? '✓' : ''}</button>
    <a href="${keyHref(p.k)}" class="pl-t"><b>${esc(p.t)}</b><span>${esc(areaName(p.a))}${FL.actions[p.k] ? ' · ' + esc(FL.actions[p.k].who) : ''}</span></a></div>`;
}
function wireDone(rerender) { main.querySelectorAll('[data-done]').forEach(b => b.onclick = () => { toggleDone(b.dataset.done); rerender(); }); }
function toast(t) { let el = document.getElementById('toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 1800); }

/* ---------- Today ---------- */
function viewToday() {
  tabs('today');
  const open = plan.filter(p => !p.done), soon = open.filter(p => p.when === 'week').concat(open.filter(p => p.when === 'month')).slice(0, 4);
  const done = plan.filter(p => p.done).length, pct = plan.length ? Math.round(done / plan.length * 100) : 0;
  main.innerHTML = `<header class="top">${brand}${searchBtn}</header>
  <section class="page-h"><h1 class="lm-title">${esc(SAMPLE.title)}</h1><p class="muted">See what is coming in your first year, and what to do next.</p></section>
  ${profile ? '' : `<a href="#/setup/1" class="btn pink block big">Start here · 2 minutes</a><p class="muted small">A few questions, then the app builds your first steps.</p>`}
  ${profile && (profile.hard || []).length ? `<div class="card"><div class="row-h"><h2 class="h2s">What's hard right now</h2><a href="#/setup/3" class="mono">Change</a></div>
    <div class="chips">${profile.hard.map((a, i) => `<a class="chip lit" href="#/ripple/${i}">${esc(areaName(a))}</a>`).join('')}</div>
    <a href="#/ripple/0" class="btn block">See what they affect ›</a></div>` : ''}
  <div class="card"><div class="row-h"><h2 class="h2s">This week</h2><a href="#/plan" class="mono">My plan ›</a></div>
    ${soon.length ? `<div class="list">${soon.map(planRow).join('')}</div>` : `<p>${profile ? 'Nothing due right now. Nice work.' : 'Your steps will show here after Start here.'}</p>`}
    ${plan.length ? `<div class="bar" role="img" aria-label="${done} of ${plan.length} steps done"><i style="width:${pct}%"></i></div><p class="mono">${done} of ${plan.length} steps done · <a href="#/progress">Progress map ›</a></p>` : ''}</div>
  <a href="#/map" class="mapprev" aria-label="Open the map">${drawMap(SAMPLE, null, true).svg}<span>Open the map ›</span></a>
  ${profile ? `<p class="center"><a href="#/setup/1" class="mono">Update my answers</a></p>` : ''}`;
  wireDone(viewToday);
}

/* ---------- Start here: three questions ---------- */
let draft = null;
const Q1 = [['cause', 'What put you in the chair?', [['sci', 'Spinal cord injury'], ['brain', 'Stroke or brain injury'], ['auto', 'MS or another autoimmune condition'], ['amp', 'Amputation'], ['nm', 'Nerve or muscle condition'], ['other', 'Something else or not sure']]],
  ['level', 'Injury level, if you know it', [['neck', 'Neck (C)'], ['upper', 'Upper back (T1–T6)'], ['low', 'T7 and below'], ['unsure', 'Not sure or does not apply']]]];
const Q2 = [['staying', 'Where are you staying now?', [['hospital', 'Hospital'], ['rehab', 'Rehab'], ['home', 'Home'], ['family', 'With family'], ['facility', 'Nursing facility']]],
  ['insurance', 'Health insurance', [['medicare', 'Medicare'], ['medicaid', 'Medicaid'], ['work', 'Through work'], ['market', 'Marketplace or private'], ['none', 'None'], ['unsure', 'Not sure']]],
  ['work', 'Were you working?', [['full', 'Full time'], ['part', 'Part time'], ['none', 'Not working'], ['student', 'Student']]],
  ['helpers', 'Who helps you? Pick all that fit', [['partner', 'Partner'], ['family', 'Family'], ['friends', 'Friends'], ['aide', 'Paid aide'], ['none', 'No one yet']], true]];
function viewSetup(step) {
  tabs('today');
  if (!draft) draft = JSON.parse(JSON.stringify(profile || { helpers: [], hard: [] }));
  const opt = (k, v, t, multi) => { const on = multi ? (draft[k] || []).includes(v) : draft[k] === v; return `<button class="opt${multi ? ' m' : ''}" data-k="${k}" data-v="${v}" data-multi="${multi ? 1 : ''}" aria-pressed="${on}">${esc(t)}</button>`; };
  let body = '';
  if (step < 3) body = (step === 1 ? Q1 : Q2).map(([k, q, os, multi]) => `<fieldset class="q"><legend class="mono">${esc(q)}</legend><div class="opts">${os.map(([v, t]) => opt(k, v, t, multi)).join('')}</div></fieldset>`).join('');
  else body = FL.themes.map(([n, c, ids]) => `<fieldset class="q"><legend class="mono" style="color:${c}">${esc(n)}</legend><div class="opts">${ids.map(id => opt('hard', id, areaName(id), true)).join('')}</div></fieldset>`).join('');
  const titles = ['About your injury', 'Where things stand', "What's hard right now?"];
  const n = (draft.hard || []).length;
  main.innerHTML = `<header class="top"><a href="${step === 1 ? '#/' : '#/setup/' + (step - 1)}" class="back">‹ Back</a><span class="mono">${step} of 3</span></header>
  <div class="steps3">${[1, 2, 3].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
  <h1 class="lm-title sm">${titles[step - 1]}</h1>
  <p class="muted">${step === 1 ? 'This helps the map show what matters for you. You can change it any time.' : step === 3 ? 'Tap what is causing trouble. We will show what it is likely to affect next.' : 'Skip anything you are not sure about.'}</p>
  ${body}
  <button class="btn pink block big" id="next">${step < 3 ? 'Next' : n ? `Show me what this affects · ${n}` : 'Build my plan'}</button>`;
  main.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const k = b.dataset.k, v = b.dataset.v;
    if (b.dataset.multi) { const a = draft[k] = draft[k] || []; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); }
    else draft[k] = draft[k] === v ? null : v;
    const y = scrollY; viewSetup(step); scrollTo(0, y);
  });
  document.getElementById('next').onclick = () => {
    if (step < 3) { location.hash = '#/setup/' + (step + 1); return; }
    profile = draft; draft = null; put('cn-profile-v1', profile); seedPlan(profile);
    location.hash = (profile.hard || []).length ? '#/ripple/0' : '#/plan';
  };
}

/* ---------- ripple view ---------- */
function viewRipple(n) {
  tabs('map');
  const hard = (profile && profile.hard) || [];
  if (!hard.length) { location.hash = '#/setup/3'; return; }
  n = Math.max(0, Math.min(hard.length - 1, n)); const aid = hard[n], h = SAMPLE.areas.find(a => a.id === aid), B = byId(SAMPLE);
  const nb = near(SAMPLE, aid), stepsK = Object.keys(FL.actions).filter(k => k.startsWith(aid + '::'));
  main.innerHTML = `<header class="top"><a href="#/" class="back">‹ Today</a><span class="mono">${n + 1} of ${hard.length}</span></header>
  <h1 class="lm-title sm">If ${esc(h.t)} is hard…</h1>
  <a href="#/map/${aid}" class="mapprev rip">${drawMap(SAMPLE, aid, true).svg}<span>Open on the map ›</span></a>
  ${stepsK.length ? `<p class="mono lab">Steps for ${esc(h.t)}</p><div class="list">${stepsK.map(k => { const p = plan.find(x => x.k === k); return `<a class="row" href="${keyHref(k)}">${esc(findKey(k).it.t)}<span class="${p ? 'step' : 'more'}">${p ? (p.done ? '✓ Done' : 'In plan') : 'Step'}</span></a>`; }).join('')}</div>` : ''}
  <p class="mono lab">…watch these next</p>
  <div class="list">${nb.map(x => `<a class="why" href="#/map/${x.id}"><b>${esc(B[x.id].t)}</b>${x.why ? `<span>${esc(x.why)}</span>` : ''}</a>`).join('')}</div>
  <div class="row2"><a class="btn" href="${n ? '#/ripple/' + (n - 1) : '#/setup/3'}">‹ ${n ? 'Prev' : 'Change'}</a><a class="btn pink" href="${n < hard.length - 1 ? '#/ripple/' + (n + 1) : '#/plan'}">${n < hard.length - 1 ? 'Next: ' + esc(areaName(hard[n + 1])) + ' ›' : 'See my plan ›'}</a></div>`;
}

/* ---------- My plan ---------- */
function viewPlan() {
  tabs('plan');
  const done = plan.filter(p => p.done).length, pct = plan.length ? Math.round(done / plan.length * 100) : 0;
  main.innerHTML = `<header class="top"><h1 class="lm-title sm" style="margin:0">My plan</h1>${plan.length ? '<button class="btn sm" id="share">Share</button>' : ''}</header>
  ${plan.length ? `<div class="bar" role="img" aria-label="${done} of ${plan.length} steps done"><i style="width:${pct}%"></i></div><p class="mono">${done} of ${plan.length} steps done · <a href="#/progress">Progress map ›</a></p>
    ${WHEN_ORDER.map(w => { const L = plan.filter(p => p.when === w); return L.length ? `<p class="mono lab">${WHEN[w].toUpperCase()}</p><div class="list">${L.map(planRow).join('')}</div>` : ''; }).join('')}
    <p class="muted small">Add more steps from any item on the map. Tap a step to see what to do, when, and who to call.</p>`
    : `<div class="card"><p>Your plan is empty.</p><a href="#/setup/1" class="btn pink block">Start here · 2 minutes</a><p class="muted small">Or add steps from any item on the map.</p></div>`}
  <textarea class="out" id="out" hidden readonly aria-label="Your plan as text"></textarea>`;
  wireDone(viewPlan);
  const sh = document.getElementById('share');
  if (sh) sh.onclick = () => {
    const txt = 'My plan (' + done + ' of ' + plan.length + ' done)\n' + WHEN_ORDER.map(w => { const L = plan.filter(p => p.when === w); return L.length ? '\n' + WHEN[w] + '\n' + L.map(p => (p.done ? '[x] ' : '[ ] ') + p.t + ' (' + areaName(p.a) + ')').join('\n') : ''; }).join('\n');
    if (navigator.share) navigator.share({ title: 'My plan', text: txt }).catch(() => {});
    else { const o = document.getElementById('out'); o.value = txt; o.hidden = false; o.select(); try { navigator.clipboard.writeText(txt).then(() => toast('Copied. Paste it in a text or email.')); } catch (e) {} }
  };
}

/* ---------- progress map ---------- */
function areaStatus(id) { const L = plan.filter(p => p.a === id); if (!L.length) return 'none'; return L.every(p => p.done) ? 'done' : 'doing'; }
const ST = { done: '#4FD1B5', doing: '#FFC145', none: '#4B5563' };
function viewProgress() {
  tabs('plan');
  const c = { done: 0, doing: 0, none: 0 }; SAMPLE.areas.forEach(a => c[areaStatus(a.id)]++);
  const next = plan.find(p => !p.done && p.when === 'week') || plan.find(p => !p.done);
  main.innerHTML = `<header class="top"><a href="#/plan" class="back">‹ My plan</a></header>
  <h1 class="lm-title sm">Your progress</h1><p class="muted">Areas fill in as you finish their steps.</p>
  <div class="legend"><span><i style="background:${ST.done}"></i>Handled · ${c.done}</span><span><i style="background:${ST.doing}"></i>In progress · ${c.doing}</span><span><i style="background:${ST.none}"></i>Not started · ${c.none}</span></div>
  <div class="lm-map">${svgMap(SAMPLE, null, false, { hub: id => ST[areaStatus(id)], tile: id => ST[areaStatus(id)], tileOp: id => areaStatus(id) === 'none' ? .35 : .9 })}</div>
  ${next ? `<div class="card"><p class="mono">NEXT UP</p>${planRow(next)}</div>` : ''}`;
  wireDone(viewProgress);
}

/* ---------- Safety ---------- */
function viewSafety() {
  tabs('safety');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dl = FL.deadlines.map(([k, t, when, note, days, label]) => {
    let due = '';
    if (days && dates[k]) { const d = new Date(dates[k] + 'T00:00:00'); d.setDate(d.getDate() + days); const left = Math.round((d - today) / 864e5); due = `<span class="due${left < 0 ? ' past' : left <= 14 ? ' soon' : ''}">${left < 0 ? 'Passed ' + d.toLocaleDateString() : left + ' days left · ' + d.toLocaleDateString()}</span>`; }
    return `<div class="dl"><div class="row-h"><b>${esc(t)}</b><span class="mono">${esc(when)}</span></div><p>${esc(note)}</p>
      <label class="fl small">${esc(label)}<input type="date" data-date="${k}" value="${esc(dates[k] || '')}"></label>${due}</div>`;
  }).join('');
  main.innerHTML = `<header class="top"><h1 class="lm-title sm" style="margin:0">Safety first</h1><a href="tel:911" class="btn sm sos">Call 911</a></header>
  <p class="muted">Know these warning signs. They cause most first-year emergencies.</p>
  ${FL.warnings.map(([t, s, d]) => `<div class="warn"><b>${esc(t)}</b><p><strong>Signs:</strong> ${esc(s)}</p><p><strong>Do:</strong> ${esc(d)}</p></div>`).join('')}
  <div class="card"><p><strong>Feeling unsafe or hopeless?</strong> Call or text <a href="tel:988">988</a> any time.</p><a href="#/card" class="btn block">My medical card</a></div>
  <h2 class="h2s lab">Deadlines you can't miss</h2><p class="muted small">Enter a date and the app shows how long you have.</p>
  ${dl}<p class="mono">General guidance. Rules vary by plan and state.</p>`;
  main.querySelectorAll('[data-date]').forEach(i => i.onchange = () => { dates[i.dataset.date] = i.value; put('cn-dates-v1', dates); const y = scrollY; viewSafety(); scrollTo(0, y); });
}
const CARD_F = [['name', 'Name'], ['injury', 'Injury and level'], ['conditions', 'Other conditions'], ['meds', 'Medicines and doses'], ['allergies', 'Allergies'], ['ad', 'Dysreflexia: what usually triggers it and my normal blood pressure'], ['doctors', 'My doctors'], ['contact', 'Emergency contact']];
function viewCard() {
  tabs('safety');
  main.innerHTML = `<header class="top"><a href="#/safety" class="back">‹ Safety</a></header>
  <h1 class="lm-title sm">My medical card</h1><p class="muted">Show this to ER staff or responders. It stays on this phone only.</p>
  <div class="medcard" id="mc">${CARD_F.map(([k, l]) => card[k] ? `<p><span class="mono">${esc(l)}</span><br>${esc(card[k])}</p>` : '').join('') || '<p class="muted">Fill in the form below.</p>'}</div>
  ${CARD_F.map(([k, l]) => `<label class="fl">${esc(l)}<textarea rows="${k === 'meds' ? 3 : 1}" data-card="${k}">${esc(card[k] || '')}</textarea></label>`).join('')}`;
  main.querySelectorAll('[data-card]').forEach(i => i.oninput = () => { card[i.dataset.card] = i.value; put('cn-card-v1', card); document.getElementById('mc').innerHTML = CARD_F.map(([k, l]) => card[k] ? `<p><span class="mono">${esc(l)}</span><br>${esc(card[k])}</p>` : '').join(''); });
}

/* ---------- search ---------- */
let lastQ = '';
function viewSearch() {
  tabs('map');
  main.innerHTML = `<header class="top"><a href="javascript:history.back()" class="back">‹ Back</a></header>
  <label class="fl">Search everything<input type="search" id="sq" value="${esc(lastQ)}" placeholder="For example: chair, SSDI, pain"></label>
  <p class="mono" id="sc"></p><div class="list" id="sr"></div>`;
  const run = () => {
    const q = lastQ = document.getElementById('sq').value.trim().toLowerCase(), R = [];
    if (q.length > 1) SAMPLE.areas.forEach(a => {
      if (a.t.toLowerCase().includes(q)) R.push([a.t, 'Area', '#/map/' + a.id]);
      a.s.forEach(it => { if (it.t.toLowerCase().includes(q)) R.push([it.t, a.t, keyHref(a.id + '::' + it.t)]); (it.s || []).forEach(sb => { if (sb.t.toLowerCase().includes(q)) R.push([sb.t, a.t + ' › ' + it.t, keyHref(a.id + '::' + it.t + '::' + sb.t)]); }); });
    });
    document.getElementById('sc').textContent = q.length > 1 ? R.length + ' results' : '';
    document.getElementById('sr').innerHTML = R.slice(0, 60).map(([t, w, h]) => `<a class="row" href="${h}"><span><b>${esc(t)}</b><br><span class="mono">${esc(w)}</span></span><span aria-hidden="true">›</span></a>`).join('');
  };
  const i = document.getElementById('sq'); i.oninput = run; run(); i.focus();
}

/* ---------- My ecosystem ---------- */
function viewMaps() {
  tabs('maps');
  main.innerHTML = `<header class="top">${brand}</header>
  <section class="page-h"><h1 class="lm-title">My ecosystem</h1><p class="muted">This is how to build your own ecosystem:</p>
    <ol class="howto"><li><b>Add the areas of your life,</b> like Health, Work or Family.</li><li><b>List what is inside</b> each area.</li><li><b>Connect the areas</b> that affect each other on the connection grid.</li></ol>
    <p class="muted small">Everything stays on this phone.</p></section>
  <p class="mono lab">Start a new ecosystem</p>
  <div class="starts"><button class="start pink" id="newBlank"><svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg><span><b>Build your own ecosystem</b>Start blank and add what matters in your life</span></button>
    <button class="start" id="newCopy"><img src="icon.svg" alt="" width="34" height="34"><span><b>Start from the Wheelchair Ecosystem</b>Keep what fits, cut the rest</span></button></div>
  <p class="mono lab">Your ecosystems</p>
  ${mine.length ? `<div class="mylist">${mine.map(m => `<div class="mine"><a href="#/m/${encodeURIComponent(m.id)}" class="mine-a"><span class="thumb">${svgMap(m, null, true)}</span><span><b>${esc(m.title || 'Untitled ecosystem')}</b><span class="mono">${m.areas.length} areas · ${m.links.length} links</span></span></a>
      <div class="mine-tools"><button class="btn sm" data-export="${m.id}">Export</button><button class="btn sm" data-dup="${m.id}">Duplicate</button><button class="btn sm danger" data-del="${m.id}">Delete</button></div></div>`).join('')}</div>`
    : `<div class="card"><p>No ecosystems yet. Build your own from scratch, or start from the Wheelchair Ecosystem and make it yours.</p></div>`}
  <div class="row2"><button class="btn" id="importBtn">Import an ecosystem</button></div><input type="file" id="importFile" accept=".json,application/json" hidden>`;
  const $ = id => document.getElementById(id);
  $('newBlank').onclick = () => { const m = { id: uid('map'), title: 'My ecosystem', intro: '', center: 'Me', areas: [{ id: uid('a'), t: 'First area', x: '', s: [] }], links: [] }; mine.push(m); save(); editing = true; location.hash = '#/m/' + m.id; };
  $('newCopy').onclick = () => { const m = clean(JSON.parse(JSON.stringify(SAMPLE))); delete m.injuries; m.id = uid('map'); m.title = 'My wheelchair ecosystem'; mine.push(m); save(); editing = true; location.hash = '#/m/' + m.id; };
  main.querySelectorAll('[data-export]').forEach(b => b.onclick = () => exportMap(mine.find(m => m.id === b.dataset.export)));
  main.querySelectorAll('[data-dup]').forEach(b => b.onclick = () => { const c = JSON.parse(JSON.stringify(mine.find(m => m.id === b.dataset.dup))); c.id = uid('map'); c.title += ' (copy)'; mine.push(c); save(); viewMaps(); });
  main.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const m = mine.find(x => x.id === b.dataset.del); confirmBox(`Delete the ecosystem "${m.title}"? This can't be undone.`, 'Delete', () => { mine = mine.filter(x => x !== m); save(); viewMaps(); }); });
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      try { const m = clean(JSON.parse(t)); if (!m.areas.length) throw 0; m.id = uid('map'); m.title = String(m.title || 'Imported ecosystem'); m.intro = String(m.intro || ''); m.center = String(m.center ?? 'Me'); mine.push(m); save(); location.hash = '#/m/' + m.id; }
      catch (err) { confirmBox('That file is not a Roll Map ecosystem.', null); }
    });
  };
}
function exportMap(m) {
  const blob = new Blob([JSON.stringify({ title: m.title, intro: m.intro, center: m.center, areas: m.areas, links: m.links }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (m.title || 'map').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.json';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- connection grid: every area across and down; tap where two meet to connect them ---------- */
function viewGrid(m) {
  const isS = m === SAMPLE, back = isS ? '#/map' : '#/m/' + encodeURIComponent(m.id);
  tabs(isS ? 'map' : 'maps');
  const ord = isS && FL.themes.length ? [...FL.themes.flatMap(t => t[2]).filter(id => m.areas.some(a => a.id === id)), ...m.areas.map(a => a.id).filter(id => !THEME_OF[id])] : m.areas.map(a => a.id);
  const B = byId(m), col = id => (isS && THEME_OF[id] ? THEME_OF[id].c : '#6F8CFF'), grp = id => isS && THEME_OF[id] ? THEME_OF[id].n : '';
  const has = () => new Set(m.links.map(l => lk(l[0], l[1])));
  let pair = null;
  const intro = isS
    ? `<p class="muted">Creator mode. Changes save on this phone right away. To publish them for everyone, download the new <b>data.js</b> and upload it to GitHub.</p>`
    : `<p class="muted">This is how to connect your ecosystem: find two areas that affect each other, then tap the square where their row and column meet. Tap a filled square to add why they connect, or to remove it.</p>`;
  main.innerHTML = `<header class="top"><a href="${back}" class="back">‹ ${esc(m.title)}</a></header>
  <section class="page-h"><h1 class="lm-title">Connection grid</h1>${intro}
    <p class="mono" id="cgCount"></p></section>
  <div class="cg-wrap" id="cgWrap"><table class="cg"><thead><tr><th class="cg-corner"><span>Tap a square to connect</span></th>${ord.map(id => `<th class="cg-col" data-c="${esc(id)}" scope="col"><span style="border-color:${col(id)}">${esc(B[id].t)}</span></th>`).join('')}</tr></thead>
  <tbody>${ord.map(a => `<tr><th class="cg-row" data-r="${esc(a)}" scope="row" style="border-color:${col(a)}">${esc(B[a].t)}</th>${ord.map(b => a === b ? '<td class="cg-self"></td>' : `<td><button class="cg-cell${grp(a) && grp(a) === grp(b) ? ' same' : ''}" data-a="${esc(a)}" data-b="${esc(b)}" aria-label="${esc(B[a].t)} and ${esc(B[b].t)}"></button></td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${isS ? `<div class="card cg-tools"><p class="mono lab">Publish your changes</p><p id="cgChanges" class="muted"></p>
    <button class="btn pink block" id="cgDownload">Download data.js</button>
    <p class="muted small">Upload it to GitHub in place of the old data.js. Please also send me the file before the next content update so your connections are kept.</p>
    <button class="btn block" id="cgReset">Undo all my changes</button></div>` : ''}
  <div class="cg-sheet" id="cgSheet" hidden></div>`;
  const $ = id => document.getElementById(id);
  const persist = () => { if (isS) saveCreatorDiff(); else save(); };
  function refresh() {
    const H = has();
    main.querySelectorAll('.cg-cell').forEach(c => {
      const on = H.has(lk(c.dataset.a, c.dataset.b)), pk = pair && lk(c.dataset.a, c.dataset.b) === lk(pair[0], pair[1]);
      c.classList.toggle('on', on); c.classList.toggle('pick', !!pk); c.style.background = on && !pk ? col(c.dataset.a) : '';
      c.setAttribute('aria-pressed', on); c.setAttribute('aria-label', `${B[c.dataset.a].t} and ${B[c.dataset.b].t}: ${on ? 'connected' : 'not connected'}`);
    });
    main.querySelectorAll('[data-r]').forEach(t => t.classList.toggle('hl', !!pair && pair.includes(t.dataset.r)));
    main.querySelectorAll('[data-c]').forEach(t => t.classList.toggle('hl', !!pair && pair.includes(t.dataset.c)));
    $('cgCount').textContent = `${m.links.length} connections between ${m.areas.length} areas`;
    if (isS) { const n = creatorChanges(); $('cgChanges').textContent = n ? `${n} change${n === 1 ? '' : 's'} from the published version.` : 'No changes yet.'; }
  }
  function sheet() {
    const sh = $('cgSheet');
    if (!pair) { sh.hidden = true; refresh(); return; }
    const l = m.links.find(x => lk(x[0], x[1]) === lk(pair[0], pair[1]));
    sh.hidden = false;
    sh.innerHTML = `<p class="cg-pair"><b>${esc(B[pair[0]].t)}</b> ↔ <b>${esc(B[pair[1]].t)}</b> <span class="mono">connected</span></p>
      <label class="fl">Why they connect (optional)<textarea id="cgWhy" rows="2" placeholder="For example: pain makes it harder to work full days">${esc(l ? l[2] : '')}</textarea></label>
      <div class="row2"><button class="btn danger" id="cgRemove">Remove connection</button><button class="btn pink" id="cgDone">Done</button></div>`;
    $('cgWhy').oninput = e => { const x = m.links.find(y => lk(y[0], y[1]) === lk(pair[0], pair[1])); if (x) { x[2] = e.target.value; persist(); } };
    $('cgRemove').onclick = () => { m.links = m.links.filter(y => lk(y[0], y[1]) !== lk(pair[0], pair[1])); persist(); toast('Connection removed'); pair = null; sheet(); };
    $('cgDone').onclick = () => { pair = null; sheet(); };
    refresh();
  }
  main.querySelectorAll('.cg-cell').forEach(c => c.onclick = () => {
    const a = c.dataset.a, b = c.dataset.b;
    if (!has().has(lk(a, b))) { m.links.push([a, b, '']); persist(); toast('Connected'); }
    pair = [a, b]; sheet();
  });
  if (isS) {
    $('cgDownload').onclick = () => {
      const txt = '/* Built from eco.py, then edited in creator mode. Items: {t, x?, s?}. Links: [a, b, why]. */\nwindow.CN_SAMPLES = ' + JSON.stringify(window.CN_SAMPLES, null, 1) + ';\n';
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/javascript' })); a.download = 'data.js';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
    $('cgReset').onclick = () => confirmBox('Undo every connection change you made and go back to the published Wheelchair Ecosystem?', 'Undo all', () => { SAMPLE.links = PUB.map(l => l.slice()); saveCreatorDiff(); pair = null; viewGrid(SAMPLE); });
  }
  refresh();
}
function viewCreator() {
  tabs('map');
  main.innerHTML = `<header class="top">${brand}</header><section class="page-h"><h1 class="lm-title">Creator mode</h1>
    <p class="muted">For the app's creator only. When it is on, the Wheelchair Ecosystem map shows an <b>Edit connections</b> button that opens the connection grid.</p></section>
    <div class="card"><p>Creator mode is <b class="${creator ? 'pk' : ''}">${creator ? 'on' : 'off'}</b> on this phone.</p>
    <button class="btn ${creator ? '' : 'pink '}block" id="crToggle">${creator ? 'Turn creator mode off' : 'Turn creator mode on'}</button>
    ${creator ? '<a class="btn pink block" href="#/grid/' + encodeURIComponent(SAMPLE.id) + '">Open the connection grid</a>' : ''}</div>`;
  document.getElementById('crToggle').onclick = () => { creator = !creator; try { localStorage.setItem('cn-creator-v1', JSON.stringify(creator)); } catch (e) {} viewCreator(); };
}

/* ---------- dialogs (no browser alerts) ---------- */
function confirmBox(msg, yesLabel, yes) {
  const d = document.createElement('div'); d.className = 'dlg';
  d.innerHTML = `<div class="dlg-box" role="alertdialog" aria-modal="true"><p>${esc(msg)}</p><div class="row2">${yesLabel ? `<button class="btn" data-no>Cancel</button><button class="btn danger" data-yes>${esc(yesLabel)}</button>` : `<button class="btn pink" data-no>OK</button>`}</div></div>`;
  document.body.appendChild(d);
  d.querySelector('[data-no]').onclick = () => d.remove();
  if (yesLabel) d.querySelector('[data-yes]').onclick = () => { d.remove(); yes(); };
  d.querySelector('[data-no]').focus();
}

/* ---------- router ---------- */
let last = null;
function openSample(aid, f) {
  if (last !== 'sample') { view = { s: 1, x: 0, y: 0 }; revealed = false; }
  last = 'sample'; cur = SAMPLE; editing = false; sel = aid || null; focus = f || null; viewMap();
}
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  let m;
  if (h === '/') { last = null; viewToday(); }
  else if ((m = h.match(/^\/setup\/(\d)$/))) { if (m[1] === '1' && !draft) draft = null; viewSetup(+m[1]); }
  else if ((m = h.match(/^\/ripple\/(\d+)$/))) viewRipple(+m[1]);
  else if (h === '/plan') viewPlan();
  else if (h === '/progress') viewProgress();
  else if (h === '/safety') viewSafety();
  else if (h === '/card') viewCard();
  else if (h === '/search') viewSearch();
  else if (h === '/creator') viewCreator();
  else if ((m = h.match(/^\/grid\/(.+)$/)) && getMap(decodeURIComponent(m[1])) && (getMap(decodeURIComponent(m[1])) !== SAMPLE || creator)) { cur = getMap(decodeURIComponent(m[1])); viewGrid(cur); }
  else if (h === '/maps') { last = 'maps'; cur = null; viewMaps(); }
  else if (h === '/map') openSample(last === 'sample' ? sel : null, last === 'sample' ? focus : null);
  else if ((m = h.match(/^\/map\/([\w-]+)$/))) openSample(m[1], null);
  else if ((m = h.match(/^\/i\/(.+)$/))) { const f = findKey(decodeURIComponent(m[1])); if (f) openSample(f.a.id, { path: f.path, item: f.idx }); else viewToday(); }
  else if ((m = h.match(/^\/m\/(.+)$/)) && getMap(decodeURIComponent(m[1]))) {
    const id = decodeURIComponent(m[1]); if (last !== id) { sel = null; focus = null; view = { s: 1, x: 0, y: 0 }; revealed = false; } last = id;
    cur = getMap(id); viewMap();
  } else viewToday();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claudeusercontent|claude\.ai/.test(location.host)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
