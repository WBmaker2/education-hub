import { createRng, randInt } from './shared/rng.js';
import { scoreAnswer } from './shared/scoring.js';
import { createStorage } from './shared/storage.js';
import {
  generateSet, packToProblems, wrongTypeCounts, recommendWrongType,
  OPERATION_LABELS, dailySeedFor, UNIT_TRACK,
} from './math-logic.js?v=pack5';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete, reportProgress, reportWeak } from './progress.js';

const STORAGE_KEY = 'math-arena:v1';
const TOTAL_QUESTIONS = 10;
const BATTLE_SECONDS = 60;

const storage = createStorage();

const els = {
  banner: document.querySelector('#storage-banner'),
  setup: document.querySelector('#screen-setup'),
  play: document.querySelector('#screen-play'),
  result: document.querySelector('#screen-result'),
  setupForm: document.querySelector('#setup-form'),
  wrongMode: document.querySelector('#wrong-mode'),
  wrongNote: document.querySelector('#wrong-mode-note'),
  record: document.querySelector('#record-summary'),
  score: document.querySelector('#hud-score'),
  combo: document.querySelector('#hud-combo'),
  count: document.querySelector('#hud-count'),
  timerWrap: document.querySelector('#hud-timer-wrap'),
  timer: document.querySelector('#hud-timer'),
  timerTrack: document.querySelector('#timer-track'),
  timerBar: document.querySelector('#timer-bar'),
  question: document.querySelector('#question-text'),
  answerForm: document.querySelector('#answer-form'),
  answerInput: document.querySelector('#answer-input'),
  choices: document.querySelector('#choices'),
  feedback: document.querySelector('#feedback'),
  hintText: document.querySelector('#hint-text'),
  hintButton: document.querySelector('#hint-button'),
  resultScore: document.querySelector('#result-score'),
  resultCorrect: document.querySelector('#result-correct'),
  resultCombo: document.querySelector('#result-combo'),
  resultBest: document.querySelector('#result-best'),
  finishOverlay: document.querySelector('#finish-overlay'),
  finishTitle: document.querySelector('#finish-title'),
  finishDesc: document.querySelector('#finish-desc'),
  finishScore: document.querySelector('#finish-score'),
  finishCorrect: document.querySelector('#finish-correct'),
  finishCombo: document.querySelector('#finish-combo'),
  finishBest: document.querySelector('#finish-best'),
  finishNext: document.querySelector('#finish-next'),
};

let state = null;
let timerId = null;

function loadSaved() {
  return storage.get(STORAGE_KEY, { wrong: [], best: 0 }) ?? { wrong: [], best: 0 };
}

function refreshSetup() {
  const saved = loadSaved();
  const wrongs = saved.wrong ?? [];
  els.wrongMode.disabled = wrongs.length === 0;
  const rec = recommendWrongType(wrongs);
  els.wrongNote.textContent = wrongs.length === 0
    ? '틀린 문제가 없습니다'
    : `틀린 문제 ${wrongs.length}개 다시 풀기${rec ? ` · ${OPERATION_LABELS[rec] ?? rec} 복습 추천` : ''}`;
  const parts = [];
  if (saved.best) parts.push(`내 최고 기록 ${saved.best}점`);
  parts.push(`오답 ${wrongs.length}문제`);
  parts.push(`단원 트랙: ${UNIT_TRACK.map((u) => u.label).join(' → ')}`);
  els.record.textContent = parts.join(' · ');
  if (!storage.isPersistent) els.banner.hidden = false;
}

function showScreen(name) {
  els.setup.hidden = name !== 'setup';
  els.play.hidden = name !== 'play';
  els.result.hidden = name !== 'result';
  const heading = { setup: '#setup-title', play: '#play-title', result: '#result-title' }[name];
  document.querySelector(heading).focus();
}

function makeChoices(rng, answer) {
  const values = new Set([answer]);
  const candidates = [answer + 1, answer - 1, answer + 10, answer - 10, answer + 2, answer * 2];
  for (const c of candidates) {
    if (values.size >= 4) break;
    if (c >= 0 && c !== answer) values.add(c);
  }
  let guard = 0;
  while (values.size < 4 && guard < 50) {
    guard += 1;
    values.add(Math.max(0, answer + randInt(rng, -9, 9)));
  }
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function currentProblem() {
  return state.problems[state.index];
}

function renderKeypad() {
  const pad = document.querySelector('#keypad');
  if (!pad) return;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'back'];
  pad.replaceChildren(...keys.map((k) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-ghost';
    btn.textContent = k === 'back' ? '지우기' : k;
    btn.setAttribute('aria-label', k === 'back' ? '한 글자 지우기' : `${k} 입력`);
    btn.addEventListener('click', () => {
      if (state?.locked) return;
      if (k === 'back') els.answerInput.value = els.answerInput.value.slice(0, -1);
      else els.answerInput.value += k;
      els.answerInput.focus();
    });
    return btn;
  }));
}

function renderProblem() {
  const p = currentProblem();
  els.question.textContent = p.prompt;
  els.count.textContent = `${state.index + 1} / ${state.problems.length}`;
  els.score.textContent = state.score;
  els.combo.textContent = state.combo;
  els.feedback.textContent = '';
  els.feedback.className = 'feedback';
  els.hintText.hidden = true;
  els.hintText.textContent = '';
  els.answerInput.value = '';
  els.answerInput.disabled = false;
  els.hintButton.disabled = false;

  renderKeypad();

  els.choices.replaceChildren(
    ...state.choices.map((value, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.dataset.value = String(value);
      btn.textContent = value;
      btn.setAttribute('aria-label', `보기 ${i + 1}: ${value}`);
      btn.addEventListener('click', () => answer(value));
      return btn;
    }),
  );
  els.answerInput.focus();
}

const PACK_FILES = {
  basic: 'content/packs/math-basic.json',
  multiples: 'content/packs/multiples.json',
};
const packCache = new Map();
let activePack = null;

async function loadPack(name) {
  const file = PACK_FILES[name] ?? PACK_FILES.basic;
  if (packCache.has(file)) return packCache.get(file);
  const res = await fetch(file, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const pack = await res.json();
  packCache.set(file, pack);
  return pack;
}

async function loadSelectedPack(data) {
  activePack = await loadPack(String(data?.get('pack') ?? 'basic'));
  return activePack;
}

function startRound({ mode, level }) {
  hideFinishOverlay();
  const today = new Date().toISOString().slice(0, 10);
  const rng = createRng(mode === 'daily' ? dailySeedFor(today) : ((Date.now() % 2147483647) || 1));
  let problems;
  let total;
  if (mode === 'wrong') {
    const saved = loadSaved();
    problems = (saved.wrong ?? []).slice(0, TOTAL_QUESTIONS).map((w) => ({ ...w }));
    total = problems.length;
  } else if (mode === 'daily') {
    problems = generateSet(rng, level, TOTAL_QUESTIONS);
    total = problems.length;
  } else if (mode === 'pack') {
    problems = packToProblems(activePack, rng, TOTAL_QUESTIONS);
    total = problems.length;
  } else {
    problems = generateSet(rng, level, TOTAL_QUESTIONS);
    total = TOTAL_QUESTIONS;
  }
  state = {
    mode, level, rng, problems, index: 0,
    score: 0, combo: 0, maxCombo: 0, correct: 0,
    startedAt: Date.now(),
    timeLeftSec: (mode === 'battle' || mode === 'daily') ? BATTLE_SECONDS : 0,
    locked: false,
    choices: [],
  };
  const battle = mode === 'battle' || mode === 'daily';
  els.timerWrap.hidden = !battle;
  els.timerTrack.hidden = !battle;

  clearInterval(timerId);
  if (battle) {
    timerId = setInterval(tickTimer, 250);
    tickTimer();
  } else {
    els.timer.textContent = '무제한';
  }

  showScreen('play');
  nextProblem();
}

function tickTimer() {
  if (!state) return;
  const elapsed = (Date.now() - state.startedAt) / 1000;
  state.timeLeftSec = Math.max(0, BATTLE_SECONDS - elapsed);
  els.timer.textContent = `${Math.ceil(state.timeLeftSec)}초`;
  els.timerBar.style.width = `${(state.timeLeftSec / BATTLE_SECONDS) * 100}%`;
  if (state.timeLeftSec <= 0) finishRound('timeout');
}

function nextProblem() {
  const p = currentProblem();
  state.locked = false;
  state.choices = makeChoices(state.rng, p.answer);
  renderProblem();
}

function answer(value) {
  if (!state || state.locked) return;
  const p = currentProblem();
  const correct = Number(value) === p.answer;
  state.locked = true;

  const totalSec = state.mode === 'battle' ? BATTLE_SECONDS : 0;
  const scored = scoreAnswer({
    correct,
    combo: state.combo,
    timeLeftSec: state.mode === 'battle' ? state.timeLeftSec : 0,
    totalSec,
  });
  state.score += scored.points;
  state.combo = scored.combo;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  if (correct) state.correct += 1;

  const saved = loadSaved();
  const wrong = new Map((saved.wrong ?? []).map((w) => [w.prompt, w]));
  if (!correct) {
    wrong.set(p.prompt, {
      prompt: p.prompt, answer: p.answer, hint: p.hint,
      explanation: p.explanation, operation: p.operation, level: p.level,
    });
  } else {
    wrong.delete(p.prompt);
  }
  saved.wrong = [...wrong.values()];
  storage.set(STORAGE_KEY, saved);
  if (!storage.isPersistent) els.banner.hidden = false;

  for (const btn of els.choices.children) {
    btn.disabled = true;
    const v = Number(btn.dataset.value);
    if (v === p.answer) btn.classList.add('is-correct');
    else if (v === Number(value)) btn.classList.add('is-wrong');
  }
  els.answerInput.disabled = true;
  els.hintButton.disabled = true;

  els.feedback.className = `feedback ${correct ? 'is-ok' : 'is-bad'}`;
  els.feedback.textContent = correct
    ? `정답! +${scored.points}점${state.combo >= 2 ? ` · ${state.combo}콤보` : ''}`
    : `아쉬워요. 정답은 ${p.answer}입니다. ${p.explanation}`;

  els.score.textContent = state.score;
  els.combo.textContent = state.combo;

  setTimeout(() => {
    if (!state) return;
    if ((state.mode === 'battle' || state.mode === 'daily') && state.timeLeftSec <= 0) return;
    state.index += 1;
    if (state.index >= state.problems.length) finishRound('done');
    else nextProblem();
  }, 1100);
}

function finishRound(reason = 'done') {
  if (!state) return;
  clearInterval(timerId);
  timerId = null;
  const timed = state.mode === 'battle' || state.mode === 'daily';
  if (timed) els.timer.textContent = '0초';

  const finalScore = state.score;
  const finalCorrect = state.correct;
  const finalTotal = state.problems.length;
  const finalMaxCombo = state.maxCombo;

  const saved = loadSaved();
  saved.best = Math.max(saved.best ?? 0, finalScore);
  storage.set(STORAGE_KEY, saved);

  els.resultScore.textContent = `${finalScore}점`;
  reportProgress('math-arena', finalTotal > 0 ? Math.round((finalCorrect / finalTotal) * 100) : 0);
  const weakType = recommendWrongType(saved.wrong ?? []);
  if (weakType) reportWeak('math-arena', weakType);
  if (finalCorrect >= finalTotal && finalTotal > 0) reportComplete('math-arena');
  els.resultCorrect.textContent = `${finalCorrect} / ${finalTotal}`;
  els.resultCombo.textContent = `${finalMaxCombo}콤보`;
  els.resultBest.textContent = `${saved.best}점`;

  // 종료 오버레이를 먼저 명확히 띄운 뒤, 뒤쪽 결과 화면도 같은 값으로 채운다.
  if (els.finishOverlay) {
    const timedOut = reason === 'timeout';
    els.finishTitle.textContent = timedOut ? '시간이 끝났어요!' : '게임이 끝났어요!';
    els.finishDesc.textContent = timedOut
      ? `제한 시간 60초가 모두 지나 게임이 종료됐습니다. ${finalCorrect} / ${finalTotal}문제를 풀었어요.`
      : `모든 문제를 풀어 게임이 종료됐습니다. ${finalCorrect} / ${finalTotal}문제를 맞혔어요.`;
    els.finishScore.textContent = `${finalScore}점`;
    els.finishCorrect.textContent = `${finalCorrect} / ${finalTotal}`;
    els.finishCombo.textContent = `${finalMaxCombo}콤보`;
    els.finishBest.textContent = `${saved.best}점`;
    if (els.finishNext) {
      els.finishNext.textContent = finalCorrect >= finalTotal
        ? '다음 게임: 리듬 수학 도전하기'
        : '쉬어 가기 좋은 게임: 리듬 수학';
    }
    els.finishOverlay.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  state = null;
  refreshSetup();
  showScreen('result');
  if (els.finishOverlay && !els.finishOverlay.hidden) {
    document.querySelector('#finish-title')?.focus();
  }
}

function hideFinishOverlay() {
  if (els.finishOverlay) els.finishOverlay.hidden = true;
  document.body.style.overflow = '';
}

async function restartFromFinish() {
  hideFinishOverlay();
  const data = new FormData(els.setupForm);
  if (data.get('mode') === 'wrong' && loadSaved().wrong.length === 0) {
    showScreen('setup');
    return;
  }
  const mode = String(data.get('mode'));
  if (mode === 'pack') {
    try { await loadSelectedPack(data); } catch { showScreen('setup'); return; }
  }
  startRound({ mode, level: Number(data.get('level')) });
}

// 연습 모드에서는 타이머 없이 문제를 무한히 내는 대신, 세트 소진 시 새 세트 생성.
// (problems는 10개로 고정하고, 10개 완료 시 결과로 가는 흐름을 유지한다.)

// 이벤트 바인딩
els.setupForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(els.setupForm);
  const mode = String(data.get('mode'));
  if (mode === 'pack') {
    try {
      await loadSelectedPack(data);
    } catch {
      els.record.textContent = '단원 팩을 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
      return;
    }
  }
  startRound({ mode, level: Number(data.get('level')) });
});

loadPack('basic').then((pack) => { activePack = pack; }).catch(() => { /* 시작 시점에 다시 시도 */ });

els.answerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = els.answerInput.value.trim();
  if (v === '') return;
  answer(Number(v));
});

document.addEventListener('keydown', (e) => {
  if (!state || state.locked || els.play.hidden) return;
  if (document.activeElement === els.answerInput) return;
  const n = Number(e.key);
  if (n >= 1 && n <= 4) {
    const btn = els.choices.children[n - 1];
    if (btn) answer(Number(btn.dataset.value));
  }
});

els.hintButton.addEventListener('click', () => {
  if (!state) return;
  els.hintText.textContent = `힌트: ${currentProblem().hint}`;
  els.hintText.hidden = false;
});

document.querySelector('#again-button').addEventListener('click', async () => {
  // 방금 끝난 설정을 유지: 모드·난이도 폼 값으로 다시 시작한다.
  const data = new FormData(els.setupForm);
  if (data.get('mode') === 'wrong' && loadSaved().wrong.length === 0) {
    showScreen('setup');
    return;
  }
  const mode = String(data.get('mode'));
  if (mode === 'pack') {
    try { await loadSelectedPack(data); } catch { return; }
  }
  startRound({ mode, level: Number(data.get('level')) });
});
document.querySelector('#home-button').addEventListener('click', () => {
  refreshSetup();
  showScreen('setup');
});
document.querySelector('#finish-again')?.addEventListener('click', restartFromFinish);
document.querySelector('#finish-home')?.addEventListener('click', () => {
  hideFinishOverlay();
  refreshSetup();
  showScreen('setup');
  document.querySelector('#setup-title')?.focus();
});
els.finishOverlay?.addEventListener('click', (e) => {
  if (e.target === els.finishOverlay) hideFinishOverlay();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !els.finishOverlay || els.finishOverlay.hidden) return;
  hideFinishOverlay();
  document.querySelector('#again-button')?.focus();
});

refreshSetup();
showScreen('setup');
initPwa();
