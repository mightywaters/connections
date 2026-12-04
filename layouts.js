/* Roll Map: alternative ways to draw an ecosystem.
   CN_LAYOUTS.draw(id, ctx) returns { W, H, svg } or null (use the original drawing).
   ctx = { areas, links, sel, groups:[[name,color,[ids]]], count(id), center, title } */
(() => {
'use strict';
const PINK = '#FF4FA3', INK = '#EAF0FF', BG = '#050B16';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TAU = Math.PI * 2, f1 = v => v.toFixed(1);
const LIST = [['orbits', 'Orbits'], ['original', 'Original'], ['ring', 'Ring'], ['chord', 'Chord ribbons'], ['constellation', 'Constellation'],
  ['globe', 'Globe'], ['sunburst', 'Sunburst'], ['bubbles', 'Theme bubbles'], ['arcs', 'Arc diagram'], ['grid', 'Connection grid'], ['galaxy', 'Spiral galaxy']];
const cache = {};
let globeRot = .5, globeFor = null;

function seeded(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function starsBg(W, H, n, seed) { const r = seeded(seed); let o = ''; for (let i = 0; i < n; i++) o += `<circle cx="${f1(r() * W)}" cy="${f1(r() * H)}" r="${(r() * 1.4 + .3).toFixed(2)}" fill="#fff" opacity="${(r() * .5 + .1).toFixed(2)}"/>`; return o; }

function prep(c) {
  const ids = c.areas.map(a => a.id), name = Object.fromEntries(c.areas.map(a => [a.id, a.t]));
  const col = {}, gi = {}; c.groups.forEach(([n, cc, gids], k) => gids.forEach(id => { col[id] = cc; gi[id] = k; }));
  const order = c.groups.flatMap(g => g[2]);
  const deg = Object.fromEntries(ids.map(i => [i, 0])); c.links.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  const hot = c.sel ? new Set([c.sel, ...c.links.filter(l => l[0] === c.sel || l[1] === c.sel).map(l => l[0] === c.sel ? l[1] : l[0])]) : null;
  const dim = id => hot && !hot.has(id) ? .16 : 1;
  const lit = (a, b) => c.sel && (a === c.sel || b === c.sel);
  const eStyle = (a, b, base, color, w) => lit(a, b) ? `stroke="${PINK}" stroke-width="${w * 2.4}" opacity=".95"` : `stroke="${color}" stroke-width="${w}" opacity="${hot ? .04 : base}"`;
  const node = (id, x, y, r, extra = '') => {
    const on = c.sel === id;
    return `<g data-hub="${esc(id)}" style="opacity:${dim(id)};cursor:pointer">${extra}<circle cx="${f1(x)}" cy="${f1(y)}" r="${Math.max(r + 8, 26)}" fill="transparent"/>${on ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r + 9}" fill="none" stroke="${PINK}" stroke-width="4"/>` : ''}<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${on ? PINK : col[id]}"/></g>`;
  };
  const text = (id, x, y, t, size, anchor = 'middle', rot = 0, color = INK) => {
    const on = c.sel === id;
    return `<text data-hub="${esc(id)}" ${rot ? `transform="translate(${f1(x)},${f1(y)}) rotate(${f1(rot)})"` : `x="${f1(x)}" y="${f1(y)}"`} text-anchor="${anchor}" font-size="${size}" font-weight="${on ? 700 : 400}" fill="${on ? PINK : color}" style="opacity:${dim(id)};cursor:pointer;font-family:'Space Mono',monospace">${esc(t)}</text>`;
  };
  const radial = (id, x, y, ang, t, size, off) => {
    let d = ang * 180 / Math.PI; d = ((d % 360) + 360) % 360; const flip = d > 90 && d < 270, on = c.sel === id;
    const ox = x + Math.cos(ang) * off, oy = y + Math.sin(ang) * off;
    return `<text data-hub="${esc(id)}" transform="translate(${f1(ox)},${f1(oy)}) rotate(${f1(flip ? d + 180 : d)})" dy="${f1(size * .35)}" text-anchor="${flip ? 'end' : 'start'}" font-size="${size}" font-weight="${on ? 700 : 400}" fill="${on ? PINK : INK}" style="opacity:${dim(id)};cursor:pointer;font-family:'Space Mono',monospace">${esc(t)}</text>`;
  };
  const glows = c.groups.map(([n, cc], k) => `<radialGradient id="lg${k}"><stop offset="0" stop-color="${cc}" stop-opacity=".9"/><stop offset=".35" stop-color="${cc}" stop-opacity=".35"/><stop offset="1" stop-color="${cc}" stop-opacity="0"/></radialGradient>`).join('') + '<filter id="lblur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>';
  return { ...c, ids, name, col, gi, order, deg, hot, dim, lit, eStyle, node, text, radial, glows };
}
const wrapSvg = (W, H, body, defs, label) => ({ W, H, svg: `<svg class="lm-svg lm-alt" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><defs>${defs || ''}</defs><rect width="${W}" height="${H}" fill="${BG}"/>${body}</svg>` });
const you = (c, x, y, r, fill, ink) => c.center ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><text x="${x}" y="${y + 8}" text-anchor="middle" font-size="24" font-weight="700" fill="${ink}" style="font-family:'Space Mono',monospace;stroke-width:0">${esc(c.center)}</text>` : '';

const L = {};
L.ring = c => {
  const W = 1100, cx = 550, cy = 550, R = 300, n = c.order.length, gap = .09, step = (TAU - gap * c.groups.length) / n, ang = {};
  let a = -Math.PI / 2; c.groups.forEach(g => { g[2].forEach(i => { ang[i] = a + step / 2; a += step; }); a += gap; });
  const P = Object.fromEntries(c.order.map(i => [i, [cx + R * Math.cos(ang[i]), cy + R * Math.sin(ang[i])]]));
  let b = '', lb = '';
  c.links.forEach(([p, q]) => { const [x1, y1] = P[p], [x2, y2] = P[q], k = c.gi[p] === c.gi[q] ? .2 : .02;
    b += `<path d="M${f1(x1)},${f1(y1)} Q${f1(cx + ((x1 + x2) / 2 - cx) * k)},${f1(cy + ((y1 + y2) / 2 - cy) * k)} ${f1(x2)},${f1(y2)}" fill="none" ${c.eStyle(p, q, .3, c.col[p], 1.4)}/>`; });
  c.order.forEach(i => { const [x, y] = P[i], r = 6 + c.deg[i] / 5; lb += c.node(i, x, y, r) + c.radial(i, x, y, ang[i], c.name[i], 21, r + 10); });
  return wrapSvg(W, W, b + lb, '', c.title);
};
L.chord = c => {
  const W = 1100, cx = 550, cy = 550, R = 290, gap = .012, wt = i => c.deg[i] + 1, tot = c.order.reduce((s, i) => s + wt(i), 0);
  const span = TAU - gap * c.order.length - .05 * c.groups.length, unit = span / tot, st = {}, slot = {};
  let a = -Math.PI / 2; c.groups.forEach(g => { g[2].forEach(i => { const w = wt(i) * unit; st[i] = [a, a + w]; slot[i] = a + unit / 2; a += w + gap; }); a += .05; });
  const pt = (t, r = R) => [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  let arcs = '', rib = '';
  c.links.forEach(([p, q]) => {
    const s1 = slot[p]; slot[p] += unit; const s2 = slot[q]; slot[q] += unit;
    const A = pt(s1), B = pt(s1 + unit * .9), C = pt(s2), D = pt(s2 + unit * .9), on = c.lit(p, q);
    rib += `<path d="M${f1(A[0])},${f1(A[1])} Q${cx},${cy} ${f1(D[0])},${f1(D[1])} L${f1(C[0])},${f1(C[1])} Q${cx},${cy} ${f1(B[0])},${f1(B[1])}Z" fill="${on ? PINK : c.col[p]}" opacity="${on ? .85 : c.hot ? .04 : .3}"/>`;
  });
  c.order.forEach(i => {
    const [s, t] = st[i], on = c.sel === i, [x1, y1] = pt(s, R + 4), [x2, y2] = pt(t, R + 4), [x3, y3] = pt(t, R + 24), [x4, y4] = pt(s, R + 24), lg = t - s > Math.PI ? 1 : 0;
    arcs += `<path data-hub="${esc(i)}" d="M${f1(x1)},${f1(y1)} A${R + 4},${R + 4} 0 ${lg} 1 ${f1(x2)},${f1(y2)} L${f1(x3)},${f1(y3)} A${R + 24},${R + 24} 0 ${lg} 0 ${f1(x4)},${f1(y4)}Z" fill="${on ? PINK : c.col[i]}" style="opacity:${c.dim(i)};cursor:pointer"/>`;
    const m = (s + t) / 2, [lx, ly] = pt(m, R + 30); arcs += c.radial(i, lx, ly, m, c.name[i], 19, 2);
  });
  return wrapSvg(W, W, rib + arcs, '', c.title);
};
function force(c, W, H, key) {
  if (cache[key]) return cache[key];
  const rnd = seeded(7), G = c.groups.length, cen = c.groups.map((g, k) => { const t = k / Math.max(1, G) * TAU; return G > 1 ? [W / 2 + Math.cos(t) * W * .27, H / 2 + Math.sin(t) * H * .27] : [W / 2, H / 2]; });
  const ids = c.order, P = Object.fromEntries(ids.map(i => [i, [cen[c.gi[i]][0] + (rnd() - .5) * 140, cen[c.gi[i]][1] + (rnd() - .5) * 140]]));
  const rep = 12000 * Math.max(1, 30 / Math.max(ids.length, 1));
  for (let it = 0; it < 320; it++) {
    const F = Object.fromEntries(ids.map(i => [i, [0, 0]]));
    for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
      const i = ids[x], j = ids[y], dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d2 = dx * dx + dy * dy + .01, d = Math.sqrt(d2), f = rep / d2;
      F[i][0] -= f * dx / d; F[i][1] -= f * dy / d; F[j][0] += f * dx / d; F[j][1] += f * dy / d;
    }
    c.links.forEach(([a, b]) => { const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1], d = Math.hypot(dx, dy) + .01, f = (d - 300) * .002; F[a][0] += f * dx / d; F[a][1] += f * dy / d; F[b][0] -= f * dx / d; F[b][1] -= f * dy / d; });
    ids.forEach(i => { const ce = cen[c.gi[i]]; F[i][0] += (ce[0] - P[i][0]) * .025; F[i][1] += (ce[1] - P[i][1]) * .025;
      P[i][0] = Math.min(W - 110, Math.max(110, P[i][0] + F[i][0] * .5)); P[i][1] = Math.min(H - 80, Math.max(80, P[i][1] + F[i][1] * .5)); });
  }
  return (cache[key] = P);
}
L.constellation = c => {
  const W = 1000, H = 1100, P = force(c, W, H, 'k:' + c.key), rnd = seeded(11);
  let b = starsBg(W, H, 320, 3);
  c.groups.forEach(([n, cc, g]) => { if (!g.length) return; const mx = g.reduce((s, i) => s + P[i][0], 0) / g.length, my = g.reduce((s, i) => s + P[i][1], 0) / g.length;
    b += `<circle cx="${f1(mx)}" cy="${f1(my)}" r="130" fill="${cc}" opacity=".14" filter="url(#lblur)"/>`; });
  c.links.forEach(([p, q]) => { if (c.gi[p] === c.gi[q] || c.lit(p, q) || c.deg[p] + c.deg[q] > 34)
    b += `<line x1="${f1(P[p][0])}" y1="${f1(P[p][1])}" x2="${f1(P[q][0])}" y2="${f1(P[q][1])}" ${c.eStyle(p, q, .35, '#BFD0FF', 1)}/>`; });
  c.order.forEach(i => { const [x, y] = P[i], r = 4 + c.deg[i] / 6; let dust = '';
    for (let k = 0; k < c.count(i); k++) { const t = rnd() * TAU, d = r + 10 + rnd() * 30; dust += `<circle cx="${f1(x + Math.cos(t) * d)}" cy="${f1(y + Math.sin(t) * d)}" r="1.3" fill="${c.col[i]}" opacity=".7"/>`; }
    b += `<g style="opacity:${c.dim(i)}">${dust}<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 5)}" fill="url(#lg${c.gi[i]})"/></g>` + c.node(i, x, y, r * .8).replace(`fill="${c.col[i]}"`, 'fill="#fff"') + c.text(i, x, y + r + 26, c.name[i], 20);
  });
  return wrapSvg(W, H, b, c.glows, c.title);
};
L.globe = c => {
  const W = 1000, cx = 500, cy = 500, R = 380, n = c.order.length, ga = Math.PI * (3 - Math.sqrt(5)), pts = {};
  c.order.forEach((i, k) => { const y = 1 - (k + .5) / n * 2, r = Math.sqrt(1 - y * y), t = k * ga; pts[i] = [Math.cos(t) * r, y, Math.sin(t) * r]; });
  if (c.sel && globeFor !== c.sel && pts[c.sel]) { const [x, , z] = pts[c.sel]; globeRot = Math.atan2(-x, z); globeFor = c.sel; }
  const rot = globeRot, proj = ([x, y, z]) => [cx + (x * Math.cos(rot) + z * Math.sin(rot)) * R, cy - y * R, -x * Math.sin(rot) + z * Math.cos(rot)];
  let b = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#0A1A33" stroke="#2B4A8A" stroke-width="2"/>`;
  for (let lat = -60; lat <= 60; lat += 30) { const ry = R * Math.cos(lat * Math.PI / 180); b += `<ellipse cx="${cx}" cy="${f1(cy - R * Math.sin(lat * Math.PI / 180))}" rx="${f1(ry)}" ry="${f1(ry * .18)}" fill="none" stroke="#2B4A8A" opacity=".6"/>`; }
  for (let lon = 0; lon < 180; lon += 30) b += `<ellipse cx="${cx}" cy="${cy}" rx="${f1(Math.abs(R * Math.cos(lon * Math.PI / 180 + rot)))}" ry="${R}" fill="none" stroke="#2B4A8A" opacity=".6"/>`;
  const slerp = (p, q, t) => { const d = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))); if (d < 1e-6) return p; const s = Math.sin(d); return p.map((v, k) => (Math.sin((1 - t) * d) * v + Math.sin(t * d) * q[k]) / s); };
  c.links.forEach(([p, q]) => { const seg = []; for (let t = 0; t <= 16; t++) seg.push(proj(slerp(pts[p], pts[q], t / 16)));
    const front = seg.filter(s => s[2] > 0).length > 8, on = c.lit(p, q);
    b += `<path d="M${seg.map(s => f1(s[0]) + ',' + f1(s[1])).join(' L')}" fill="none" ${on ? `stroke="${PINK}" stroke-width="3" opacity="${front ? .95 : .4}"` : `stroke="${c.col[p]}" stroke-width="${front ? 1.4 : .8}" opacity="${c.hot ? .04 : front ? .45 : .08}"`}/>`; });
  Object.entries(pts).sort((A, B) => proj(A[1])[2] - proj(B[1])[2]).forEach(([i, p]) => { const [x, y, z] = proj(p), front = z > 0, r = (5 + c.deg[i] / 6) * (front ? 1 : .7);
    b += front ? c.node(i, x, y, r) + c.text(i, x + r + 8, y + 7, c.name[i], 22, 'start') : `<circle data-hub="${esc(i)}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${c.col[i]}" opacity=".28"/>`; });
  if (!c.preview) b += `<g data-spin="-1" style="cursor:pointer"><circle cx="70" cy="${cy}" r="40" fill="#13284D" stroke="#2B4A8A"/><text x="70" y="${cy + 12}" text-anchor="middle" font-size="36" fill="${INK}">‹</text></g><g data-spin="1" style="cursor:pointer"><circle cx="${W - 70}" cy="${cy}" r="40" fill="#13284D" stroke="#2B4A8A"/><text x="${W - 70}" y="${cy + 12}" text-anchor="middle" font-size="36" fill="${INK}">›</text></g>`;
  if (!c.preview) b += `<text x="${cx}" y="${W - 40}" text-anchor="middle" font-size="22" fill="#8FA3D9" style="font-family:'Space Mono',monospace">Tap ‹ › to spin the globe</text>`;
  return wrapSvg(W, W, b, '', c.title);
};
L.orbits = c => {
  const W = 1100, cx = 550, cy = 550, gs = c.groups.map((g, k) => k).filter(k => c.groups[k][2].length);
  const rings = []; gs.sort((a, b) => c.groups[a][2].length - c.groups[b][2].length).forEach(k => { const ids = c.groups[k][2];
    for (let s = 0; s < ids.length; s += 10) rings.push([k, ids.slice(s, s + 10)]); });
  const n = rings.length, r0 = n > 1 ? 120 : 280, step = n > 1 ? (460 - r0) / (n - 1) : 0, P = {};
  let b = starsBg(W, W, 220, 4);
  rings.forEach(([k, ids], ri) => { const r = r0 + ri * step, cc = c.groups[k][1];
    b += `<circle cx="${cx}" cy="${cy}" r="${f1(r)}" fill="none" stroke="${cc}" stroke-opacity=".4" stroke-width="1.5" stroke-dasharray="3 7"/>`;
    ids.forEach((i, j) => { const t = -Math.PI / 2 + (j + ri * .37) / ids.length * TAU; P[i] = [cx + r * Math.cos(t), cy + r * Math.sin(t)]; }); });
  c.links.forEach(([p, q]) => { b += `<line x1="${f1(P[p][0])}" y1="${f1(P[p][1])}" x2="${f1(P[q][0])}" y2="${f1(P[q][1])}" ${c.eStyle(p, q, .14, '#7FA2FF', 1)}/>`; });
  b += c.center ? `<circle cx="${cx}" cy="${cy}" r="80" fill="#FFD166" opacity=".12"/>` + you(c, cx, cy, 48, '#FFD166', '#0A1A33') : '';
  let top = '';
  c.order.forEach(i => { const [x, y] = P[i], r = 7 + Math.min(c.count(i), 40) / 3.5, m = Math.min(c.count(i), 12); let moons = '';
    for (let k = 0; k < m; k++) { const t = k / m * TAU; moons += `<circle cx="${f1(x + Math.cos(t) * (r + 7))}" cy="${f1(y + Math.sin(t) * (r + 7))}" r="1.8" fill="${c.col[i]}" opacity=".85"/>`; }
    b += c.node(i, x, y, r, moons); top += c.text(i, x, y - r - 14, c.name[i], 21); });
  return wrapSvg(W, W, b + top, '', c.title);
};
L.sunburst = c => {
  const W = 1000, cx = 500, cy = 500, wt = i => Math.max(1, c.count(i)), tot = c.order.reduce((s, i) => s + wt(i), 0);
  const arc = (r0, r1, a0, a1, fill, op, attrs = '') => { const lg = a1 - a0 > Math.PI ? 1 : 0, p = (r, a) => f1(cx + r * Math.cos(a)) + ',' + f1(cy + r * Math.sin(a));
    return `<path ${attrs} d="M${p(r1, a0)} A${r1},${r1} 0 ${lg} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0},${r0} 0 ${lg} 0 ${p(r0, a0)}Z" fill="${fill}" fill-opacity="${op}" stroke="${BG}" stroke-width="1.5"/>`; };
  let b = '', a = -Math.PI / 2;
  c.groups.forEach(([n, cc, ids]) => { if (!ids.length) return; const ts = ids.reduce((s, i) => s + wt(i), 0) / tot * TAU;
    b += arc(80, 160, a, a + ts, cc, .9); let aa = a;
    ids.forEach(i => { const s = wt(i) / tot * TAU, on = c.sel === i, col = on ? PINK : cc;
      b += `<g data-hub="${esc(i)}" style="opacity:${c.dim(i)};cursor:pointer">` + arc(165, 330, aa, aa + s, col, on ? .9 : .55);
      const k = c.count(i); for (let j = 0; j < k; j++) b += arc(336, 350 + (j % 3) * 9, aa + s * j / k, aa + s * (j + 1) / k, col, .4);
      b += '</g>'; const m = aa + s / 2; if (s > .05) b += c.radial(i, cx + 172 * Math.cos(m), cy + 172 * Math.sin(m), m, c.name[i], 18, 2); aa += s; });
    a += ts; });
  b += `<circle cx="${cx}" cy="${cy}" r="74" fill="#13284D"/>` + (c.center ? `<text x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="26" font-weight="700" fill="${INK}" style="font-family:'Space Mono',monospace">${esc(c.center)}</text>` : '');
  return wrapSvg(W, W, b, '', c.title);
};
L.bubbles = c => {
  const W = 1100, cx = 550, cy = 550, G = c.groups.filter(g => g[2].length), P = {}, Cn = new Map(); let b = '', top = '';
  const Rg = g => Math.min(200, 70 + g[2].length * 13);
  G.forEach((g, k) => { const t = -Math.PI / 2 + k / G.length * TAU, d = G.length > 1 ? 340 : 0, tx = cx + d * Math.cos(t), ty = cy + d * Math.sin(t), R = G.length > 1 ? Rg(g) : 420;
    Cn.set(g, [tx, ty, R]); g[2].forEach((i, j) => { const n = g[2].length, u = j / n * TAU - Math.PI / 2, rr = n === 1 ? 0 : R * .58; P[i] = [tx + rr * Math.cos(u), ty + rr * Math.sin(u)]; }); });
  c.links.forEach(([p, q]) => { if (c.gi[p] === c.gi[q] && !c.lit(p, q)) return; const [x1, y1] = P[p], [x2, y2] = P[q];
    b += `<path d="M${f1(x1)},${f1(y1)} Q${cx},${cy} ${f1(x2)},${f1(y2)}" fill="none" ${c.eStyle(p, q, .14, c.col[p], 1.2)}/>`; });
  G.forEach(g => { const [tx, ty, R] = Cn.get(g); b += `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="${R}" fill="${g[1]}" fill-opacity=".08" stroke="${g[1]}" stroke-opacity=".6" stroke-width="2"/>`;
    if (G.length > 1) top += `<text x="${f1(tx)}" y="${f1(ty - R - 12)}" text-anchor="middle" font-size="21" font-weight="700" fill="${g[1]}" style="font-family:'Space Mono',monospace">${esc(g[0])}</text>`; });
  c.order.forEach(i => { const [x, y] = P[i], r = 10 + Math.min(c.count(i), 40) / 2; b += c.node(i, x, y, r); top += c.text(i, x, y + r + 22, c.name[i], 18); });
  b += c.center ? you(c, cx, cy, 40, '#13284D', INK) : '';
  return wrapSvg(W, W, b + top, '', c.title);
};
L.arcs = c => {
  const W = 1000, H = 960, base = 560, n = c.order.length, X = {}; c.order.forEach((i, k) => { X[i] = 50 + k * (900 / Math.max(1, n - 1)); });
  let b = '', lb = '';
  c.links.forEach(([p, q]) => { const [a, d] = [X[p], X[q]].sort((u, v) => u - v), r = (d - a) / 2;
    b += `<path d="M${f1(a)},${base} A${f1(r)},${f1(Math.min(r, 520))} 0 0 1 ${f1(d)},${base}" fill="none" ${c.eStyle(p, q, .3, c.col[p], 1.4)}/>`; });
  c.order.forEach(i => { const r = 5 + c.deg[i] / 6; lb += c.node(i, X[i], base, r) + c.text(i, X[i] - 6, base + 24, c.name[i], 19, 'start', 62); });
  return wrapSvg(W, H, b + lb, '', c.title);
};
L.grid = c => {
  const n = c.order.length, Lm = 230, W = 1000, cell = (W - Lm - 20) / Math.max(1, n), H = Lm + n * cell + 20, fs = Math.min(19, cell * .8);
  const S = new Set(c.links.map(l => [l[0], l[1]].sort().join('|'))); let b = '';
  c.order.forEach((i, r) => {
    b += c.text(i, Lm - 10, Lm + r * cell + cell * .72, c.name[i], fs, 'end') + c.text(i, Lm + r * cell + cell * .7, Lm - 10, c.name[i], fs, 'start', -62);
    c.order.forEach((j, k) => { const on = S.has([i, j].sort().join('|')), lit = on && c.sel && (i === c.sel || j === c.sel), same = c.gi[i] === c.gi[j];
      b += `<rect data-hub="${esc(i)}" x="${f1(Lm + k * cell)}" y="${f1(Lm + r * cell)}" width="${f1(cell - 2)}" height="${f1(cell - 2)}" rx="3" fill="${lit ? PINK : on ? c.col[i] : same ? '#13284D' : '#0A1A33'}" style="opacity:${on && c.hot && !lit ? .25 : 1}"/>`; });
  });
  return wrapSvg(W, H, b, '', c.title);
};
L.galaxy = c => {
  const W = 1100, cx = 550, cy = 550, G = c.groups.length || 1, rnd = seeded(9), sp = 1.05; let b = starsBg(W, W, 260, 8);
  for (let k = 0; k < 1300; k++) { const arm = k % G, t = rnd() * 3.4, r = 40 + t * 135, a = arm / G * TAU + t * sp + (rnd() - .5) * .35;
    b += `<circle cx="${f1(cx + r * Math.cos(a))}" cy="${f1(cy + r * Math.sin(a))}" r="${(rnd() * 1.5 + .4).toFixed(2)}" fill="${c.groups[arm][1]}" opacity="${(rnd() * .45 + .1).toFixed(2)}"/>`; }
  b += `<circle cx="${cx}" cy="${cy}" r="90" fill="#FFF4D6" opacity=".18" filter="url(#lblur)"/><circle cx="${cx}" cy="${cy}" r="20" fill="#FFF4D6"/>` + (c.center ? `<text x="${cx}" y="${cy + 50}" text-anchor="middle" font-size="22" fill="${INK}" style="font-family:'Space Mono',monospace">${esc(c.center)}</text>` : '');
  const P = {}; c.groups.forEach(([n, cc, ids], arm) => ids.forEach((i, j) => { const t = ids.length > 1 ? .55 + j * (2.6 / (ids.length - 1)) : 1.6, r = 40 + t * 135, a = arm / G * TAU + t * sp; P[i] = [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
  c.links.forEach(([p, q]) => { b += `<line x1="${f1(P[p][0])}" y1="${f1(P[p][1])}" x2="${f1(P[q][0])}" y2="${f1(P[q][1])}" ${c.eStyle(p, q, .1, '#BFD0FF', .8)}/>`; });
  let top = '';
  c.order.forEach(i => { const [x, y] = P[i], r = 4 + c.deg[i] / 7;
    b += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 4)}" fill="url(#lg${c.gi[i]})" style="opacity:${c.dim(i)}"/>` + c.node(i, x, y, r * .8).replace(`fill="${c.col[i]}"`, 'fill="#fff"');
    top += c.text(i, x, y - r - 12, c.name[i], 19); });
  return wrapSvg(W, W, b + top, c.glows, c.title);
};

window.CN_LAYOUTS = {
  list: LIST,
  draw(id, ctx) {
    if (!L[id] || ctx.areas.length < 2) return null;
    return L[id](prep(ctx));
  },
  spin(d, sel) { globeRot += d * Math.PI / 5; globeFor = sel || null; }
};
})();
