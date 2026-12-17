require('./tracery.js'); const TR = globalThis.TR;
let worst = 0, n = 0, bad = 0;
for (const kind of ['L', 'A', 'B', 'C']) for (const b of [0.8, 1.2, 1.8, 2.4]) for (const steep of [1.0, 1.4, 1.732, 2.4, 3.2, 3.8]) {
  // steep = rise / half-span of the frame; e follows from rise^2 = R^2 - e^2 with R = b + e
  const e = b * (steep * steep - 1) / 2, F = {cx: 0, s: 0, b, e, bot: -7}, T = TR.build(kind, F, 0.14);
  n++;
  for (const s of T.strokes) for (const k in s) if (typeof s[k] === 'number' && !isFinite(s[k])) { bad++; if (bad < 4) console.log('NaN', kind, b, steep, JSON.stringify(s)); }
  for (const c of T.checks) { const tol = c.what.includes('inside') ? -1e-6 : null;
    if (tol !== null ? c.gap < tol : Math.abs(c.gap) > 1e-6) { bad++; console.log('FAIL', kind, b, steep, c.what, c.gap.toExponential(2)); }
    if (tol === null) worst = Math.max(worst, Math.abs(c.gap)); }
}
console.log('windows', n, 'problems', bad, 'largest tangency residual', worst.toExponential(2), 'm');
