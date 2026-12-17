/* Gothic chain: generator.  No DOM in this file.
   1. grid    Townscaper's irregular quad grid: hexagon of triangles, random pairing into quads,
              subdivision of every face into quads, relaxation towards squares.
   2. chain   a path of quads, each sharing one edge with the next and touching no other.
   3. bay     the sexpartite bay fitted to one quad: piers at the corners and at the middle of the
              two wall edges, one keystone, every rib a circular arc in its own vertical plane. */
(function (root) {
'use strict';
function rng(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
const ek = (u, v) => u < v ? u + '_' + v : v + '_' + u;

// ------------------------------------------------------------------ 1. grid
function makeGrid(n, seed, a) {
  const R = rng(seed), vid = new Map(), pos = [];
  const V = (q, r) => { const k = q + ',' + r; if (!vid.has(k)) { vid.set(k, pos.length); pos.push([a * (q + r / 2), a * r * Math.sqrt(3) / 2]); } return vid.get(k); };
  const inside = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= n;
  const tris = [];
  for (let q = -n; q <= n; q++) for (let r = -n; r <= n; r++) {
    if (inside(q, r) && inside(q + 1, r) && inside(q, r + 1)) tris.push([V(q, r), V(q + 1, r), V(q, r + 1)]);
    if (inside(q + 1, r) && inside(q + 1, r + 1) && inside(q, r + 1)) tris.push([V(q + 1, r), V(q + 1, r + 1), V(q, r + 1)]);
  }
  // random removal of edges: each removed edge fuses two triangles into one quad
  const em = new Map();
  tris.forEach((t, ti) => { for (let i = 0; i < 3; i++) { const k = ek(t[i], t[(i + 1) % 3]); if (!em.has(k)) em.set(k, []); em.get(k).push([ti, i]); } });
  const inner = [...em.values()].filter(x => x.length === 2);
  for (let i = inner.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [inner[i], inner[j]] = [inner[j], inner[i]]; }
  const used = new Uint8Array(tris.length), faces = [];
  for (const [[t1, i1], [t2]] of inner) {
    if (used[t1] || used[t2]) continue;
    used[t1] = used[t2] = 1;
    const T = tris[t1], u = T[i1], v = T[(i1 + 1) % 3], w1 = T[(i1 + 2) % 3], w2 = tris[t2].find(x => x !== u && x !== v);
    faces.push([w1, u, w2, v]);
  }
  const nTri = tris.filter((t, i) => !used[i]).length;
  tris.forEach((t, i) => { if (!used[i]) faces.push(t); });
  // subdivision: a face with m sides gives m quads (corner, edge middle, centre, edge middle)
  const mids = new Map(), quads = [];
  const mid = (u, v) => { const k = ek(u, v); if (!mids.has(k)) { mids.set(k, pos.length); pos.push([(pos[u][0] + pos[v][0]) / 2, (pos[u][1] + pos[v][1]) / 2]); } return mids.get(k); };
  for (const f of faces) {
    const m = f.length, c = pos.length;
    pos.push([f.reduce((s, v) => s + pos[v][0], 0) / m, f.reduce((s, v) => s + pos[v][1], 0) / m]);
    for (let i = 0; i < m; i++) quads.push([f[i], mid(f[i], f[(i + 1) % m]), c, mid(f[(i + m - 1) % m], f[i])]);
  }
  const qe = new Map();
  quads.forEach((q, qi) => { for (let i = 0; i < 4; i++) { const k = ek(q[i], q[(i + 1) % 4]); if (!qe.has(k)) qe.set(k, []); qe.get(k).push(qi); } });
  const adj = quads.map((q, qi) => q.map((v, i) => { const l = qe.get(ek(v, q[(i + 1) % 4])); return l.length === 2 ? (l[0] === qi ? l[1] : l[0]) : -1; }));
  const fixed = new Uint8Array(pos.length);
  for (const [k, l] of qe) if (l.length === 1) k.split('_').forEach(v => { fixed[+v] = 1; });
  // relaxation: every quad pulls its corners towards the square that fits it best
  function relax(iters, free = 0.8) {
    const P = pos.map(p => p.slice());
    let area = 0;
    for (const q of quads) for (let i = 0; i < 4; i++) { const a0 = P[q[i]], b0 = P[q[(i + 1) % 4]]; area += (a0[0] * b0[1] - b0[0] * a0[1]) / 2; }
    const r0 = Math.sqrt(area / quads.length / 2);
    const F = new Float64Array(2 * P.length), C = new Uint16Array(P.length);
    for (let it = 0; it < iters; it++) {
      F.fill(0); C.fill(0);
      for (const q of quads) {
        const cx = (P[q[0]][0] + P[q[1]][0] + P[q[2]][0] + P[q[3]][0]) / 4, cy = (P[q[0]][1] + P[q[1]][1] + P[q[2]][1] + P[q[3]][1]) / 4;
        let ax = 0, ay = 0;
        for (let i = 0; i < 4; i++) { let x = P[q[i]][0] - cx, y = P[q[i]][1] - cy; for (let k = 0; k < i; k++) [x, y] = [y, -x]; ax += x / 4; ay += y / 4; }
        const l = Math.hypot(ax, ay) || 1, s = (0.5 * l + 0.5 * r0) / l;
        ax *= s; ay *= s;
        for (let i = 0; i < 4; i++) { const v = q[i]; F[2 * v] += cx + ax - P[v][0]; F[2 * v + 1] += cy + ay - P[v][1]; C[v]++; [ax, ay] = [-ay, ax]; }
      }
      for (let v = 0; v < P.length; v++) { const w = fixed[v] ? free : 0.8; P[v][0] += w * F[2 * v] / C[v]; P[v][1] += w * F[2 * v + 1] / C[v]; }
    }
    return P;
  }
  return {quads, adj, fixed, relax, nTri, nFused: faces.length - nTri, a};
}

// ------------------------------------------------------------------ 2. chain
function canAdd(g, chain, q) {
  if (q < 0 || chain.includes(q)) return false;
  if (!chain.length) return true;
  const last = chain[chain.length - 1];
  if (!g.adj[last].includes(q)) return false;
  for (const c of chain) if (c !== last && g.adj[c].includes(q)) return false;
  return true;
}
function straight(g, chain) {            // leave the last quad by the edge opposite the one we came in by
  const n = chain.length, last = chain[n - 1];
  return g.adj[last][(g.adj[last].indexOf(chain[n - 2]) + 2) % 4];
}
function followChord(g, chain, max) {
  let best = chain.slice();
  const run = c => { while (c.length < max && c.length >= 2) { const q = straight(g, c); if (!canAdd(g, c, q)) break; c.push(q); } return c; };
  if (chain.length >= 2) return run(chain.slice());
  if (chain.length === 1) for (const q of g.adj[chain[0]]) if (q >= 0) { const c = run([chain[0], q]); if (c.length > best.length) best = c; }
  return best;
}
function randomChain(g, R, len) {
  let best = [];
  for (let t = 0; t < 60 && best.length < len; t++) {
    const c = [Math.floor(R() * g.quads.length)];
    while (c.length < len) {
      const last = c[c.length - 1];
      let opts = g.adj[last].filter(q => canAdd(g, c, q));
      if (!opts.length) break;
      const s = c.length >= 2 ? straight(g, c) : -1;
      c.push(opts.includes(s) && R() < 0.62 ? s : opts[Math.floor(R() * opts.length)]);
    }
    if (c.length > best.length) best = c;
  }
  return best;
}

// ------------------------------------------------------------------ 3. bay
class Rib {             // arc in the vertical plane from pier A towards B: plan run L, rise H above a stilt sig
  constructor(A, B, L, H, sig, z0) {
    const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.hypot(dx, dy) || 1;
    this.A = A; this.e = [dx / d, dy / d]; this.L = L; this.H = H; this.sig = sig; this.z0 = z0;
    this.W = 0; this.Wx = 0;          // weight carried to the springing, and its moment about it
    this.r = (L * L + H * H) / (2 * L); this.phim = Math.asin(Math.min(1, H / this.r)); this.len = sig + this.r * this.phim;
  }
  lz(s) { if (s <= this.sig) return [0, s, 0, 1]; const ph = Math.min(this.phim, (s - this.sig) / this.r); return [this.r * (1 - Math.cos(ph)), this.sig + this.r * Math.sin(ph), Math.sin(ph), Math.cos(ph)]; }
  sOfZ(z) { return z <= this.sig ? Math.max(0, z) : this.sig + this.r * Math.asin(Math.min(1, (z - this.sig) / this.r)); }
  atZ(z) { const a = this.lz(this.sOfZ(z)); return [this.A[0] + a[0] * this.e[0], this.A[1] + a[0] * this.e[1], this.z0 + a[1]]; }
  frame(s) { const [l, z, tl, tz] = this.lz(s), e = this.e; return {P: [this.A[0] + l * e[0], this.A[1] + l * e[1], this.z0 + z], m: [tz * e[0], tz * e[1], -tl], n: [-e[1], e[0], 0]}; }
}
function ngon(n, D, sc) { const rc = sc * D / (2 * Math.cos(Math.PI / n)), o = []; for (let k = 0; k < n; k++) { const a = Math.PI / n + 2 * Math.PI * k / n; o.push([rc * Math.cos(a), rc * Math.sin(a)]); } return o; }
const TUBE = {};
function tube(n, rings) { const id = n + '/' + rings; if (TUBE[id]) return TUBE[id]; const t = [];
  for (let r = 0; r < rings - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; t.push(a, b, b + n, a, b + n, a + n); }
  const off = (rings - 1) * n; for (let i = 1; i < n - 1; i++) t.push(0, i + 1, i, off, off + i, off + i + 1);
  return TUBE[id] = t; }
const HEX = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function keystone(c) {                   // where the diagonals cross; the centre if the quad is too skew
  const [a, b, d, e] = c, ux = d[0] - a[0], uy = d[1] - a[1], vx = e[0] - b[0], vy = e[1] - b[1], den = ux * vy - uy * vx;
  if (Math.abs(den) > 1e-9) { const t = ((b[0] - a[0]) * vy - (b[1] - a[1]) * vx) / den, s = ((b[0] - a[0]) * uy - (b[1] - a[1]) * ux) / den;
    if (t > 0.2 && t < 0.8 && s > 0.2 && s < 0.8) return [a[0] + t * ux, a[1] + t * uy]; }
  return [(a[0] + b[0] + d[0] + e[0]) / 4, (a[1] + b[1] + d[1] + e[1]) / 4];
}

function heights(g, P, prm) {            // one crown height and one set of course levels for the whole grid
  let H = 0, wmax = 0;
  for (const q of g.quads) { const c = q.map(v => P[v]), K = keystone(c);
    for (let i = 0; i < 4; i++) { const e = dist(c[i], c[(i + 1) % 4]); H = Math.max(H, dist(c[i], K), e / 2); wmax = Math.max(wmax, e / 4); } }
  const nc = Math.max(8, Math.round(H * Math.PI / 2 / prm.course)), zs = [];
  for (let k = 0; k <= nc; k++) zs.push(H * Math.sin(k * Math.PI / (2 * nc)));
  zs[nc] = H;
  let ks = 1;
  for (let k = 1; k < nc - 3; k++) if (zs[k] <= H - wmax - 0.02 && Math.abs(zs[k] - 0.42 * H) < Math.abs(zs[ks] - 0.42 * H)) ks = k;
  return {H, zs, ks, sig: zs[ks]};
}

function buildChain(g, P, chain, prm) {
  const hh = heights(g, P, prm), {H, zs, ks, sig} = hh, z0 = prm.pierH, D = prm.D, ns = prm.ns;
  const B = {pier: [], rib: [], web: [], wall: [], frame: [], butt: [], roof: []}, seen = new Set(), plan = [];
  const TRC = root.TR, windows = {}, gam = prm.gamma || 22, PF = new Map(), bnd = new Map();
  const load = (rib, w, s) => { rib.W += w; rib.Wx += w * rib.lz(s)[0]; };
  const Ap = ns / 2 * Math.pow(0.97 * D / (2 * Math.cos(Math.PI / ns)), 2) * Math.sin(2 * Math.PI / ns);
  let keyRes = 0, apses = 0; const solids = [];
  const push = (grp, v, t, o) => B[grp].push({v, t, o});
  const W = ngon(ns, D, 0.97), ztop = z0 + H + prm.tWeb + 0.45;
  let ribMin = 1e9, ribMax = 0, angMin = 180, angMax = 0;

  function prism(poly, za, zb, grp, o) { const v = []; for (const z of [za, zb]) for (const p of poly) v.push(p[0], p[1], z); push(grp, v, tube(poly.length, 2), o); }
  function sweep(rib, s0, o) {            // voussoirs; the section is the pier polygon and coincides with it at the springing
    const f0 = rib.frame(0), a = W.map(w => w[0] * f0.n[0] + w[1] * f0.n[1]), b = W.map(w => w[0] * f0.m[0] + w[1] * f0.m[1]);
    const s1 = rib.len, nv = Math.max(2, Math.round((s1 - s0) / prm.vouss));
    for (let k = 0; k < nv; k++) { const v = [];
      for (const f of [k, k + 0.5, k + 1]) { const fr = rib.frame(s0 + (s1 - s0) * f / nv);
        for (let i = 0; i < ns; i++) v.push(fr.P[0] + a[i] * fr.n[0] + b[i] * fr.m[0], fr.P[1] + a[i] * fr.n[1] + b[i] * fr.m[1], fr.P[2] + b[i] * fr.m[2]); }
      load(rib, gam * Ap * (s1 - s0) / nv, s0 + (s1 - s0) * (k + 0.5) / nv);
      push('rib', v, tube(ns, 3), o + rib.lz(s0 + (s1 - s0) * (k + 0.5) / nv)[1]); }
  }
  function wall(ra, rb) {                 // masonry over a wall arch, up to the wall head
    const tw = 0.6 * D / 2, nn = ra.frame(0).n, nx = nn[0] * tw, ny = nn[1] * tw, pts = [];
    for (let j = 0; j <= 9; j++) pts.push(ra.frame(ra.sig + (ra.len - ra.sig) * j / 9).P);
    for (let j = 8; j >= 0; j--) pts.push(rb.frame(rb.sig + (rb.len - rb.sig) * j / 9).P);
    const v = [], t = [], m = pts.length;
    for (const p of pts) v.push(p[0] + nx, p[1] + ny, p[2], p[0] - nx, p[1] - ny, p[2], p[0] + nx, p[1] + ny, ztop, p[0] - nx, p[1] - ny, ztop);
    for (let j = 0; j < m - 1; j++) { const a = 4 * j, b = a + 4; t.push(a, b, b + 2, a, b + 2, a + 2, a + 1, b + 3, b + 1, a + 1, a + 3, b + 3, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3, a, b + 1, b, a, a + 1, b + 1); }
    const e = 4 * (m - 1); t.push(0, 2, 3, 0, 3, 1, e, e + 3, e + 2, e, e + 1, e + 3);
    push('wall', v, t, 300);
    for (const rb2 of [ra, rb]) for (let j = 0; j < 9; j++) { const sa = rb2.sig + (rb2.len - rb2.sig) * j / 9, sb = rb2.sig + (rb2.len - rb2.sig) * (j + 1) / 9, a = rb2.lz(sa), b = rb2.lz(sb);
      load(rb2, gam * 2 * tw * (b[0] - a[0]) * (ztop - z0 - (a[1] + b[1]) / 2), (sa + sb) / 2); }
  }
  function frame(ra, A, Bp) {             // sill wall and bar tracery in the opening under a wall arch
    const L = ra.L, a = L - 0.485 * D;
    if (!TRC || prm.tracery === 'none' || a < 0.45) return;
    let kind = prm.tracery === 'auto' || !prm.tracery ? TRC.auto(a) : prm.tracery;
    if (kind === 'B' && a < 1.5) kind = 'A';
    if (kind !== 'L' && a < 0.8) kind = 'L';
    const w = Math.max(0.09, Math.min(0.15, 0.09 * a)), zs0 = z0 + sig, sill = Math.min(1.1, zs0 - 1);
    const T = TRC.build(kind, {cx: 0, s: 0, b: a - w / 2, e: ra.r - L, bot: sill - zs0}, w);
    const ex = ra.e, nn = ra.frame(0).n, mx = (A[0] + Bp[0]) / 2, my = (A[1] + Bp[1]) / 2;
    const W3 = (x, y, off) => [mx + x * ex[0] + off * nn[0], my + x * ex[1] + off * nn[1], zs0 + y];
    for (const s of T.strokes) {
      const pts = [], dz = (s.o === 1 ? 0.2 : s.o === 2 ? 0.15 : 0.1) / 2, hw = s.w / 2;
      if (s.k === 'l') { const dx = s.x1 - s.x0, dy = s.y1 - s.y0, l = Math.hypot(dx, dy); pts.push([s.x0, s.y0, -dy / l, dx / l], [s.x1, s.y1, -dy / l, dx / l]); }
      else { const n = Math.max(2, Math.ceil(Math.abs(s.a1 - s.a0) / 0.17)); for (let i = 0; i <= n; i++) { const t = s.a0 + (s.a1 - s.a0) * i / n, c = Math.cos(t), sn = Math.sin(t); pts.push([s.cx + s.r * c, s.cy + s.r * sn, c, sn]); } }
      const v = [], t = [];
      for (const [x, y, nx, ny] of pts) for (const [sg, off] of [[-1, dz], [1, dz], [1, -dz], [-1, -dz]]) v.push(...W3(x + sg * hw * nx, y + sg * hw * ny, off));
      for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 4; k++) { const p = 4 * i + k, q = 4 * i + (k + 1) % 4; t.push(p, q, q + 4, p, q + 4, p + 4); }
      const e = 4 * (pts.length - 1); t.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3);
      push('frame', v, t, 400 + s.o);
    }
    const sv = []; for (const z of [0, sill]) for (const [x, off] of [[-L, -0.3 * D], [L, -0.3 * D], [L, 0.3 * D], [-L, 0.3 * D]]) sv.push(...W3(x, z - zs0, off));
    push('wall', sv, HEX, 299);
    windows[kind] = (windows[kind] || 0) + 1;
  }
  function cell(La, Rb, k0) {             // ruled web between two ribs that spring from the same pier
    const zc = zs.slice(k0), K = zc.length - 1, cam = prm.camber;
    const a = zc.map(z => La.atZ(z)), b = zc.map(z => Rb.atZ(z)), len = a.map((p, k) => dist(p, b[k]));
    const S = (u, k) => [a[k][0] + u * (b[k][0] - a[k][0]), a[k][1] + u * (b[k][1] - a[k][1]), a[k][2] + cam * len[k] * 4 * u * (1 - u)];
    const N = (u, k) => { const su = [b[k][0] - a[k][0], b[k][1] - a[k][1], cam * len[k] * 4 * (1 - 2 * u)], p1 = S(u, Math.min(K, k + 1)), p0 = S(u, Math.max(0, k - 1));
      const st = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], n = [su[1] * st[2] - su[2] * st[1], su[2] * st[0] - su[0] * st[2], su[0] * st[1] - su[1] * st[0]], l = Math.hypot(n[0], n[1], n[2]);
      return l < 1e-12 ? [0, 0, 1] : [n[0] / l, n[1] / l, n[2] / l]; };
    const sign = N(0.5, K)[2] < 0 ? -1 : 1, t = prm.tWeb * sign;
    for (let k = 0; k < K; k++) {
      if (Math.min(len[k], len[k + 1]) < 0.22) continue;        // solid springer zone
      const nb = Math.max(1, Math.round(0.5 * (len[k] + len[k + 1]) / prm.brick)), us = [];
      if ((k + k0) % 2 === 0) for (let i = 0; i <= nb; i++) us.push(i / nb); else { us.push(0); for (let i = 0; i < nb; i++) us.push((i + 0.5) / nb); us.push(1); }
      for (let i = 0; i < us.length - 1; i++) { const cs = [[us[i], k], [us[i + 1], k], [us[i + 1], k + 1], [us[i], k + 1]], v = [], ex = [];
        for (const [u, kk] of cs) { const p = S(u, kk), n = N(u, kk); v.push(p[0], p[1], p[2]); ex.push(p[0] + t * n[0], p[1] + t * n[1], p[2] + t * n[2]); }
        const ar = 0.5 * Math.abs((v[6] - v[0]) * (v[10] - v[4]) - (v[7] - v[1]) * (v[9] - v[3])) + 0.5 * Math.hypot(v[8] - v[2], 0) * Math.hypot(v[3] - v[0], v[4] - v[1]);
        const wt = gam * prm.tWeb * ar / 2, zm = (zc[k] + zc[k + 1]) / 2; load(La, wt, La.sOfZ(zm)); load(Rb, wt, Rb.sOfZ(zm));
        push('web', v.concat(ex), HEX, 200 + zc[k + 1] + 1e-4 * us[i]); }
    }
  }


  // ---- buttresses: one per pier of the outline, set on the bisector of the walls, sized by the thrust
  function buttresses() {
    const BW = Math.max(0.8, 1.7 * D), zs0 = z0 + sig, list = [];
    const inChain = (x, y) => solids.some(c => { for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 1e-9) return false; } return true; });
    for (const [key, pf] of PF) {
      const bd = bnd.get(key), b = {key, p: pf.p, mid: pf.mid, t: 0, req: 0, bw: BW, status: ''};
      let tx = 0, ty = 0, V = 0;
      for (const f of pf.F) { tx += f.hx; ty += f.hy; V += f.v; }
      b.Wp = gam * (ns / 2 * Math.pow(D / (2 * Math.cos(Math.PI / ns)), 2) * Math.sin(2 * Math.PI / ns)) * zs0;
      b.T = [tx, ty]; b.Vr = V; b.V = V + b.Wp; list.push(b);
      if (!bd || bd.cnt !== 2) { b.status = 'pinch'; continue; }
      const nx = bd.in.n[0] + bd.out.n[0], ny = bd.in.n[1] + bd.out.n[1], nl = Math.hypot(nx, ny);
      b.d = [nx / nl, ny / nl];
      b.wedge = 180 + Math.atan2(bd.in.a[0] * bd.out.a[1] - bd.in.a[1] * bd.out.a[0], bd.in.a[0] * bd.out.a[0] + bd.in.a[1] * bd.out.a[1]) * 180 / Math.PI;
      b.Td = tx * b.d[0] + ty * b.d[1]; b.Tw = Math.abs(-tx * b.d[1] + ty * b.d[0]);
      let mz = 0; for (const f of pf.F) mz += (f.hx * b.d[0] + f.hy * b.d[1]) * f.z;
      b.zT = b.Td > 1e-6 ? mz / b.Td : z0;
      if (b.Td < 3) { b.status = 'none'; continue; }
      if (b.wedge < 100) { b.status = 'reentrant'; continue; }
      // smallest depth that keeps the resultant inside the middle third of the base
      const ok = t => { const r = resultant(b, t, 0); return r.x <= (4 * t - D) / 6; };
      let lo = 0.6, hi = 6;
      if (ok(lo)) hi = lo; else if (!ok(hi)) lo = hi; else for (let i = 0; i < 40; i++) { const mdl = (lo + hi) / 2; if (ok(mdl)) hi = mdl; else lo = mdl; }
      b.req = b.t = hi;
    }
    // placement: stay clear of the bays, then of each other (the stronger buttress keeps its depth)
    const rect = (b, t) => { const tx = -b.d[1] * b.bw / 2, ty = b.d[0] * b.bw / 2, x0 = b.p[0] + 0.3 * b.d[0], y0 = b.p[1] + 0.3 * b.d[1], x1 = b.p[0] + t * b.d[0], y1 = b.p[1] + t * b.d[1];
      return [[x0 - tx, y0 - ty], [x1 - tx, y1 - ty], [x1 + tx, y1 + ty], [x0 + tx, y0 + ty]]; };
    const hits = (b, t) => { for (let i = 1; i <= 8; i++) for (const u of [-0.5, 0, 0.5]) { const x = 0.45 + (t - 0.45) * i / 8;
      if (inChain(b.p[0] + x * b.d[0] - u * b.bw * b.d[1], b.p[1] + x * b.d[1] + u * b.bw * b.d[0])) return true; } return false; };
    const sat = (A, Bq) => { for (const R of [A, Bq]) for (let i = 0; i < 4; i++) { const ax = R[(i + 1) % 4][1] - R[i][1], ay = R[i][0] - R[(i + 1) % 4][0];
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of A) { const s = p[0] * ax + p[1] * ay; a0 = Math.min(a0, s); a1 = Math.max(a1, s); } for (const p of Bq) { const s = p[0] * ax + p[1] * ay; b0 = Math.min(b0, s); b1 = Math.max(b1, s); }
      if (a1 <= b0 + 1e-9 || b1 <= a0 + 1e-9) return false; } return true; };
    const placed = [];
    for (const b of list.filter(b => b.t > 0).sort((x, y) => y.Td - x.Td)) {
      while (b.t >= 0.6 && (hits(b, b.t) || placed.some(o => sat(rect(b, b.t), rect(o, o.t))))) b.t -= 0.1;
      if (b.t < 0.6) { b.t = 0; b.status = 'crowded'; continue; }
      b.status = b.t < b.req - 1e-6 ? 'clipped' : 'ok'; placed.push(b);
      const r = resultant(b, b.t, 0); b.xR = r.x; b.lim = (4 * b.t - D) / 6; b.Wb = r.Wb;
      // stone: three stages with weathered set-backs and a pinnacle on the last one
      const S = stages(b.t), tau = [-b.d[1], b.d[0]], Q = (x, z, sg) => [b.p[0] + x * b.d[0] + sg * BW / 2 * tau[0], b.p[1] + x * b.d[1] + sg * BW / 2 * tau[1], z];
      const quad = (pts, o) => { const v = []; for (const sg of [-1, 1]) for (const [x, z] of pts) v.push(...Q(x, z, sg)); push('butt', v, HEX, 50 + o); };
      for (let i = 0; i < S.z.length - 1; i++) if (S.z[i + 1] - S.z[i] > 1e-6) quad([[0, S.z[i]], [S.x[i], S.z[i]], [S.x[i + 1], S.z[i + 1]], [0, S.z[i + 1]]], S.z[i + 1]);
      const pw = S.pw, x1 = S.t3, x0 = x1 - pw, v = [];
      quad([[x0, S.h3], [x1, S.h3], [x1, S.h3 + 1.4], [x0, S.h3 + 1.4]], S.h3 + 1.4);
      for (const [x, sg] of [[x0, -1], [x1, -1], [x1, 1], [x0, 1]]) v.push(b.p[0] + x * b.d[0] + sg * pw / 2 * tau[0], b.p[1] + x * b.d[1] + sg * pw / 2 * tau[1], S.h3 + 1.4);
      v.push(b.p[0] + (x0 + x1) / 2 * b.d[0], b.p[1] + (x0 + x1) / 2 * b.d[1], S.h3 + 2.9);
      push('butt', v, [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4, 0, 2, 1, 0, 3, 2], 50 + S.h3 + 3);
    }
    return list;
  }
  // outline of a buttress of depth t: outer face x(z) through three stages, heights from the vault
  function stages(t) {
    const h3 = z0 + sig + 0.6, h1 = 0.42 * h3, h2 = 0.74 * h3, t2 = 0.72 * t, t3 = 0.46 * t, pw = Math.min(0.5, t3);
    const sl = Math.min(1.2, 0.8 * (h2 - h1) / (t - t2)), d1 = (t - t2) * sl, d2 = (t2 - t3) * sl;
    return {h3, t3, pw, z: [0, h1, h1 + d1, h2, h2 + d2, h3, h3, h3 + (t3 - pw) * 1.1 + 0.02], x: [t, t, t2, t2, t3, t3, t3 - pw, 0.02]};
  }
  // where the resultant of thrust and weights crosses the level y (x measured from the pier axis along the buttress)
  function resultant(b, t, y) {
    const S = stages(t), BW = b.bw, dz = 0.05;
    let W = 0, Mx = 0, Wb = 0;
    const xo = z => { for (let i = 0; i < S.z.length - 1; i++) if (z <= S.z[i + 1] && S.z[i + 1] > S.z[i]) return S.x[i] + (z - S.z[i]) / (S.z[i + 1] - S.z[i]) * (S.x[i + 1] - S.x[i]); return 0; };
    for (let z = y + dz / 2; z < S.z[7]; z += dz) { const x = xo(z), w = gam * BW * x * dz; W += w; Mx += w * x / 2; Wb += w; }
    if (y < S.h3) { const wp = gam * S.pw * S.pw * (1.4 + 0.5); W += wp; Mx += wp * (S.t3 - S.pw / 2); Wb += wp; }
    if (y < z0 + sig) W += b.Wp * (z0 + sig - y) / (z0 + sig);
    if (y < b.zT) { W += b.Vr; Mx += b.Td * (b.zT - y); }
    return {x: W > 0 ? Mx / W : 0, W, Wb};
  }
  // ---- roof: a level ridge over the keystones, steep slopes down to the wall heads, a gable on an open end
  let hw = 0, nh = 0;
  chain.forEach((qi, ci) => { const q = g.quads[qi]; g.adj[qi].forEach((nb, i) => { if (nb >= 0 && nb === chain[ci + 1]) { hw += dist(P[q[i]], P[q[(i + 1) % 4]]) / 2; nh++; } }); });
  if (!nh && chain.length) { const q = g.quads[chain[0]]; hw = (dist(P[q[0]], P[q[1]]) + dist(P[q[2]], P[q[3]])) / 4; nh = 1; }
  const roofOn = prm.roof && prm.roof !== 'none', zr = ztop + Math.tan((prm.pitch || 68) * Math.PI / 180) * (nh ? hw / nh : 3.5), Ks = [];
  function slope(e0, e1, r0, r1) {        // one roof face, eave edge e0-e1 up to ridge edge r0-r1, cut into slate bands
    const N = 14, at = (e, r, t) => [e[0] + t * (r[0] - e[0]), e[1] + t * (r[1] - e[1]), ztop + 0.05 + t * (zr - ztop - 0.05)];
    for (let k = 0; k < N; k++) push('roof', [...at(e0, r0, k / N), ...at(e1, r1, k / N), ...at(e1, r1, (k + 1) / N), ...at(e0, r0, (k + 1) / N)], [0, 1, 2, 0, 2, 3], 500 + k);
  }
  function roofBay(c, K, role, open) {
    const ai = [0, 1, 2, 3].filter(i => role[i] === 'arch'), Mi = i => [(c[i][0] + c[(i + 1) % 4][0]) / 2, (c[i][1] + c[(i + 1) % 4][1]) / 2];
    for (const [ia, ib] of [[ai[0], ai[1]], [ai[1], ai[0]]]) {
      const pts = [{p: Mi(ia), r: 1}];
      for (let k = (ia + 1) % 4; ; k = (k + 1) % 4) { pts.push({p: c[k], r: 0}); if (k === ib) break; }
      pts.push({p: Mi(ib), r: 1});
      for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1];
        if (a.r) slope(b.p, b.p, a.p, K); else if (b.r) slope(a.p, a.p, K, b.p); else slope(a.p, b.p, K, K); }
    }
    for (const i of open) { const a = c[i], b = c[(i + 1) % 4], M = Mi(i), l = dist(M, K), nx = 0.3 * (K[0] - M[0]) / l, ny = 0.3 * (K[1] - M[1]) / l, v = [];
      for (const o of [0, 1]) v.push(a[0] + o * nx, a[1] + o * ny, ztop, b[0] + o * nx, b[1] + o * ny, ztop, M[0] + o * nx, M[1] + o * ny, zr);
      push('wall', v, tube(3, 2), 301); }
  }
  function spire(K) {                     // slender octagonal spire on the ridge
    const base = ngon(8, 1.1, 1).map(w => [w[0] + K[0], w[1] + K[1]]), z1 = zr + 2.4, z2 = z1 + 1.15 * (zr - ztop) + 3, v = [], t = [];
    prism(base, zr - 1.2, z1, 'roof', 520);
    for (const p of ngon(8, 1.3, 1)) v.push(p[0] + K[0], p[1] + K[1], z1);
    v.push(K[0], K[1], z2);
    for (let i = 0; i < 8; i++) t.push(i, (i + 1) % 8, 8);
    push('roof', v, t, 530);
  }
  // one vaulted unit: piers in order round its outline, one keystone, a rib from every pier to it
  function vault(piers, K, o) {
    const m = piers.length, rK = [], fwd = [], bwd = [], isWall = [];
    for (let j = 0; j < m; j++) {
      const A = piers[j], Bp = piers[(j + 1) % m], L = dist(A.p, K);
      rK.push(new Rib(A.p, K, L, H, 0, z0)); ribMin = Math.min(ribMin, L); ribMax = Math.max(ribMax, L);
      const w = o.wall ? o.wall(j) : (A.mid || Bp.mid), half = dist(A.p, Bp.p) / 2;
      isWall.push(w);
      fwd[j] = new Rib(A.p, Bp.p, half, w ? H - sig : H, w ? sig : 0, z0);
      bwd[(j + 1) % m] = new Rib(Bp.p, A.p, half, w ? H - sig : H, w ? sig : 0, z0);
    }
    for (let j = 0; j < m; j++) {
      const A = piers[j], j1 = (j + 1) % m, jp = (j + m - 1) % m;
      if (!seen.has(A.key)) { seen.add(A.key);                     // pier: plinth and drums of the common polygon
        const full = ngon(ns, D, 1).map(w => [w[0] + A.p[0], w[1] + A.p[1]]), h = z0 + sig, nd = Math.max(2, Math.round(h / prm.drum));
        prism(ngon(ns, D, 1.3).map(w => [w[0] + A.p[0], w[1] + A.p[1]]), 0, 0.32, 'pier', 0.3);
        for (let k = 0; k < nd; k++) prism(full, h * k / nd, h * (k + 1) / nd, 'pier', h * (k + 1) / nd); }
      if (!A.noRib) sweep(rK[j], 0, 100);
      const sk = 's' + (A.key < piers[j1].key ? A.key + '|' + piers[j1].key : piers[j1].key + '|' + A.key);
      if (!seen.has(sk)) { seen.add(sk); sweep(fwd[j], isWall[j] ? sig : 0, 100); sweep(bwd[j1], isWall[j] ? sig : 0, 100); if (isWall[j]) { wall(fwd[j], bwd[j1]); frame(fwd[j], A.p, piers[j1].p); } else if (o.gab && o.gab.includes(j)) wall(fwd[j], bwd[j1]); }
      cell(bwd[j], rK[j], isWall[jp] ? ks : 0);
      cell(rK[j], fwd[j], isWall[j] ? ks : 0);
    }
    prism(ngon(ns, 1.7 * D, 1).map(w => [w[0] + K[0], w[1] + K[1]]), z0 + H - 0.62 * D, z0 + H + 0.5 * D, 'rib', 100 + H + 1);
    // thrust of every half-rib as half of a three-hinged arch: H = (moment of its loads about the springing) / rise
    // the six thrusts must cancel at the keystone: take the balanced set closest to the three-hinge values
    let kx = 0, ky = 0, gxx = 0, gxy = 0, gyy = 0;
    for (const r of rK) { const h = r.Wx / r.H; kx += h * r.e[0]; ky += h * r.e[1]; gxx += r.e[0] * r.e[0]; gxy += r.e[0] * r.e[1]; gyy += r.e[1] * r.e[1]; }
    let kd = 0, kh = 0;
    const det = gxx * gyy - gxy * gxy, bal = o.balance !== false, lx = bal ? (gyy * kx - gxy * ky) / det : 0, ly = bal ? (gxx * ky - gxy * kx) / det : 0;
    for (let j = 0; j < m; j++) {
      const A = piers[j];
      if (!PF.has(A.key)) PF.set(A.key, {p: A.p, mid: A.mid, F: []});
      const F = PF.get(A.key).F, r = rK[j], h0 = r.Wx / r.H, h = Math.max(0, h0 - (r.e[0] * lx + r.e[1] * ly));
      kd += Math.abs(h - h0); kh += h0;
      F.push({hx: -h * r.e[0], hy: -h * r.e[1], z: z0, v: r.W});
      for (const b of [fwd[j], bwd[j]]) { const hb = b.Wx / b.H; F.push({hx: -hb * b.e[0], hy: -hb * b.e[1], z: z0 + b.sig, v: b.W}); }
    }
    if (bal) keyRes = Math.max(keyRes, kd / (kh || 1));
    return isWall;
  }
  chain.forEach((qi, ci) => {
    const q = g.quads[qi], c = q.map(v => P[v]), K = keystone(c);
    // roles of the four edges: links to the chain neighbours stay open arches, the rest are walls
    const link = g.adj[qi].map(n => n >= 0 && (n === chain[ci - 1] || n === chain[ci + 1]));
    const nl = link.filter(Boolean).length, role = link.map(l => l ? 'arch' : 'wall');
    if (nl === 1) role[(link.indexOf(true) + 2) % 4] = 'arch';       // open end of the chain
    if (nl === 0) role[0] = role[2] = 'arch';
    const piers = [];
    const pidx = [];
    for (let i = 0; i < 4; i++) { pidx[i] = piers.length; piers.push({p: c[i], key: 'v' + q[i], mid: false});
      if (role[i] === 'wall') { const j = (i + 1) % 4; piers.push({p: [(c[i][0] + c[j][0]) / 2, (c[i][1] + c[j][1]) / 2], key: 'e' + ek(q[i], q[j]), mid: true}); }
      const p0 = c[(i + 3) % 4], p2 = c[(i + 1) % 4], an = Math.abs(Math.atan2((p0[0] - c[i][0]) * (p2[1] - c[i][1]) - (p0[1] - c[i][1]) * (p2[0] - c[i][0]), (p0[0] - c[i][0]) * (p2[0] - c[i][0]) + (p0[1] - c[i][1]) * (p2[1] - c[i][1]))) * 180 / Math.PI;
      angMin = Math.min(angMin, an); angMax = Math.max(angMax, an); }
    const last = ci === chain.length - 1, both = prm.apse === 'both', want = prm.apse === 'last' || both, aps = [];
    if (nl === 1) { if (want && (last || both)) aps.push((link.indexOf(true) + 2) % 4); }
    else if (nl === 0 && want) { aps.push(2); if (both) aps.push(0); }
    const open = [0, 1, 2, 3].filter(i => role[i] === 'arch' && !link[i] && !aps.includes(i));
    const isW = vault(piers, K, {gab: open.map(i => pidx[i])});
    // outline of the chain: every edge not shared with another bay, with its outward normal
    for (let i = 0; i < 4; i++) if (!link[i] && !aps.includes(i)) { const j = (i + 1) % 4, dx = c[j][0] - c[i][0], dy = c[j][1] - c[i][1], l = Math.hypot(dx, dy), e = {a: [dx / l, dy / l], n: [dy / l, -dx / l]};
      for (const [k, io] of [['v' + q[i], 'out'], ['v' + q[j], 'in']]) { if (!bnd.has(k)) bnd.set(k, {cnt: 0}); const o = bnd.get(k); o[io] = e; o.cnt++; }
      bnd.set('e' + ek(q[i], q[j]), {cnt: 2, in: e, out: e}); }
    plan.push({K, piers: piers.map((p, j) => ({p: p.p, mid: p.mid, w: isW[j]})), role, sexpartite: piers.length === 6});
    solids.push(c); Ks.push(K);
    if (roofOn) roofBay(c, K, role, open);
    // apse: half a regular polygon on the open end arch, ribs radiating from the crown of that arch
    for (const i of aps) {
      const j = (i + 1) % 4, a = c[i], b = c[j], C = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R = dist(a, b) / 2, u = [(b[0] - a[0]) / (2 * R), (b[1] - a[1]) / (2 * R)], r = [u[1], -u[0]];
      const n = prm.apseN || 5, ap = [{p: a, key: 'v' + q[i], mid: false, noRib: true}];
      for (let k = 1; k < n; k++) { const ph = k * Math.PI / n, cs = -R * Math.cos(ph), sn = R * Math.sin(ph); ap.push({p: [C[0] + cs * u[0] + sn * r[0], C[1] + cs * u[1] + sn * r[1]], key: 'a' + qi + '_' + i + '_' + k, mid: false}); }
      ap.push({p: b, key: 'v' + q[j], mid: false, noRib: true});
      vault(ap, C, {balance: false, wall: k => k < n});
      for (let k = 0; k < n; k++) { const p0 = ap[k], p1 = ap[k + 1], dx = p1.p[0] - p0.p[0], dy = p1.p[1] - p0.p[1], l = Math.hypot(dx, dy), e = {a: [dx / l, dy / l], n: [dy / l, -dx / l]};
        for (const [key, io] of [[p0.key, 'out'], [p1.key, 'in']]) { if (!bnd.has(key)) bnd.set(key, {cnt: 0}); const ob = bnd.get(key); ob[io] = e; ob.cnt++; } }
      plan.push({K: C, piers: ap.map((p, k) => ({p: p.p, mid: false, w: k < n})), apse: true, sexpartite: true});
      solids.push(ap.map(p => p.p)); apses++;
      if (roofOn) for (let k = 0; k < n; k++) slope(ap[k].p, ap[k + 1].p, C, C);
    }
  });
  if (roofOn && prm.roof === 'spire' && Ks.length) spire(Ks[Math.floor(Ks.length / 2)]);
  const butt = buttresses();
  for (const k in B) B[k].sort((x, y) => x.o - y.o);
  const line = b => { const pts = []; for (let y = stages(b.t).z[7] - 0.3; y >= 0; y -= 0.25) pts.push([resultant(b, b.t, y).x, y]); pts.push([resultant(b, b.t, 0).x, 0]); return pts; };
  return {B, plan, windows, butt, keyRes, apses, zr: roofOn ? zr : 0, stages, line, H, sig, ztop, courses: zs.length - 1, ribMin, ribMax, angMin, angMax, piers: [...seen].filter(k => k[0] !== 's').length};
}
root.GC = {rng, makeGrid, canAdd, followChord, randomChain, buildChain, heights, keystone};
})(typeof window !== 'undefined' ? window : globalThis);
