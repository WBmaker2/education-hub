import { createRng } from './shared/rng.js';
import { scoreAnswer } from './shared/scoring.js';
import { createStorage } from './shared/storage.js';
import { validateMissionPack } from './data-pack.js?v=group1';
import { buildMissionQuestions } from './mission-logic.js?v=group1';
import { buildBarChart, buildPieChart, buildGroupedBarChart } from './chart.js?v=group1';
import { summarize, surveyTemplate } from './stats.js?v=group1';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete } from './progress.js';

const STORAGE_KEY = 'data-detective:v1';
const PACK_FILE = 'missions.json';
const HINTS = {
  max: '추리 힌트: 가장 긴 막대(또는 가장 큰 원 조각)를 찾아보세요.',
  min: '추리 힌트: 가장 짧은 막대(또는 가장 작은 원 조각)를 찾아보세요.',
  total: '추리 힌트: 모든 값을 하나씩 더해 보세요.',
  mean: '추리 힌트: 합계를 항목 수로 나누어 보세요.',
  range: '추리 힌트: 가장 큰 값에서 가장 작은 값을 빼 보세요.',
  count: '추리 힌트: 표에서 해당 항목의 값을 확인하세요.',
  'compare-winner': '추리 힌트: 두 막대의 길이를 비교해 보세요.',
  'compare-diff': '추리 힌트: 두 값의 차를 구해 보세요.',
  trend: '추리 힌트: 처음과 끝 값을 비교해 흐름을 보세요.',
};

const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const els = {
  banner: $('#storage-banner'), error: $('#load-error'),
  setup: $('#screen-setup'), missionScreen: $('#screen-mission'), labScreen: $('#screen-lab'),
  missionField: $('#mission-field'), missionSelect: $('#mission-select'),
  record: $('#record-summary'),
  missionTitle: $('#mission-title'), missionStory: $('#mission-story'),
  missionChart: $('#mission-chart'), missionTableBody: $('#mission-table-body'),
  missionScore: $('#mission-score'), missionCombo: $('#mission-combo'), missionCount: $('#mission-count'),
  missionPrompt: $('#mission-prompt'), missionChoices: $('#mission-choices'),
  missionFeedback: $('#mission-feedback'), missionHint: $('#mission-hint'),
  missionDone: $('#mission-done'), missionDoneText: $('#mission-done-text'),
  missionNext: $('#mission-next'),
  labRows: $('#lab-rows'), labAdd: $('#lab-add'), labError: $('#lab-error'), labChart: $('#lab-chart'),
};

let missions = [];
let missionState = null;
let labChartType = 'bar';
let missionChartType = 'bar';

function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) els.banner.hidden = false;
}

function refreshRecord() {
  const saved = loadSaved();
  const completed = saved.completedMissions ?? [];
  const parts = [];
  if (completed.length) parts.push(`완료한 미션 ${completed.length}개`);
  if (saved.bestScore) parts.push(`미션 최고 점수 ${saved.bestScore}점`);
  els.record.textContent = parts.length ? parts.join(' · ') : '아직 해결한 사건이 없습니다.';
  if (!storage.isPersistent) els.banner.hidden = false;
}

function showScreen(name) {
  els.setup.hidden = name !== 'setup';
  els.missionScreen.hidden = name !== 'mission';
  els.labScreen.hidden = name !== 'lab';
  const heading = { setup: '#setup-title', mission: '#mission-title', lab: '#lab-title' }[name];
  $(heading).focus();
}

// ---------- 설정 ----------
function refreshMissionField() {
  const mode = document.querySelector('input[name="mode"]:checked').value;
  els.missionField.hidden = mode !== 'mission';
}
for (const radio of document.querySelectorAll('input[name="mode"]')) {
  radio.addEventListener('change', refreshMissionField);
}
$('#setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const mode = document.querySelector('input[name="mode"]:checked').value;
  if (mode === 'lab') {
    showScreen('lab');
    renderLab();
    return;
  }
  const mission = missions.find((m) => m.id === els.missionSelect.value);
  if (mission) startMission(mission);
});

// ---------- 미션 ----------
function renderChartInto(container, data, type) {
  container.innerHTML = type === 'pie' ? buildPieChart(data) : buildBarChart(data);
  container.querySelector('svg')?.setAttribute('aria-hidden', 'false');
}

function setChartToggle(selector, value) {
  for (const btn of document.querySelectorAll(selector)) {
    btn.setAttribute('aria-pressed', String(btn.dataset.chart === value));
  }
}

function startMission(mission) {
  const rng = createRng((Date.now() % 2147483647) || 1);
  missionState = {
    mission,
    questions: buildMissionQuestions(rng, mission.data, mission.focusLabel, mission.countPrompt, mission.compare?.otherLabel),
    index: 0, score: 0, combo: 0, maxCombo: 0, correct: 0, locked: false,
  };
  missionChartType = 'bar';
  setChartToggle('.chart-type', 'bar');

  els.missionTitle.textContent = mission.title;
  els.missionStory.textContent = mission.story;
  renderChartInto(els.missionChart, mission.data, missionChartType);
  els.missionTableBody.replaceChildren(...mission.data.map((d) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th'); th.scope = 'row'; th.textContent = d.label;
    const td = document.createElement('td'); td.textContent = d.value;
    tr.append(th, td);
    return tr;
  }));
  els.missionDone.hidden = true;

  const idx = missions.findIndex((m) => m.id === mission.id);
  els.missionNext.hidden = idx >= missions.length - 1;
  renderMissionQuestion();
  showScreen('mission');
}

function renderMissionQuestion() {
  const q = missionState.questions[missionState.index];
  missionState.locked = false;
  els.missionPrompt.textContent = q.prompt;
  els.missionHint.hidden = true;
  els.missionFeedback.textContent = '';
  els.missionFeedback.className = 'feedback';
  els.missionScore.textContent = missionState.score;
  els.missionCombo.textContent = missionState.combo;
  els.missionCount.textContent = `${missionState.index + 1} / ${missionState.questions.length}`;
  els.missionChoices.replaceChildren(...q.choices.map((choice) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.dataset.value = String(choice);
    btn.textContent = choice;
    btn.addEventListener('click', () => answerMission(choice));
    return btn;
  }));
}

function answerMission(choice) {
  if (!missionState || missionState.locked) return;
  const q = missionState.questions[missionState.index];
  const correct = String(choice) === String(q.answer);
  missionState.locked = true;
  const scored = scoreAnswer({ correct, combo: missionState.combo, timeLeftSec: 0, totalSec: 0 });
  missionState.score += scored.points;
  missionState.combo = scored.combo;
  missionState.maxCombo = Math.max(missionState.maxCombo, missionState.combo);
  if (correct) missionState.correct += 1;

  for (const btn of els.missionChoices.children) {
    btn.disabled = true;
    if (btn.dataset.value === String(q.answer)) btn.classList.add('is-correct');
    else if (btn.dataset.value === String(choice)) btn.classList.add('is-wrong');
  }
  els.missionFeedback.className = `feedback ${correct ? 'is-ok' : 'is-bad'}`;
  els.missionFeedback.textContent = correct
    ? `단서를 찾았어요! +${scored.points}점${missionState.combo >= 2 ? ` · ${missionState.combo}콤보` : ''}`
    : `아쉬워요. 정답은 ${q.answer}입니다.`;
  els.missionScore.textContent = missionState.score;
  els.missionCombo.textContent = missionState.combo;

  setTimeout(() => {
    if (!missionState) return;
    missionState.index += 1;
    if (missionState.index >= missionState.questions.length) finishMission();
    else renderMissionQuestion();
  }, 1300);
}

function finishMission() {
  const { mission, correct, questions, score, maxCombo } = missionState;
  const saved = loadSaved();
  const completed = new Set(saved.completedMissions ?? []);
  completed.add(mission.id);
  saveSaved({
    completedMissions: [...completed],
    bestScore: Math.max(saved.bestScore ?? 0, score),
  });
  const stars = correct >= 5 ? '★★★' : correct >= 3 ? '★★☆' : '★☆☆';
  els.missionDoneText.textContent =
    `사건 해결! ${questions.length}개 단서 중 ${correct}개를 맞혔어요. ${stars} 점수 ${score}점, 최고 콤보 ${maxCombo}콤보입니다.`;
  els.missionDone.hidden = false;
  refreshRecord();
  missionState = null;
  if (!els.missionNext.hidden) els.missionNext.focus();
}

$('#mission-hint-button').addEventListener('click', () => {
  if (!missionState) return;
  const q = missionState.questions[missionState.index];
  els.missionHint.textContent = HINTS[q.kind] ?? '';
  els.missionHint.hidden = false;
});
for (const btn of document.querySelectorAll('.chart-type')) {
  btn.addEventListener('click', () => {
    missionChartType = btn.dataset.chart;
    setChartToggle('.chart-type', missionChartType);
    if (missionState) renderChartInto(els.missionChart, missionState.mission.data, missionChartType);
  });
}
$('#mission-again').addEventListener('click', () => {
  const id = els.missionSelect.value;
  const m = missions.find((x) => x.id === id);
  if (m) startMission(m);
});
els.missionNext.addEventListener('click', () => {
  const idx = missions.findIndex((m) => m.id === els.missionSelect.value);
  const next = missions[idx + 1];
  if (next) {
    els.missionSelect.value = next.id;
    startMission(next);
  }
});

// ---------- 자유 실험실 ----------
function fmtNum(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

function labRowElement(row) {
  const wrap = document.createElement('div');
  wrap.className = 'lab-row';

  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.className = 'row-label';
  labelInput.value = row?.label ?? '';
  labelInput.placeholder = '항목 이름 (예: 사과)';
  labelInput.setAttribute('aria-label', '항목 이름');

  const valueInput = document.createElement('input');
  valueInput.type = 'number';
  valueInput.min = '0';
  valueInput.className = 'row-value';
  valueInput.value = row?.value ?? '';
  valueInput.placeholder = '값';
  valueInput.setAttribute('aria-label', '항목 값');

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn btn-ghost';
  del.textContent = '삭제';
  del.setAttribute('aria-label', `${labelInput.value || '항목'} 삭제`);
  del.addEventListener('click', () => {
    wrap.remove();
    renderLab();
  });

  for (const input of [labelInput, valueInput]) {
    input.addEventListener('input', renderLab);
  }
  wrap.append(labelInput, valueInput, del);
  return wrap;
}

function readLabRows() {
  return [...els.labRows.querySelectorAll('.lab-row')].map((row) => ({
    label: row.querySelector('.row-label').value.trim(),
    value: Number(row.querySelector('.row-value').value),
  }));
}

function renderLab() {
  // 완전히 빈 행(새로 추가한 행)은 검증에서 제외하고, 입력이 시작되면 오류를 알려 준다.
  const data = readLabRows().filter((r) => !(r.label === '' && r.value === 0));
  try {
    const s = summarize(data);
    els.labError.hidden = true;
    renderChartInto(els.labChart, data, labChartType);
    $('#stat-count').textContent = s.count;
    $('#stat-total').textContent = fmtNum(s.total);
    $('#stat-mean').textContent = fmtNum(s.mean);
    $('#stat-max').textContent = `${s.max.label} (${fmtNum(s.max.value)})`;
    $('#stat-min').textContent = `${s.min.label} (${fmtNum(s.min.value)})`;
    $('#stat-range').textContent = fmtNum(s.range);
  } catch (err) {
    els.labError.textContent = err.message;
    els.labError.hidden = false;
    els.labChart.innerHTML = '';
    for (const id of ['#stat-count', '#stat-total', '#stat-mean', '#stat-max', '#stat-min', '#stat-range']) {
      $(id).textContent = '-';
    }
  }
  saveSaved({ labRows: readLabRows() });
}

document.querySelector('#lab-template')?.addEventListener('click', () => {
  els.labRows.replaceChildren(...surveyTemplate().map((row) => labRowElement(row)));
  renderLab();
});

document.querySelector('#lab-download')?.addEventListener('click', () => {
  const svg = els.labChart.querySelector('svg');
  if (!svg) return;
  const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '내-그래프.svg';
  a.click();
  URL.revokeObjectURL(url);
});

els.labAdd.addEventListener('click', () => {
  els.labRows.append(labRowElement({}));
  renderLab();
  els.labRows.lastElementChild?.querySelector('.row-label')?.focus();
});
for (const btn of document.querySelectorAll('.lab-chart-type')) {
  btn.addEventListener('click', () => {
    labChartType = btn.dataset.chart;
    setChartToggle('.lab-chart-type', labChartType);
    renderLab();
  });
}

for (const btn of document.querySelectorAll('.home-button')) {
  btn.addEventListener('click', () => {
    missionState = null;
    refreshRecord();
    showScreen('setup');
  });
}

// ---------- 로드 ----------
async function init() {
  // 자유 실험실 행 복원 (없으면 예시 데이터)
  const savedRows = loadSaved().labRows;
  const initial = Array.isArray(savedRows) && savedRows.length > 0
    ? savedRows
    : [{ label: '사과', value: 3 }, { label: '딸기', value: 5 }, { label: '바나나', value: 2 }];
  for (const row of initial) els.labRows.append(labRowElement(row));

  try {
    const res = await fetch(`content/packs/${PACK_FILE}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const pack = await res.json();
    const { ok, errors } = validateMissionPack(pack);
    if (!ok) throw new Error(errors.join(', '));
    missions = pack.missions;
    for (const m of missions) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = `${m.title} — ${m.data.length}개 항목`;
      els.missionSelect.append(opt);
    }
    els.missionSelect.disabled = false;
    refreshMissionField();
    refreshRecord();
  } catch (err) {
    console.error(err);
    els.error.hidden = false;
  }
}

init();
initPwa();


let labCompareOn = false;
document.querySelector('#lab-compare')?.addEventListener('click', () => {
  labCompareOn = !labCompareOn;
  if (!labCompareOn) { renderLab(); return; }
  const data = readLabRows().filter((r) => !(r.label === '' && r.value === 0));
  if (data.length < 2) {
    els.labError.textContent = '겹쳐 보려면 항목이 2개 이상 필요합니다.';
    els.labError.hidden = false;
    labCompareOn = false;
    return;
  }
  const shifted = data.map((d) => ({ label: d.label, value: Math.max(0, d.value - 1) }));
  els.labChart.innerHTML = buildGroupedBarChart([
    { name: '내 데이터', data },
    { name: '1 적게 입력한 예시', data: shifted },
  ]);
});
