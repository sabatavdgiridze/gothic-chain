/* Viewer and plan editor for the Gothic chain. All geometry comes from core.js. */
{
const $ = id => document.getElementById(id);
const prm = {D: 0.5, ns: 8, pierH: 5, tWeb: 0.2, course: 0.27, brick: 0.5, vouss: 0.42, drum: 0.42, camber: 0, tracery: 'auto', apse: 'last', apseN: 5, roof: 'spire', pitch: 68};
const state = {seed: 4, n: 3, iters: 50, chain: [], mode: {pier: 'solid', rib: 'solid', web: 'solid', wall: 'solid', frame: 'solid', butt: 'solid', roof: 'solid'}, step: 1};
const MAXLEN = 18, A = 15;
const GR = ['pier', 'rib', 'web', 'wall', 'frame', 'butt', 'roof'];
const GLABEL = {pier: 'Piers', rib: 'Ribs and arches', web: 'Vault bricks', wall: 'Walls over and under the windows', frame: 'Window tracery', butt: 'Buttresses', roof: 'Roof and spire'};
const COL = {pier: [0.80, 0.77, 0.70], rib: [0.70, 0.65, 0.57], web: [0.92, 0.87, 0.78], wall: [0.86, 0.83, 0.77], frame: [0.93, 0.91, 0.86], butt: [0.76, 0.72, 0.64], roof: [0.30, 0.35, 0.43]};
const STAGE = {butt: [0.05, 0.18, 'Buttresses rise with the piers'], pier: [0, 0.18, 'Piers rise drum by drum'], rib: [0.18, 0.46, 'Ribs and arches close at the keystones'],
  web: [0.46, 0.9, 'Webs go up course by course'], wall: [0.9, 0.93, 'Walls over and under the windows'], frame: [0.93, 0.96, 'Tracery: main bars, then second order, then foils'], roof: [0.96, 1, 'Roof, band by band, then the spire']};
let grid, P, M, dirty = true, playing = false;

// ---------------------------------------------------------------- scene
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.2, 900);
camera.up.set(0, 0, 1); camera.position.set(40, -60, 40);
const controls = new THREE.OrbitControls(camera, canvas);
controls.addEventListener('change', () => { dirty = true; });
scene.add(new THREE.HemisphereLight(0xffffff, 0x8d877c, 0.82));
const sun = new THREE.DirectionalLight(0xffffff, 0.62); sun.position.set(30, -45, 70); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0.22); fill.position.set(-40, 30, 20); scene.add(fill);
const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64), new THREE.MeshBasicMaterial({color: 0xe9e4d8}));
ground.position.z = -0.04; scene.add(ground);
const gridLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color: 0xb9b2a2}));
scene.add(gridLines);
const floorMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color: 0xd6d0c2, side: THREE.DoubleSide}));
floorMesh.position.z = -0.02; scene.add(floorMesh);
const mesh = {}, bi = {};
for (const g of GR) { mesh[g] = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhongMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide, shininess: 6, specular: 0x0a0a0a}));
  mesh[g].frustumCulled = false; scene.add(mesh[g]); }

function build3D() {
  M = GC.buildChain(grid, P, state.chain, prm);
  for (const g of GR) {
    const bl = M.B[g]; let nv = 0, ni = 0;
    for (const b of bl) { nv += b.v.length; ni += b.t.length; }
    const pos = new Float32Array(nv), col = new Float32Array(nv), idx = new Uint32Array(ni), c = COL[g];
    let v0 = 0, i0 = 0; bi[g] = [];
    bl.forEach((b, k) => { const h = Math.sin(k * 12.9898 + g.length * 7.1) * 43758.5453, f = 0.93 + 0.13 * (h - Math.floor(h)), base = v0 / 3;
      for (let j = 0; j < b.v.length; j += 3) { pos[v0 + j] = b.v[j]; pos[v0 + j + 1] = b.v[j + 1]; pos[v0 + j + 2] = b.v[j + 2]; col[v0 + j] = c[0] * f; col[v0 + j + 1] = c[1] * f; col[v0 + j + 2] = c[2] * f; }
      for (let j = 0; j < b.t.length; j++) idx[i0 + j] = b.t[j] + base;
      v0 += b.v.length; i0 += b.t.length; bi[g].push(i0); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    mesh[g].geometry.dispose(); mesh[g].geometry = geo;
  }
  // paving under the chain, and the whole grid drawn on the ground
  const fp = [], fi = [];
  state.chain.forEach((qi, k) => { for (const v of grid.quads[qi]) fp.push(P[v][0], P[v][1], 0); fi.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3); });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fp), 3)); fg.setIndex(fi);
  floorMesh.geometry.dispose(); floorMesh.geometry = fg;
  const lp = [];
  for (const q of grid.quads) for (let i = 0; i < 4; i++) { const a = P[q[i]], b = P[q[(i + 1) % 4]]; lp.push(a[0], a[1], -0.03, b[0], b[1], -0.03); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lp), 3));
  gridLines.geometry.dispose(); gridLines.geometry = lg;
  applyStep(); figures();
}

function applyStep() {
  const p = state.step; let placed = 0, total = 0, name = '';
  for (const g of GR) { const [a, b, nm] = STAGE[g], nb = bi[g].length, f = Math.max(0, Math.min(1, (p - a) / (b - a))), k = p >= 1 ? nb : Math.floor(f * nb);
    if (p >= a && p < b) name = nm;
    total += nb; placed += k;
    mesh[g].geometry.setDrawRange(0, k ? bi[g][k - 1] : 0);
    mesh[g].visible = k > 0 && state.mode[g] !== 'hidden'; }
  $('stageName').textContent = p >= 1 ? 'Complete' : Math.round(p * 100) + '%';
  $('stageInfo').textContent = (p >= 1 ? '' : name + '. ') + placed.toLocaleString('en') + ' of ' + total.toLocaleString('en') + ' blocks placed.';
  dirty = true;
}
function applyModes() {
  for (const g of GR) { const m = mesh[g].material, ghost = state.mode[g] === 'ghost';
    m.transparent = ghost; m.opacity = ghost ? 0.16 : 1; m.depthWrite = !ghost; m.needsUpdate = true; mesh[g].renderOrder = ghost ? 2 : 0; }
  applyStep();
}

// ---------------------------------------------------------------- camera
function extent() {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const qs = state.chain.length ? state.chain : grid.quads.map((q, i) => i);
  for (const qi of qs) for (const v of grid.quads[qi]) { x0 = Math.min(x0, P[v][0]); x1 = Math.max(x1, P[v][0]); y0 = Math.min(y0, P[v][1]); y1 = Math.max(y1, P[v][1]); }
  const zt = state.chain.length ? (M.zr ? M.zr * (prm.roof === 'spire' ? 1.5 : 1) : prm.pierH + M.H) : 0;
  return {c: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, zt * 0.5), E: Math.max(x1 - x0, y1 - y0, zt * 1.3, 16) + 6, zt};
}
function view(k) {
  const e = extent(); camera.fov = 42;
  if (k === 'in' && state.chain.length) {
    const b0 = M.plan[0], b1 = M.plan[Math.min(1, M.plan.length - 1)], dx = b1.K[0] - b0.K[0], dy = b1.K[1] - b0.K[1], d = Math.hypot(dx, dy) || 1;
    const far = M.plan[Math.min(2, M.plan.length - 1)].K;
    camera.position.set(b0.K[0] - 0.25 * dx / d * 3, b0.K[1] - 0.25 * dy / d * 3, 1.7); e.c.set(far[0], far[1], prm.pierH + M.H * 0.7); camera.fov = 76;
  } else if (k === 'top') camera.position.set(e.c.x + 0.05 * e.E, e.c.y - 0.35 * e.E, e.zt + 1.35 * e.E);
  else camera.position.set(e.c.x + 0.6 * e.E, e.c.y - 1.05 * e.E, e.zt * 0.5 + 0.62 * e.E);
  controls.target.copy(e.c); camera.updateProjectionMatrix(); controls.update(); dirty = true;
}
function follow() {                       // keep the viewing direction, re-centre on the chain
  const e = extent(), d = camera.position.clone().sub(controls.target);
  if (camera.fov > 60) return view('out');
  d.setLength(1.36 * e.E); camera.position.copy(e.c).add(d); controls.target.copy(e.c); controls.update(); dirty = true;
}

// ---------------------------------------------------------------- plan
function drawPlan() {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const s = Math.max(x1 - x0, y1 - y0) + 4, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const svg = $('plan'); svg.setAttribute('viewBox', `${cx - s / 2} ${-cy - s / 2} ${s} ${s}`);
  const last = state.chain[state.chain.length - 1], f = x => x.toFixed(2);
  let h = '<g transform="scale(1,-1)">';
  grid.quads.forEach((q, qi) => { const k = state.chain.indexOf(qi);
    const cls = k < 0 ? (state.chain.length < MAXLEN && GC.canAdd(grid, state.chain, qi) ? 'cand' : '') : qi === last ? 'last' : 'in';
    h += `<polygon data-q="${qi}" class="${cls}" points="${q.map(v => f(P[v][0]) + ',' + f(P[v][1])).join(' ')}"/>`; });
  if (M) { for (const b of M.plan) if (b.apse) h += `<polygon class="in" style="pointer-events:none" points="${b.piers.map(p => f(p.p[0]) + ',' + f(p.p[1])).join(' ')}"/>`;
    for (const b of M.plan) for (const p of b.piers) h += `<line class="rib" x1="${f(p.p[0])}" y1="${f(p.p[1])}" x2="${f(b.K[0])}" y2="${f(b.K[1])}"/>`;
    for (const b of M.plan) for (const p of b.piers) h += `<circle class="pier" cx="${f(p.p[0])}" cy="${f(p.p[1])}" r="${p.mid ? 0.42 : 0.55}"/>`;
    if (M.plan.length > 1) h += `<polyline class="path" points="${M.plan.map(b => f(b.K[0]) + ',' + f(b.K[1])).join(' ')}"/>`; }
  svg.innerHTML = h + '</g>';
  const n = state.chain.length;
  $('hint').textContent = !n ? 'Tap any quad to start a chain.' : n >= MAXLEN ? 'The chain is at its longest. Tap the dark bay to step back.'
    : 'Tap a blue quad to add a bay, the dark bay to step back, or an earlier bay to cut the chain there.';
}
$('plan').addEventListener('click', e => {
  const t = e.target.closest('polygon'); if (!t) return;
  const q = +t.dataset.q, c = state.chain, k = c.indexOf(q);
  if (k === c.length - 1 && k >= 0) c.pop();
  else if (k >= 0) c.length = k + 1;
  else if (c.length < MAXLEN && GC.canAdd(grid, c, q)) c.push(q);
  else return;
  changed(true);
});

// ---------------------------------------------------------------- panel
function figures() {
  const f = (x, d = 1) => x.toFixed(d), n = state.chain.length;
  const rows = [['Grid', grid.quads.length + ' quads from ' + grid.nFused + ' fused pairs and ' + grid.nTri + ' single triangles'],
    ['Chain', n + (n === 1 ? ' bay, ' : ' bays, ') + M.piers + ' piers' + (M.apses ? ', ' + M.apses + (M.apses === 1 ? ' apse of ' : ' apses of ') + prm.apseN + ' sides' : '')],
    ['Crown above springing', f(M.H, 2) + ' m, wall arches stilted ' + f(M.sig, 2) + ' m'],
    ['Courses', M.courses + ' level courses per web']];
  if (n) rows.push(['Rib runs in plan', f(M.ribMin) + ' to ' + f(M.ribMax) + ' m'], ['Quad corners', f(M.angMin, 0) + '° to ' + f(M.angMax, 0) + '°'],
    ['Stone blocks', (M.B.pier.length + M.B.rib.length + M.B.wall.length).toLocaleString('en')], ['Vault bricks', M.B.web.length.toLocaleString('en')],
    ['Buttresses', M.butt.filter(b => b.t > 0).length + ' built, ' + (M.butt.filter(b => b.t > 0).length ? Math.min(...M.butt.filter(b => b.t > 0).map(b => b.t)).toFixed(1) + ' to ' + Math.max(...M.butt.filter(b => b.t > 0).map(b => b.t)).toFixed(1) + ' m deep; ' : '') + M.butt.filter(b => b.t === 0).length + ' piers without'],
    ['Windows', Object.keys(M.windows).length ? Object.entries(M.windows).map(([k, c]) => c + ' × ' + TR.NAMES[k].toLowerCase()).join('; ') : 'none']);
  $('figs').innerHTML = rows.map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td></tr>`).join('');
  $('gridInfo').textContent = 'At 0 the grid is the raw subdivision; each step pulls every quad towards its best-fitting square.';
}
function labels() { $('pitchV').textContent = prm.pitch + '°' + (M && M.zr ? ', ridge at ' + M.zr.toFixed(1) + ' m' : ''); $('itersV').textContent = state.iters + ' steps'; $('pierHV').textContent = prm.pierH.toFixed(1) + ' m'; $('camV').textContent = prm.camber.toFixed(2); }
function changed(refit) { build3D(); drawPlan(); labels(); if (refit) follow(); }
function newGrid() { grid = GC.makeGrid(state.n, state.seed, A); P = grid.relax(state.iters);
  state.chain = GC.randomChain(grid, GC.rng(state.seed * 977 + state.n), 8); changed(false); view('out'); }

$('pitch').value = prm.pitch; $('iters').value = state.iters; $('pierH').value = prm.pierH; $('camber').value = prm.camber;
$('iters').oninput = e => { state.iters = +e.target.value; P = grid.relax(state.iters); changed(false); };
$('pierH').oninput = e => { prm.pierH = +e.target.value; changed(false); };
$('camber').oninput = e => { prm.camber = +e.target.value; changed(false); };
$('sec').onchange = e => { prm.ns = +e.target.value; changed(false); };
$('trc').onchange = e => { prm.tracery = e.target.value; changed(false); };
$('roof').onchange = e => { prm.roof = e.target.value; changed(true); };
$('pitch').oninput = e => { prm.pitch = +e.target.value; changed(false); };
$('aps').onchange = e => { prm.apse = e.target.value; changed(false); };
$('apn').onchange = e => { prm.apseN = +e.target.value; changed(false); };
$('size').onchange = e => { state.n = +e.target.value; newGrid(); };
$('bGrid').onclick = () => { state.seed++; newGrid(); };
$('bRand').onclick = () => { state.chain = GC.randomChain(grid, GC.rng(Math.floor(Math.random() * 1e9)), 6 + Math.floor(Math.random() * 7)); changed(true); };
$('bChord').onclick = () => { if (!state.chain.length) state.chain = [Math.floor(Math.random() * grid.quads.length)]; state.chain = GC.followChord(grid, state.chain, MAXLEN); changed(true); };
$('bUndo').onclick = () => { state.chain.pop(); changed(true); };
$('bClear').onclick = () => { state.chain = []; changed(true); };
document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => view(b.dataset.v));
$('groups').innerHTML = GR.map(g => `<span>${GLABEL[g]}</span><span class="seg" data-g="${g}">` +
  ['solid', 'ghost', 'hidden'].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === 'solid'}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('') + '</span>').join('');
document.querySelectorAll('#groups button').forEach(b => b.onclick = () => { const g = b.parentNode.dataset.g; state.mode[g] = b.dataset.m;
  b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); applyModes(); });
$('step').oninput = e => { playing = false; $('play').textContent = 'Build'; state.step = +e.target.value; applyStep(); };
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Build'; if (playing && state.step >= 1) state.step = 0; };

function resize() { const w = canvas.clientWidth, h = canvas.clientHeight, r = renderer.getPixelRatio();
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; } }
let last = performance.now();
function tick(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (playing) { state.step = Math.min(1, state.step + dt / 16); $('step').value = state.step; applyStep(); if (state.step >= 1) { playing = false; $('play').textContent = 'Build'; } }
  resize();
  if (dirty) { renderer.render(scene, camera); dirty = false; }
  requestAnimationFrame(tick);
}
newGrid(); requestAnimationFrame(tick);
window.CHAIN = {state, prm, changed, view, newGrid, get grid() { return grid; }};
}
