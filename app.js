/* Connected — the first year in a wheelchair, as a network map.
   Home is the map. Tap an area to light its connections, zoom in to see its labeled parts,
   and build your own maps under My maps. Everything stays on the device. */
(() => {
'use strict';
const main = document.getElementById('main');
const nav = document.getElementById('tabs');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'connected-mymaps-v2';
const PINK = '#FF4FA3';

/* ---------- data ---------- */
const SAMPLE = window.CN_SAMPLES[0];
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
let editing = false, zoom = 1, revealed = false;
const posCache = {};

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
  const rep = 150000 * Math.max(1, n / 13), rest = 280 * Math.sqrt(Math.max(1, n / 13));
  for (let it = 0; it < 600; it++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d2 = dx * dx + dy * dy + 1, f = rep / d2, d = Math.sqrt(d2);
      P[i].vx -= f * dx / d; P[i].vy -= f * dy / d; P[j].vx += f * dx / d; P[j].vy += f * dy / d;
    }
    for (const [a, b] of m.links) {
      const p = P[idx[a]], q = P[idx[b]]; if (!p || !q) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, f = (d - rest) * .02;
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
function svgMap(m, s, thumb) {
  const P = layout(m), { W, H } = dims(m.areas.length);
  let rs = 29; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  const idx = Object.fromEntries(m.areas.map((a, i) => [a.id, i]));
  const hot = s ? new Set([s, ...near(m, s).map(n => n.id)]) : null;
  let bursts = '', tiles = '', hubs = '', edges = '', labels = ''; const placed = [];
  m.areas.forEach((h, i) => {
    const p = P[i], dim = hot && !hot.has(h.id) ? .18 : 1, on = s === h.id;
    const away = Math.atan2(p.y - H / 2, p.x - W / 2);
    for (let k = 0, nd = 16 + h.s.length * 2; k < nd; k++) {
      const a = away + (rnd() - .5) * 5.2, r = 50 + rnd() * 130, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      bursts += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="lm-ray" style="opacity:${(on ? .7 : .32) * dim}"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(1.8 + rnd() * 2).toFixed(1)}" class="lm-dot" style="opacity:${.9 * dim}"/>`;
    }
    h.s.forEach((it, k) => {
      const a = away + (k - (h.s.length - 1) / 2) * Math.min(.62, 5 / Math.max(1, h.s.length)) + (rnd() - .5) * .2, r = 95 + rnd() * 60, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, sz = 13 + rnd() * 8;
      tiles += `<line x1="${p.x.toFixed(0)}" y1="${p.y.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="lm-ray lm-ray-s" style="opacity:${(on ? .9 : .45) * dim}"/><rect x="${(x - sz / 2).toFixed(0)}" y="${(y - sz * .38).toFixed(0)}" width="${sz.toFixed(0)}" height="${(sz * .76).toFixed(0)}" class="lm-tile" style="opacity:${dim}"/>`;
    });
    hubs += `<g class="lm-hub${on ? ' on' : ''}" data-hub="${h.id}" style="opacity:${dim}"><rect x="${p.x - 11}" y="${p.y - 11}" width="22" height="22"/><circle cx="${p.x}" cy="${p.y}" r="46" fill="transparent"/></g>`;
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
    labels += `<text x="${best.sx > 0 ? p.x + 26 : best.sx < 0 ? p.x - 26 : p.x}" y="${({ '-1': p.y - 20, '1': p.y + 50, '-2': p.y - 66, '2': p.y + 96 })[best.sy]}" text-anchor="${best.sx > 0 ? 'start' : best.sx < 0 ? 'end' : 'middle'}" class="lm-label${on ? ' on' : ''}" style="opacity:${dim}" data-hub="${h.id}">${esc(h.t)}<tspan class="lm-n" dx="8" dy="-10">${h.s.length}</tspan></text>`;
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
    <g class="lm-reveal${revealed || thumb ? ' done' : ''}">${spokes}${edges}${bursts}${tiles}</g>${you}${hubs}${labels}</svg>`;
}

/* ---------- zoomed-in drawing: labeled tiles fan out from one hub ---------- */
function wrap(t, n) {
  const words = String(t).split(/\s+/), out = []; let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) out.push(line); return out.slice(0, 4);
}
function svgFocus(center, items, on) {
  const W = 780, cx = W / 2, n = items.length, half = Math.ceil(n / 2);
  const cols = [items.slice(0, half).map((it, k) => ({ it, i: k })), items.slice(half).map((it, k) => ({ it, i: half + k }))];
  const hOf = c => c.reduce((s, o) => s + wrap(o.it.t, 14).length * 28 + 30, 0);
  const H = Math.max(760, Math.max(hOf(cols[0]), hOf(cols[1])) + 160), cy = H / 2;
  let rs = 7; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  let deco = '', lines = '', tiles = '', labels = '';
  for (let k = 0; k < 70; k++) {
    const a = rnd() * 6.283, r = 60 + rnd() * 420, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 1.1;
    deco += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" class="lm-ray" style="opacity:.22"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(2 + rnd() * 2).toFixed(1)}" class="lm-dot" style="opacity:.7"/>`;
  }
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
const brand = `<a href="#/" class="brand"><img src="icon.svg" alt="" width="30" height="30">Connected</a>`;
function tabs(which) {
  nav.innerHTML = `<a href="#/" ${which === 'map' ? 'aria-current="page"' : ''}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="6" height="6"/><rect x="15" y="15" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><path d="M9 6h6M18 9v6M8 8l8 8"/></svg>Explore</a>
  <a href="#/maps" ${which === 'maps' ? 'aria-current="page"' : ''}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>My maps</a>`;
}
function focusTarget() {
  // returns { name, items, crumbs } for the current zoom level
  const area = byId(cur)[sel]; let items = area.s, name = area.t; const crumbs = [area.t];
  for (const i of focus.path) { const it = items[i]; if (!it || !it.s) break; name = it.t; items = it.s; crumbs.push(it.t); }
  return { name, items, crumbs };
}

/* ---------- map screen (home and custom maps) ---------- */
function viewMap() {
  const m = cur, own = m !== SAMPLE;
  if (sel && !m.areas.some(a => a.id === sel)) { sel = null; focus = null; }
  tabs(own ? 'maps' : 'map');
  main.innerHTML = `<header class="top">${own ? `<a href="#/maps" class="back">‹ My maps</a>` : brand}
    ${own ? `<button class="btn sm${editing ? ' pink' : ''}" id="editToggle" aria-pressed="${editing}">${editing ? 'Done' : 'Edit'}</button>` : `<a href="#/maps" class="toplink">My maps ›</a>`}</header>
  <div class="lm-wrap"><div class="page-h" id="head">${head(m)}</div>
  <div class="lm-grid">
    <div class="lm-main">
      <div class="lm-map" id="lmMap"></div>
      <div class="chips scrollx" id="lmChips" role="list" aria-label="Areas"></div>
    </div>
    <aside class="lm-side" id="lmSide"></aside>
  </div>
  ${own ? '' : `<a href="#/maps" class="btn pink block build">Build your own map</a>`}</div>`;
  if (own) document.getElementById('editToggle').onclick = () => { editing = !editing; focus = null; viewMap(); };
  if (editing) wireHead(m);
  paint();
  setTimeout(() => { revealed = true; }, 1700);
}
function head(m) {
  if (editing) return `<label class="fl">Map name<input id="fTitle" value="${esc(m.title)}"></label>
    <label class="fl">Short description<textarea id="fIntro" rows="2">${esc(m.intro)}</textarea></label>
    <label class="fl">Center label (leave blank for none)<input id="fCenter" value="${esc(m.center)}" maxlength="14"></label>`;
  return `<h1 class="lm-title">${esc(m.title)}</h1><p class="muted">${m.areas.length} areas, ${m.links.length} connections. ${focus ? 'Tap a label to open it.' : 'Tap any area to see what is inside and why it connects.'}</p>`;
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
      <div class="lm-canvas">${svgFocus(f.name, f.items, focus.item)}</div>
      <button class="mapbtn wide" id="zoomOut" aria-label="Zoom out to the whole map"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/></svg>Whole map</button>`;
  } else {
    box.innerHTML = `<div class="lm-canvas" id="lmCanvas" style="--z:${zoom}"><div class="lm-zoom">${svgMap(m, sel)}</div></div>
      <div class="mapbtns"><button class="mapbtn" id="zIn" aria-label="Zoom in">+</button><button class="mapbtn" id="zOut" aria-label="Zoom out">−</button></div>`;
  }
  document.getElementById('lmChips').innerHTML = m.areas.map((h, i) => `<button role="listitem" class="chip${sel === h.id ? ' lit' : ''}" data-pick="${h.id}" aria-pressed="${sel === h.id}">${pad(i + 1)} ${esc(h.t)}</button>`).join('') + (editing ? `<button class="chip add" id="addArea">+ Add area</button>` : '');
  document.getElementById('lmSide').innerHTML = side();
  wire();
}
function lightMap() {
  clearTimeout(lightMap.t);
  lightMap.t = setTimeout(() => {
    if (focus) return;
    const z = document.querySelector('.lm-zoom'); if (z) z.innerHTML = svgMap(cur, sel);
    document.querySelectorAll('.lm-svg [data-hub]').forEach(g => g.onclick = () => pick(g.dataset.hub));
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
  if (h.id === 'injury' && m.areas.indexOf(h) >= 0 && h.s.some(it => INJ[it.t])) {
    const groups = {}; h.s.forEach((it, k) => { const g = (INJ[it.t] || {}).g || 'Other'; (groups[g] = groups[g] || []).push(k); });
    inside = Object.entries(groups).map(([g, ks]) => `<details class="grp"><summary>${esc(g)}<span class="mono">${ks.length}</span></summary>
      <div class="list">${ks.map(k => `<button class="row" data-open="${k}">${esc(h.s[k].t)}<span aria-hidden="true">›</span></button>`).join('')}</div></details>`).join('');
  } else {
    inside = `<div class="list">${h.s.map((it, k) => `<button class="row" data-open="${k}">${esc(it.t)}${it.s && it.s.length ? `<span class="more">+${it.s.length}</span>` : '<span aria-hidden="true">›</span>'}</button>`).join('')}</div>`;
  }
  return `<div class="card on"><div class="row-h"><h2>${esc(h.t)}</h2><span class="mono">${pad(i + 1)} / ${pad(m.areas.length)}</span></div>
    ${h.x ? `<p>${esc(h.x)}</p>` : ''}
    ${h.s.length ? `<button class="btn pink block" id="zoomIn">Zoom in: ${h.s.length} inside</button>` : ''}
    ${h.s.length ? `<p class="mono lab">What's inside</p>${inside}` : ''}
    ${n.length ? `<p class="mono lab">Why it connects</p><div class="list">${n.map(x => `<button class="why" data-pick="${x.id}"><b>${esc(B[x.id].t)}</b>${x.why ? `<span>${esc(x.why)}</span>` : ''}</button>`).join('')}</div>` : ''}
    <div class="row2"><button class="btn" data-step="-1">‹ Prev</button><button class="btn" data-step="1">Next ›</button></div></div>`;
}
function itemCard() {
  const f = focusTarget();
  if (focus.item == null) return `<div class="card on"><div class="row-h"><h2>${esc(f.name)}</h2><span class="mono">${f.items.length} inside</span></div>
    <p>Tap a label on the map, or pick one here. Items marked <b class="pk">+</b> open into more.</p>
    <div class="list">${f.items.map((it, k) => `<button class="row" data-item="${k}">${esc(it.t)}${it.s && it.s.length ? `<span class="more">+${it.s.length}</span>` : '<span aria-hidden="true">›</span>'}</button>`).join('')}</div>
    ${focus.path.length ? `<button class="btn block" data-up>‹ Back to ${esc(f.crumbs[f.crumbs.length - 2])}</button>` : ''}</div>`;
  const it = f.items[focus.item], inj = INJ[it.t];
  const body = inj ? `<h3>What it is</h3><p>${esc(inj.what)}</p><h3>How it differs</h3><p>${esc(inj.differs)}</p><h3>What to expect in the first year</h3><p>${esc(inj.expect)}</p>
      <p class="note">General information only. Every injury is different, so ask your rehab doctor what your exam means for you.</p>`
    : (it.x ? `<p>${esc(it.x)}</p>` : '');
  const others = f.items.map((o, k) => k).filter(k => k !== focus.item);
  return `<div class="card on"><div class="row-h"><h2 class="pk">${esc(it.t)}</h2><span class="mono">${focus.item + 1} / ${f.items.length}</span></div>
    ${inj ? `<p class="mono">${esc(inj.g)}</p>` : ''}${body}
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
  if (sel && innerWidth < 900) document.getElementById('lmSide').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function setFocus(f, scroll) {
  focus = f; revealed = true; paint();
  document.getElementById('head').innerHTML = head(cur); if (editing) wireHead(cur);
  if (scroll) document.getElementById(scroll).scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function wire() {
  const m = cur, $ = id => document.getElementById(id), q = s => main.querySelectorAll(s);
  q('[data-pick]').forEach(b => b.onclick = () => pick(b.dataset.pick));
  q('.lm-svg [data-hub]').forEach(g => g.onclick = () => pick(g.dataset.hub));
  q('[data-step]').forEach(b => b.onclick = () => { const i = m.areas.findIndex(a => a.id === sel), n = m.areas.length; pick(m.areas[(i + +b.dataset.step + n) % n].id); });
  if ($('zIn')) {
    const set = z => { zoom = Math.max(1, Math.min(3, z)); $('lmCanvas').style.setProperty('--z', zoom); };
    $('zIn').onclick = () => set(zoom + .5); $('zOut').onclick = () => set(zoom - .5);
  }
  if ($('zoomIn')) $('zoomIn').onclick = () => setFocus({ path: [], item: null }, 'lmMap');
  q('[data-open]').forEach(b => b.onclick = () => setFocus({ path: [], item: +b.dataset.open }, 'lmMap'));
  if ($('zoomOut')) $('zoomOut').onclick = () => setFocus(null, 'lmMap');
  q('[data-crumb]').forEach(b => b.onclick = () => { const c = +b.dataset.crumb; if (c < 0) setFocus(null); else setFocus({ path: focus.path.slice(0, c), item: null }); });
  q('.lm-svg [data-item], [data-item]').forEach(g => g.onclick = () => { focus.item = +g.dataset.item; paint(); if (innerWidth < 900 && g.closest('.lm-svg')) $('lmSide').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  q('[data-down]').forEach(b => b.onclick = () => setFocus({ path: [...focus.path, +b.dataset.down], item: null }, 'lmMap'));
  q('[data-up]').forEach(b => b.onclick = () => setFocus({ path: focus.path.slice(0, -1), item: null }, 'lmMap'));
  q('[data-list]').forEach(b => b.onclick = () => { focus.item = null; paint(); });
  q('[data-istep]').forEach(b => b.onclick = () => { const n = focusTarget().items.length; focus.item = (focus.item + +b.dataset.istep + n) % n; paint(); });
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

/* ---------- My maps ---------- */
function viewMaps() {
  tabs('maps');
  main.innerHTML = `<header class="top">${brand}</header>
  <section class="page-h"><h1 class="lm-title">My maps</h1><p class="muted">Map your own situation. Your maps stay on this phone.</p></section>
  <p class="mono lab">Start a new map</p>
  <div class="starts"><button class="start pink" id="newBlank"><svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg><span><b>Blank map</b>Add your own areas</span></button>
    <button class="start" id="newCopy"><img src="icon.svg" alt="" width="34" height="34"><span><b>Copy the first-year map</b>Keep what fits, cut the rest</span></button></div>
  <p class="mono lab">Your maps</p>
  ${mine.length ? `<div class="mylist">${mine.map(m => `<div class="mine"><a href="#/m/${encodeURIComponent(m.id)}" class="mine-a"><span class="thumb">${svgMap(m, null, true)}</span><span><b>${esc(m.title || 'Untitled map')}</b><span class="mono">${m.areas.length} areas · ${m.links.length} links</span></span></a>
      <div class="mine-tools"><button class="btn sm" data-export="${m.id}">Export</button><button class="btn sm" data-dup="${m.id}">Duplicate</button><button class="btn sm danger" data-del="${m.id}">Delete</button></div></div>`).join('')}</div>`
    : `<div class="card"><p>No maps yet. Start with a blank map, or copy the first-year map and make it yours.</p></div>`}
  <div class="row2"><button class="btn" id="importBtn">Import a map</button></div><input type="file" id="importFile" accept=".json,application/json" hidden>`;
  const $ = id => document.getElementById(id);
  $('newBlank').onclick = () => { const m = { id: uid('map'), title: 'My map', intro: '', center: 'Me', areas: [{ id: uid('a'), t: 'First area', x: '', s: [] }], links: [] }; mine.push(m); save(); editing = true; location.hash = '#/m/' + m.id; };
  $('newCopy').onclick = () => { const m = clean(JSON.parse(JSON.stringify(SAMPLE))); delete m.injuries; m.id = uid('map'); m.title = 'My first year'; mine.push(m); save(); editing = true; location.hash = '#/m/' + m.id; };
  main.querySelectorAll('[data-export]').forEach(b => b.onclick = () => exportMap(mine.find(m => m.id === b.dataset.export)));
  main.querySelectorAll('[data-dup]').forEach(b => b.onclick = () => { const c = JSON.parse(JSON.stringify(mine.find(m => m.id === b.dataset.dup))); c.id = uid('map'); c.title += ' (copy)'; mine.push(c); save(); viewMaps(); });
  main.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const m = mine.find(x => x.id === b.dataset.del); confirmBox(`Delete the map "${m.title}"? This can't be undone.`, 'Delete', () => { mine = mine.filter(x => x !== m); save(); viewMaps(); }); });
  $('importBtn').onclick = () => $('importFile').click();
  $('importFile').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      try { const m = clean(JSON.parse(t)); if (!m.areas.length) throw 0; m.id = uid('map'); m.title = String(m.title || 'Imported map'); m.intro = String(m.intro || ''); m.center = String(m.center ?? 'Me'); mine.push(m); save(); location.hash = '#/m/' + m.id; }
      catch (err) { confirmBox('That file is not a Connected map.', null); }
    });
  };
}
function exportMap(m) {
  const blob = new Blob([JSON.stringify({ title: m.title, intro: m.intro, center: m.center, areas: m.areas, links: m.links }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (m.title || 'map').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.json';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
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
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const mm = h.match(/^\/m\/(.+)$/);
  if (h === '/maps') { last = 'maps'; cur = null; viewMaps(); }
  else if (mm && getMap(decodeURIComponent(mm[1]))) {
    const id = decodeURIComponent(mm[1]); if (last !== id) { sel = null; focus = null; zoom = 1; revealed = false; } last = id;
    cur = getMap(id); viewMap();
  } else {
    if (last !== SAMPLE.id) { sel = null; focus = null; zoom = 1; revealed = false; editing = false; } last = SAMPLE.id;
    cur = SAMPLE; editing = false; viewMap();
  }
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claudeusercontent|claude\.ai/.test(location.host)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
