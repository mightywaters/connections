/* Roll Map: the ways to draw an ecosystem.
   CN_LAYOUTS.draw(id, ctx) returns { W, H, svg }.
   ctx = { areas, links, sel, groups:[[name,color,[ids]]], count(id), center, title, key, preview }
   Labels are placed with a collision check, so no word ever overlaps another word or a dot. */
(() => {
'use strict';
const PINK = '#FF4FA3', INK = '#EAF0FF', BG = '#050B16', FONT = "font-family:'Space Mono',monospace";
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TAU = Math.PI * 2, f1 = v => v.toFixed(1);
const LIST = [['orbits', 'Orbits'], ['constellation', 'Constellation'], ['bubbles', 'Theme bubbles'], ['focus', 'Focus view']];
const DEFAULT = 'constellation';
const cache = {};

function seeded(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function starsBg(W, H, n, seed) { const r = seeded(seed); let o = ''; for (let i = 0; i < n; i++) o += `<circle cx="${f1(r() * W)}" cy="${f1(r() * H)}" r="${(r() * 1.4 + .3).toFixed(2)}" fill="#fff" opacity="${(r() * .5 + .1).toFixed(2)}"/>`; return o; }

/* ---------- label placement: never overlap ---------- */
function placer(W, H, ring) {
  const boxes = [];
  const outside = b => ring && [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].some(([x, y]) => Math.hypot(x - ring[0], y - ring[1]) > ring[2]);
  const hit = b => b[0] < 4 || b[1] < 4 || b[2] > W - 4 || b[3] > H - 4 || outside(b) || boxes.some(q => !(b[2] <= q[0] || b[0] >= q[2] || b[3] <= q[1] || b[1] >= q[3]));
  const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  return {
    block(x, y, r) { boxes.push([x - r, y - r, x + r, y + r]); },
    box(b) { boxes.push(b); },
    // returns { cx, cy, lead:[x1,y1,x2,y2]|null } for a label of width w, height h next to a dot at x,y with radius r
    spot(x, y, r, w, h, prefer) {
      const order = prefer ? [prefer, ...DIRS.filter(d => d[0] !== prefer[0] || d[1] !== prefer[1])] : DIRS;
      const tryAt = (dx, dy, off) => {
        const cx = dx ? x + dx * (off + w / 2) : x, cy = dy ? y + dy * (off + h / 2) : y;
        const b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
        return hit(b) ? null : { cx, cy, b };
      };
      for (let ring = 0; ring < 8; ring++) {
        const off = r + 5 + ring * h * .8;
        for (const [dx, dy] of order) { const s = tryAt(dx, dy, off); if (s) return this.take(s, x, y, r, ring); }
      }
      for (let ring = 0; ring < 40; ring++) {   // wider search, 16 directions
        const off = r + 40 + ring * 14;
        for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, cx = x + Math.cos(a) * (off + w / 2), cy = y + Math.sin(a) * (off + h / 2), b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
          if (!hit(b)) return this.take({ cx, cy, b }, x, y, r, 9); }
      }
      return null;
    },
    take(s, x, y, r, ring) {
      boxes.push(s.b);
      let lead = null;
      if (ring > 1) { const px = Math.max(s.b[0], Math.min(x, s.b[2])), py = Math.max(s.b[1], Math.min(y, s.b[3])), d = Math.hypot(px - x, py - y) || 1;
        lead = [x + (px - x) / d * (r + 2), y + (py - y) / d * (r + 2), px, py]; }
      return { cx: s.cx, cy: s.cy, lead };
    }
  };
}

function prep(c) {
  const ids = c.areas.map(a => a.id), name = Object.fromEntries(c.areas.map(a => [a.id, a.t]));
  const col = {}, gi = {}; c.groups.forEach(([n, cc, gids], k) => gids.forEach(id => { col[id] = cc; gi[id] = k; }));
  const order = c.groups.flatMap(g => g[2]);
  const deg = Object.fromEntries(ids.map(i => [i, 0])); c.links.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  const hot = c.sel ? new Set([c.sel, ...c.links.filter(l => l[0] === c.sel || l[1] === c.sel).map(l => l[0] === c.sel ? l[1] : l[0])]) : null;
  const dim = id => hot && !hot.has(id) ? .16 : 1;
  const lit = (a, b) => c.sel && (a === c.sel || b === c.sel);
  const eStyle = (a, b, base, color, w) => lit(a, b) ? `stroke="${PINK}" stroke-width="${w * 2.4}" opacity=".95"` : `stroke="${color}" stroke-width="${w}" opacity="${hot ? .04 : base}"`;
  const node = (id, x, y, r, extra = '', fill) => {
    const on = c.sel === id;
    return `<g data-hub="${esc(id)}" style="opacity:${dim(id)};cursor:pointer">${extra}<circle cx="${f1(x)}" cy="${f1(y)}" r="${Math.max(r + 8, 26)}" fill="transparent"/>${on ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r + 9}" fill="none" stroke="${PINK}" stroke-width="4"/>` : ''}<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${on ? PINK : fill || col[id]}"/></g>`;
  };
  const text = (id, x, y, t, size, anchor = 'middle', rot = 0, color = INK, op) => {
    const on = c.sel === id;
    return `<text data-hub="${esc(id)}" ${rot ? `transform="translate(${f1(x)},${f1(y)}) rotate(${f1(rot)})"` : `x="${f1(x)}" y="${f1(y)}"`} text-anchor="${anchor}" font-size="${size}" font-weight="${on ? 700 : 400}" fill="${on ? PINK : color}" style="opacity:${op ?? dim(id)};cursor:pointer;${FONT}">${esc(t)}</text>`;
  };
  // place every label in `list` ({id, x, y, r, size, prefer, t?}) without overlaps; selected first, then bigger dots
  const labels = (pl, list) => {
    list.sort((a, b) => (b.id === c.sel) - (a.id === c.sel) || b.r - a.r);
    let out = '';
    for (const L of list) {
      const t = L.t || name[L.id], w = t.length * L.size * .62 + 10, h = L.size * 1.4, s = pl.spot(L.x, L.y, L.r, w, h, L.prefer);
      if (!s) continue;
      if (s.lead) out += `<line x1="${f1(s.lead[0])}" y1="${f1(s.lead[1])}" x2="${f1(s.lead[2])}" y2="${f1(s.lead[3])}" stroke="${c.sel === L.id ? PINK : '#8FA3D9'}" stroke-width="1.5" opacity="${.7 * (L.op ?? dim(L.id))}"/>`;
      out += text(L.id, s.cx, s.cy + L.size * .35, t, L.size, 'middle', 0, L.color || INK, L.op);
    }
    return out;
  };
  const glows = c.groups.map(([n, cc], k) => `<radialGradient id="lg${k}"><stop offset="0" stop-color="${cc}" stop-opacity=".9"/><stop offset=".35" stop-color="${cc}" stop-opacity=".35"/><stop offset="1" stop-color="${cc}" stop-opacity="0"/></radialGradient>`).join('') + '<filter id="lblur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>';
  return { ...c, ids, name, col, gi, order, deg, hot, dim, lit, eStyle, node, text, labels, glows };
}
const wrapSvg = (W, H, body, defs, label) => ({ W, H, svg: `<svg class="lm-svg lm-alt" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><defs>${defs || ''}</defs><rect width="${W}" height="${H}" fill="${BG}"/>${body}</svg>` });
const centerText = (x, y, t, ink, size = 24) => `<text x="${x}" y="${y + size * .34}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${ink}" style="${FONT};stroke-width:0">${esc(t)}</text>`;

const L = {};

/* Orbits: you are the sun, each theme is an orbit */
L.orbits = c => {
  const W = 1100, cx = 550, cy = 550, pl = placer(W, W), gs = c.groups.map((g, k) => k).filter(k => c.groups[k][2].length);
  const rings = []; gs.sort((a, b) => c.groups[a][2].length - c.groups[b][2].length).forEach(k => { const ids = c.groups[k][2];
    for (let s = 0; s < ids.length; s += 10) rings.push([k, ids.slice(s, s + 10)]); });
  const n = rings.length, r0 = n > 1 ? 130 : 300, step = n > 1 ? (440 - r0) / (n - 1) : 0, P = {}, R = {};
  let b = starsBg(W, W, 220, 4);
  rings.forEach(([k, ids], ri) => { const r = r0 + ri * step, cc = c.groups[k][1];
    b += `<circle cx="${cx}" cy="${cy}" r="${f1(r)}" fill="none" stroke="${cc}" stroke-opacity=".4" stroke-width="1.5" stroke-dasharray="3 7"/>`;
    ids.forEach((i, j) => { const t = -Math.PI / 2 + (j + ri * .37) / ids.length * TAU; P[i] = [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }); });
  c.links.forEach(([p, q]) => { b += `<line x1="${f1(P[p][0])}" y1="${f1(P[p][1])}" x2="${f1(P[q][0])}" y2="${f1(P[q][1])}" ${c.eStyle(p, q, .14, '#7FA2FF', 1)}/>`; });
  if (c.center) { b += `<circle cx="${cx}" cy="${cy}" r="80" fill="#FFD166" opacity=".12"/><circle cx="${cx}" cy="${cy}" r="48" fill="#FFD166"/>` + centerText(cx, cy, c.center, '#0A1A33'); pl.block(cx, cy, 52); }
  const list = [];
  c.order.forEach(i => { const [x, y] = P[i], r = 7 + Math.min(c.count(i), 40) / 3.5, m = Math.min(c.count(i), 12); let moons = '';
    for (let k = 0; k < m; k++) { const t = k / m * TAU; moons += `<circle cx="${f1(x + Math.cos(t) * (r + 7))}" cy="${f1(y + Math.sin(t) * (r + 7))}" r="1.8" fill="${c.col[i]}" opacity=".85"/>`; }
    R[i] = r + 10; pl.block(x, y, r + 10); b += c.node(i, x, y, r, moons); list.push({ id: i, x, y, r: r + 10, size: 21, prefer: [0, -1] }); });
  return wrapSvg(W, W, b + c.labels(pl, list), '', c.title);
};

/* Constellation: stars in theme nebulas */
function force(c, W, H, key) {
  if (cache[key]) return cache[key];
  const rnd = seeded(7), G = c.groups.length, cen = c.groups.map((g, k) => { const t = k / Math.max(1, G) * TAU; return G > 1 ? [W / 2 + Math.cos(t) * W * .28, H / 2 + Math.sin(t) * H * .28] : [W / 2, H / 2]; });
  const ids = c.order, P = Object.fromEntries(ids.map(i => [i, [cen[c.gi[i]][0] + (rnd() - .5) * 140, cen[c.gi[i]][1] + (rnd() - .5) * 140]]));
  const rep = 16000 * Math.max(1, 30 / Math.max(ids.length, 1));
  for (let it = 0; it < 320; it++) {
    const F = Object.fromEntries(ids.map(i => [i, [0, 0]]));
    for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
      const i = ids[x], j = ids[y], dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d2 = dx * dx + dy * dy + .01, d = Math.sqrt(d2), f = rep / d2;
      F[i][0] -= f * dx / d; F[i][1] -= f * dy / d; F[j][0] += f * dx / d; F[j][1] += f * dy / d;
    }
    c.links.forEach(([a, b]) => { const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1], d = Math.hypot(dx, dy) + .01, f = (d - 300) * .002; F[a][0] += f * dx / d; F[a][1] += f * dy / d; F[b][0] -= f * dx / d; F[b][1] -= f * dy / d; });
    ids.forEach(i => { const ce = cen[c.gi[i]]; F[i][0] += (ce[0] - P[i][0]) * .025; F[i][1] += (ce[1] - P[i][1]) * .025;
      P[i][0] = Math.min(W - 130, Math.max(130, P[i][0] + F[i][0] * .5)); P[i][1] = Math.min(H - 90, Math.max(90, P[i][1] + F[i][1] * .5)); });
  }
  return (cache[key] = P);
}
L.constellation = c => {
  const W = 1100, H = 1200, P = force(c, W, H, 'k:' + c.key), rnd = seeded(11), pl = placer(W, H);
  let b = starsBg(W, H, 320, 3);
  c.groups.forEach(([n, cc, g]) => { if (!g.length) return; const mx = g.reduce((s, i) => s + P[i][0], 0) / g.length, my = g.reduce((s, i) => s + P[i][1], 0) / g.length;
    b += `<circle cx="${f1(mx)}" cy="${f1(my)}" r="140" fill="${cc}" opacity=".14" filter="url(#lblur)"/>`; });
  c.links.forEach(([p, q]) => { if (c.gi[p] === c.gi[q] || c.lit(p, q) || c.deg[p] + c.deg[q] > 34)
    b += `<line x1="${f1(P[p][0])}" y1="${f1(P[p][1])}" x2="${f1(P[q][0])}" y2="${f1(P[q][1])}" ${c.eStyle(p, q, .35, '#BFD0FF', 1)}/>`; });
  const list = [];
  c.order.forEach(i => { const [x, y] = P[i], r = 4 + c.deg[i] / 6; let dust = '';
    for (let k = 0; k < c.count(i); k++) { const t = rnd() * TAU, d = r + 10 + rnd() * 30; dust += `<circle cx="${f1(x + Math.cos(t) * d)}" cy="${f1(y + Math.sin(t) * d)}" r="1.3" fill="${c.col[i]}" opacity=".7"/>`; }
    b += `<g style="opacity:${c.dim(i)}">${dust}<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 5)}" fill="url(#lg${c.gi[i]})"/></g>` + c.node(i, x, y, r * .8, '', '#fff');
    pl.block(x, y, r + 4); list.push({ id: i, x, y, r: r + 4, size: 21, prefer: [0, 1] }); });
  return wrapSvg(W, H, b + c.labels(pl, list), c.glows, c.title);
};

/* Theme bubbles: one circle per theme */
L.bubbles = c => {
  const W = 1100, cx = 550, cy = 550, G = c.groups.filter(g => g[2].length), P = {}, Cn = new Map(), pl = placer(W, W); let b = '', top = '';
  const Rg = g => Math.min(200, 70 + g[2].length * 13);
  G.forEach((g, k) => { const t = -Math.PI / 2 + k / G.length * TAU, d = G.length > 1 ? 340 : 0, tx = cx + d * Math.cos(t), ty = cy + d * Math.sin(t), R = G.length > 1 ? Rg(g) : 420;
    Cn.set(g, [tx, ty, R]); g[2].forEach((i, j) => { const n = g[2].length, u = j / n * TAU - Math.PI / 2, rr = n === 1 ? 0 : R * .55; P[i] = [tx + rr * Math.cos(u), ty + rr * Math.sin(u)]; }); });
  c.links.forEach(([p, q]) => { if (c.gi[p] === c.gi[q] && !c.lit(p, q)) return; const [x1, y1] = P[p], [x2, y2] = P[q];
    b += `<path d="M${f1(x1)},${f1(y1)} Q${cx},${cy} ${f1(x2)},${f1(y2)}" fill="none" ${c.eStyle(p, q, .14, c.col[p], 1.2)}/>`; });
  G.forEach(g => { const [tx, ty, R] = Cn.get(g); b += `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="${R}" fill="${g[1]}" fill-opacity=".08" stroke="${g[1]}" stroke-opacity=".6" stroke-width="2"/>`;
    if (G.length > 1) { const w = g[0].length * 13.2 + 8, y0 = ty - R - 14; pl.box([tx - w / 2, y0 - 22, tx + w / 2, y0 + 6]);
      top += `<text x="${f1(tx)}" y="${f1(y0)}" text-anchor="middle" font-size="22" font-weight="700" fill="${g[1]}" style="${FONT}">${esc(g[0])}</text>`; } });
  if (c.center) { b += `<circle cx="${cx}" cy="${cy}" r="40" fill="#13284D"/>` + centerText(cx, cy, c.center, INK); pl.block(cx, cy, 42); }
  const list = [];
  c.order.forEach(i => { const [x, y] = P[i], r = 10 + Math.min(c.count(i), 40) / 2; b += c.node(i, x, y, r); pl.block(x, y, r + 2); list.push({ id: i, x, y, r: r + 2, size: 19, prefer: [0, 1] }); });
  return wrapSvg(W, W, b + top + c.labels(pl, list), '', c.title);
};

/* Focus view: the chosen area in the middle, everything it touches around it */
L.focus = c => {
  const W = 1200, cx = 600, cy = 600, pl = placer(W, W);
  const ctr = c.sel || c.order.slice().sort((a, b) => c.deg[b] - c.deg[a])[0];
  const nb = c.links.filter(l => l[0] === ctr || l[1] === ctr).map(l => l[0] === ctr ? l[1] : l[0]);
  const near = c.order.filter(i => nb.includes(i)), far = c.order.filter(i => i !== ctr && !nb.includes(i));
  const R1 = 330, R2 = 150, sz = Math.max(15, Math.min(22, 2 * Math.PI * R1 / Math.max(1, near.length) / 1.35));
  let b = starsBg(W, W, 160, 6), top = '';
  b += `<circle cx="${cx}" cy="${cy}" r="${R1}" fill="none" stroke="#2B4A8A" stroke-dasharray="3 7"/>`;
  near.forEach((i, k) => { const a = -Math.PI / 2 + k / near.length * TAU, x = cx + R1 * Math.cos(a), y = cy + R1 * Math.sin(a), r = 9 + Math.min(c.count(i), 40) / 5;
    b += `<line x1="${cx}" y1="${cy}" x2="${f1(x)}" y2="${f1(y)}" stroke="${c.col[i]}" stroke-width="2" opacity=".55"/>`;
    b += `<g data-hub="${esc(i)}" style="cursor:pointer"><circle cx="${f1(x)}" cy="${f1(y)}" r="28" fill="transparent"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${c.col[i]}"/></g>`;
    pl.block(x, y, r + 2);
    let d = a * 180 / Math.PI; d = ((d % 360) + 360) % 360; const flip = d > 90 && d < 270, ox = x + Math.cos(a) * (r + 10), oy = y + Math.sin(a) * (r + 10);
    top += `<text data-hub="${esc(i)}" transform="translate(${f1(ox)},${f1(oy)}) rotate(${f1(flip ? d + 180 : d)})" dy="${f1(sz * .35)}" text-anchor="${flip ? 'end' : 'start'}" font-size="${f1(sz)}" fill="${INK}" style="cursor:pointer;${FONT}">${esc(c.name[i])}</text>`; });
  far.forEach((i, k) => { const a = -Math.PI / 2 + (k + .5) / far.length * TAU, x = cx + R2 * Math.cos(a), y = cy + R2 * Math.sin(a);
    b += `<g data-hub="${esc(i)}" style="cursor:pointer;opacity:.45"><circle cx="${f1(x)}" cy="${f1(y)}" r="24" fill="transparent"/><circle cx="${f1(x)}" cy="${f1(y)}" r="6" fill="${c.col[i]}"/></g>`; pl.block(x, y, 8); });
  const on = !!c.sel, cr = 40;
  b += `<g data-hub="${esc(ctr)}" style="cursor:pointer"><circle cx="${cx}" cy="${cy}" r="${cr + 26}" fill="${on ? PINK : c.col[ctr]}" opacity=".15"/><circle cx="${cx}" cy="${cy}" r="${cr}" fill="${on ? PINK : c.col[ctr]}"/></g>`;
  pl.block(cx, cy, cr + 4);
  // the outer ring's labels run outward from R1, so keep inner labels inside it
  const inner = placer(W, W, [cx, cy, R1 - 24]);
  inner.block(cx, cy, cr + 4); far.forEach((i, k) => { const a = -Math.PI / 2 + (k + .5) / far.length * TAU; inner.block(cx + R2 * Math.cos(a), cy + R2 * Math.sin(a), 8); });
  const ctrLabel = c.labels(inner, [{ id: ctr, x: cx, y: cy, r: cr + 4, size: 28, prefer: [0, 1] }]);
  const farLabels = c.labels(inner, far.map((i, k) => { const a = -Math.PI / 2 + (k + .5) / far.length * TAU; return { id: i, x: cx + R2 * Math.cos(a), y: cy + R2 * Math.sin(a), r: 8, size: 15, op: .6, color: '#8FA3D9' }; }));
  const hint = c.preview ? '' : `<text x="${cx}" y="44" text-anchor="middle" font-size="22" fill="#8FA3D9" style="${FONT}">${near.length} connected · tap any dot to put it in the middle</text>`;
  return wrapSvg(W, W, b + top + ctrLabel + farLabels + hint, '', c.title);
};

window.CN_LAYOUTS = {
  list: LIST, def: DEFAULT,
  draw(id, ctx) { const f = L[id] || L[DEFAULT]; return ctx.areas.length < 2 ? null : f(prep(ctx)); }
};
})();
