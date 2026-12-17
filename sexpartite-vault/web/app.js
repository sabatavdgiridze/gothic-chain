/* Viewer for the sexpartite vault. All geometry and all thrust lines come from build.py (web/data/*.js). */
{
const $ = id => document.getElementById(id);
const M = VAULT.meta, PRM = M.params;
const GROUPS = ['pier', 'rib', 'arch', 'web'];
const GLABEL = {pier: 'Piers', rib: 'Ribs and keystone', arch: 'Boundary arches', web: 'Web bricks', thrust: 'Thrust lines'};
const BASE = {pier: [0.80, 0.77, 0.71], rib: [0.63, 0.55, 0.47], arch: [0.72, 0.65, 0.56], web: [0.91, 0.86, 0.77]};
const TCOL = {stripA: 0x0b7a75, stripB: 0x2f6fb5, rib: 0xc1121f, arch: 0xe07a1f, pier: 0x7a3fb0, resid: 0xd6249f};
const TNAME = {stripA: 'strips of the two big webs', stripB: 'strips of the four lateral webs', rib: 'diagonal and intermediate ribs',
  arch: 'boundary arches', pier: 'resultant in the piers', resid: 'push not carried in the rib plane'};
const HEX = [0,2,1, 0,3,2, 4,5,6, 4,6,7, 0,1,5, 0,5,4, 1,2,6, 1,6,5, 2,3,7, 2,7,6, 3,0,4, 3,4,7];
const state = {rib: M.regions[0].rib, pier: M.regions[0].pier, cam: 0, step: 3,
  mode: {pier: 'solid', rib: 'solid', arch: 'solid', web: 'solid', thrust: 'solid'}, cut: false, tap: true};
const hidden = {};
let playing = false;

function need(key) {
  if (VAULT[key]) return Promise.resolve(VAULT[key]);
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'data/' + key + '.js';
    s.onload = () => res(VAULT[key]); s.onerror = () => rej(new Error('missing ' + key)); document.head.appendChild(s); });
}

// ---------------------------------------------------------------- scene
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
camera.up.set(0, 0, 1);
const S = PRM.span, ZT = PRM.pier_h + PRM.H;
camera.position.set(S * 2.0, -S * 2.45, ZT * 0.72);
const controls = new THREE.OrbitControls(camera, canvas);
controls.target.set(0, 0, ZT * 0.52); controls.enableDamping = true; controls.update();
scene.add(new THREE.HemisphereLight(0xffffff, 0x8f887c, 0.85));
const sun = new THREE.DirectionalLight(0xffffff, 0.6); sun.position.set(-0.5, -1, 1.2); scene.add(sun);
const fill = new THREE.DirectionalLight(0xfff1dc, 0.35); fill.position.set(0.8, 0.6, -0.4); scene.add(fill);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(S * 2.2, S * 2.2), new THREE.MeshStandardMaterial({color: 0xe6e2d9, roughness: 1}));
ground.position.z = -0.01; scene.add(ground);
const stone = new THREE.Group(), thrustG = new THREE.Group(); scene.add(stone); scene.add(thrustG);
function fit() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
(function loop() { requestAnimationFrame(loop); if (playing) tick(); controls.update(); renderer.render(scene, camera); })();

// ---------------------------------------------------------------- block sets
function prepare(key, d) {
  if (d._g) return d._g;
  const n = d.nv.length, pos = new Float32Array(d.v.length), col = new Float32Array(d.v.length);
  for (let i = 0; i < d.v.length; i++) pos[i] = d.v[i] / 1000;
  const vStart = new Int32Array(n), fStart = new Int32Array(n), fCount = new Int32Array(n);
  let v = 0, f = 0;
  for (let b = 0; b < n; b++) {
    vStart[b] = v; fStart[b] = f; fCount[b] = d.hex ? 12 : d.nf[b]; f += fCount[b];
    const grp = GROUPS[d.g[b]], tag = d.tags[d.tag[b]], c = BASE[grp];
    let k = 0.93 + 0.14 * (((b * 2654435761) >>> 0) % 1000) / 1000;
    if (tag === 'capital' || tag === 'base') k *= 0.9;
    if (tag === 'keystone') k *= 0.8;
    for (let i = 0; i < d.nv[b]; i++) { col[3 * (v + i)] = c[0] * k; col[3 * (v + i) + 1] = c[1] * k; col[3 * (v + i) + 2] = c[2] * k; }
    v += d.nv[b];
  }
  const pa = new THREE.BufferAttribute(pos, 3), ca = new THREE.BufferAttribute(col, 3), meshes = {};
  for (const gi of new Set(d.g)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('color', ca);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.9}));
    mesh.userData = {key, grp: GROUPS[gi]}; mesh.frustumCulled = false; meshes[GROUPS[gi]] = mesh;
  }
  hidden[key] = hidden[key] || new Set();
  return d._g = {n, vStart, fStart, fCount, meshes};
}
let active = [];           // [{key, d}]
function compose() {
  let placed = 0, total = 0;
  for (const {key, d} of active) {
    const G = d._g, hid = hidden[key];
    for (const grp in G.meshes) {
      const mesh = G.meshes[grp], mode = state.mode[grp];
      mesh.visible = mode !== 'hidden';
      mesh.material.transparent = mode === 'ghost'; mesh.material.opacity = mode === 'ghost' ? 0.16 : 1; mesh.material.depthWrite = mode !== 'ghost';
      mesh.material.needsUpdate = true;
      const idx = [], tri = [];
      for (let b = 0; b < G.n; b++) {
        if (GROUPS[d.g[b]] !== grp) continue;
        total++;
        if (d.order[b] > state.step + 1e-9) continue;
        placed++;
        if (hid.has(b)) continue;
        if (state.cut && grp !== 'pier' && d.cen[3 * b] > 60 && d.cen[3 * b + 1] < -60) continue;
        const o = G.vStart[b];
        if (d.hex) for (let k = 0; k < 36; k++) idx.push(o + HEX[k]);
        else { const s = 3 * G.fStart[b]; for (let k = 0; k < 3 * G.fCount[b]; k++) idx.push(o + d.f[s + k]); }
        for (let k = 0; k < G.fCount[b]; k++) tri.push(b);
      }
      mesh.geometry.setIndex(idx); mesh.userData.tri = tri;
    }
  }
  const s = state.step;
  $('stageName').textContent = s < 1 ? 'Piers' : s < 2 ? 'Ribs and arches' : s < 3 ? 'Webs' : 'Complete';
  $('stageInfo').textContent = `${placed} of ${total} blocks placed. Piers rise drum by drum, ribs and arches close at the keystone, then the webs go up course by course from the springers.`;
  thrustG.visible = state.mode.thrust !== 'hidden' && s >= 3;
}

// ---------------------------------------------------------------- thrust
function vec(p, i) { return new THREE.Vector3(p[3 * i] / 1000, p[3 * i + 1] / 1000, p[3 * i + 2] / 1000); }
function tube(p, r, hex) {
  const pts = []; for (let i = 0; i < p.length / 3; i++) pts.push(vec(p, i));
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(8, pts.length * 3), r, 6, false),
    new THREE.MeshBasicMaterial({color: hex, depthTest: false, transparent: true, opacity: 0.95}));
  m.renderOrder = 10; return m;
}
function arrow(from, dir, len, hex) {
  const a = new THREE.ArrowHelper(dir.clone().normalize(), from, len, hex, Math.min(0.5, len * 0.35), Math.min(0.28, len * 0.2));
  a.traverse(o => { if (o.material) { o.material.depthTest = false; o.material.transparent = true; } o.renderOrder = 11; });
  return a;
}
function buildThrust() {
  while (thrustG.children.length) { const o = thrustG.children.pop(); o.traverse(q => q.geometry && q.geometry.dispose()); }
  const T = VAULT['thrust_' + state.cam]; if (!T) return;
  const R = T.ribs[state.rib];
  const seg = {stripA: [], stripB: []};
  for (const l of T.strips) {
    if (l.k === 'resid') { const a = vec(l.p, 0), b = vec(l.p, 1); thrustG.add(arrow(a, b.clone().sub(a), Math.max(0.25, a.distanceTo(b)), TCOL.resid)); continue; }
    const out = seg[l.k]; for (let i = 0; i + 1 < l.p.length / 3; i++) out.push(l.p[3*i]/1000, l.p[3*i+1]/1000, l.p[3*i+2]/1000, l.p[3*i+3]/1000, l.p[3*i+4]/1000, l.p[3*i+5]/1000);
  }
  for (const k in seg) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg[k], 3));
    const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({color: TCOL[k], depthTest: false, transparent: true, opacity: 0.9})); ls.renderOrder = 9; thrustG.add(ls); }
  for (const l of R.lines) thrustG.add(tube(l.p, l.k === 'rib' ? 0.07 : 0.05, l.ok ? TCOL[l.k] : 0x000000));
  for (const q of R.piers[state.pier]) {
    thrustG.add(tube(q.p, 0.07, TCOL.pier));
    const head = new THREE.Vector3(q.p[0] / 1000, q.p[1] / 1000, PRM.pier_h + 0.15), h = new THREE.Vector3(q.H[0], q.H[1], 0), mag = h.length();
    if (mag > 0.5) thrustG.add(arrow(head, h, 0.6 + mag / 45, TCOL.pier));
    if (q.exit != null) { const n = q.p.length / 3; let i = 0; while (i < n - 1 && q.p[3 * i + 2] / 1000 > q.exit) i++;
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({color: 0xc1121f, depthTest: false})); s.position.copy(vec(q.p, i)); s.renderOrder = 12; thrustG.add(s); }
  }
  // panel
  const f = (x, d = 0) => x == null ? '–' : Number(x).toFixed(d);
  const rr = R.res, rows = [['Diagonal rib', rr.diagonal], ['Intermediate rib', rr.intermediate], ['Transverse arch', rr.transverse], ['Wall arch', rr.wall1]];
  const corner = R.piers[state.pier].find(q => q.kind === 'corner'), inter = R.piers[state.pier].find(q => q.kind === 'inter');
  const hm = q => Math.hypot(q.H[0], q.H[1]);
  const ex = q => q.exit == null ? 'stays inside the pier' : PRM.pier_h - q.exit < 0.05 ? 'leaves the pier at its head' : `leaves the pier ${f(PRM.pier_h - q.exit, 1)} m below the head`;
  const inPlane = hm(corner);
  $('thrust').innerHTML = `
  <table><thead><tr><th>Crown thrust, kN</th><th>min</th><th>max</th></tr></thead><tbody>
  ${rows.map(([n, r]) => `<tr><td>${n}${r.ok ? '' : ' <span class="warn">(no line fits)</span>'}</td><td class="n">${f(r.Hmin)}</td><td class="n">${f(r.Hmax)}</td></tr>`).join('')}
  </tbody></table>
  <table><thead><tr><th>Pier head</th><th>down, kN</th><th>sideways, kN</th></tr></thead><tbody>
  <tr><td>Corner pier</td><td class="n">${f(corner.V)}</td><td class="n">${f(hm(corner))}</td></tr>
  <tr><td>Intermediate pier</td><td class="n">${f(inter.V)}</td><td class="n">${f(hm(inter))}</td></tr></tbody></table>
  <small>Corner piers: the resultant ${ex(corner)}. Intermediate piers: the resultant ${ex(inter)}. A red ball marks the exit; below it the pier needs a buttress or a neighbouring bay.</small>
  <small style="margin-top:8px"><b class="warn">${f(T.resid)} kN per diagonal</b> of web thrust is not in the plane of the rib (pink arrows), against ${f(inPlane)} kN of sideways thrust at each corner pier. The two big webs push about three times harder than the lateral webs, so a sexpartite vault cannot send everything through its diagonals in this strip model.</small>
  <small style="margin-top:8px">Vault weight ${f(R.w_rib + R.w_web)} kN (ribs ${f(R.w_rib)}, webs ${f(R.w_web)}). Strips are analysed above ${f(T.fill_z, 1)} m over the springing; below that the webs are taken as resting on haunch fill.</small>
  ${R.notes.length ? `<small class="warn" style="margin-top:8px">${R.notes.join('. ')}.</small>` : ''}`;
}

// ---------------------------------------------------------------- controls
function sectionSvg(id, pts, flip) {
  $(id).innerHTML = `<polygon points="${pts.map(p => p[0] + ',' + (flip ? -p[1] : p[1])).join(' ')}" fill="var(--mute)" fill-opacity=".35" stroke="var(--ink)" stroke-width="${id === 'ribSvg' ? 0.008 : 0.02}"/>` +
    (id === 'ribSvg' ? '<line x1="-0.3" x2="0.3" y1="0" y2="0" stroke="var(--acc)" stroke-width="0.008" stroke-dasharray="0.03 0.02"/>' : '');
}
async function refresh(resetCam) {
  $('load').style.display = 'grid';
  try {
    const keys = ['piers_' + state.pier, 'ribs_' + state.rib, 'webs_' + state.cam];
    const ds = await Promise.all(keys.map(need)); await need('thrust_' + state.cam);
    while (stone.children.length) stone.remove(stone.children[0]);
    active = keys.map((key, i) => ({key, d: ds[i]}));
    for (const {key, d} of active) { const G = prepare(key, d); for (const g in G.meshes) stone.add(G.meshes[g]); }
    compose(); buildThrust();
    sectionSvg('ribSvg', M.ribSections[state.rib].pts); sectionSvg('pierSvg', M.pierSections[state.pier].pts, true);
    $('camV').textContent = M.cambers[state.cam].toFixed(2);
    $('load').style.display = 'none';
  } catch (e) { $('load').textContent = 'Could not load the block data (' + e.message + '). Run build.py first.'; }
}
const opt = (v, t) => `<option value="${v}">${t}</option>`;
$('region').innerHTML = M.regions.map(r => opt(r.id, r.name)).join('') + opt('custom', 'Custom mix');
$('rib').innerHTML = M.ribs.map(k => opt(k, M.labels.ribs[k])).join('');
$('pier').innerHTML = M.piers.map(k => opt(k, M.labels.piers[k])).join('');
$('camber').max = M.cambers.length - 1;
function syncSel() { $('rib').value = state.rib; $('pier').value = state.pier; const r = M.regions.find(r => r.rib === state.rib && r.pier === state.pier); $('region').value = r ? r.id : 'custom'; }
$('region').onchange = e => { const r = M.regions.find(r => r.id === e.target.value); if (r) { state.rib = r.rib; state.pier = r.pier; } syncSel(); refresh(); };
$('rib').onchange = e => { state.rib = e.target.value; syncSel(); refresh(); };
$('pier').onchange = e => { state.pier = e.target.value; syncSel(); refresh(); };
$('camber').oninput = e => { state.cam = +e.target.value; $('camV').textContent = M.cambers[state.cam].toFixed(2); refresh(); };
$('groups').innerHTML = ['pier', 'rib', 'arch', 'web', 'thrust'].map(g => `<span>${GLABEL[g]}</span><span class="seg" data-g="${g}">` +
  (g === 'thrust' ? [['solid', 'Show'], ['hidden', 'Hide']] : [['solid', 'Solid'], ['ghost', 'Ghost'], ['hidden', 'Hidden']])
    .map(([m, t]) => `<button type="button" data-m="${m}" aria-pressed="${m === 'solid'}">${t}</button>`).join('') + '</span>').join('');
$('groups').onclick = e => { const b = e.target.closest('button'); if (!b) return; const g = b.parentElement.dataset.g; state.mode[g] = b.dataset.m;
  for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); compose(); };
$('cut').onclick = e => { state.cut = !state.cut; e.currentTarget.setAttribute('aria-pressed', state.cut); compose(); };
$('tap').onclick = e => { state.tap = !state.tap; e.currentTarget.setAttribute('aria-pressed', state.tap); };
$('restore').onclick = () => { for (const k in hidden) hidden[k].clear(); compose(); };
$('step').oninput = e => { playing = false; $('play').textContent = 'Build'; state.step = +e.target.value; compose(); };
let last = 0;
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? 'Pause' : 'Build'; if (playing && state.step >= 3) state.step = 0; last = performance.now(); };
function tick() { const now = performance.now(), dt = (now - last) / 1000; if (dt < 0.05) return; last = now;
  state.step = Math.min(3, state.step + dt * 3 / 24); $('step').value = state.step; compose();
  if (state.step >= 3) { playing = false; $('play').textContent = 'Build'; } }
$('key').innerHTML = Object.keys(TNAME).map(k => `<span><i style="background:#${TCOL[k].toString(16).padStart(6, '0')}"></i>${TNAME[k]}</span>`).join('');

function view(k) {
  if (k === 'up') { camera.position.set(S * 0.12, -S * 0.16, 1.5); controls.target.set(0, 0, ZT * 0.8); camera.fov = 78; }
  else if (k === 'top') { camera.position.set(S * 0.5, -S * 0.9, ZT + S * 2.1); controls.target.set(0, 0, PRM.pier_h); camera.fov = 42; }
  else { camera.position.set(S * 2.0, -S * 2.45, ZT * 0.72); controls.target.set(0, 0, ZT * 0.52); camera.fov = 42; }
  camera.updateProjectionMatrix(); controls.update();
}
$('vOut').onclick = () => view('out'); $('vUp').onclick = () => view('up'); $('vTop').onclick = () => view('top');
// tap a block to hide it
const ray = new THREE.Raycaster(); let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || !state.tap || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
  const hit = ray.intersectObjects(stone.children.filter(m => m.visible && !m.material.transparent), false)[0];
  if (!hit) return;
  const b = hit.object.userData.tri[hit.faceIndex];
  if (b != null) { hidden[hit.object.userData.key].add(b); compose(); $('hud').textContent = 'Block hidden. "Restore blocks" brings it back.'; }
});
syncSel(); refresh();
}
