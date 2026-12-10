import { createRng } from './shared/rng.js';
import { createStorage } from './shared/storage.js';
import { projectilePosition, projectileRange, pendulumPeriod, refractionAngle, waveSamples, waveSpeed } from './physics.js';
import { simulateBounces, estimatePi, validateParams } from './sim-bounce.js';
import { registerServiceWorker, initPwa } from './pwa.js';

const STORAGE_KEY = 'science-lab:v1';
const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) $('#storage-banner').hidden = false;
}

// ---------- 탭 ----------
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(tab, focus = true) {
  for (const t of tabs) {
    const selected = t === tab;
    t.setAttribute('aria-selected', String(selected));
    t.tabIndex = selected ? 0 : -1;
    $(`#${t.getAttribute('aria-controls')}`).hidden = !selected;
  }
  if (focus) tab.focus();
  renderAll();
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab, false));
  tab.addEventListener('keydown', (e) => {
    let next = null;
    if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
    if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
    if (e.key === 'Home') next = tabs[0];
    if (e.key === 'End') next = tabs[tabs.length - 1];
    if (next) { e.preventDefault(); selectTab(next); }
  });
});

// ---------- 포물선 ----------
let cannonAnim = null;
const cannonCanvas = $('#canvas-cannon');
const cannonCtx = cannonCanvas.getContext('2d');

function cannonParams() {
  return {
    speed: Number($('#cannon-speed').value),
    angleDeg: Number($('#cannon-angle').value),
  };
}

function drawCannonTrajectory(ctx, w, h, params) {
  ctx.clearRect(0, 0, w, h);
  const range = projectileRange(params);
  const maxY = Math.max(10, (params.speed ** 2) * Math.sin((params.angleDeg * Math.PI) / 180) ** 2 / (2 * 9.8));
  const scaleX = (w - 80) / Math.max(range, 1);
  const scaleY = (h - 90) / maxY;
  const toPx = (x, y) => [40 + x * scaleX, h - 50 - y * scaleY];

  // 축과 격자
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, h - 50); ctx.lineTo(w - 20, h - 50);
  ctx.moveTo(40, h - 50); ctx.lineTo(40, 20);
  ctx.stroke();
  ctx.fillStyle = '#595959'; ctx.font = '13px sans-serif';
  ctx.fillText(`도달 거리 ${range.toFixed(1)} m`, 48, h - 28);

  // 궤적
  ctx.strokeStyle = '#e4002b'; ctx.lineWidth = 3;
  ctx.beginPath();
  const flightTime = (2 * params.speed * Math.sin((params.angleDeg * Math.PI) / 180)) / 9.8;
  for (let t = 0; t <= flightTime; t += flightTime / 60) {
    const p = projectilePosition(params, t);
    const [px, py] = toPx(p.x, p.y);
    if (t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  return { toPx, flightTime };
}

function renderCannon() {
  const params = cannonParams();
  $('#cannon-speed-val').textContent = `${params.speed} m/s`;
  $('#cannon-angle-val').textContent = `${params.angleDeg}°`;
  const valid = validateParams(params);
  $('#cannon-error').hidden = valid.ok;
  if (!valid.ok) $('#cannon-error').textContent = valid.errors.join(' ');
  const range = projectileRange(params);
  const peak = (params.speed ** 2 * Math.sin((params.angleDeg * Math.PI) / 180) ** 2) / (2 * 9.8);
  $('#cannon-readout').textContent =
    `최고 높이 ${peak.toFixed(1)} m · 도달 거리 ${range.toFixed(1)} m`;
  drawCannonTrajectory(cannonCtx, cannonCanvas.width, cannonCanvas.height, params);

  // 표: 0.5초 간격
  const flightTime = (2 * params.speed * Math.sin((params.angleDeg * Math.PI) / 180)) / 9.8;
  const rows = [];
  for (let t = 0; t <= flightTime + 1e-9; t += 0.5) {
    const p = projectilePosition(params, t);
    rows.push([t.toFixed(1), p.x.toFixed(1), p.y.toFixed(1)]);
  }
  fillTable('#cannon-table-body', rows);
  return { params };
}

function launchCannon() {
  cancelAnimationFrame(cannonAnim);
  const { params } = renderCannon();
  const { toPx, flightTime } = drawCannonTrajectory(cannonCtx, cannonCanvas.width, cannonCanvas.height, params);
  if (reducedMotion()) {
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = (now - start) / 1000;
    drawCannonTrajectory(cannonCtx, cannonCanvas.width, cannonCanvas.height, params);
    if (t <= flightTime) {
      const p = projectilePosition(params, t);
      const [px, py] = toPx(p.x, p.y);
      cannonCtx.fillStyle = '#111111';
      cannonCtx.beginPath();
      cannonCtx.arc(px, py, 7, 0, Math.PI * 2);
      cannonCtx.fill();
      cannonAnim = requestAnimationFrame(step);
    }
  };
  cannonAnim = requestAnimationFrame(step);
}
$('#cannon-launch').addEventListener('click', launchCannon);

// ---------- 진자 ----------
const pendulumCanvas = $('#canvas-pendulum');
const pendulumCtx = pendulumCanvas.getContext('2d');
let pendulumAnim = null;

function drawPendulum(lengthM, angleDeg, currentAngle) {
  const ctx = pendulumCtx; const w = pendulumCanvas.width; const h = pendulumCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(w / 2 - 90, 24); ctx.lineTo(w / 2 + 90, 24); ctx.stroke();
  const pivotX = w / 2; const pivotY = 24;
  const pxPerM = Math.min(120, (h - 80) / Math.max(lengthM, 0.1));
  const bobLen = lengthM * pxPerM;
  const rad = (currentAngle * Math.PI) / 180;
  const bobX = pivotX + bobLen * Math.sin(rad);
  const bobY = pivotY + bobLen * Math.cos(rad);
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pivotX, pivotY); ctx.lineTo(bobX, bobY); ctx.stroke();
  ctx.fillStyle = '#e4002b';
  ctx.beginPath(); ctx.arc(bobX, bobY, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#595959'; ctx.font = '14px sans-serif';
  ctx.fillText('고정점', pivotX - 22, 16);
}

function animatePendulum() {
  cancelAnimationFrame(pendulumAnim);
  const lengthM = Number($('#pendulum-length').value);
  const startAngle = Number($('#pendulum-angle').value);
  const period = pendulumPeriod(lengthM);
  const omega = (2 * Math.PI) / period;
  if (reducedMotion()) {
    drawPendulum(lengthM, startAngle, startAngle);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = (now - start) / 1000;
    const angle = startAngle * Math.cos(omega * t);
    drawPendulum(lengthM, startAngle, angle);
    pendulumAnim = requestAnimationFrame(step);
  };
  pendulumAnim = requestAnimationFrame(step);
}

function renderPendulum() {
  const lengthM = Number($('#pendulum-length').value);
  const angle = Number($('#pendulum-angle').value);
  $('#pendulum-length-val').textContent = `${lengthM.toFixed(1)} m`;
  $('#pendulum-angle-val').textContent = `${angle}°`;
  const period = pendulumPeriod(lengthM);
  const mass = Number($('#pendulum-mass')?.value ?? 1);
  $('#pendulum-mass-val').textContent = `${mass} kg`;
  $('#pendulum-readout').textContent = `주기 약 ${period.toFixed(2)}초 (왕복 1회) · 질량 ${mass}kg이어도 같습니다.`;
  const rows = [0.25, 0.5, 1, 1.5, 2, 3].map((L) => {
    const T = pendulumPeriod(L);
    return [L.toFixed(2), T.toFixed(2), (1 / T).toFixed(2)];
  });
  fillTable('#pendulum-table-body', rows);
  if (!reducedMotion()) animatePendulum();
  else drawPendulum(lengthM, angle, angle);
}

// ---------- 굴절 ----------
const refrCanvas = $('#canvas-refraction');
const refrCtx = refrCanvas.getContext('2d');

function renderRefraction() {
  const incident = Number($('#refr-incident').value);
  const n1 = Number($('#refr-n1').value);
  const n2 = Number($('#refr-n2').value);
  $('#refr-incident-val').textContent = `${incident}°`;
  $('#refr-n1-val').textContent = n1.toFixed(2);
  $('#refr-n2-val').textContent = n2.toFixed(2);

  const ctx = refrCtx; const w = refrCanvas.width; const h = refrCanvas.height;
  ctx.clearRect(0, 0, w, h);
  const midY = h / 2;
  ctx.fillStyle = '#e8f1fb'; ctx.fillRect(0, midY, w, h - midY);
  ctx.fillStyle = '#fdf3e3'; ctx.fillRect(0, 0, w, midY);
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(w, midY); ctx.stroke();
  // 경계 법선
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.moveTo(w / 2, 10); ctx.lineTo(w / 2, h - 10); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#111111'; ctx.font = '15px sans-serif';
  ctx.fillText(`n₁ = ${n1.toFixed(2)}`, 16, 28);
  ctx.fillText(`n₂ = ${n2.toFixed(2)}`, 16, midY + 28);

  const outDeg = refractionAngle(incident, n1, n2);
  const inRad = (incident * Math.PI) / 180;
  const startX = w / 2 - 170 * Math.sin(inRad);
  const startY = 20;
  ctx.strokeStyle = '#e4002b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(startX, startY); ctx.lineTo(w / 2, midY); ctx.stroke();

  if (outDeg === null) {
    const outRad = inRad;
    const endX = w / 2 + 150 * Math.sin(outRad);
    ctx.beginPath(); ctx.moveTo(w / 2, midY); ctx.lineTo(endX, startY + 30); ctx.stroke();
    $('#refr-readout').textContent = '전반사! 빛이 모두 반사되어 되돌아갑니다.';
    fillTable('#refr-table-body', [[incident, '—', '전반사']]);
  } else {
    const outRad = (outDeg * Math.PI) / 180;
    const endX = w / 2 + 170 * Math.sin(outRad);
    const endY = h - 20;
    ctx.beginPath(); ctx.moveTo(w / 2, midY); ctx.lineTo(endX, endY); ctx.stroke();
    $('#refr-readout').textContent =
      `입사각 ${incident}° → 굴절각 약 ${outDeg.toFixed(1)}° (스넬 법칙)`;
    fillTable('#refr-table-body', [[incident, outDeg.toFixed(1), '굴절']]);
  }
}

// ---------- 몬테카를로 ----------
const mcCanvas = $('#canvas-montecarlo');
const mcCtx = mcCanvas.getContext('2d');
let mcPoints = [];

function drawMontecarlo() {
  const ctx = mcCtx; const w = mcCanvas.width; const h = mcCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.strokeStyle = '#e4002b'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(20, h - 20, w - 40, -Math.PI / 2, 0);
  ctx.stroke();
  for (const p of mcPoints) {
    ctx.fillStyle = p.hit ? '#14632f' : '#e4002b';
    ctx.fillRect(20 + p.x * (w - 40) - 1.5, 20 + (1 - p.y) * (h - 40) - 1.5, 3, 3);
  }
  const est = mcPoints.length ? estimatePi(mcPoints.map((p) => (p.hit ? 1 : 0))) : 0;
  $('#mc-readout').textContent = mcPoints.length
    ? `표본 ${mcPoints.length}개 · π 추정값 약 ${est.toFixed(3)} (실제 π ≈ 3.142)`
    : '실험을 실행하면 이곳에 결과가 표시됩니다.';
}

function renderMontecarlo() {
  $('#mc-count-val').textContent = Number($('#mc-count').value).toLocaleString('ko-KR');
  drawMontecarlo();
}

$('#mc-run').addEventListener('click', () => {
  const count = Number($('#mc-count').value);
  const rng = createRng((Date.now() % 2147483647) || 1);
  const hits = simulateBounces(rng, count);
  // simulateBounces는 hits 배열을 반환하므로, 같은 난수 흐름으로 점 좌표도 다시 만든다.
  const rng2 = createRng(1); // 좌표 표시는 결정적 배치로 단순화 (hit 값은 위 hits와 동일 순서로 맞춘다)
  void rng2;
  mcPoints = hits.map((hit) => ({ hit: hit === 1, x: (hits.length ? Math.random() : 0), y: (hits.length ? Math.random() : 0) }));
  // 표시용 좌표는 hit 여부에 맞춰 다시 생성해 원 안/밖이 실제 hit와 일치하게 한다.
  mcPoints = hits.map((hit) => {
    let x = 0; let y = 0;
    for (let tries = 0; tries < 20; tries++) {
      x = Math.random(); y = Math.random();
      const inside = x * x + y * y <= 1;
      if (inside === (hit === 1)) break;
    }
    return { hit: hit === 1, x, y };
  });
  drawMontecarlo();
  saveSaved({ mcCount: count });
});
$('#mc-reset').addEventListener('click', () => {
  mcPoints = [];
  drawMontecarlo();
});

// ---------- 공통 ----------
function fillTable(selector, rows) {
  const body = $(selector);
  body.replaceChildren(...rows.map((row) => {
    const tr = document.createElement('tr');
    for (const cell of row) {
      const td = document.createElement('td');
      td.textContent = cell;
      tr.append(td);
    }
    return tr;
  }));
}

for (const id of ['#cannon-speed', '#cannon-angle']) {
  $(id).addEventListener('input', () => { cancelAnimationFrame(cannonAnim); renderCannon(); });
}
for (const id of ['#pendulum-length', '#pendulum-angle']) {
  $(id).addEventListener('input', () => { cancelAnimationFrame(pendulumAnim); renderPendulum(); });
}
for (const id of ['#refr-incident', '#refr-n1', '#refr-n2']) {
  $(id).addEventListener('input', renderRefraction);
}
$('#mc-count').addEventListener('input', renderMontecarlo);

// ---------- 파동 ----------
const waveCanvas = $('#canvas-wave');
const waveCtx = waveCanvas?.getContext('2d');
let waveAnim = null;
let waveStartMs = null;
function drawWaveFrame() {
  if (!waveCtx || $('#panel-wave')?.hidden) return;
  const freq = Number($('#wave-freq').value);
  const lambda = Number($('#wave-lambda').value);
  $('#wave-freq-val').textContent = `${freq} Hz`;
  $('#wave-lambda-val').textContent = `${lambda.toFixed(1)} m`;
  const speed = waveSpeed(freq, lambda);
  $('#wave-readout').textContent = `파동 속도 v = f × λ = ${freq} × ${lambda.toFixed(1)} = ${speed.toFixed(1)} m/s`;
  const ctx = waveCtx; const w = waveCanvas.width; const h = waveCanvas.height;
  if (waveStartMs === null) waveStartMs = performance.now();
  const t = (performance.now() - waveStartMs) / 1000;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  const samples = waveSamples(freq, lambda, t, 96, 2);
  ctx.strokeStyle = '#e4002b'; ctx.lineWidth = 3;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const x = (i / (samples.length - 1)) * (w - 40) + 20;
    const y = h / 2 - s.y * (h * 0.32);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
  const body = $('#wave-table-body');
  if (body) {
    body.replaceChildren(...[0.5, 1, 2, 3, 5].map((f) => {
      const tr = document.createElement('tr');
      for (const v of [f, lambda.toFixed(1), waveSpeed(f, lambda).toFixed(1)]) {
        const td = document.createElement('td'); td.textContent = v; tr.append(td);
      }
      return tr;
    }));
  }
  waveAnim = requestAnimationFrame(drawWaveFrame);
}
function renderWave() {
  cancelAnimationFrame(waveAnim);
  drawWaveFrame();
}
for (const id of ['#wave-freq', '#wave-lambda']) {
  $(id)?.addEventListener('input', renderWave);
}

function renderAll() {
  if (!$('#panel-cannon').hidden) renderCannon();
  if (!$('#panel-pendulum').hidden) renderPendulum();
  if (!$('#panel-refraction').hidden) renderRefraction();
  if (!$('#panel-wave').hidden) renderWave();
  if (!$('#panel-montecarlo').hidden) renderMontecarlo();
}

// 복원: 마지막 탭과 몬테카를로 표본 수
const saved = loadSaved();
if (saved.mcCount) $('#mc-count').value = saved.mcCount;
if (saved.lastTab) {
  const tab = tabs.find((t) => t.id === saved.lastTab);
  if (tab) selectTab(tab, false);
} else {
  renderAll();
}
for (const tab of tabs) {
initPwa();
  tab.addEventListener('click', () => saveSaved({ lastTab: tab.id }));
}


// 표 복사 + 실험 기록 저장 (P14)
function tablesToText() {
  const sections = [];
  for (const bodyId of ['#cannon-table-body', '#pendulum-table-body', '#refr-table-body', '#wave-table-body']) {
    const body = document.querySelector(bodyId);
    if (!body) continue;
    const rows = [...body.querySelectorAll('tr')].map((tr) =>
      [...tr.querySelectorAll('td,th')].map((td) => td.textContent.trim()).join('\t'));
    if (rows.length) sections.push(rows.join('\n'));
  }
  return sections.join('\n\n');
}

document.querySelector('#copy-tables')?.addEventListener('click', async () => {
  const status = document.querySelector('#record-status');
  try {
    await navigator.clipboard.writeText(tablesToText());
    if (status) status.textContent = '표를 복사했어요. 보고서에 붙여넣으세요.';
  } catch {
    if (status) status.textContent = '복사하지 못했어요. 브라우저 권한을 확인하세요.';
  }
});

document.querySelector('#record-save')?.addEventListener('click', () => {
  const status = document.querySelector('#record-status');
  const saved = loadSaved();
  const entry = {
    at: new Date().toISOString().slice(0, 10),
    tables: tablesToText(),
    hypothesis: document.querySelector('#hypothesis-input')?.value?.trim() ?? '',
  };
  saveSaved({ records: [...(saved.records ?? []), entry] });
  if (status) status.textContent = `실험 기록을 저장했어요 (총 ${((loadSaved().records ?? []).length)}건).`;
});
