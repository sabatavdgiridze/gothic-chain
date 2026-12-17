/* Viewer for the ring hall. Every block comes from build.py (web/data/*.js); this file only places
   the modules: a module is one bay, one pier line or one half bay, repeated round the arc. */
{
const $ = id => document.getElementById(id);
const M = RING.meta, P = M.params, PHI = P.phi_deg * Math.PI / 180, HS = P.hs, RM = (P.Ri + P.Ro) / 2;
const NMAX = Math.round(330 / P.phi_deg);
const C = {stone: [0.80, 0.77, 0.70], rib: [0.71, 0.66, 0.58], web: [0.92, 0.87, 0.78], wall: [0.86, 0.83, 0.77],
  beam: [0.42, 0.29, 0.17], joist: [0.55, 0.39, 0.22], board: [0.74, 0.58, 0.38], roof: [0.50, 0.35, 0.20],
  sc: [0.93, 0.90, 0.83], sm: [0.09, 0.30, 0.31], sg: [0.83, 0.65, 0.24]};
const VG = ['stone', 'rib', 'web', 'floor', 'boards', 'roof', 'stair'];
const VLABEL = {stone: 'Piers, arcades and walls', rib: 'Vault ribs and arches', web: 'Vault bricks', floor: 'Floor beams and joists',
  boards: 'Floor boards', roof: 'Roof timber', stair: 'Stair'};
const SECNAME = {6: 'Hexagon', 8: 'Octagon', 12: 'Dodecagon'};
const state = {bays: Math.min(NMAX, Math.round(180 / P.phi_deg)), storeys: 3, top: 'vault', sec: 8, cam: 0, step: 1, mode: {}};
VG.forEach(g => state.mode[g] = 'solid');
let items = [], names = [], playing = false, dirty = true;

function need(key) {
  if (RING[key]) return Promise.resolve(RING[key]);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'data/' + key + '.js';
    s.onload = () => res(RING[key]); s.onerror = () => rej(new Error('missing ' + key)); document.head.appendChild(s); });
}

// ---------------------------------------------------------------- scene
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.2, 900);
camera.up.set(0, 0, 1);
const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = false;
controls.addEventListener('change', () => { dirty = true; });
scene.add(new THREE.HemisphereLight(0xffffff, 0x8d877c, 0.82));
const sun = new THREE.DirectionalLight(0xffffff, 0.62); sun.position.set(30, -45, 70); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0.22); fill.position.set(-40, 30, 20); scene.add(fill);
const ground = new THREE.Mesh(new THREE.CircleGeometry(140, 64), new THREE.MeshBasicMaterial({color: 0xe9e4d8}));
ground.position.z = -0.03; scene.add(ground);
let paving = null;
const model = new THREE.Group(); scene.add(model);
const mats = {};
VG.forEach(g => mats[g] = new THREE.MeshPhongMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide,
  shininess: g === 'stair' ? 40 : 6, specular: g === 'stair' ? 0x333333 : 0x0a0a0a}));

const cache = {};
function base(src, g, col) {
  const id = src + '/' + g + '/' + col.join();
  if (cache[id]) return cache[id];
  const d = RING[src][g], n = d.v.length / 3;
  const pos = new Float32Array(d.v.length), colr = new Float32Array(d.v.length);
  for (let i = 0; i < d.v.length; i++) pos[i] = d.v[i] / 1000;
  let v0 = 0;
  d.bv.forEach((v1, b) => { const h = Math.sin(b * 12.9898 + g.length * 7.1) * 43758.5453, f = 0.93 + 0.13 * (h - Math.floor(h));
    for (let v = v0; v < v1; v++) { colr[3 * v] = col[0] * f; colr[3 * v + 1] = col[1] * f; colr[3 * v + 2] = col[2] * f; } v0 = v1; });
  return cache[id] = {pos: new THREE.BufferAttribute(pos, 3), col: new THREE.BufferAttribute(colr, 3),
    idx: new THREE.BufferAttribute(n > 65535 ? new Uint32Array(d.i) : new Uint16Array(d.i), 1), bi: d.bi};
}

// ---------------------------------------------------------------- layout
function layout() {
  const N = state.bays, G = state.storeys, vault = state.top === 'vault', nf = G - 1;
  const seq = (n, f) => Array.from({length: n}, (_, k) => f(k));
  const lines = seq(2 * N + 1, k => k * PHI / 2), halves = seq(2 * N, k => (k + 0.5) * PHI / 2);
  const bays = seq(N, i => (i + 0.5) * PHI), corners = seq(N + 1, j => j * PHI);
  const st = 'stone_' + state.sec, wb = 'webs_' + state.cam, fx = 'fixed';
  const out = [], nm = [];
  let stage = 0;
  const add = (src, g, col, vg, z, angs) => { if (RING[src][g]) out.push({src, g, col, vg, z, angs, stage}); };
  const next = name => { nm.push(name); stage++; };
  for (let s = 0; s < G; s++) {
    const z = s * HS, top = s === nf, lab = 'Storey ' + (s + 1) + ': ';
    if (s === 0) add(st, 'plinth', C.stone, 'stone', 0, lines);
    if (top && vault) {
      add(st, 'pier_top', C.stone, 'stone', z, lines); next(lab + 'piers, drum by drum');
      add(st, 'trans', C.rib, 'rib', z, corners); add(st, 'ribs', C.rib, 'rib', z, bays); next(lab + 'ribs and arches close at the keystones');
      add(wb, 'webs', C.web, 'web', z, bays); next(lab + 'vault webs, course by course');
      add(fx, 'top_wall', C.wall, 'stone', z, bays); next(lab + 'walls over the wall arches');
    } else {
      add(st, 'pier', C.stone, 'stone', z, lines); next(lab + 'piers, drum by drum');
      add(st, 'arcade', C.rib, 'stone', z, halves); add(fx, 'arc_wall', C.wall, 'stone', z, halves); next(lab + 'arcades and the wall over them');
    }
    if (!top) {
      add(st, 'corbel', C.stone, 'floor', z, lines); add(fx, 'beam', C.beam, 'floor', z, lines); next(lab + 'main beams on stone corbels');
      add(fx, 'joists', C.joist, 'floor', z, halves); next(lab + 'joists on the lambourdes');
      add(fx, 'boards', C.board, 'boards', z, halves); next(lab + 'floor boards');
      for (const [k, c] of [['c', C.sc], ['m', C.sm], ['g', C.sg]]) { add(fx, 'pylon_' + k, c, 'stair', z, [0]); add(fx, 'stair_' + k, c, 'stair', z, [0]); }
      next(lab + 'stair flights');
    }
  }
  const zr = vault ? nf * HS + M.zwh : G * HS - 0.05;
  add(fx, 'truss', C.roof, 'roof', zr, lines); next('Roof: main trusses with tie beam and king post');
  add(fx, 'roof_half', C.roof, 'roof', zr, halves); next('Roof: wall plates and rafter couples');
  if (nf > 0) { for (const [k, c] of [['c', C.sc], ['m', C.sm], ['g', C.sg]]) { add(fx, 'stair_top_' + k, c, 'stair', nf * HS, [0]); add(fx, 'pylon_cap_' + k, c, 'stair', nf * HS, [0]); }
    next('Stair: pylon caps'); }
  return {out, nm, zr};
}

function rebuild() {
  while (model.children.length) model.remove(model.children[0]);
  const L = layout();
  items = L.out; names = L.nm;
  const m4 = new THREE.Matrix4();
  for (const it of items) {
    const b = base(it.src, it.g, it.col), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', b.pos); geo.setAttribute('color', b.col); geo.setIndex(b.idx);
    const mesh = new THREE.InstancedMesh(geo, mats[it.vg], it.angs.length);
    it.angs.forEach((a, i) => { m4.makeRotationZ(a); m4.setPosition(0, 0, it.z); mesh.setMatrixAt(i, m4); });
    mesh.frustumCulled = false;
    it.mesh = mesh; it.bi = b.bi; model.add(mesh);
  }
  const th = state.bays * PHI;
  if (paving) { scene.remove(paving); paving.geometry.dispose(); }
  paving = new THREE.Mesh(new THREE.RingGeometry(P.Ri - 1.2, P.Ro + 1.2, 96, 1, -0.02, th + 0.04), new THREE.MeshBasicMaterial({color: 0xd6d0c2}));
  paving.position.z = -0.01; scene.add(paving);
  applyStep(); figures(L.zr);
}

function applyStep() {
  const ns = names.length, p = state.step * ns;
  let placed = 0, total = 0;
  for (const it of items) {
    const nb = it.bi.length, inst = it.angs.length;
    let k = p >= it.stage + 1 ? nb : p > it.stage ? Math.floor((p - it.stage) * nb) : 0;
    total += nb * inst; placed += k * inst;
    it.mesh.geometry.setDrawRange(0, k ? it.bi[k - 1] : 0);
    it.mesh.visible = k > 0 && state.mode[it.vg] !== 'hidden';
  }
  $('stageName').textContent = state.step >= 1 ? 'Complete' : Math.round(state.step * 100) + '%';
  $('stageInfo').textContent = (state.step >= 1 ? '' : names[Math.min(ns - 1, Math.floor(p))] + '. ') + placed.toLocaleString('en') + ' of ' + total.toLocaleString('en') + ' pieces placed.';
  dirty = true;
}

function applyModes() {
  for (const g of VG) { const m = mats[g], ghost = state.mode[g] === 'ghost';
    m.transparent = ghost; m.opacity = ghost ? 0.16 : 1; m.depthWrite = !ghost; m.needsUpdate = true; }
  for (const it of items) it.mesh.renderOrder = state.mode[it.vg] === 'ghost' ? 2 : 0;
  applyStep();
}

// ---------------------------------------------------------------- views
function heights() { const nf = state.storeys - 1, vault = state.top === 'vault';
  const zr = vault ? nf * HS + M.zwh : state.storeys * HS; return {nf, zr, zt: zr + M.roof_h}; }
function view(k) {
  const th = state.bays * PHI, h = heights(), mid = th / 2, kc = Math.sin(mid) / mid;
  const T = new THREE.Vector3(RM * kc * Math.cos(mid), RM * kc * Math.sin(mid), h.zt * 0.42);
  const E = Math.max(2 * P.Ro * Math.sin(Math.min(th, Math.PI) / 2) + 8, h.zt * 1.25, 22);
  camera.fov = 42;
  if (k === 'stair') { const zs = Math.max(4, h.nf * HS * 0.5 + 1); camera.position.set(RM + 9, -Math.max(17, h.nf * HS * 1.35), zs + 4); T.set(RM, -1.6, zs); }
  else if (k === 'in') { const z0 = h.nf * HS; camera.position.set(RM * Math.cos(0.12 * PHI), RM * Math.sin(0.12 * PHI), z0 + 1.6);
    T.set(RM * Math.cos(1.25 * PHI), RM * Math.sin(1.25 * PHI), z0 + (state.top === 'vault' ? P.pier_h + M.H * 0.75 : HS + 1.5)); camera.fov = 74; }
  else if (k === 'floor') { camera.position.set(RM * Math.cos(0.1 * PHI), RM * Math.sin(0.1 * PHI), 1.6); T.set(RM * Math.cos(1.1 * PHI), RM * Math.sin(1.1 * PHI), HS * 0.86); camera.fov = 74; }
  else if (k === 'top') camera.position.set(T.x + 0.2 * E, T.y - 0.45 * E, h.zt + 1.25 * E);
  else camera.position.set(T.x + 0.62 * E, T.y - 1.12 * E, h.zt * 0.55 + 0.42 * E);
  controls.target.copy(T); camera.updateProjectionMatrix(); controls.update(); dirty = true;
}

// ---------------------------------------------------------------- panel
function figures(zr) {
  const N = state.bays, G = state.storeys, cnt = {};
  for (const it of items) cnt[it.vg] = (cnt[it.vg] || 0) + it.bi.length * it.angs.length;
  const f = (x, d = 1) => x.toFixed(d), s = M.stair, nf = G - 1;
  const rows = [['Arc', Math.round(N * P.phi_deg) + '° in ' + N + ' double bays'], ['Pier circles', f(P.Ri) + ' m and ' + f(P.Ro) + ' m radius'],
    ['Common thickness', f(P.D, 2) + ' m, pier, rib and arch'], ['Storey height', f(HS) + ' m'],
    ['Height to the ridge', f(zr + M.roof_h) + ' m'], ['Stone blocks', ((cnt.stone || 0) + (cnt.rib || 0)).toLocaleString('en')],
    ['Vault bricks', (cnt.web || 0).toLocaleString('en')], ['Timber pieces', ((cnt.floor || 0) + (cnt.boards || 0) + (cnt.roof || 0)).toLocaleString('en')],
    ['Stair', nf ? nf * s.risers + ' risers of ' + f(s.rise * 100, 1) + ' cm, going ' + f(s.going * 100, 0) + ' cm' : 'none: add a storey']];
  $('figs').innerHTML = rows.map(r => `<tr><th scope="row">${r[0]}</th><td>${r[1]}</td></tr>`).join('');
}
function secSvg() {
  const n = state.sec, rc = P.D / (2 * Math.cos(Math.PI / n));
  const pts = Array.from({length: n}, (_, k) => { const a = Math.PI / n + 2 * Math.PI * k / n; return (rc * Math.cos(a)).toFixed(3) + ',' + (rc * Math.sin(a)).toFixed(3); }).join(' ');
  $('secSvg').innerHTML = `<polygon points="${pts}" fill="#b9b3a6" stroke="currentColor" stroke-width="0.012"/>`;
  $('secNote').textContent = SECNAME[n] + ', ' + P.D.toFixed(2) + ' m across the flats. Each rib leaves the pier as the same polygon, with no capital, so nothing fans out of a thicker trunk.';
}
function labels() {
  $('baysV').textContent = Math.round(state.bays * P.phi_deg) + '°';
  $('storeysV').textContent = state.storeys;
  $('camV').textContent = M.cambers[state.cam].toFixed(2);
  document.querySelectorAll('#top button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === state.top));
}
async function refresh(review) {
  await Promise.all([need('stone_' + state.sec), need('webs_' + state.cam), need('fixed')]);
  rebuild(); labels(); secSvg(); if (review) view('out');
}

$('bays').max = NMAX; $('bays').value = state.bays; $('storeys').value = state.storeys; $('camber').max = M.cambers.length - 1;
$('sec').innerHTML = M.sections.map(n => `<option value="${n}"${n === state.sec ? ' selected' : ''}>${SECNAME[n] || n + ' sides'}</option>`).join('');
$('bays').oninput = e => { state.bays = +e.target.value; refresh(true); };
$('storeys').oninput = e => { state.storeys = +e.target.value; refresh(true); };
$('camber').oninput = e => { state.cam = +e.target.value; refresh(false); };
$('sec').onchange = e => { state.sec = +e.target.value; refresh(false); };
document.querySelectorAll('#top button').forEach(b => b.onclick = () => { state.top = b.dataset.t; refresh(true); });
document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => view(b.dataset.v));
$('groups').innerHTML = VG.map(g => `<span>${VLABEL[g]}</span><span class="seg" data-g="${g}">` +
  ['solid', 'ghost', 'hidden'].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === 'solid'}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('') + '</span>').join('');
document.querySelectorAll('#groups button').forEach(b => b.onclick = () => { const g = b.parentNode.dataset.g; state.mode[g] = b.dataset.m;
  b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); applyModes(); });
$('step').oninput = e => { playing = false; $('play').textContent = 'Build'; state.step = +e.target.value; applyStep(); };
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Build'; if (playing && state.step >= 1) state.step = 0; };

function resize() { const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; } }
let last = performance.now();
function tick(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (playing) { state.step = Math.min(1, state.step + dt / 22); $('step').value = state.step; applyStep();
    if (state.step >= 1) { playing = false; $('play').textContent = 'Build'; } }
  resize();
  if (dirty) { renderer.render(scene, camera); dirty = false; }
  requestAnimationFrame(tick);
}
refresh(true).then(() => { $('load').remove(); requestAnimationFrame(tick); }).catch(e => { $('load').textContent = 'Could not load the model data: ' + e.message; });
window.RINGVIEW = {state, refresh, view, applyModes, applyStep, camera, controls, redraw: () => { dirty = true; }};
}
