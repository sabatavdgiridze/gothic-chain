/* Bar tracery for a pointed opening, drawn from centre lines.  No DOM in this file.

   Frame F = {cx, s, b, e, bot}: jambs at cx -+ b from y = bot up to the springing y = s, then two
   arcs of radius R = b + e whose centres lie on the springing line at cx +- e (e = b: equilateral).
   Every bar is a stroke of constant width along a line or a circular arc:
     {k:'l', x0, y0, x1, y1, w, o}   or   {k:'a', cx, cy, r, a0, a1, w, o}     o = order 1, 2, 3
   Two bars are tangent when their centre lines are tangent; the strokes then fuse.

   Designs
     L  one cusped lancet
     A  two lancets under one foiled oculus          (Amiens, north transept, 1220s)
     B  four lancets in two pairs under three oculi  (Amiens nave clerestory; Sainte-Chapelle nave)
     C  two lancets under three equal foiled circles (Amiens aisle windows) */
(function (root) {
'use strict';
const PI = Math.PI;
function bisect(f, lo, hi) { let flo = f(lo); for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2, fm = f(m); if ((fm > 0) === (flo > 0)) { lo = m; flo = fm; } else hi = m; } return (lo + hi) / 2; }
const RR = F => F.b + F.e;
const apexY = F => F.s + Math.sqrt(RR(F) ** 2 - F.e ** 2);
const halfW = (F, y) => y <= F.s ? F.b : Math.sqrt(Math.max(0, RR(F) ** 2 - (y - F.s) ** 2)) - F.e;
// signed distance from a point to an arc given by centre, radius and angle span (positive outside its circle)
function dArc(px, py, ax, ay, r, t0, t1) {
  const an = Math.atan2(py - ay, px - ax);
  if (an >= t0 - 1e-12 && an <= t1 + 1e-12) return Math.hypot(px - ax, py - ay) - r;
  return Math.min(Math.hypot(px - ax - r * Math.cos(t0), py - ay - r * Math.sin(t0)), Math.hypot(px - ax - r * Math.cos(t1), py - ay - r * Math.sin(t1)));
}

function build(kind, F, w, opt) {
  opt = opt || {};
  const out = [], chk = [], marks = [];
  const w2 = 0.72 * w, wf = 0.5 * w;
  const line = (x0, y0, x1, y1, ww, o) => out.push({k: 'l', x0, y0, x1, y1, w: ww, o});
  const arc = (cx, cy, r, a0, a1, ww, o) => out.push({k: 'a', cx, cy, r, a0, a1, w: ww, o});
  const check = (what, gap) => chk.push({what, gap});

  function head(G, ww, o) {              // the two arcs of a pointed frame
    const R = RR(G), th = Math.acos(G.e / R);
    arc(G.cx - G.e, G.s, R, 0, th, ww, o); arc(G.cx + G.e, G.s, R, PI, PI - th, ww, o);
  }
  function foils(cx, cy, c, n, wring) {  // n lobes inside a ring of centre-line radius c; cusps where lobes cross
    const kap = n === 3 ? 1.12 : 1.3, sn = Math.sin(PI / n), d = (c - wring / 2) / (1 + kap * sn), f = kap * d * sn;
    const rx = d * Math.cos(PI / n) + Math.sqrt(f * f - d * d * sn * sn), be = Math.atan2(rx * sn, rx * Math.cos(PI / n) - d);
    for (let i = 0; i < n; i++) { const t = PI / 2 + i * 2 * PI / n; arc(cx + d * Math.cos(t), cy + d * Math.sin(t), f, t - be, t + be, wf, 3); }
    check(n + '-foil lobes touch their ring', (c - wring / 2) - (d + f));
  }
  function oculus(G, k, n, ww, o, name) { // circle on the axis of G, tangent inside both arcs
    const R = RR(G), c = k * G.b, y = G.s + Math.sqrt((R - c) ** 2 - G.e ** 2);
    arc(G.cx, y, c, 0, 2 * PI, ww, o); marks.push([G.cx, y]);
    check(name + ' touches the arch', R - Math.hypot(G.e, y - G.s) - c);
    foils(G.cx, y, c, n, ww);
    return {x: G.cx, y, r: c};
  }
  function pair(G, circles, ww, o, name) { // two equal arches under the circles, touching them
    // equilateral and lowered below the springing if that reaches the circles; otherwise sprung with the
    // frame and made steeper until they do
    const b2 = G.b / 2;
    const gap = (s2, e2) => { const r = b2 + e2, th = Math.acos(e2 / r); let g = 1e9;
      for (const c of circles) { const X = Math.abs(c.x - G.cx);
        g = Math.min(g, dArc(X, c.y, b2 + e2, s2, r, PI - th, PI) - c.r, dArc(X, c.y, b2 - e2, s2, r, 0, th) - c.r); }
      return g; };
    let s2 = G.s, e2 = b2;
    if (gap(G.s, b2) < 0) s2 = bisect(s => gap(s, b2), G.s - 12 * RR(G), G.s);
    else e2 = bisect(e => gap(G.s, e), b2, 80 * b2);
    check(name + ' touch the circle above', gap(s2, e2));
    const subs = [-1, 1].map(sg => ({cx: G.cx + sg * b2, s: s2, b: b2, e: e2, bot: G.bot}));
    subs.forEach(S => head(S, ww, o));
    line(G.cx, G.bot, G.cx, s2, ww, o);
    // containment: no point of the new arches may leave the enclosing frame
    let worst = -1e9; const r = b2 + e2, th = Math.acos(e2 / r);
    for (let i = 0; i <= 24; i++) { const t = i / 24 * th, x = b2 - e2 + r * Math.cos(t), y = s2 + r * Math.sin(t); worst = Math.max(worst, x - halfW(G, y)); }
    check(name + ' stay inside the frame', -worst);
    return subs;
  }
  const short = (cx, cy, r, a0, a1) => { let d = (a1 - a0) % (2 * PI); if (d > PI) d -= 2 * PI; if (d <= -PI) d += 2 * PI; arc(cx, cy, r, a0, a0 + d, wf, 3); };
  function cusp(G, ww) {                  // trefoil cusping of a lancet head: two round side lobes under a pointed top
    const dl = (ww - wf) / 2, bi = G.b - dl, Ri = RR(G) - dl, q = 0.5 * bi, qT = 0.6 * bi;
    if (bi < 0.12 || Ri - qT <= G.e) return;
    const ty = G.s + Math.sqrt((Ri - qT) ** 2 - G.e ** 2), D = 0.86 * (q + qT);
    // side lobe: tangent inside the left arc, slid up along it until it crosses the top lobe
    const L = ph => [G.cx + G.e + (Ri - q) * Math.cos(ph), G.s + (Ri - q) * Math.sin(ph)];
    const f = ph => { const p = L(ph); return Math.hypot(p[0] - G.cx, p[1] - ty) - D; };
    const ph = f(PI) <= 0 ? PI : bisect(f, PI - 0.98 * Math.acos(G.e / (Ri - q)), PI), [lx, ly] = L(ph);
    const d = Math.hypot(G.cx - lx, ty - ly);
    if (!(d < q + qT && d > Math.abs(q - qT))) return;
    const a = (d * d + q * q - qT * qT) / (2 * d), h = Math.sqrt(Math.max(0, q * q - a * a)), ux = (G.cx - lx) / d, uy = (ty - ly) / d;
    const px = lx + a * ux - h * uy, py = ly + a * uy + h * ux;           // the crossing nearer the frame
    const aL = Math.atan2(py - ly, px - lx), aP = Math.atan2(py - ty, px - G.cx), aT = Math.atan2(ty - G.s, -G.e);
    const low = ph + Math.min(1.1, 3 * (PI - ph));                        // a raised lobe also gets a lower cusp
    for (const m of [1, -1]) {             // left side, then its mirror image
      const mx = x => m === 1 ? x : 2 * G.cx - x, ma = t => m === 1 ? t : PI - t;
      short(mx(lx), ly, q, ma(low), ma(aL)); short(G.cx, ty, qT, ma(aP), ma(aT));
    }
    check('cusp lobes touch the lancet arch', Math.max(Math.abs(Ri - Math.hypot(G.e, ty - G.s) - qT), Math.abs(Ri - Math.hypot(lx - G.cx - G.e, ly - G.s) - q)));
  }

  // the outer frame
  line(F.cx - F.b, F.bot, F.cx - F.b, F.s, w, 1); line(F.cx + F.b, F.bot, F.cx + F.b, F.s, w, 1);
  line(F.cx - F.b, F.bot, F.cx + F.b, F.bot, w, 1); head(F, w, 1);
  if (kind === 'L') cusp(F, w);
  else if (kind === 'A') { const o = oculus(F, 0.56, 6, w, 1, 'Oculus'); pair(F, [o], w, 1, 'Lancets').forEach(S => cusp(S, w)); }
  else if (kind === 'B') {
    const o = oculus(F, 0.5, 6, w, 1, 'Great oculus');
    for (const S of pair(F, [o], w, 1, 'Sub-arches')) { const o2 = oculus(S, 0.5, 4, w2, 2, 'Small oculus'); pair(S, [o2], w2, 2, 'Lancets').forEach(L => cusp(L, w2)); }
  } else if (kind === 'C') {
    const R = RR(F), c1 = 0.47 * F.b, y1 = F.s + Math.sqrt((R - c1) ** 2 - (c1 + F.e) ** 2);
    const y2 = c => F.s + Math.sqrt((R - c) ** 2 - F.e ** 2);
    const c2 = bisect(c => Math.hypot(c1, y2(c) - y1) - (c1 + c), 0.02 * F.b, F.b);
    for (const sg of [-1, 1]) { arc(F.cx + sg * c1, y1, c1, 0, 2 * PI, w, 1); foils(F.cx + sg * c1, y1, c1, 3, w); marks.push([F.cx + sg * c1, y1]); }
    arc(F.cx, y2(c2), c2, 0, 2 * PI, w, 1); foils(F.cx, y2(c2), c2, 3, w); marks.push([F.cx, y2(c2)]);
    check('Lower circles touch the arch', R - Math.hypot(c1 + F.e, y1 - F.s) - c1);
    check('Top circle touches the arch', R - Math.hypot(F.e, y2(c2) - F.s) - c2);
    check('Top circle touches the lower pair', Math.hypot(c1, y2(c2) - y1) - (c1 + c2));
    pair(F, [{x: F.cx + c1, y: y1, r: c1}], w, 1, 'Lancets').forEach(S => cusp(S, w));
  }
  return {strokes: out, checks: chk, marks, apex: apexY(F)};
}
// which design suits a clear opening of half-width a (metres)
const auto = a => a < 0.95 ? 'L' : a < 1.75 ? 'A' : 'B';
const NAMES = {L: 'Cusped lancet', A: 'Two lancets, one oculus', B: 'Four lancets, three oculi', C: 'Two lancets, three circles'};
root.TR = {build, auto, apexY, halfW, NAMES};
})(typeof window !== 'undefined' ? window : globalThis);
