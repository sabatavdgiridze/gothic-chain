require('./tracery.js');
require('./core.js');
const GC = globalThis.GC, prm = {D: 0.5, ns: 8, pierH: 5, tWeb: 0.2, course: 0.27, brick: 0.5, vouss: 0.42, drum: 0.42, camber: 0.03, tracery: 'auto', apse: 'both', apseN: 5, roof: 'spire', pitch: 68};
let worst = 0, total = 0;
for (const n of [2, 3, 4]) for (let seed = 1; seed <= 12; seed++) {
  const g = GC.makeGrid(n, seed, 15);
  for (const it of [0, 50]) {
    const P = g.relax(it); let concave = 0, amin = 180, amax = 0, emin = 1e9, emax = 0;
    for (const q of g.quads) for (let i = 0; i < 4; i++) { const a = P[q[(i + 3) % 4]], b = P[q[i]], c = P[q[(i + 1) % 4]];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (cr <= 0) concave++;
      const an = Math.abs(Math.atan2((a[0] - b[0]) * (c[1] - b[1]) - (a[1] - b[1]) * (c[0] - b[0]), (a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1]))) * 180 / Math.PI;
      amin = Math.min(amin, an); amax = Math.max(amax, an); const e = Math.hypot(c[0] - b[0], c[1] - b[1]); emin = Math.min(emin, e); emax = Math.max(emax, e); }
    const R = GC.rng(seed * 31 + n), chain = GC.randomChain(g, R, 14), t0 = Date.now(), M = GC.buildChain(g, P, chain, prm), dt = Date.now() - t0;
    let nan = 0, nb = 0; for (const k in M.B) for (const b of M.B[k]) { nb++; for (const x of b.v) if (!isFinite(x)) nan++; }
    // every web brick must lie between springing and wall head, and all bays must be six-part
    let zbad = 0; for (const b of M.B.web) for (let i = 2; i < b.v.length; i += 3) if (b.v[i] < prm.pierH - 1e-6 || b.v[i] > M.ztop) zbad++;
    if (chain.length && !M.B.roof.length) zbad++;
    const six = M.plan.every(p => p.sexpartite) && M.apses === (chain.length ? 2 : 0);
    // chain rule: consecutive quads share an edge, no other pair does
    let rule = true; chain.forEach((a, i) => chain.forEach((b, j) => { if (j > i) { const adj = g.adj[a].includes(b); if ((j === i + 1) !== adj) rule = false; } }));
    for (const b of M.butt) { if (b.t > 0 && !(isFinite(b.xR) && b.t >= 0.6)) console.log('BUTT?', b); if (b.status === 'ok' && b.xR > b.lim + 1e-6) console.log('BUTT middle third', b.key, b.xR, b.lim); }
    if (seed === 1 && n === 3 && it === 50) { const c = {}; for (const b of M.butt) c[b.status] = (c[b.status] || 0) + 1; const ok = M.butt.filter(b => b.t > 0);
      console.log('buttresses', JSON.stringify(c), 'depth', Math.min(...ok.map(b => b.t)).toFixed(2), '-', Math.max(...ok.map(b => b.t)).toFixed(2), 'Td', Math.min(...ok.map(b => b.Td)).toFixed(0), '-', Math.max(...ok.map(b => b.Td)).toFixed(0), 'kN, largest keystone correction', (100 * M.keyRes).toFixed(0) + '%'); }
    worst = Math.max(worst, dt); total++;
    if (seed <= 2) console.log(`n=${n} seed=${seed} it=${it} quads=${g.quads.length} tris=${g.nTri} concave=${concave} ang=${amin.toFixed(0)}-${amax.toFixed(0)} edge=${emin.toFixed(1)}-${emax.toFixed(1)} chain=${chain.length} H=${M.H.toFixed(2)} sig=${M.sig.toFixed(2)} blocks=${nb} bricks=${M.B.web.length} ${dt}ms`);
    if (nan || zbad || !six || !rule || concave) console.log('PROBLEM', {n, seed, it, nan, zbad, six, rule, concave});
  }
}
console.log('cases', total, 'slowest build', worst, 'ms');
