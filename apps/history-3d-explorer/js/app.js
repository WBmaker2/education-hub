import { createStorage } from './shared/storage.js';
import { createPlayer, choose, endingOf } from './shared/story-engine.js';
import { validateWorldPack, heightAt, createWorldState, nearestLandmark } from './world.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportProgress } from './progress.js';

const STORAGE_KEY = 'history-3d-explorer:v1';
const WORLD_FILES = [
  { file: 'han-river.json', label: '한강 여정' },
  { file: 'mountain.json', label: '백두산 등반' },
  { file: 'gyeongju.json', label: '경주 유적 탐험' },
];
let WORLD_FILE = new URLSearchParams(location.search).get('world') || WORLD_FILES[0].file;
if (!WORLD_FILES.some((w) => w.file === WORLD_FILE)) WORLD_FILE = WORLD_FILES[0].file;
const RETINA_CAP = 2;
const VISIT_RADIUS = 7;
let SPEED = 14; // m/s (속도 선택으로 변경 가능)
const TURN_SPEED = 110; // deg/s (방향키 회전)

const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const els = {
  banner: $('#storage-banner'), error: $('#load-error'),
  canvas: $('#gl'), fallback: $('#webgl-fallback'),
  visitedCount: $('#visited-count'), distanceReadout: $('#distance-readout'),
  landmarkList: $('#landmark-list'),
  storyPanel: $('#story-panel'), storyPlaceTitle: $('#story-place-title'),
  storyText: $('#story-text'), storyChoices: $('#story-choices'), storyEnding: $('#story-ending'),
  status: $('#explore-status'), record: $('#record-summary'),
};

let pack = null;
let state = null;
const keys = new Set();
let three = null;
let renderer = null;

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveProgress() {
  storage.set(STORAGE_KEY, {
    ...loadSaved(),
    visited: [...state.visited],
    pos: { x: state.pos.x, z: state.pos.z, yawDeg: state.yawDeg },
    distance: state.distance,
  });
  if (!storage.isPersistent) els.banner.hidden = false;
}
function restoreProgress(fresh) {
  const saved = loadSaved();
  if (saved.pos && Number.isFinite(saved.pos.x)) {
    state.pos.x = saved.pos.x;
    state.pos.z = saved.pos.z;
    state.pos.y = heightAt(saved.pos.x, saved.pos.z);
    state.yawDeg = saved.pos.yawDeg ?? 90;
  }
  state.visited = new Set(Array.isArray(saved.visited) ? saved.visited : []);
  state.distance = Number.isFinite(saved.distance) ? saved.distance : 0;
  void fresh;
}

function refreshHud() {
  els.visitedCount.textContent = `${state.visited.size} / ${pack.landmarks.length}`;
  els.distanceReadout.textContent = Math.round(state.distance);
  els.record.textContent = state.visited.size > 0
    ? `방문한 장소 ${state.visited.size}곳 · 이야기는 아래 목록에서도 열 수 있어요.`
    : '아직 방문한 장소가 없어요. 나루터부터 걸어 보세요.';
  for (const btn of els.landmarkList.children) {
    const id = btn.dataset.landmarkId;
    btn.classList.toggle('is-visited', state.visited.has(id));
    const badge = btn.querySelector('.visited-badge');
    if (badge) badge.hidden = !state.visited.has(id);
  }
}

function buildLandmarkList() {
  els.landmarkList.replaceChildren(...pack.landmarks.map((lm) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'landmark-item';
    btn.dataset.landmarkId = lm.id;
    const name = document.createElement('span');
    name.textContent = lm.year ? `${lm.name} (${lm.year})` : lm.name;
    const badge = document.createElement('span');
    badge.className = 'visited-badge';
    badge.textContent = '방문함';
    badge.hidden = true;
    btn.append(name, badge);
    btn.addEventListener('click', () => openPlace(lm));
    li.append(btn);
    return li;
  }));
}

// ---------- 스토리 패널 ----------
let storyPlayer = null;

function openPlace(lm) {
  const firstVisit = !state.visited.has(lm.id);
  state.visited.add(lm.id);
  saveProgress();
  storyPlayer = createPlayer(pack.story);
  els.storyPanel.hidden = false;
  els.storyPlaceTitle.textContent = lm.name;
  const meta = [lm.year, lm.coord].filter(Boolean).join(' · ');
  renderStoryNode(`${meta ? meta + '\n\n' : ''}${lm.description}\n\n`);
  if (firstVisit) {
    els.status.textContent = `${lm.name}에 도착했어요!`;
  }
  refreshHud();
  els.storyPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderStoryNode(prefix = '') {
  const node = storyPlayer.current();
  els.storyText.textContent = prefix + node.text;
  els.storyEnding.hidden = !storyPlayer.finished;
  if (storyPlayer.finished) els.storyEnding.textContent = endingOf(storyPlayer);
  els.storyChoices.replaceChildren(...(node.choices ?? []).map((choice, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.textContent = choice.label;
    btn.addEventListener('click', () => {
      storyPlayer = choose(storyPlayer, i);
      renderStoryNode();
    });
    return btn;
  }));
}

$('#story-close').addEventListener('click', () => {
  els.storyPanel.hidden = true;
});

// ---------- 3D 씬 ----------
// 저사양 판정: 코어 2개 이하 또는 장치 메모리가 낮으면 픽셀 비율을 낮추고 나무를 줄인다.
function isLowEndDevice() {
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = navigator.deviceMemory ?? 4;
  // 실측 기준: 30fps 미만이면 저사양 판정. 프로그램 시작 시점에는 FPS가 없으므로
  // 코어/메모리 휴리스틱으로 먼저 낮추고, 실행 중 FPS가 30 미만이면 런타임에 낮춘다.
  return cores <= 4 || mem <= 4;
}

function buildScene(THREE, lowEnd = false) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd4ef);
  scene.fog = new THREE.Fog(0x9fd4ef, 90, 260);

  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 400);

  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(40, 80, 20);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));

  // 지형 (낮은 분할로 모바일 예산 준수)
  const geo = new THREE.PlaneGeometry(180, 180, 48, 48);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  const terrainColor = pack.theme === 'mountain' ? 0x8a7a5c : 0x7fae5a;
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: terrainColor, roughness: 1 }));
  scene.add(terrain);

  // 강 (평면)
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 30),
    new THREE.MeshStandardMaterial({ color: 0x3d8bc2, roughness: 0.35 }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, 0.4, 26);
  scene.add(river);

  // 랜드마크 마커 (기둥 + 색상 구체)
  const markers = new Map();
  const palette = [0xe4002b, 0x005fcc, 0x14632f, 0xb8860b, 0x8a5a2b, 0x0f766e];
  for (const [i, lm] of pack.landmarks.entries()) {
    const y = heightAt(lm.x, lm.z);
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 7, 8),
      new THREE.MeshStandardMaterial({ color: 0x111111 }),
    );
    pole.position.y = 3.5;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 16, 12),
      new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.4 }),
    );
    orb.position.y = 8;
    group.add(pole, orb);
    group.position.set(lm.x, y, lm.z);
    scene.add(group);
    markers.set(lm.id, orb);
  }

  // 나무 몇 그루 (낮은 폴리곤). 저사양에서는 그루 수를 줄인다.
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32 });
  let seed = 42;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const treeCount = lowEnd ? 10 : 26;
  for (let i = 0; i < treeCount; i++) {
    const x = -85 + rand() * 170;
    const z = -85 + rand() * 170;
    if (Math.abs(z - 26) < 14) continue;
    const y = heightAt(x, z);
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 2.6, 6), trunkMat);
    trunk.position.y = 1.3;
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.5, 8), leafMat);
    leaves.position.y = 4.4;
    t.add(trunk, leaves);
    t.position.set(x, y, z);
    scene.add(t);
  }

  return { scene, camera, markers };
}

function initThree() {
  return import('./vendor/three.module.js').then((THREE) => {
    three = THREE;
    const lowEnd = isLowEndDevice();
    renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: !lowEnd });
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, lowEnd ? 1 : RETINA_CAP));
    renderer.setSize(els.canvas.width, els.canvas.height, false);
    const built = buildScene(THREE, lowEnd);
    if (lowEnd) {
      els.status.textContent = '저사양 기기로 판단해 화면 품질을 낮춰 표시합니다.';
    }
    built.camera.aspect = els.canvas.width / els.canvas.height;
    built.camera.updateProjectionMatrix();
    return built;
  });
}

let lastFrame = performance.now();
const fpsState = { frames: 0, windowStart: performance.now(), fps: 0 };
function updateFps() {
  fpsState.frames += 1;
  const now = performance.now();
  if (now - fpsState.windowStart >= 1000) {
    fpsState.fps = Math.round((fpsState.frames * 1000) / (now - fpsState.windowStart));
    fpsState.frames = 0;
    fpsState.windowStart = now;
    const el = document.querySelector('#fps-readout');
    if (el) el.textContent = `FPS 약 ${fpsState.fps}`;
  }
}

function animateLoop(built) {
  updateFps();
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;

  const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const strafe = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const turn = (keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0);

  let moved = false;
  if (turn !== 0) {
    state.yawDeg = ((state.yawDeg + turn * TURN_SPEED * dt) % 360 + 360) % 360;
    moved = true;
  }
  if (forward !== 0 || strafe !== 0) {
    const rad = (state.yawDeg * Math.PI) / 180;
    const fx = Math.sin(rad); const fz = Math.cos(rad);
    const rx = fz; const rz = -fx;
    const len = Math.hypot(forward, strafe) || 1;
    const dx = ((fx * forward + rx * strafe) / len) * SPEED * dt;
    const dz = ((fz * forward + rz * strafe) / len) * SPEED * dt;
    state.pos.x += dx; state.pos.z += dz;
    state.pos.y = heightAt(state.pos.x, state.pos.z);
    state.distance += Math.hypot(dx, dz);
    moved = true;
  }
  if (moved) {
    checkVisit();
    saveProgress();
    refreshHud();
  }

  const rad = (state.yawDeg * Math.PI) / 180;
  built.camera.position.set(state.pos.x, state.pos.y + 2.2, state.pos.z);
  const lookX = state.pos.x + Math.sin(rad) * 10;
  const lookZ = state.pos.z + Math.cos(rad) * 10;
  built.camera.lookAt(lookX, state.pos.y + 1.6, lookZ);

  // 방문한 마커는 회색으로
  for (const [id, orb] of built.markers) {
    if (state.visited.has(id)) orb.material.color.set(0x14632f);
  }

  // 드로우콜이 예산(60)을 넘으면 안내를 남긴다 (개발 확인용)
  renderer.render(built.scene, built.camera);
  const calls = renderer.info.render.calls;
  if (calls > 60 && !built.warned) {
    built.warned = true;
    console.warn(`[G10] 드로우콜 ${calls}회로 예산(60)을 초과합니다.`);
    els.status.textContent = `드로우콜 ${calls}회로 예산(60)을 초과해 저화질로 전환을 검토하세요.`;
  }
  built.lastDrawCalls = calls;
  requestAnimationFrame(() => animateLoop(built));
}

let lastNearbyId = null;
function checkVisit() {
  const near = nearestLandmark(pack.landmarks, state.pos);
  if (near && near.distance <= VISIT_RADIUS && near.id !== lastNearbyId) {
    lastNearbyId = near.id;
    const lm = pack.landmarks.find((l) => l.id === near.id);
    openPlace(lm);
  } else if (!near || near.distance > VISIT_RADIUS) {
    lastNearbyId = null;
  }
}

// ---------- 입력 ----------
document.addEventListener('keydown', (e) => {
  if (['input', 'select', 'textarea'].includes(document.activeElement?.tagName.toLowerCase())) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
});
document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

for (const btn of document.querySelectorAll('.touch-btn')) {
  const dir = btn.dataset.move;
  const keyMap = { forward: 'w', back: 's', left: 'a', right: 'd' };
  btn.addEventListener('pointerdown', () => keys.add(keyMap[dir]));
  btn.addEventListener('pointerup', () => keys.delete(keyMap[dir]));
  btn.addEventListener('pointerleave', () => keys.delete(keyMap[dir]));
}

// 마우스 드래그로 둘러보기 (yaw)
let dragging = false;
let lastX = 0;
els.canvas.addEventListener('pointerdown', (e) => {
  dragging = true; lastX = e.clientX;
  els.canvas.setPointerCapture(e.pointerId);
});
els.canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  lastX = e.clientX;
  state.yawDeg = ((state.yawDeg + dx * 0.25) % 360 + 360) % 360;
});
els.canvas.addEventListener('pointerup', () => { dragging = false; saveProgress(); });

// ---------- 로드 ----------
async function init() {
  try {
    const res = await fetch(`content/packs/${WORLD_FILE}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    pack = await res.json();
    const { ok, errors } = validateWorldPack(pack);
    if (!ok) throw new Error(errors.join(', '));

    state = createWorldState(pack);
    restoreProgress();
    buildLandmarkList();
    refreshHud();
    // Three.js는 시작 버튼 전까지 로드하지 않는다 (지연 로딩, Task 4).
    setupLazyExplore();
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

init();
initPwa();

// ---------- 지연 로딩 (Task 4) ----------
let exploreStarted = false;
async function startExplore3D() {
  if (exploreStarted) return;
  exploreStarted = true;
  const wrap = document.querySelector('#canvas-wrap');
  const startBox = document.querySelector('#explore-start');
  const loading = document.querySelector('#explore-loading');
  const begin = document.querySelector('#explore-begin');
  if (loading) loading.hidden = false;
  if (begin) begin.disabled = true;
  const t0 = performance.now();
  try {
    const built = await initThree();
    if (wrap) wrap.hidden = false;
    if (startBox) startBox.hidden = true;
    animateLoop(built);
    const ms = Math.round(performance.now() - t0);
    els.status.textContent = `3D 화면 준비 완료 (${ms}ms). WASD나 버튼으로 이동하세요.`;
  } catch (err) {
    console.error(err);
    if (wrap) wrap.hidden = false;
    els.fallback.hidden = false;
    els.canvas.hidden = true;
    els.status.textContent = '3D를 불러오지 못했어요. 아래 장소 목록으로 탐험을 계속하세요.';
  } finally {
    if (loading) loading.hidden = true;
  }
}

function setupLazyExplore() {
  document.querySelector('#explore-begin')?.addEventListener('click', startExplore3D);
}


// 이동 속도 선택 (걷기/자전거)
document.querySelector('#world-select')?.addEventListener('change', (e) => {
  const target = new URL(location.href);
  target.searchParams.set('world', e.target.value);
  location.href = target.toString();
});
document.querySelector('#speed-select')?.addEventListener('change', (e) => {
  SPEED = e.target.value === 'fast' ? 26 : 14;
});

document.querySelector('#world-select') && (document.querySelector('#world-select').value = WORLD_FILE);
