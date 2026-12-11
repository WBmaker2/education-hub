import { createRng, randInt } from './shared/rng.js';
import { scoreAnswer } from './shared/scoring.js';
import { createStorage } from './shared/storage.js';
import { generateSet } from './math-logic.js';
import { bpmToBeatMs, nearestBeatErrorMs, gradeTiming, calibrateOffset, summarizeErrors, bpmPatternFor, timingReport } from './rhythm.js';
import { registerServiceWorker, initPwa } from './pwa.js';
import { reportComplete } from './progress.js';

const STORAGE_KEY = 'rhythm-math:v1';
const TOTAL_QUESTIONS = 10;
const CALIBRATION_BPM = 100;

const storage = createStorage();
const $ = (sel) => document.querySelector(sel);
const els = {
  banner: $('#storage-banner'), audioError: $('#audio-error'),
  setup: $('#screen-setup'), calibrate: $('#screen-calibrate'), play: $('#screen-play'),
  calibrationStatus: $('#calibration-status'), record: $('#record-summary'),
  tapPad: $('#tap-pad'), tapCount: $('#tap-count'), calibrateFeedback: $('#calibrate-feedback'),
  calibrateFinish: $('#calibrate-finish'),
  score: $('#hud-score'), combo: $('#hud-combo'), count: $('#hud-count'),
  question: $('#question-text'), choices: $('#choices'), feedback: $('#feedback'),
  playDone: $('#play-done'), doneText: $('#done-text'),
};

let state = null;
let calibration = null;

// ---------- 오디오 엔진 (WebAudio lookahead 스케줄링) ----------
let audioCtx = null;
let masterGain = null;
let track = null;

function ensureAudio(silent = false) {
  if (audioCtx) {
    if (masterGain) masterGain.gain.value = silent ? 0 : 0.5;
    return audioCtx;
  }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) throw new Error('AudioContext를 쓸 수 없는 브라우저입니다.');
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = silent ? 0 : 0.5;
  masterGain.connect(audioCtx.destination);
  return audioCtx;
}

function scheduleClick(timeSec, accent) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.value = accent ? 1568 : 1046;
  osc.type = 'sine';
  gain.gain.setValueAtTime(accent ? 0.9 : 0.55, timeSec);
  gain.gain.exponentialRampToValueAtTime(0.001, timeSec + 0.09);
  osc.connect(gain).connect(masterGain);
  osc.start(timeSec);
  osc.stop(timeSec + 0.1);
}

function startTrack(bpm, { silent = false, baseBpm = null } = {}) {
  ensureAudio(silent);
  stopTrack(false);
  const beatMs = bpmToBeatMs(bpm);
  const startTimeSec = audioCtx.currentTime + 0.08;
  let nextBeatIndex = 0;
  let nextBeatTime = startTimeSec;

  const scheduler = setInterval(() => {
    while (nextBeatTime < audioCtx.currentTime + 0.18) {
      scheduleClick(nextBeatTime, nextBeatIndex % 4 === 0);
      nextBeatIndex += 1;
      nextBeatTime += (track?.beatMs ?? beatMs) / 1000;
    }
  }, 30);

  let rafId = 0;
  let lastBeatInBar = -2;
  const tickVisual = () => {
    const elapsedMs = (audioCtx.currentTime - startTimeSec) * 1000;
    if (elapsedMs >= 0) {
      const beatInBar = Math.floor(elapsedMs / (track?.beatMs ?? beatMs)) % 4;
      if (beatInBar !== lastBeatInBar) {
        lastBeatInBar = beatInBar;
        for (const group of document.querySelectorAll('.beat-dots')) {
          [...group.children].forEach((dot, i) => {
            dot.classList.toggle('is-active', i === beatInBar);
          });
        }
      }
    }
    rafId = requestAnimationFrame(tickVisual);
  };

  track = {
    bpm, baseBpm: baseBpm ?? bpm, beatMs, startTimeSec, scheduler,
    get currentBpm() { return this.bpm; },
    rafId: () => rafId, cancelRaf: () => cancelAnimationFrame(rafId),
    setBpm(newBpm) {
      this.bpm = newBpm;
      this.beatMs = bpmToBeatMs(newBpm);
    },
  };
  rafId = requestAnimationFrame(tickVisual);
  track.rafId = () => rafId;
  audioCtx.resume();
  return track;
}

function stopTrack(suspend = true) {
  if (!track) return;
  clearInterval(track.scheduler);
  track.cancelRaf();
  for (const group of document.querySelectorAll('.beat-dots')) {
    for (const dot of group.children) dot.classList.remove('is-active');
  }
  track = null;
  if (suspend && audioCtx) audioCtx.suspend();
}

function nowMs() {
  return audioCtx.currentTime * 1000;
}

// ---------- 저장 ----------
function loadSaved() { return storage.get(STORAGE_KEY, {}) ?? {}; }
function saveSaved(patch) {
  storage.set(STORAGE_KEY, { ...loadSaved(), ...patch });
  if (!storage.isPersistent) els.banner.hidden = false;
}
function savedOffset() {
  const v = loadSaved().offsetMs;
  return Number.isFinite(v) ? v : 0;
}

function refreshSetup() {
  const saved = loadSaved();
  const parts = [];
  if (saved.bestScore) parts.push(`내 최고 기록 ${saved.bestScore}점`);
  if (Number.isFinite(saved.offsetMs)) {
    parts.push(`보정값 ${saved.offsetMs > 0 ? '+' : ''}${saved.offsetMs}ms`);
    els.calibrationStatus.textContent =
      `보정값 ${saved.offsetMs}ms로 플레이 중입니다. 기기나 헤드폰을 바꾸면 다시 재는 것이 좋습니다.`;
  }
  els.record.textContent = parts.join(' · ');
  if (!storage.isPersistent) els.banner.hidden = false;
}

function showScreen(name) {
  els.setup.hidden = name !== 'setup';
  els.calibrate.hidden = name !== 'calibrate';
  els.play.hidden = name !== 'play';
  const heading = { setup: '#setup-title', calibrate: '#calibrate-title', play: '#play-title' }[name];
  $(heading).focus();
}

// ---------- 보정 ----------
$('#calibrate-open').addEventListener('click', () => {
  try {
    startTrack(CALIBRATION_BPM);
  } catch {
    els.audioError.hidden = false;
    return;
  }
  calibration = { taps: [] };
  els.tapCount.textContent = '0 / 8';
  els.calibrateFeedback.textContent = '';
  els.calibrateFinish.disabled = true;
  showScreen('calibrate');
});

els.tapPad.addEventListener('click', () => {
  if (!calibration || !track) return;
  calibration.taps.push(nowMs());
  const n = calibration.taps.length;
  els.tapCount.textContent = `${Math.min(n, 8)} / 8`;
  els.calibrateFeedback.textContent = n >= 4 ? '좋아요! 그대로 8번까지 두드려도 되고, 지금 끝내도 됩니다.' : '';
  els.calibrateFinish.disabled = n < 4;
  if (n >= 8) finishCalibration();
});

function finishCalibration() {
  if (!calibration || !track) return;
  let offset;
  try {
    offset = calibrateOffset(calibration.taps, track.startTimeSec * 1000, track.beatMs);
  } catch (err) {
    els.calibrateFeedback.textContent = err.message;
    return;
  }
  saveSaved({ offsetMs: offset });
  calibration = null;
  stopTrack();
  refreshSetup();
  showScreen('setup');
  $('#calibrate-open').focus();
}
$('#calibrate-finish').addEventListener('click', finishCalibration);
$('#calibrate-cancel').addEventListener('click', () => {
  calibration = null;
  stopTrack();
  showScreen('setup');
});

// ---------- 게임 ----------
function makeChoices(rng, answer) {
  const values = new Set([answer]);
  for (const c of [answer + 1, answer - 1, answer + 10, answer - 10, answer + 2]) {
    if (values.size >= 4) break;
    if (c >= 0) values.add(c);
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

function startGame(bpm, level, soundMode = 'sound') {
  try {
    startTrack(bpm, { silent: soundMode === 'silent' });
  } catch {
    els.audioError.hidden = false;
    return;
  }
  const rng = createRng((Date.now() % 2147483647) || 1);
  state = {
    bpm, level, rng,
    problems: generateSet(rng, level, TOTAL_QUESTIONS),
    index: 0, score: 0, combo: 0, correct: 0, perfects: 0, locked: false, errors: [],
    choices: [],
  };
  els.playDone.hidden = true;
  renderQuestion();
  showScreen('play');
}

function renderQuestion() {
  if (state && track) {
    const patterned = bpmPatternFor(state.index, state.bpm);
    if (patterned !== track.bpm) track.setBpm(patterned);
    const bpmEl = document.querySelector('#hud-bpm');
    if (bpmEl) bpmEl.textContent = `${track.currentBpm} BPM`;
    if (typeof globalThis !== 'undefined') globalThis.__rhythmTrack = track;
  }
  const p = state.problems[state.index];
  state.locked = false;
  state.choices = makeChoices(state.rng, p.answer);
  els.question.textContent = p.prompt;
  els.score.textContent = state.score;
  els.combo.textContent = state.combo;
  els.count.textContent = `${state.index + 1} / ${state.problems.length}`;
  els.feedback.textContent = '';
  els.feedback.className = 'feedback';
  els.choices.replaceChildren(...state.choices.map((value, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.dataset.value = String(value);
    btn.textContent = value;
    btn.setAttribute('aria-label', `보기 ${i + 1}: ${value}`);
    btn.addEventListener('click', () => answer(value));
    return btn;
  }));
}

function answer(value) {
  if (!state || state.locked || !track) return;
  const p = state.problems[state.index];
  const correct = Number(value) === p.answer;
  const errorMs = nearestBeatErrorMs(nowMs(), track.startTimeSec * 1000, track.beatMs, savedOffset());
  state.errors.push(errorMs);
  const timing = gradeTiming(errorMs);
  state.locked = true;

  const scored = scoreAnswer({ correct, combo: state.combo, timeLeftSec: 0, totalSec: 0 });
  const totalPoints = scored.points + (correct ? timing.bonus : 0);
  state.score += totalPoints;
  state.combo = scored.combo;
  if (correct) {
    state.correct += 1;
    if (timing.label === 'PERFECT') state.perfects += 1;
  }

  for (const btn of els.choices.children) {
    btn.disabled = true;
    const v = Number(btn.dataset.value);
    if (v === p.answer) btn.classList.add('is-correct');
    else if (v === Number(value)) btn.classList.add('is-wrong');
  }

  els.feedback.className = `feedback ${correct ? 'is-ok' : 'is-bad'}`;
  els.feedback.textContent = correct
    ? `정답! +${totalPoints}점 (${timing.label} 타이밍 +${timing.bonus})`
    : `아쉬워요. 정답은 ${p.answer}입니다. 타이밍은 ${timing.label}이었어요.`;
  els.score.textContent = state.score;
  els.combo.textContent = state.combo;

  setTimeout(() => {
    if (!state) return;
    state.index += 1;
    if (state.index >= state.problems.length) finishGame();
    else renderQuestion();
  }, 1150);
}

function finishGame() {
  stopTrack();
  const saved = loadSaved();
  saveSaved({ bestScore: Math.max(saved.bestScore ?? 0, state.score) });
  const summary = summarizeErrors(state.errors);
  const report = timingReport(state.errors);
  els.doneText.textContent =
    `연주 끝! ${state.problems.length}문제 중 ${state.correct}개를 맞혔고, PERFECT 타이밍은 ${state.perfects}번, 점수는 ${state.score}점입니다. 평균 오차 ${summary.meanAbs}ms (최대 ${summary.maxAbs}ms)입니다. 타이밍 리포트: ${report.text}`;
  state = null;
  els.playDone.hidden = false;
  refreshSetup();
  $('#again-button').focus();
}

$('#setup-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  startGame(Number(data.get('bpm')), Number(data.get('level')), String(data.get('soundMode') ?? 'sound'));
});

document.addEventListener('keydown', (e) => {
  if (!state || state.locked || els.play.hidden) return;
  const n = Number(e.key);
  if (n >= 1 && n <= 4) {
    const btn = els.choices.children[n - 1];
    if (btn) answer(Number(btn.dataset.value));
  }
});

$('#again-button').addEventListener('click', () => {
  const data = new FormData($('#setup-form'));
  startGame(Number(data.get('bpm')), Number(data.get('level')), String(data.get('soundMode') ?? 'sound'));
});

for (const btn of document.querySelectorAll('.home-button')) {
  btn.addEventListener('click', () => {
    state = null;
    stopTrack();
    refreshSetup();
    showScreen('setup');
  });
}

refreshSetup();
showScreen('setup');
initPwa();
